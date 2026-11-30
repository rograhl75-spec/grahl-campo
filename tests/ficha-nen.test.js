import { describe, it, expect } from 'vitest';
import { nenFicha } from '../src/docx/base.js';

describe('NEN da ficha do paradigma', () => {
  it('sempre com q = 5, pelo Lavg e pela jornada do laudo', () => {
    expect(nenFicha({ lavg: '81,57', leq: '87,96', nenLaudo: '89,7', jornadaLaudo: '12' })).toBe('84,5');
    expect(nenFicha({ lavg: '85,19', nenLaudo: '89,7', jornadaLaudo: '15' })).toBe('89,7');
    expect(nenFicha({ nenLaudo: '88,0' })).toBe('88,0');
    expect(nenFicha({})).toBe('');
  });
});
