import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db, createRecord } from '../src/db.js';
import { aplicarIA, lerJsonIA } from '../src/aiimport.js';

// Dados sintéticos.
describe('correção das datas de vínculos já cadastrados', () => {
  it('corrige início e fim pelo "corrigir", sem criar vínculo novo', async () => {
    await db.records.put({ id: 'cp', kind: 'caso', caseId: null, ts: {}, data: {} });
    const a = await createRecord('periodo', 'cp', { empresa: 'Consultório A', inicio: '1985-01-01', fim: '2002-01-08', local: 'Rua Um, 1' });
    const b = await createRecord('periodo', 'cp', { empresa: 'Consultório B', inicio: '2002-01-09', fim: '2019-07-16', local: 'Rua Dois, 2' });
    const dados = lerJsonIA(JSON.stringify({ periodos: [
      { corrigir: { inicio: '01/01/1985', fim: '08/01/2002' }, inicio: '01/01/1985', fim: '30/06/1995' },
      { corrigir: { inicio: '09/01/2002', fim: '16/07/2019' }, inicio: '01/07/1995', fim: '16/07/2019', notas: 'mudança em meados de 1995' },
      { corrigir: { inicio: '01/01/1970', fim: '31/12/1971' }, inicio: '01/01/1970', fim: '31/12/1972' },
    ] }));
    const r = await aplicarIA('cp', dados);
    expect(r.periodos).toBe(0);
    expect(r.periodosCorrigidos).toBe(2);
    expect(r.naoAchados).toEqual(['1970-01-01 a 1971-12-31']);
    const ativos = (await db.records.where('[caseId+kind]').equals(['cp', 'periodo']).toArray()).filter((x) => !x.deleted);
    expect(ativos).toHaveLength(2);
    expect((await db.records.get(a.id)).data).toMatchObject({ inicio: '1985-01-01', fim: '1995-06-30', local: 'Rua Um, 1' });
    expect((await db.records.get(b.id)).data).toMatchObject({ inicio: '1995-07-01', fim: '2019-07-16', notas: 'mudança em meados de 1995' });
  });
});
