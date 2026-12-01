import { describe, it, expect } from 'vitest';
import { venceEm, ehDiaUtil, feriadosNacionais, prazosAbertos, diasUteisAte } from '../src/prazos.js';

describe('prazos em dias úteis', () => {
  it('feriados móveis de 2026 (Páscoa em 05/04)', () => {
    const f = feriadosNacionais(2026);
    expect(f.has('2026-02-16') && f.has('2026-02-17')).toBe(true); // Carnaval
    expect(f.has('2026-04-03')).toBe(true); // Sexta-feira Santa
    expect(f.has('2026-06-04')).toBe(true); // Corpus Christi
    expect(f.has('2026-11-20')).toBe(true); // Consciência Negra
  });
  it('leitura em 22/11/2026 (domingo) + 5 dias úteis vence em 27/11/2026', () => {
    expect(venceEm({ inicio: '2026-11-22', dias: 5 })).toBe('2026-11-27');
  });
  it('pula feriado e fim de semana; dias corridos passam para o próximo útil', () => {
    expect(venceEm({ inicio: '2026-11-19', dias: 1 })).toBe('2026-11-23'); // 20/11 feriado, 21-22 fim de semana
    expect(venceEm({ inicio: '2026-11-06', dias: 15, uteis: false })).toBe('2026-11-23'); // 21/11 sábado → 23/11
    expect(ehDiaUtil('2026-11-20')).toBe(false);
  });
  it('recesso forense suspende a contagem (20/12 a 20/01)', () => {
    expect(venceEm({ inicio: '2026-12-17', dias: 3 })).toBe('2027-01-22'); // 18/12 conta; recesso até 20/01; 21/01 e 22/01
  });
  it('lista do caso: só os abertos com vencimento', () => {
    const c = { prazos: [{ id: 'a', oque: 'Manifestação', inicio: '2026-11-22', dias: 5 }, { id: 'b', oque: 'Laudo', inicio: '2026-12-09', dias: 90, uteis: false, feito: true }] };
    expect(prazosAbertos(c).map((p) => [p.id, p.vence])).toEqual([['a', '2026-11-27']]);
    expect(diasUteisAte('2026-11-27', '2026-11-25')).toBe(2);
  });
});

describe('prazos na extração dos autos', () => {
  it('lerJsonIA lê os prazos em aberto', async () => {
    const { lerJsonIA } = await import('../src/aiimport.js');
    const r = lerJsonIA(JSON.stringify({ prazos: [{ oque: 'Manifestar-se sobre os quesitos', ref: 'mov. 54', inicio: '22/11/2026', dias: '5', uteis: 'Sim' }, { oque: '', inicio: '' }] }));
    expect(r.prazos).toEqual([{ oque: 'Manifestar-se sobre os quesitos', ref: 'mov. 54', inicio: '2026-11-22', dias: '5', uteis: true }]);
  });
});
