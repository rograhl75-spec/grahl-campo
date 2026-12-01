import { describe, it, expect } from 'vitest';
import { promptAplicarCorrecoes } from '../src/redacao.js';
import { contextoRevisao } from '../src/aiimport.js';
import { precoDo, custoEstimado } from '../src/claudeApi.js';

describe('cache entre auditoria e correções', () => {
  it('os blocos de contexto são idênticos', () => {
    const r = promptAplicarCorrecoes('# Laudo\nTexto', '- trocar X', 'dados');
    expect(typeof r).toBe('string');
    const s = promptAplicarCorrecoes('# Laudo\nTexto', '- trocar X', 'dados', { separar: true });
    expect(s.contexto).toEqual(contextoRevisao('dados', '# Laudo\nTexto'));
    expect(s.instrucao).toContain('trocar X');
    expect(s.instrucao).not.toContain('# Laudo\nTexto');
  });
  it('preços: leitura do cache por modelo e Haiku acima de 100 mil tokens', () => {
    expect(precoDo('claude-opus-5-5').lido).toBe(0.05);
    expect(precoDo('claude-haiku-5-5', 150000).entrada).toBe(0.5);
    expect(precoDo('claude-haiku-5-5', 50000).entrada).toBe(0.1);
    // 1 milhão de tokens lidos do cache no Opus 5.5 = US$ 0,20
    expect(custoEstimado('claude-opus-5-5', { lido: 1e6 })).toBeCloseTo(0.2, 5);
  });
});
