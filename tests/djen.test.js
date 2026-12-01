import { describe, it, expect } from 'vitest';
import { publicacaoDe, prazoNoTexto } from '../src/djen.js';

describe('DJEN', () => {
  it('publicação no 1º dia útil seguinte à disponibilização', () => {
    expect(publicacaoDe('2026-11-19')).toBe('2026-11-23'); // 20/11 feriado, fim de semana
    expect(publicacaoDe('2026-11-24')).toBe('2026-11-25');
  });
  it('acha o prazo e se a intimação é do perito', () => {
    const p = prazoNoTexto('Intime-se o perito para que se manifeste sobre os quesitos complementares, no prazo de 5 (cinco) dias úteis. Cumpra-se.', 'Rogério Grahl');
    expect(p).toMatchObject({ dias: 5, uteis: true, aoPerito: true });
    expect(p.oque).toMatch(/manifeste/);
    expect(prazoNoTexto('Vista às partes pelo prazo de quinze dias.').dias).toBe(15);
  });
});
