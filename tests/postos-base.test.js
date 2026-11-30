import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db } from '../src/db.js';
import { lerJsonPostos, incluirPostosDoLaudo, vincularSimilar, textoSimilares } from '../src/postosBase.js';

// Dados sintéticos.
describe('postos da base a partir de laudo antigo e empresa similar no caso', () => {
  it('lê, inclui sem duplicar e leva ao texto do caso', async () => {
    const pr = lerJsonPostos('```json\n{"empresa": "Recicladora X", "postos": [{"funcao": "Operador de prensa", "ruido": "Lavg 92 dB(A)", "dataMedicao": "10/05/2024"}, {"funcao": ""}]}\n```');
    expect(pr.postos).toHaveLength(1);
    expect(pr.postos[0].local).toBe('Recicladora X');
    expect(await incluirPostosDoLaudo(pr, { anexoId: 'a1' })).toEqual({ novos: 1, repetidos: 0 });
    expect(await incluirPostosDoLaudo(pr)).toEqual({ novos: 0, repetidos: 1 });
    const posto = (await db.records.where('kind').equals('postoMedido').toArray())[0];
    expect(posto.data.situacao).toBe('Revisar');
    await db.records.put({ id: 'cs', kind: 'caso', caseId: null, ts: {}, data: {} });
    await vincularSimilar(await db.records.get('cs'), posto.id, 'p1');
    const caso = await db.records.get('cs');
    const t = await textoSimilares(caso.data, [{ id: 'p1', data: { empresa: 'Indústria Z', inicio: '1993-09-01', fim: '1995-12-02' } }]);
    expect(t).toMatch(/Empresa similar/);
    expect(t).toMatch(/Operador de prensa/);
    expect(t).toMatch(/Indústria Z/);
  });
});
