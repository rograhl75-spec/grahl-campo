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

import { marcasNoTexto, montarPromptPergunta } from '../src/gravacaoPergunta.js';
describe('pergunta sobre as gravações', () => {
  it('lê as marcas de tempo', () => {
    const m = marcasNoTexto('disse "usava protetor" [G1 12:40] e depois [G2 1:02:15].');
    expect(m.map((x) => [x.g, x.seg])).toEqual([[1, 760], [2, 3735]]);
  });
  it('numera as gravações no prompt', () => {
    expect(montarPromptPergunta([{ nome: 'a', texto: '[00:01] oi' }, { nome: 'b', texto: 'x' }], 'EPI?')).toMatch(/### G2 – b/);
  });
});

import { nomeNoTexto, mesmoNome, semRepetidas, paraOPerito, prazoNoTexto as pz } from '../src/djen.js';
describe('DJEN: o que é do perito', () => {
  const P = 'Rogério Grahl';
  it('não confunde com nome mais longo', () => {
    expect(nomeNoTexto('EXEQUENTE: ANDERSON ROGERIO GRAHL EXECUTADO: ZILMA', P)).toBe(false);
    expect(nomeNoTexto('ajuizada por ANDERSON ROGERIO GRAHL em desfavor', P)).toBe(false);
    expect(nomeNoTexto('Intime-se o perito Rogério Grahl para, em 5 dias', P)).toBe(true);
    expect(nomeNoTexto('PERITO: ROGERIO GRAHL', P)).toBe(true);
    expect(mesmoNome('ANDERSON ROGERIO GRAHL', P)).toBe(false);
    expect(mesmoNome('ROGERIO GRAHL', P)).toBe(true);
    expect(pz('EXEQUENTE: ANDERSON ROGERIO GRAHL ... no prazo de 15 dias úteis', P).aoPerito).toBe(false);
  });
  it('une as repetidas e separa as que não são para o perito', () => {
    const a = { digitos: '1', disponibilizacao: '2026-11-25', tipo: 'Intimação', texto: 'Texto X', destinatarios: ['A'] };
    const l = semRepetidas([a, { ...a, destinatarios: ['B'] }]);
    expect(l).toHaveLength(1);
    expect(l[0].destinatarios).toEqual(['A', 'B']);
    expect(paraOPerito({ texto: 'Pauta', tipo: 'Pauta de julgamento', destinatarios: [] }, P).minha).toBe(false);
    expect(paraOPerito({ texto: 'x', tipo: 'Intimação', destinatarios: ['ROGERIO GRAHL'] }, P).minha).toBe(true);
    expect(paraOPerito({ texto: 'intime-se o perito', tipo: 'Intimação', destinatarios: [] }, P, { processoCadastrado: true }).minha).toBe(true);
  });
});
