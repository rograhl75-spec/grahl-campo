import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db, createRecord } from '../src/db.js';
import { guardarAnexoSemRepetir } from '../src/paradigmas.js';

describe('anexo sem repetir', () => {
  it('não duplica o mesmo arquivo e restaura o que veio de outro aparelho', async () => {
    const caso = await createRecord('caso', null, { autorNome: 'Teste' });
    const f = new File([new Uint8Array(1000)], 'autos.pdf', { type: 'application/pdf' });
    const a = await guardarAnexoSemRepetir(f, 'autos', caso.id);
    expect(a.situacao).toBe('novo');
    const b = await guardarAnexoSemRepetir(f, 'autos', caso.id);
    expect(b).toEqual({ id: a.id, situacao: 'mesmo' });
    await db.blobs.delete(a.id); // como se tivesse sido anexado em outro aparelho
    const c = await guardarAnexoSemRepetir(f, 'autos', caso.id);
    expect(c).toEqual({ id: a.id, situacao: 'restaurado' });
    expect(await db.blobs.get(a.id)).toBeTruthy();
    const regs = (await db.records.where('[caseId+kind]').equals([caso.id, 'anexo']).toArray()).filter((r) => !r.deleted);
    expect(regs.length).toBe(1);
  });
});
