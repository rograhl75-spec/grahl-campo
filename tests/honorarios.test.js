import 'fake-indexeddb/auto';
import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { createRecord } from '../src/db.js';
import { aplicarInvestigacaoHonorarios, sistemaDoProcesso, linhaHonorarios, relatorioHonorariosDados, relatorioHonorariosWord, valorReais } from '../src/honorarios.js';

// Dados sintéticos.
beforeAll(() => {
  globalThis.fetch = async (url) => {
    const buf = await readFile(new URL(`../public/modelos/${String(url).split('/').pop()}`, import.meta.url));
    return { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  };
});
describe('honorários das perícias judiciais', () => {
  it('sistema pelo número do processo', () => {
    expect(sistemaDoProcesso('5011111-44.2019.4.04.7001')).toMatchObject({ sistema: 'eproc', tribunal: 'TRF4' });
    expect(sistemaDoProcesso('0000111-55.2025.8.16.0001')).toMatchObject({ sistema: 'Projudi', tribunal: 'TJPR' });
    expect(sistemaDoProcesso('0000123-45.2025.5.09.0019')).toMatchObject({ sistema: 'PJe', tribunal: 'TRT9' });
    expect(valorReais('R$ 1.234,56')).toBe(1234.56);
  });
  it('situação, saldo, ordem e relatório em Word', async () => {
    const base = { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', materia: 'Previdenciária' };
    const a = await createRecord('caso', null, { ...base, autorNome: 'Autor A', reuNome: 'INSS', numero: '5000001-00.2024.4.04.7001', justica: 'Justiça Federal', honorariosFixados: 'R$ 1.000,00', honorariosForma: 'Adiantamento no início e saldo ao final', honAdiantRecebidoValor: '300,00', laudoData: '2026-01-10' });
    await createRecord('caso', null, { ...base, autorNome: 'Autor B', reuNome: 'INSS', numero: '0000002-00.2025.8.16.0001', honorariosFixados: '800', honRecebidoValor: '800', laudoData: '2026-05-10' });
    await createRecord('caso', null, { tipoAtuacao: 'Extrajudicial', autorNome: 'Segurado C', honorariosFixados: '900' });
    const l = linhaHonorarios(await (await import('../src/db.js')).db.records.get(a.id));
    expect(l).toMatchObject({ sistema: 'eproc', fixado: 1000, recebido: 300, saldo: 700, situacao: 'Adiantamento recebido', adiantamento: 0 });
    const d = await relatorioHonorariosDados();
    expect(d.linhas.map((x) => x.partes)).toEqual(['Autor A × INSS']);
    expect((await relatorioHonorariosDados({ incluirQuitados: true })).linhas.length).toBe(2);
    const r = await relatorioHonorariosWord({ incluirQuitados: true });
    const t = (await (await JSZip.loadAsync(await r.blob.arrayBuffer())).file('word/document.xml').async('string')).replace(/<[^>]+>/g, ' ');
    for (const x of ['RELATÓRIO DE HONORÁRIOS PERICIAIS', '5000001-00.2024.4.04.7001', 'Projudi', 'Quitado']) expect(t).toContain(x);
    expect(t).toMatch(/R\$\s700,00/);
  });
  it('sem valor fixado não usa a tabela; diligência futura não conta dias', async () => {
    const { db } = await import('../src/db.js');
    const c = await createRecord('caso', null, { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', autorNome: 'Autor C', numero: '5000003-00.2024.4.04.7001', honorariosTabela: '248,53', dataDiligencia: '2999-01-10' });
    const l = linhaHonorarios(await db.records.get(c.id));
    expect(l).toMatchObject({ fixadoOrigem: '', dias: null, futuraDiligencia: '2999-01-10' });
    expect(Number.isNaN(l.fixado)).toBe(true);
    const d = await createRecord('caso', null, { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', autorNome: 'Autor D', numero: '5000004-00.2024.4.04.7001' });
    expect(linhaHonorarios(await db.records.get(d.id))).toMatchObject({ fixadoOrigem: '', saldo: NaN });
  });
  it('grava o que os autos mostram, sem sobrescrever o que já foi preenchido', async () => {
    const { db } = await import('../src/db.js');
    const c = await createRecord('caso', null, { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', autorNome: 'Autor E', numero: '5000005-00.2024.4.04.7001', honorariosForma: 'Integral após a entrega do laudo (sem adiantamento)' });
    const r = await aplicarInvestigacaoHonorarios(c.id, JSON.stringify({ honorariosFixados: '1.086,00', despachoRef: 'evento 23', honorariosForma: 'Adiantamento no início e saldo ao final',
      pagamentos: [{ tipo: 'adiantamento', data: '02/03/2026', valor: '325,80', evento: 'evento 40', meio: 'RPV/requisição' }], situacao: 'Adiantamento recebido', observacao: 'Fixado no evento 23.' }));
    const d = (await db.records.get(c.id)).data;
    expect(d).toMatchObject({ honorariosFixados: '1.086,00', despachoRef: 'evento 23', honorariosForma: 'Integral após a entrega do laudo (sem adiantamento)', honAdiantRecebidoValor: '325,80', honAdiantRecebidoEm: '2026-03-02', honSituacao: 'Adiantamento recebido' });
    expect(d.honObs).toMatch(/evento 40/);
    expect(r.fixado).toBe('1.086,00');
    expect(linhaHonorarios(await db.records.get(c.id))).toMatchObject({ fixado: 1086, recebido: 325.8, saldo: 760.2 });
  });
  it('previdenciário na Justiça Federal ou na competência delegada: sem adiantamento', async () => {
    const { linhaHonorarios } = await import('../src/honorarios.js');
    const base = { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', materia: 'Previdenciária', reuNome: 'Instituto Nacional do Seguro Social – INSS', honorariosFixados: '724,00', honorariosForma: 'Adiantamento no início e saldo ao final' };
    expect(linhaHonorarios({ id: 'a', data: { ...base, justica: 'Justiça Federal' } }).adiantamento).toBe(0);
    expect(linhaHonorarios({ id: 'b', data: { ...base, justica: 'Justiça Estadual – competência delegada (previdenciária)' } }).adiantamento).toBe(0);
    expect(linhaHonorarios({ id: 'c', data: { ...base, justica: 'Justiça Federal', honorariosAdiantamento: '200,00' } }).adiantamento).toBe(200);
    expect(linhaHonorarios({ id: 'd', data: { ...base, materia: 'Trabalhista', reuNome: 'Empresa X', justica: 'Justiça Estadual – Vara Cível' } }).adiantamento).toBe(362);
  });
});


describe('etapa do honorário', () => {
  it('AJG: laudo entregue há mais de 30 dias sem requisição pede o pagamento; trabalhista espera o trânsito', async () => {
    const { etapaHonorario } = await import('../src/honorarios.js');
    const prev = { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', justica: 'Justiça Federal', materia: 'Previdenciária', laudoData: '2026-09-01' };
    expect(etapaHonorario(prev, {}, '2026-12-01').acao).toBe('pedir');
    expect(etapaHonorario({ ...prev, honRequisicaoEm: '2026-11-20' }, {}, '2026-12-01').acao).toBe('');
    const trab = { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', justica: 'Justiça do Trabalho', materia: 'Trabalhista', laudoData: '2026-09-01' };
    expect(etapaHonorario(trab, {}, '2026-12-01').acao).toBe('');
    expect(etapaHonorario({ ...trab, honTransitoEm: '2026-11-01' }, {}, '2026-12-01').acao).toBe('pedir');
    expect(etapaHonorario(prev, { fixado: 724, recebido: 724 }, '2026-12-01').etapa).toBe('Recebido');
  });
});

import { ehAjg, estimativaHonorarios } from '../src/honorarios.js';
describe('honorários: AJG × estimativa', () => {
  it('AJG pela justiça ou pelo campo', () => {
    expect(ehAjg({ justica: 'Justiça Federal' })).toBe(true);
    expect(ehAjg({ justica: 'Justiça Estadual' })).toBe(false);
    expect(ehAjg({ justica: 'Justiça Estadual', honorariosAjg: 'Sim' })).toBe(true);
  });
  it('soma horas, deslocamento e despesas', () => {
    const e = estimativaHonorarios({ honHorasAnalise: '4', honHorasDeslocamento: '6', honHorasDiligencia: '3', honHorasLaudo: '12', honValorHora: '250,00', honKm: '400', honValorKm: '1,50', honOutrasDespesas: '180' });
    expect(e.horas).toBe(25);
    expect(e.tecnicos).toBe(6250);
    expect(e.total).toBe(6250 + 600 + 180);
  });
});
