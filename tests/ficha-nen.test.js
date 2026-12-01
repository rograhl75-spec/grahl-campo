import { describe, it, expect } from 'vitest';
import { nenFicha } from '../src/docx/base.js';

describe('NEN da ficha do paradigma', () => {
  it('sempre com q = 5, pelo Lavg e pela jornada do laudo', () => {
    expect(nenFicha({ lavg: '81,57', leq: '87,96', nenLaudo: '89,7', jornadaLaudo: '12' })).toBe('84,5');
    expect(nenFicha({ lavg: '85,19', nenLaudo: '89,7', jornadaLaudo: '15' })).toBe('89,7');
    expect(nenFicha({ nenLaudo: '88,0' })).toBe(''); // sem Lavg e jornada não há cálculo com q = 5
    expect(nenFicha({})).toBe('');
  });
});

describe('conferência dos paradigmas', () => {
  it('aponta NEN de q = 3, jornada ilegível e certificado posterior à medição', async () => {
    const { validarParadigma, certificadoVencido } = await import('../src/paradigmas.js');
    const a = validarParadigma({ lavg: '81,57', jornadaLaudo: '12', nenLaudo: '89,7', ano: '2010', familia: 'F3', dataMedicao: '09/07/2024', ruidoCert: 'X', ruidoCertData: '10/08/2024' });
    expect(a.join(' | ')).toMatch(/q = 5 dá 84,5/);
    expect(a.join(' | ')).toMatch(/posterior à medição/);
    expect(validarParadigma({ lavg: '85', jornadaLaudo: 'jornada integral', ano: '2002', familia: 'F7', dataMedicao: '16/07/2019' }).join(' ')).toMatch(/jornada do laudo ilegível/);
    expect(certificadoVencido('', '16/07/2019')).toBe(true);
    expect(certificadoVencido('05/06/2018', '16/07/2019')).toBe(false);
  });
});
