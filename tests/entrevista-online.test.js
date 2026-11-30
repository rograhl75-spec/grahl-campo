import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { db, createRecord } from '../src/db.js';
import { aplicarIA, lerJsonIA } from '../src/aiimport.js';
import { promptAnotacoes } from '../src/notas.js';

// Dados sintéticos.
describe('entrevista online', () => {
  it('instrução de entrevista: vínculos com os campos do motorista, sem postos', async () => {
    await db.records.put({ id: 'eo', kind: 'caso', caseId: null, ts: {}, data: { papel: 'Parecer técnico extrajudicial (segurado / advogado)', autorNome: 'Fulano', tipoAtuacao: 'Extrajudicial' } });
    const p = await promptAnotacoes(await db.records.get('eo'), [{ nome: 'x', texto: 'y' }], { entrevista: true });
    expect(p).toMatch(/JÁ FIZ A ENTREVISTA/);
    expect(p).toMatch(/"postos": \[\] – não crie postos/);
    expect(p).toMatch(/conducaoH/);
    expect(p).toMatch(/quem faz as perguntas é o perito/);
  });
  it('vínculo com início até 60 dias diferente é reconhecido; o ausente é listado', async () => {
    await db.records.put({ id: 'ev', kind: 'caso', caseId: null, ts: {}, data: {} });
    await createRecord('periodo', 'ev', { empresa: 'Indústria Gama Ltda', inicio: '1998-01-05', fim: '2000-01-01' });
    const d = lerJsonIA(JSON.stringify({ periodos: [
      { empresa: 'Indústria Gama Ltda', inicio: '1998-01-01', fim: '2000-01-01', atividades: 'operava prensa', agentes: 'ruído', soPenosidadeDesde: '01/02/1999', veiculoDepois: 'X' },
      { empresa: 'Transportes Delta', inicio: '2001-01-01', fim: '2003-01-01', atividades: 'motorista' },
    ] }));
    expect(d.periodos[0].soPenosidadeDesde).toBe('1999-02-01');
    const r = await aplicarIA('ev', d, { substituir: false, criarPeriodos: false });
    expect(r.periodosAtualizados).toBe(1);
    expect(r.naoReconhecidos).toHaveLength(1);
    const ps = (await db.records.where('[caseId+kind]').equals(['ev', 'periodo']).toArray()).filter((x) => !x.deleted);
    expect(ps).toHaveLength(1);
    expect(ps[0].data.atividades).toBe('operava prensa');
  });
});
