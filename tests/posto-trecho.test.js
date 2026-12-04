import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db } from '../src/db.js';
import { lerJsonIA, aplicarIA } from '../src/aiimport.js';
import { carregar } from '../src/docx/base.js';
import { avaliarPeriodos } from '../src/docx/conclusao.js';

// Dados sintéticos: vínculo desde 1989, mas a atividade medida só começou em 1997.
const base = { objeto: ['LTCAT', 'PPP'], tipoAtuacao: 'Extrajudicial', papel: 'Laudo extrajudicial (contratante)', contratadoPor: 'Trabalhador / segurado', modalidade: 'Presencial (vistoria no local de trabalho)', vistoriaData: '2026-10-21' };

describe('posto que representa só um trecho do vínculo ("desde")', () => {
  it('a medição de ruído não vale antes da data em que a atividade medida começou', async () => {
    await db.records.put({ id: 'pt1', kind: 'caso', caseId: null, ts: {}, data: { ...base } });
    const dados = lerJsonIA(JSON.stringify({
      periodos: [{ empresa: 'Oficina Exemplo Ltda', inicio: '01/05/1989', fim: 'atual', cargo: 'Técnico', categoriaSegurado: 'Contribuinte individual' }],
      postos: [{ nome: 'Bancada de testes', vinculos: 'V1', desde: '17/07/1997', medicoes: [{ agente: 'Ruído', dataMedicao: '21/10/2026', horaInicio: '09:00', q: '5', lavg: '88,4', nen: '88,4', jornada: '8 h' }] }],
    }));
    expect(dados.postos[0].desde).toBe('1997-07-17');
    await aplicarIA('pt1', dados);
    const segs = avaliarPeriodos(await carregar('pt1'))[0].segs;
    const ruido = (s) => s.itens.find((i) => i.ruido)?.t || '';
    expect(segs.filter((s) => s.fim < '1997-07-17').every((s) => !ruido(s))).toBe(true);
    expect(segs.some((s) => s.ini === '1997-07-17')).toBe(true);
    expect(ruido(segs.find((s) => s.ini === '1997-07-17'))).toMatch(/Lavg 88,4 .* não supera/);
    expect(ruido(segs.find((s) => s.ini === '2003-11-19'))).toMatch(/NEN 88,4 .* supera/);
  });
});
