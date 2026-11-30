import { describe, it, expect } from 'vitest';
import { estimarCustoEntrada } from '../src/claudeApi.js';

describe('estimativa de custo antes do envio', () => {
  it('autos fora do cache custam a gravação; texto curto é barato', () => {
    const caro = estimarCustoEntrada({ modelo: 'claude-opus-5-5', cache: '1h', tokens: 290000, tokensFixos: 285000, chaves: ['autos:x:1'], instrucao: 'x'.repeat(3200) });
    expect(caro.emCache).toBe(false);
    expect(caro.custo).toBeGreaterThan(2);
    const barato = estimarCustoEntrada({ modelo: 'claude-opus-5-5', cache: '1h', tokens: 2000, tokensFixos: 0, chaves: [], instrucao: 'pedido' });
    expect(barato.custo).toBeLessThan(0.05);
  });
});
