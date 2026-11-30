import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { createRecord, db } from '../src/db.js';
import { dadosTrabalho, candidatos, elegivelRecebimentos, salvarConfigRecebimentos, sincronizarRecebimentos, previaRecebimentos } from '../src/recebimentos.js';

// Dados sintéticos; o app de recebimentos é simulado (fetch).
function simulador(trabalhos) {
  const chamadas = [];
  globalThis.fetch = async (url, op) => {
    const req = JSON.parse(op.body); chamadas.push(req);
    if (req.acao === 'listar') return { json: async () => ({ ok: true, trabalhos }) };
    const d = req.dados;
    if (!d.id) { const id = `TRB-${String(trabalhos.length + 1).padStart(4, '0')}`; trabalhos.push({ id, cliente: d.cliente, servico: d.servico, etapa: d.etapa }); return { json: async () => ({ ok: true, id, criado: true }) }; }
    return { json: async () => ({ ok: true, id: d.id }) };
  };
  return chamadas;
}
describe('integração com o app de recebimentos', () => {
  it('só extrajudicial; serviço, etapa e datas do caso; candidatos pelo nome', async () => {
    const ex = await createRecord('caso', null, { tipoAtuacao: 'Extrajudicial', autorNome: 'Segurado Teste Silva', objeto: ['LTCAT', 'PPP'], fase: 'Diligência agendada', dataDiligencia: '2026-12-05', prazoLaudo: '2026-12-20' });
    const jud = await createRecord('caso', null, { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', autorNome: 'Autor' });
    expect(elegivelRecebimentos(ex)).toBe(true);
    expect(elegivelRecebimentos(jud)).toBe(false);
    expect(dadosTrabalho(ex)).toMatchObject({ cliente: 'Segurado Teste Silva', servico: 'LTCAT + PPP', etapa: 'Perícia / vistoria agendada', pericia: '2026-12-05', prazo: '2026-12-20' });
    expect(candidatos(ex, [{ id: 'TRB-0002', cliente: 'Segurado Teste' }, { id: 'TRB-0003', cliente: 'Outro Cliente' }]).map((t) => t.id)).toEqual(['TRB-0002']);
  });
  it('não duplica: caso antigo fica para a prévia; caso novo sem trabalho parecido é criado; o ligado só é atualizado quando muda', async () => {
    const trabalhos = [{ id: 'TRB-0001', cliente: 'Segurado Antigo', servico: 'LTCAT + PPP', etapa: 'Entregue' }];
    const chamadas = simulador(trabalhos);
    for (const c of await db.records.where('kind').equals('caso').toArray()) await db.records.delete(c.id);
    const antigo = await createRecord('caso', null, { tipoAtuacao: 'Extrajudicial', autorNome: 'Segurado Antigo', objeto: ['LTCAT'] });
    await db.records.update(antigo.id, { createdAt: Date.parse('2026-01-10') });
    await salvarConfigRecebimentos({ url: 'https://exemplo/exec', chave: 'k' });
    const novo = await createRecord('caso', null, { tipoAtuacao: 'Extrajudicial', autorNome: 'Segurado Novo', objeto: ['PPP'] });
    const parecido = await createRecord('caso', null, { tipoAtuacao: 'Extrajudicial', autorNome: 'Segurado Antigo Filho', objeto: ['LTCAT'] });
    const btz = await createRecord('caso', null, { tipoAtuacao: 'Extrajudicial', autorNome: 'Cliente X', contratante: 'Escritório Betazza' });
    let r = await sincronizarRecebimentos();
    expect(r).toMatchObject({ criados: 1, pendentes: 2 });
    expect((await db.records.get(novo.id)).data.recebTrbId).toBe('TRB-0002');
    expect(chamadas.filter((x) => x.acao === 'salvar').length).toBe(1);
    r = await sincronizarRecebimentos();
    expect(r.atualizados).toBe(0);
    await db.records.update(novo.id, { data: { ...(await db.records.get(novo.id)).data, fase: 'Concluído', laudoData: '2026-12-10' } });
    r = await sincronizarRecebimentos();
    expect(r.atualizados).toBe(1);
    expect(chamadas.filter((x) => x.acao === 'salvar').at(-1).dados).toMatchObject({ id: 'TRB-0002', etapa: 'Entregue', entregue: '2026-12-10' });
    const p = await previaRecebimentos();
    expect(p.itens.map((x) => x.c.id).sort()).toEqual([antigo.id, parecido.id].sort());
    expect(p.itens.find((x) => x.c.id === antigo.id).cand[0].id).toBe('TRB-0001');
    expect(p.itens.some((x) => x.c.id === btz.id)).toBe(false);
  });
});

import { servicoDoCaso } from '../src/recebimentos.js';
describe('Betazza nas anotações e parecer técnico', () => {
  it('caso do escritório Betazza citado só nas anotações não vai ao app de recebimentos', () => {
    const c = { id: 'b1', data: { tipoAtuacao: 'Extrajudicial', vistoriaNotas: 'Pedido do escritório (Dr. Betazza): fazer o parecer' } };
    expect(elegivelRecebimentos(c)).toBe(false);
  });
  it('parecer técnico de aposentadoria especial é "Parecer", não "LTCAT + PPP"', () => {
    expect(servicoDoCaso({ papel: 'Parecer técnico extrajudicial (segurado / advogado)', objeto: ['Aposentadoria especial', 'Penosidade (motorista)'] })).toBe('Parecer');
  });
});
