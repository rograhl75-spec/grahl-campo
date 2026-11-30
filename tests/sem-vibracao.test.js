import { describe, it, expect } from 'vitest';
import { avaliarPeriodos } from '../src/docx/conclusao.js';

// Dados sintéticos.
describe('vínculo sem paradigma de vibração (critério do signatário)', () => {
  it('a conclusão registra a VCI como não avaliada e não pede paradigma', () => {
    const per = { id: 'p', data: { empresa: 'X', inicio: '2010-01-01', fim: '2015-12-31', cargo: 'Motorista carreteiro', conducaoH: '10', semVibracao: 'Sim' } };
    const dados = { c: {}, periodos: [per], postos: [], medicoes: [], agentes: [], paradigmas: new Map() };
    const [res] = avaliarPeriodos(dados);
    const textos = JSON.stringify(res);
    expect(textos).toMatch(/VCI: não avaliada/);
    expect(textos).not.toMatch(/normalizar a vibração/);
  });
});
