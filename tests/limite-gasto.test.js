import { describe, it, expect } from 'vitest';
import { avisoLimiteDeGasto } from '../src/claudeApi.js';

describe('aviso de limite de gasto da API', () => {
  it('traduz a mensagem e mostra quando o acesso volta', () => {
    const m = '400 {"type":"error","error":{"type":"invalid_request_error","message":"You have reached your specified API usage limits. You will regain access on 2026-12-01 at 00:00 UTC."}}';
    const a = avisoLimiteDeGasto(m);
    expect(a).toMatch(/Limite de gasto mensal/);
    expect(a).toMatch(/O acesso volta sozinho em \d{2}\/\d{2}\/2026/);
    expect(a).toMatch(/Settings → Limits/);
    expect(avisoLimiteDeGasto('prompt is too long')).toBe('');
  });
});
