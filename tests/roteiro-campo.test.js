import { describe, it, expect } from 'vitest';
import { roteiroDoCaso, tipoDoRoteiro, roteiroEmTexto } from '../src/roteiroCampo.js';

// Dados sintéticos.
const R = (id, data) => ({ id, data });
describe('roteiro de campo', () => {
  it('tipo do caso', () => {
    expect(tipoDoRoteiro({ tipoAtuacao: 'Extrajudicial' })).toBe('ltcat');
    expect(tipoDoRoteiro({ papel: 'Assistente técnico do autor' })).toBe('assistente');
    expect(tipoDoRoteiro({ papel: 'Perito do Juízo' })).toBe('pericia');
  });
  it('dentista extrajudicial: roteiro da profissão, vistoria e documentos do cliente', () => {
    const r = roteiroDoCaso({ c: { tipoAtuacao: 'Extrajudicial', funcoes: 'Cirurgião-dentista', vistoriaData: '2026-11-03', vistoriaInicio: '09:00' },
      periodos: [R('p1', { empresa: 'Consultório', inicio: '1985-01-01', fim: '1995-06-30', atividades: 'clínica' })] });
    expect(r.tipo).toBe('ltcat');
    expect(r.profissao).toBe('Cirurgião-dentista');
    const ids = r.itens.map((x) => x.id);
    expect(ids).toContain('vist-gps');
    expect(ids).toContain('doc-endereco');
    expect(ids.some((x) => x.startsWith('prof-dentista-'))).toBe(true);
    expect(r.itens.find((x) => x.id === 'vist-data').feito).toBe(true);
    expect(r.itens.find((x) => x.id === 'per-p1').texto).toMatch(/local/);
  });
  it('motorista: falta veículo e jornada; dispensa manual conta como feito', () => {
    const r = roteiroDoCaso({ c: { papel: 'Perito do Juízo', roteiroCampo: { 'vist-gps': true } },
      periodos: [R('m', { empresa: 'Transportes X', inicio: '2000-01-01', fim: '2005-01-01', cargo: 'Motorista de caminhão', atividades: 'transporte' })] });
    const v = r.itens.find((x) => x.id === 'per-m');
    expect(v.feito).toBe(false);
    expect(v.texto).toMatch(/veículo/);
    expect(v.texto).toMatch(/jornada/);
    const gps = r.itens.find((x) => x.id === 'vist-gps');
    expect(gps.feito).toBe(true);
    expect(gps.dispensado).toBe(true);
  });
  it('ruído sem calibração e medição sem posto', () => {
    const r = roteiroDoCaso({ c: { papel: 'Perito do Juízo' },
      postos: [R('ps', { nome: 'Prensa', descricao: 'opera', agentes: 'ruído', epi: 'protetor' })],
      medicoes: [R('m1', { agente: 'Ruído contínuo ou intermitente', lavg: '91', postoId: 'ps', lmax: '114' }), R('m2', { agente: 'Calor', tbn: '25' })] });
    expect(r.itens.find((x) => x.id === 'cal-m1').feito).toBe(false);
    expect(r.alertas.some((a) => a.id === 'semposto-m2')).toBe(true);
    expect(r.alertas.some((a) => a.id === 'tom-m1')).toBe(true);
    expect(r.itens.find((x) => x.id === 'posto-ps').texto).toMatch(/foto/);
    expect(roteiroEmTexto(r)).toMatch(/\[falta\]/);
  });
});

import { itensDaRevisao } from '../src/revisaoCampo.js';
describe('resposta da revisão em itens marcáveis', () => {
  it('títulos e itens', () => {
    const it = itensDaRevisao('1. Coletar agora\n- Foto do aparelho de raio X\n- **Alvará** do consultório antigo\n2. Perguntas\n- nada a apontar');
    expect(it.filter((x) => x.tipo === 'item').map((x) => x.t)).toEqual(['Foto do aparelho de raio X', 'Alvará do consultório antigo', 'nada a apontar']);
    expect(it.filter((x) => x.tipo === 'titulo')).toHaveLength(2);
  });
});

describe('caso misto: motorista e indústria fechada', () => {
  it('roteiro geral só no vínculo da indústria, com testemunhas e similaridade', () => {
    const r = roteiroDoCaso({ c: { papel: 'Perito do Juízo' }, periodos: [
      R('mot', { empresa: 'Transportes Y', inicio: '2000-01-01', fim: '2010-01-01', cargo: 'Motorista de caminhão' }),
      R('ind', { empresa: 'Indústria Z', inicio: '1993-09-01', fim: '1995-12-02', notas: 'Empresa fechada; prova por testemunhas' }),
    ] });
    const ids = r.itens.map((x) => x.id);
    expect(ids).toContain('ger-ind-ag');
    expect(ids).toContain('ger-ind-test');
    expect(ids).toContain('ger-ind-sim');
    expect(ids.some((x) => x.startsWith('ger-mot-'))).toBe(false);
  });
});
