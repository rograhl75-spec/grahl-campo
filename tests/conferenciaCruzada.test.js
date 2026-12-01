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
