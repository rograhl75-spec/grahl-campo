import { describe, it, expect } from 'vitest';
import { roteiroDaEntrevista, perguntasDaRevisao } from '../src/roteiroEntrevista.js';
import { itensDaRevisao } from '../src/revisaoCampo.js';

describe('roteiro de perguntas da entrevista', () => {
  it('monta as perguntas por vínculo conforme a atividade e a época', () => {
    const pers = [
      { id: 'a', data: { empresa: 'Farmácia X', inicio: '2002-03-01', fim: '2019-11-25', cargo: 'Farmacêutico' } },
      { id: 'b', data: { empresa: 'Transportes Y', inicio: '1990-01-01', fim: '1994-12-31', cargo: 'Motorista de caminhão' } },
    ];
    const g = roteiroDaEntrevista({}, pers);
    // ordem cronológica: V1 = transportadora (1990), V2 = farmácia (2002)
    expect(g[1].grupo).toMatch(/^V2 – Farmácia X/);
    expect(g[1].tipos).toContain('Saúde');
    expect(g[1].itens.some((x) => /agulhas/.test(x.texto))).toBe(true);
    expect(g[1].itens.some((x) => x.id === 'ent-a-epi')).toBe(true);
    expect(g[0].tipos).toContain('Motorista');
    expect(g[0].itens.some((x) => x.id === 'ent-b-categoria')).toBe(true);
    expect(g[0].itens.some((x) => x.id === 'ent-b-epi')).toBe(false); // terminou antes de 03/12/1998
  });
  it('traz as perguntas abertas da última revisão', () => {
    const texto = '1. Obter ainda\n- documento X\n2. Perguntas a fazer\n- Ao segurado: livro?\n- Ao segurado: plantões?\n3. Medições\n- nada a apontar';
    const r = perguntasDaRevisao({ texto, feitos: { 3: true } }, itensDaRevisao);
    expect(r.map((x) => x.texto)).toEqual(['Ao segurado: plantões?']);
  });
});
