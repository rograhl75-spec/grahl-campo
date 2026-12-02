import { describe, it, expect } from 'vitest';
import { conferenciaLocal, linhaDoTempo, lerConferencia, divergenciasParaPreliminares, afastamentosDe } from '../src/conferenciaCruzada.js';

describe('conferência cruzada', () => {
  const P = [
    { data: { empresa: 'B', inicio: '2000-01-01', fim: '2005-06-30', fonte: 'CTPS ev. 1' } },
    { data: { empresa: 'A', inicio: '1990-03-01', fim: '2000-03-31', fonte: 'PPP', afastamentos: '01/01/2001 a 10/01/2001 – B31' } },
    { data: { empresa: 'C', inicio: '2010-01-01', fim: '' } },
  ];
  it('ordena, numera e aponta sobreposição, fonte e afastamento fora', () => {
    const r = conferenciaLocal(P, new Date('2026-12-01'));
    expect(r.vinculos.map((v) => v.v + v.empresa)).toEqual(['V1A', 'V2B', 'V3C']);
    const t = r.avisos.map((a) => a.texto).join('\n');
    expect(t).toMatch(/V1 e V2 se sobrepõem por 91 dias/);
    expect(t).toMatch(/V1 \(A\): as datas não vêm da CTPS/);
    expect(t).toMatch(/V3 \(C\): sem a fonte/);
    expect(t).toMatch(/V1 \(A\): afastamento/);
  });
  it('linha do tempo com marcos dentro do intervalo', () => {
    const l = linhaDoTempo(conferenciaLocal(P, new Date('2026-12-01')).vinculos);
    expect(l.anoIni).toBe(1990);
    expect(l.marcos.map((m) => m.rotulo)).toContain('EC 103');
    expect(l.barras[0].esq).toBeGreaterThanOrEqual(0);
  });
  it('lê o JSON e leva as divergências sem repetir', () => {
    const c = lerConferencia('```json\n{"divergencias":[{"vinculo":"V1","descricao":"PPP sem responsável técnico de 1990 a 1995","onde":"ev. 1, PPP3, p. 2","sugestao":"pedir LTCAT"}]}\n```');
    const a = divergenciasParaPreliminares(c.divergencias, '');
    expect(a.n).toBe(1);
    expect(divergenciasParaPreliminares(c.divergencias, a.texto).n).toBe(0);
    expect(afastamentosDe('x\n13/11/2025 a 11/01/2026 – B31')).toEqual([{ ini: '2025-11-13', fim: '2026-01-11' }]);
  });
});

import { mergeRecords } from '../src/merge.js';
describe('prazos em dois aparelhos', () => {
  it('une os prazos e fica com a versão mais nova de cada um', () => {
    const pc = { id: 'c', kind: 'caso', data: { prazos: [{ id: 'p1', oque: 'A', alt: 1 }, { id: 'p2', oque: 'DJEN', alt: 5 }] }, ts: { prazos: 100 } };
    const tab = { id: 'c', kind: 'caso', data: { prazos: [{ id: 'p1', oque: 'A', feito: true, alt: 7 }] }, ts: { prazos: 200 } };
    const m = mergeRecords(pc, tab).data.prazos;
    expect(m.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(m[0].feito).toBe(true);
    const del = { id: 'c', kind: 'caso', data: { prazos: [{ id: 'p1', excluido: true, alt: 9 }, { id: 'p2', oque: 'DJEN', alt: 5 }] }, ts: { prazos: 300 } };
    expect(mergeRecords(del, tab).data.prazos.find((p) => p.id === 'p1').excluido).toBe(true);
  });
});

import { PROFISSOES, profissaoDoCaso } from '../src/data/profissoes.js';
describe('profissão do caso pelo tipo de veículo', () => {
  it('motorista de ônibus não cai na profissão de caminhão', () => {
    const cam = { id: 'u-cam', nome: 'Motorista de caminhão e carreteiro', palavrasChave: 'motorista, caminhão, carreta', re: /motorista|caminh|carret/i, usuario: true };
    PROFISSOES.unshift(cam);
    try {
      expect(profissaoDoCaso({ funcoes: 'Motorista de ônibus e cobrador' }, [{ data: { cargo: 'Cobrador' } }, { data: { cargo: 'Motorista' } }])).not.toBe(cam);
      expect(profissaoDoCaso({ funcoes: 'Motorista de caminhão' }, [{ data: { cargo: 'Motorista' } }])).toBe(cam);
      expect(profissaoDoCaso({}, [{ data: { cargo: 'Motorista', atividades: 'transporte de cargas' } }])).toBe(cam);
    } finally { PROFISSOES.splice(PROFISSOES.indexOf(cam), 1); }
  });
});
describe('profissão: cargo genérico, ônibus nas funções', () => {
  it('olha o caso inteiro, não só o cargo', () => {
    const cam = { id: 'u-cam2', nome: 'Motorista de caminhão', palavrasChave: 'motorista, caminhão', re: /motorista|caminh/i, usuario: true };
    PROFISSOES.unshift(cam);
    try { expect(profissaoDoCaso({ funcoes: 'Motorista de ônibus urbano' }, [{ data: { cargo: 'Motorista' } }])).not.toBe(cam); }
    finally { PROFISSOES.splice(PROFISSOES.indexOf(cam), 1); }
  });
});

import { roteiroDoCaso } from '../src/roteiroCampo.js';
describe('roteiro de motorista de ônibus e cobrador', () => {
  it('não cobra carga e descarga nem usa roteiro de caminhão', () => {
    const cam = { id: 'u-cam3', nome: 'Motorista de caminhão e carreteiro', palavrasChave: 'motorista, caminhão', re: /motorista|caminh/i, usuario: true, roteiro: ['Quantas entregas fazia por dia?'], documentos: [] };
    PROFISSOES.unshift(cam);
    try {
      const r = roteiroDoCaso({ c: { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', materia: 'Previdenciária', funcoes: 'Motorista e cobrador de ônibus' },
        periodos: [{ id: 'p1', data: { empresa: 'Transportes Coletivos X', inicio: '1997-03-05', fim: '2015-05-06', cargo: 'Cobrador e motorista de ônibus', atividades: 'conduzia ônibus urbano', veiculoTipo: 'Ônibus' } }] });
      const txt = JSON.stringify(r);
      expect(txt).not.toContain('carga e descarga');
      expect(txt).not.toContain('Quantas entregas');
      expect(txt.toLowerCase()).toContain('cobrança e troco');
      expect(txt).toContain('Lotação habitual');
      expect(txt).toContain('Veículos da época');
    } finally { PROFISSOES.splice(PROFISSOES.indexOf(cam), 1); }
  });
});

import { palavrasGenericas } from '../src/basesUsuario.js';
describe('profissão: melhor correspondência e palavras genéricas', () => {
  it('vence a profissão com mais palavras-chave no texto', () => {
    const a = { id: 'u-a', nome: 'Motorista de caminhão', re: /motorista|caminh|carret/i, usuario: true };
    const b = { id: 'u-b', nome: 'Motorista de ônibus e cobrador', re: /motorista|onibus|ônibus|cobrador|coletiv/i, usuario: true };
    PROFISSOES.unshift(a, b);
    try {
      expect(profissaoDoCaso({ funcoes: 'motorista de ônibus urbano, transporte coletivo' }, [{ data: { cargo: 'Motorista' } }])).toBe(b);
      expect(profissaoDoCaso({ funcoes: 'motorista de carreta' }, [{ data: { cargo: 'Motorista' } }])).toBe(a);
    } finally { PROFISSOES.splice(PROFISSOES.indexOf(a), 1); PROFISSOES.splice(PROFISSOES.indexOf(b), 1); }
  });
  it('aponta palavra-chave genérica', () => {
    expect(palavrasGenericas('motorista, caminhão, Técnico')).toEqual(['motorista', 'Técnico']);
    expect(palavrasGenericas(['motorista de ônibus', 'cobrador'])).toEqual([]);
  });
});

describe('roteiro: equipamentos conferidos sozinhos', () => {
  const base = { c: { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', vistoriaData: '2026-11-20' }, postos: [{ id: 'ps', data: { nome: 'Ônibus', agentes: 'ruído' } }] };
  const item = (r) => r.grupos ? r.grupos.flatMap((g) => g.itens).find((i) => i.id === 'med-equip') : JSON.stringify(r).match(/"id":"med-equip"[^}]*"feito":(true|false)/)?.[1];
  it('marca quando cada medição tem equipamento com série e calibração em 24 meses', () => {
    const eq = [{ id: 'e1', data: { serie: '123', dataCalibracao: '2025-10-01' } }];
    const ok = roteiroDoCaso({ ...base, medicoes: [{ id: 'm1', data: { postoId: 'ps', agente: 'Ruído', equipamentoId: 'e1', dataMedicao: '2026-11-20' } }], equipamentos: eq });
    const vencido = roteiroDoCaso({ ...base, medicoes: [{ id: 'm1', data: { postoId: 'ps', agente: 'Ruído', equipamentoId: 'e1', dataMedicao: '2028-11-20' } }], equipamentos: eq });
    const f = (r) => r.itens.find((i) => i.id === 'med-equip');
    expect(f(ok).feito).toBe(true);
    expect(f(vencido).feito).toBe(false);
    expect(f(vencido).dica).toMatch(/fora de 24 meses/);
  });
});

describe('Falta coletar: diligência × vistoria', () => {
  it('usa o termo do tipo de caso', () => {
    const j = roteiroDoCaso({ c: { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo' } });
    const e = roteiroDoCaso({ c: { tipoAtuacao: 'Extrajudicial', papel: 'Laudo extrajudicial (contratante)', objeto: ['LTCAT'] } });
    expect(j.itens.find((i) => i.id === 'vist-presentes').texto).toBe('Presentes na diligência (nome e função)');
    expect(j.itens.find((i) => i.id === 'vist-data').grupo).toBe('Diligência');
    expect(e.itens.find((i) => i.id === 'vist-presentes').texto).toBe('Presentes na vistoria (nome e função)');
  });
});

import { doseJaProjetada, doseJornada } from '../src/calc.js';
import { calculados } from '../src/medicoes.js';
describe('dose do relatório já projetada para a jornada', () => {
  it('reconhece pela coerência com o Lavg', () => {
    expect(doseJaProjetada('214,99', '00:14:15', '6h', '92,6')).toBe(true);
    expect(doseJaProjetada('8,51', '00:14:15', '6h', '92,6')).toBe(false);
    expect(doseJornada('214,99', '00:14:15', '6h', '92,6')).toBeCloseTo(214.99, 2);
    const c = calculados({ agente: 'Ruído', dose: '214,99', tempoAmostragem: '00:14:15', jornada: '6h', lavg: '92,6', q: '5' });
    const l = c.find(([r]) => /calculado pela dose/.test(r));
    expect(l[1]).toBe('92,6 dB(A)');
  });
});

import { lacunasDoLaudo, promptProfissao } from '../src/basesUsuario.js';
describe('aprendizado do laudo para a ficha da profissão', () => {
  it('lacunas do laudo viram lista para o roteiro', () => {
    const md = '# 3 Atividades\n\nTurno, dobras e horas extras não foram informados na diligência. O autor dirigia ônibus.\n\n- Micro-ônibus do V2: marca e modelo não detalhados.\n\n9. Há fiscalização?\n\nNão informado na diligência.\n\nNão informado na diligência.\n\nValor: [[conferir]]';
    const l = lacunasDoLaudo(md);
    expect(l.some((t) => /Turno, dobras/.test(t))).toBe(true);
    expect(l.some((t) => /Micro-ônibus/.test(t))).toBe(true);
    expect(l.filter((t) => /^Não informado na diligência/.test(t)).length).toBe(1);
    expect(l.some((t) => /dirigia ônibus/.test(t))).toBe(false);
    expect(promptProfissao('caso', md)).toContain('LACUNAS DO LAUDO (cada uma');
    expect(promptProfissao('caso', '')).not.toContain('LACUNAS DO LAUDO (cada uma');
  });
});

import { descricaoProfissaoDoCaso, promptProfissaoPesquisa } from '../src/basesUsuario.js';
describe('ficha da profissão pesquisada para caso novo', () => {
  it('descrição sem nomes de empresa e instrução com pesquisa e fontes', () => {
    const d = descricaoProfissaoDoCaso({ autorNome: 'Fulano de Tal', funcoes: 'Padeiro', tipoAtuacao: 'Judicial', materia: 'Previdenciária' },
      [{ data: { empresa: 'Panificadora Exemplo Ltda', cargo: 'Padeiro', atividades: 'forno e masseira' } }]);
    expect(d).toContain('Padeiro');
    expect(d).toContain('forno e masseira');
    expect(d).not.toContain('Panificadora Exemplo');
    expect(d).not.toContain('Fulano');
    const p = promptProfissaoPesquisa(d);
    expect(p).toContain('nunca nomes de pessoas');
    expect(p).toContain('"fontes"');
  });
});
