import 'fake-indexeddb/auto';
import { describe, it, expect, beforeAll } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { db } from '../src/db.js';
import { parecerPenosidade, roteiroEntrevista } from '../src/docx/parecerPenosidade.js';
import { horasDoHorario, matrizIAC } from '../src/docx/penosidade.js';
import { PERFIL_ID } from '../src/docx/base.js';
import { CATALOGO } from '../src/docx/reports.js';
import { situacaoDoCaso, lerJsonIA, montarPrompt } from '../src/aiimport.js';

// Dados sintéticos (nunca usar dados reais de segurados nos testes do repositório)
const CASO = 'caso-parecer-motorista';
const dadosCaso = {
  tipoAtuacao: 'Extrajudicial', papel: 'Parecer técnico extrajudicial (segurado / advogado)', contratadoPor: 'Trabalhador / segurado',
  objeto: ['Aposentadoria especial', 'Penosidade (motorista)'], materia: 'Previdenciária', autorNome: 'Segurado Teste', autorCpf: '000.000.000-00',
  funcoes: 'Motorista profissional de caminhão e carreta', art: '0000000000', finalidade: 'Instrução de ação judicial previdenciária', jurisprudencia: 'Incluir',
};

beforeAll(async () => {
  globalThis.fetch = async (url) => {
    const nome = String(url).split('/').pop();
    const buf = await readFile(new URL(`../public/modelos/${nome}`, import.meta.url));
    return { ok: true, arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  };
  await db.records.put({ id: PERFIL_ID, kind: 'perfil', caseId: null, data: { nome: 'ENGENHEIRO TESTE', titulos: 'Engenheiro de Segurança do Trabalho', crea: 'CREA-XX 0000', cidade: 'Cidade – UF' }, ts: {} });
  await db.records.put({ id: CASO, kind: 'caso', caseId: null, ts: {}, data: dadosCaso });
  for (const [cod, lavg, arep, cit] of [['M90', '88,5', '1,1', 'Proc. 0000000-00.2017.4.04.0000 – Vara Federal de Cidade A – 01/02/2020'], ['M91', '91,2', '1,4', 'Extrajudicial – 10/10/2022']]) {
    await db.records.put({ id: `par-${cod}`, kind: 'paradigma', caseId: null, ts: {}, data: { codigo: cod, marca: 'Marca', modelo: `Mod ${cod}`, familia: 'F6', lavg, arep, jornadaLaudo: '8', citacao: cit, situacao: 'OK' } });
  }
  let n = 0;
  const per = (data) => db.records.put({ id: `per-${++n}`, kind: 'periodo', caseId: CASO, ts: {}, createdAt: n, data });
  await per({ empresa: 'Transportes Alfa', inicio: '1990-06-01', fim: '1991-02-01', cargo: 'Motorista de caminhão truck', veiculoMarca: 'Marca', veiculoModelo: 'T1', grupoVeiculo: 'Caminhão truck (chassi rígido, eixo duplo)', tipoCarga: 'verduras', vias: 'Cidade A/PR x Cidade B/GO', noturnoPernoite: 'na cabine', conducaoH: '12', paradigmaRuido: 'M90' });
  await per({ empresa: 'Transportes Beta', inicio: '1997-04-01', fim: '2000-02-08', cargo: 'Motorista carreteiro', veiculoMarca: 'Marca', veiculoModelo: 'C1', grupoVeiculo: 'Cavalo mecânico com cabine convencional / semiavançada, sem ar-condicionado (projeto antigo)', carroceria: 'graneleiro', tipoCarga: 'grãos', carregaDescarrega: 'Não', vias: 'Cidade A/PR x Cidade C/SP', noturnoPernoite: 'na cabine', conducaoH: '14', cabine: 'sem ar-condicionado, câmbio manual', acidenteVinculo: 'Não', assaltoVinculo: 'Não', paradigmaRuido: 'M90', paradigmaVibracao: 'M90' });
  await db.records.put({ id: 'par-M92', kind: 'paradigma', caseId: null, ts: {}, data: { codigo: 'M92', marca: 'Marca', modelo: 'Antigo 112', familia: 'F5', tipo: 'Cavalo', lavg: '90,0', arep: '1,2', jornadaLaudo: '8', citacao: 'Proc. 1111111-11.2018.4.04.0000 – Vara Federal de Cidade B – 05/05/2021', situacao: 'Revisar' } });
  // sem paradigma escolhido: o documento usa o candidato da família do grupo (F5), marcado para conferir
  await per({ empresa: 'Rodoviário Delta (CTPS: RODOVIARIO DELTA LTDA - ME)', inicio: '2005-01-10', fim: '2008-06-30', cargo: 'Motorista carreteiro (CBO 782510)', grupoVeiculo: 'Cavalo mecânico com cabine convencional / semiavançada, sem ar-condicionado (projeto antigo)', veiculoMarca: 'Marca', veiculoModelo: "('Antigo 112')", jornadaSemanal: '05h00 às 20h00', noturnoPernoite: 'sim', conducaoH: '13' });
  // sem nenhum candidato no banco: ficha de pesquisa
  await per({ empresa: 'Distribuidora Épsilon', inicio: '2010-02-01', fim: '2011-03-31', cargo: 'Motorista', grupoVeiculo: 'Caminhão leve 3/4 / VUC', veiculoMarca: 'Volkswagen', veiculoModelo: '10.160', jornadaSemanal: 'sai na segunda e volta na quinta; 07h00 às 20h00', noturnoPernoite: 'hotel ou pousada', riscoAcidente: 'Acidente: não. Assalto: não.' });
  await per({ empresa: 'Logística Gama', inicio: '2019-04-08', fim: '', cargo: 'Motorista carreteiro', veiculoMarca: 'Marca', veiculoModelo: 'P1', grupoVeiculo: 'Caminhão pesado moderno (câmbio automatizado, suspensão de cabine, ar-condicionado)', carroceria: 'baú', tipoCarga: 'perecíveis de supermercado', carregaDescarrega: 'Não', vias: 'Cidade A/PR x Cidade C/SP', noturnoPernoite: 'na cabine', conducaoH: '12', assaltoVinculo: 'Sim, em 2021, na rodovia', paradigmaRuido: 'M91', paradigmaVibracao: 'M91' });
});

async function texto(blob) {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  return (await zip.file('word/document.xml').async('string')).replace(/<w:tab\/>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

describe('parecer técnico de condições de trabalho e penosidade', () => {
  it('é sugerido para o parecer técnico extrajudicial do segurado, sem o LTCAT', () => {
    const sug = CATALOGO.filter((d) => d.rec(dadosCaso)).map((d) => d.id);
    expect(sug).toContain('parPenosidade');
    expect(sug).not.toContain('ltcat');
  });
  it('gera o documento com identificação, quadros por vínculo, fonte da prova, matriz e EC 103', async () => {
    const r = await parecerPenosidade(CASO);
    // SALVAR_DOCX=caminho grava o Word gerado, para conferência visual
    if (process.env.SALVAR_DOCX) await writeFile(process.env.SALVAR_DOCX, Buffer.from(await r.blob.arrayBuffer()));
    const t = await texto(r.blob);
    expect(t).toMatch(/PARECER TÉCNICO DE CONDIÇÕES DE TRABALHO E PENOSIDADE/);
    expect(t).toMatch(/Instrução de ação judicial previdenciária/);
    expect(t).toMatch(/ART/);
    expect(t).toMatch(/Vínculo 1 – Transportes Alfa/);
    expect(t).toMatch(/Proc\. 0000000-00\.2017\.4\.04\.0000/); // fonte da prova vem do paradigma
    expect(t).toMatch(/Caminhão truck/);
    expect(t).toMatch(/[Aa]ssalto/);
    expect(t).toMatch(/EC 103\/2019, art\. 25, § 2º/);
    expect(t).toMatch(/Matriz de agentes, penosidade e enquadramento técnico/);
    expect(t).not.toMatch(/Súmula Vinculante|IRDR 15|irrefutável|faz jus|undefined|NaN/);
    // paradigma automático (família do grupo) marcado para conferir, com a situação do banco
    expect(t).toMatch(/paradigma sugerido automaticamente/);
    expect(t).toMatch(/Proc\. 1111111-11\.2018/);
    expect(t).toMatch(/situação do paradigma no banco: Revisar/);
    // sem candidato: ficha para pesquisar nos laudos do signatário
    expect(t).toMatch(/PESQUISAR PARADIGMA[^\]]*Volkswagen 10\.160[^\]]*Caminhão leve 3\/4/);
    // nome curto nos quadros e sem a anotação crua da entrevista
    expect(t).toMatch(/Vínculo \d – Rodoviário Delta /);
    expect(t).not.toMatch(/\('Antigo 112'\)/);
    // vínculo em aberto termina "atual", não na data de hoje
    const hoje = new Date().toLocaleDateString('pt-BR');
    if (process.env.DEPURAR) console.log(t.split(hoje).map((x) => x.slice(-160)).slice(0, 4).join('\n---\n'));
    expect(t).not.toMatch(new RegExp(`a ${hoje}`));
  });
  it('a instrução do Claude reconhece o tipo e importa a entrevista do motorista', () => {
    expect(situacaoDoCaso(dadosCaso)).toBe('extra-penosidade');
    expect(montarPrompt('extra-penosidade', dadosCaso)).toMatch(/grupoVeiculo/);
    const j = lerJsonIA(JSON.stringify({ periodos: [{ empresa: 'X', inicio: '01/06/1990', fim: '', grupoVeiculo: 'Ônibus (transporte coletivo)', tipoCarga: 'passageiros', carregaDescarrega: 'Não', conducaoH: '8', assaltoVinculo: 'Não' }] }));
    expect(j.periodos[0]).toMatchObject({ inicio: '1990-06-01', grupoVeiculo: 'Ônibus (transporte coletivo)', tipoCarga: 'passageiros', conducaoH: '8', assaltoVinculo: 'Não' });
  });
});

describe('leitura da entrevista na penosidade', () => {
  it('lê o horário de trabalho e o pernoite fora de casa; respostas "não" não viram fator', () => {
    expect(horasDoHorario('05h00 às 20h00')).toEqual([15]);
    expect(horasDoHorario('sai na segunda e volta quinta a noite; 07h00 as 20h00')).toEqual([13]);
    const r = { id: 'x', data: { empresa: 'E', inicio: '2010-01-01', fim: '2011-01-01', cargo: 'Motorista', jornadaSemanal: '05h00 as 20h00', noturnoPernoite: 'sim', riscoAcidente: 'Acidente: não. Assalto: não.', carregaDescarrega: 'Carregava e descarregava', cargaDescarga: 'carregava e descarregava', vias: 'Cambé/PR x Curitiba/PR' } };
    const m = matrizIAC(r, { periodos: [r], postos: [], medicoes: [], paradigmas: new Map(), c: {}, epis: [] });
    const jorn = m.criterios.find((c) => c.id === 'jornadas');
    expect(jorn.adverso).toBe(true);
    expect(m.criterios.flatMap((c) => c.linhas).join(' ')).not.toMatch(/Acidente: não/);
    expect(m.criterios.find((c) => c.id === 'cargas').linhas.filter((l) => /carregava/i.test(l))).toHaveLength(1);
  });
  it('gera o roteiro de entrevista com os vínculos', async () => {
    const r = await roteiroEntrevista(CASO);
    const t = await texto(r.blob);
    expect(t).toMatch(/Roteiro de entrevista do motorista/i);
    expect(t).toMatch(/Transportes Beta/i);
    expect(t).toMatch(/Onde abastecia/);
  });
});

describe('família provável do veículo e comparação por pontos', async () => {
  const { familiaProvavel, pontuar } = await import('../src/similaridade.js');
  it('reconhece a família pela marca, modelo, ano e grupo', () => {
    const f = (marca, modelo, ano = '', grupo = '') => familiaProvavel({ marca, modelo, ano, grupo }).familia;
    expect(f('Chevrolet', 'D-60')).toBe('F1');
    expect(f('Mercedes-Benz', '1313')).toBe('F1');
    expect(f('Volkswagen', '8.150')).toBe('F3');
    expect(f('Volkswagen', '10.160')).toBe('F3');
    expect(f('Agrale', '9200')).toBe('F3');
    expect(f('Agrale', '13000')).toBe('F4');
    expect(f('Ford', 'Cargo 1717')).toBe('F4');
    expect(f('Scania', 'R 360', '2005', 'Cavalo mecânico com cabine avançada (cara-chata)')).toBe('F6');
    expect(f('Scania', 'R 450', '2015', 'Cavalo mecânico')).toBe('F8');
    expect(f('Volvo', 'NH 360')).toBe('F7');
    expect(f('Marca X', 'Y', '', 'Cavalo mecânico com cabine convencional / semiavançada, sem ar-condicionado (projeto antigo)')).toBe('F5');
    expect(f('', '', '', 'Caminhão leve 3/4 / VUC')).toBe('F3');
    expect(familiaProvavel({ marca: 'Chevrolet', modelo: 'D-60' }).motivo).toMatch(/provável/);
    // ônibus: motor dianteiro (F2) x traseiro ou central (F9)
    expect(f('Mercedes-Benz', 'OF 1318', '', 'Ônibus (transporte coletivo)')).toBe('F2');
    expect(f('Volvo', 'B10M', '', 'Ônibus (transporte coletivo)')).toBe('F9');
    expect(f('Volvo', 'B58')).toBe('F9');
    expect(f('Scania', 'L94 UB')).toBe('F9');
    expect(f('Scania', 'K 113', '', 'Ônibus')).toBe('F9');
    expect(f('Marca X', 'Y', '', 'Ônibus com motor traseiro')).toBe('F9');
    expect(f('Scania', 'L 111')).toBe('F5');
    expect(f('Volvo', 'NL12 360')).toBe('F5');
  });
  it('a família pesa mais que a marca; família e tipo diferentes afastam o paradigma', () => {
    const veic = { familia: 'F1', marca: 'Chevrolet', modelo: 'D-60', tipo: 'Toco', grupo: 'Caminhão toco', cabine: 'sem ar', ano: '1993' };
    const mesmaFam = pontuar(veic, { data: { familia: 'F1', marca: 'Ford', modelo: 'F-12000', tipo: 'Toco', arCondicionado: 'Não', ano: '1990', situacao: 'OK' } });
    const mesmaMarca = pontuar(veic, { data: { familia: 'F6', marca: 'Chevrolet', modelo: 'X', tipo: 'Cavalo', situacao: 'OK' } });
    expect(mesmaFam.pontos).toBeGreaterThan(mesmaMarca.pontos);
    expect(mesmaFam.motivos).toContain('mesma família F1');
    expect(mesmaMarca.pontos).toBeLessThan(45);
  });
});

import { CATALOGO as CAT2 } from '../src/docx/reports.js';
describe('parecer de penosidade só para motorista', () => {
  it('parecer de dentista não sugere o de penosidade; de motorista, sim', () => {
    const ids = (c) => CAT2.filter((d) => d.rec(c)).map((d) => d.id);
    const base = { tipoAtuacao: 'Extrajudicial', papel: 'Parecer técnico extrajudicial (segurado / advogado)', objeto: ['Aposentadoria especial'] };
    expect(ids({ ...base, funcoes: 'Cirurgião-dentista' })).not.toContain('parPenosidade');
    expect(ids({ ...base, funcoes: 'Motorista de caminhão' })).toContain('parPenosidade');
    expect(ids({ ...base, objeto: ['Penosidade (motorista)'] })).toContain('parPenosidade');
  });
});
