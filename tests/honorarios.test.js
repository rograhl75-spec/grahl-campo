import 'fake-indexeddb/auto';
import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { createRecord } from '../src/db.js';
import { sistemaDoProcesso, linhaHonorarios, relatorioHonorariosDados, relatorioHonorariosWord, valorReais } from '../src/honorarios.js';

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
    expect(l).toMatchObject({ sistema: 'eproc', fixado: 1000, recebido: 300, saldo: 700, situacao: 'Adiantamento recebido', adiantamento: 300 });
    const d = await relatorioHonorariosDados();
    expect(d.linhas.map((x) => x.partes)).toEqual(['Autor A × INSS']);
    expect((await relatorioHonorariosDados({ incluirQuitados: true })).linhas.length).toBe(2);
    const r = await relatorioHonorariosWord({ incluirQuitados: true });
    const t = (await (await JSZip.loadAsync(await r.blob.arrayBuffer())).file('word/document.xml').async('string')).replace(/<[^>]+>/g, ' ');
    for (const x of ['RELATÓRIO DE HONORÁRIOS PERICIAIS', '5000001-00.2024.4.04.7001', 'Projudi', 'Quitado']) expect(t).toContain(x);
    expect(t).toMatch(/R\$\s700,00/);
  });
  it('sem valor fixado usa o máximo da tabela; diligência futura não conta dias', async () => {
    const { db } = await import('../src/db.js');
    const c = await createRecord('caso', null, { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', autorNome: 'Autor C', numero: '5000003-00.2024.4.04.7001', honorariosTabela: '248,53', dataDiligencia: '2999-01-10' });
    const l = linhaHonorarios(await db.records.get(c.id));
    expect(l).toMatchObject({ fixado: 248.53, fixadoOrigem: 'tabela', dias: null, futuraDiligencia: '2999-01-10' });
    const d = await createRecord('caso', null, { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', autorNome: 'Autor D', numero: '5000004-00.2024.4.04.7001' });
    expect(linhaHonorarios(await db.records.get(d.id))).toMatchObject({ fixadoOrigem: '', saldo: NaN });
  });
});
