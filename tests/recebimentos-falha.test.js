import 'fake-indexeddb/auto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { db, setMeta } from '../src/db.js';
import { chamarRecebimentos, sincronizarRecebimentos } from '../src/recebimentos.js';

afterEach(() => vi.unstubAllGlobals());
const cfg = { url: 'https://script.google.com/macros/s/x/exec', chave: 'k', desde: '2000-01-01' };

describe('app de recebimentos: falhas', () => {
  it('"Failed to fetch" vira mensagem com o que conferir', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(chamarRecebimentos('listar', null, cfg)).rejects.toThrow(/Salvar e testar/);
  });
  it('erro do script num caso não impede os demais; a falha é listada', async () => {
    await setMeta('recebimentosCfg', cfg);
    const caso = (id, nome, trb) => db.records.put({ id, kind: 'caso', caseId: null, ts: {}, createdAt: Date.now(), data: { tipoAtuacao: 'Extrajudicial', autorNome: nome, fase: 'Concluído', recebTrbId: trb, recebHash: 'velho' } });
    await caso('r1', 'Caso Um', 'TRB-1');
    await caso('r2', 'Caso Dois', 'TRB-2');
    vi.stubGlobal('fetch', vi.fn(async (_u, o) => {
      const b = JSON.parse(o.body);
      return { json: async () => (b.dados.id === 'TRB-1' ? { ok: false, erro: 'linha não encontrada' } : { ok: true }) };
    }));
    const r = await sincronizarRecebimentos();
    expect(r.atualizados).toBe(1);
    expect(r.falhas).toEqual(['Caso Um: linha não encontrada']);
  });
});

describe('app de recebimentos: erro do script num caso', () => {
  it('"Failed to fetch" só ao gravar um caso, com a listagem funcionando: falha do caso, os demais seguem', async () => {
    await db.records.clear();
    await setMeta('recebimentosCfg', cfg);
    const caso = (id, nome, trb) => db.records.put({ id, kind: 'caso', caseId: null, ts: {}, createdAt: Date.now(), data: { tipoAtuacao: 'Extrajudicial', autorNome: nome, fase: 'Concluído', recebTrbId: trb, recebHash: 'velho' } });
    await caso('q1', 'Caso Três', 'TRB-3');
    await caso('q2', 'Caso Quatro', 'TRB-4');
    vi.stubGlobal('fetch', vi.fn(async (_u, o) => {
      const b = JSON.parse(o.body);
      if (b.acao === 'salvar' && b.dados.id === 'TRB-3') throw new TypeError('Failed to fetch');
      return { json: async () => ({ ok: true, trabalhos: [] }) };
    }));
    const r = await sincronizarRecebimentos();
    expect(r.atualizados).toBe(1);
    expect(r.falhas[0]).toMatch(/^Caso Três: erro do Apps Script/);
  });
});
