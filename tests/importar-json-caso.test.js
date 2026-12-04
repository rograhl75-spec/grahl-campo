import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db } from '../src/db.js';
import { lerJsonIA, aplicarIA } from '../src/aiimport.js';
import { pendenciasDoCaso } from '../src/pendencias.js';
import { propostasDasRegras } from '../src/regras.js';

// Dados sintéticos.
const base = { objeto: ['LTCAT', 'PPP'], tipoAtuacao: 'Extrajudicial', papel: 'Laudo extrajudicial (contratante)', contratadoPor: 'Trabalhador / segurado', modalidade: 'Presencial (vistoria no local de trabalho)' };
const doCaso = async (id, k) => (await db.records.where('[caseId+kind]').equals([id, k]).toArray()).filter((r) => !r.deleted);

describe('caso extrajudicial importado do JSON', () => {
  it('data da medição dd/mm/aaaa vira ISO e confere com a vistoria', async () => {
    await db.records.put({ id: 'j1', kind: 'caso', caseId: null, ts: {}, data: { ...base } });
    const dados = lerJsonIA(JSON.stringify({ diligencia: { vistoriaData: '21/10/2026' },
      periodos: [{ empresa: 'Fulano (contribuinte individual)', inicio: '01/02/2019', fim: 'atual', cargo: 'Mecânico' }],
      postos: [{ nome: 'Oficina', medicoes: [{ agente: 'Ruído', dataMedicao: '21/10/2026', horaInicio: '09:12', lavg: '86,0' }] }] }));
    expect(dados.postos[0].medicoes[0].dataMedicao).toBe('2026-10-21');
    await aplicarIA('j1', dados);
    const its = await pendenciasDoCaso('j1');
    expect(its.some((i) => /fora das datas da vistoria/.test(i.titulo))).toBe(false);
  });
  it('nova leitura do relatório (hora com segundos) atualiza a medição importada, sem duplicar', async () => {
    const dados = lerJsonIA(JSON.stringify({ postos: [{ nome: 'Oficina', medicoes: [{ agente: 'Ruído', dataMedicao: '2026-10-21', horaInicio: '09:12:25', lavg: '86.04' }] }] }));
    await aplicarIA('j1', dados, { criarPeriodos: false, atualizarMedicoes: true });
    const meds = await doCaso('j1', 'medicao');
    expect(meds).toHaveLength(1);
    expect(meds[0].data.lavg).toBe('86.04');
  });
  it('"vinculos" do posto ("V1, V3") liga o posto aos vínculos pela ordem cronológica', async () => {
    await db.records.put({ id: 'j2', kind: 'caso', caseId: null, ts: {}, data: { ...base } });
    const dados = lerJsonIA(JSON.stringify({
      periodos: [{ empresa: 'Beta', inicio: '01/10/2015', fim: '30/04/2017' }, { empresa: 'Alfa', inicio: '01/05/2011', fim: '31/08/2015' }, { empresa: 'Gama', inicio: '01/02/2019', fim: 'atual' }],
      postos: [{ nome: 'Caminhão', vinculos: 'V1, V3', medicoes: [{ agente: 'Ruído', lavg: '86' }] }] }));
    await aplicarIA('j2', dados);
    const pers = await doCaso('j2', 'periodo');
    const [posto] = await doCaso('j2', 'posto');
    const nomes = posto.data.vinculos.map((id) => pers.find((r) => r.id === id).data.empresa);
    expect(nomes).toEqual(['Alfa', 'Gama']);
  });
  it('conclusão da penosidade e sugestão recusada vêm do JSON', () => {
    const dados = lerJsonIA(JSON.stringify({ periodos: [{ empresa: 'Alfa', inicio: '01/05/2011', fim: '31/08/2015', penosidadeResultado: 'Sim', sugPressao: 'recusada' },
      { empresa: 'Beta', inicio: '01/10/2015', fim: '30/04/2017', penosidadeResultado: 'Não' }] }));
    expect(dados.periodos[0].penosidadeResultado).toBe('Sim – caracteriza');
    expect(dados.periodos[0].sugPressao).toBe('recusada');
    expect(dados.periodos[1].penosidadeResultado).toBe('Não – não caracteriza');
  });
});

describe('enquadramento pelas regras de cada período', () => {
  it('sem vínculo até 05/03/1997, não propõe o resultado nem o código dessa época', () => {
    const ag = { id: 'a1', data: { nome: 'Óleo diesel (abastecimento)', tipo: 'Químico', codDesde97: '1.0.17', resDesde97: 'Caracteriza', frequencia: 'Diária' } };
    const dados = { periodos: [{ id: 'p1', data: { inicio: '2011-05-01', fim: '2015-08-31' } }], agentes: [ag], quimicos: [], medicoes: [], postos: [] };
    expect(propostasDasRegras(dados).map((x) => x.campos)).toEqual([]);
    // com vínculo antes de 1997, a época volta a contar
    dados.periodos.push({ id: 'p0', data: { inicio: '1990-01-01', fim: '1996-12-31' } });
    const p = propostasDasRegras(dados);
    expect(p).toHaveLength(1);
    expect(p[0].campos.resAte97).toBe('Caracteriza');
  });
});

describe('CTPS do segurado', () => {
  it('falta a CTPS de empregado: pendência; o JSON (ppp.autorCtps) preenche e ela some', async () => {
    await db.records.put({ id: 'k1', kind: 'caso', caseId: null, ts: {}, data: { ...base } });
    await aplicarIA('k1', lerJsonIA(JSON.stringify({ periodos: [{ empresa: 'Fazenda Teste', inicio: '01/03/1998', fim: '31/10/2002', categoriaSegurado: 'Empregado', cargo: 'Trabalhador rural' }] })));
    expect((await pendenciasDoCaso('k1')).some((i) => i.id === 'autorCtps')).toBe(true);
    const dados = lerJsonIA(JSON.stringify({ ppp: { autorCtps: '12345, série 00012-PR' } }));
    expect(dados.caso.autorCtps).toBe('12345, série 00012-PR');
    await aplicarIA('k1', dados, { criarPeriodos: false });
    expect((await db.records.get('k1')).data.autorCtps).toBe('12345, série 00012-PR');
    expect((await pendenciasDoCaso('k1')).some((i) => i.id === 'autorCtps')).toBe(false);
  });
  it('contribuinte individual não pede CTPS', async () => {
    await db.records.put({ id: 'k2', kind: 'caso', caseId: null, ts: {}, data: { ...base } });
    await aplicarIA('k2', lerJsonIA(JSON.stringify({ periodos: [{ empresa: 'Fulano (contribuinte individual)', inicio: '01/02/2019', fim: 'atual', categoriaSegurado: 'Contribuinte individual', cargo: 'Mecânico' }] })));
    expect((await pendenciasDoCaso('k2')).some((i) => i.id === 'autorCtps')).toBe(false);
  });
});
