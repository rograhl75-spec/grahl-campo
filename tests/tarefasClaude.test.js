import { describe, it, expect } from 'vitest';
import { iniciarTarefa, tarefaPorChave, emAndamentoClaude, dispensarTarefa, listaTarefas } from '../src/tarefasClaude.js';
import { emAndamento } from '../src/ocupado.js';

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

describe('tarefas do Claude em segundo plano', () => {
  it('duas tarefas rodam ao mesmo tempo e terminam com o resumo', async () => {
    let solta1; let solta2;
    iniciarTarefa({ chave: 'a', titulo: 'Laudo A', caso: 'Caso A', executar: async (etapa) => { etapa('Recebendo…'); await new Promise((r) => { solta1 = r; }); return { msg: 'ok A', resumo: 'A.docx baixado' }; } });
    iniciarTarefa({ chave: 'b', titulo: 'Laudo B', executar: async () => { await new Promise((r) => { solta2 = r; }); return { msg: 'ok B' }; } });
    await espera(0);
    expect(emAndamentoClaude()).toHaveLength(2);
    expect(tarefaPorChave('a').etapa).toBe('Recebendo…');
    expect(emAndamento()).toBe(true);
    solta2(); await espera(0);
    expect(tarefaPorChave('b').estado).toBe('ok');
    expect(tarefaPorChave('b').resumo).toBe('Resposta recebida.');
    expect(tarefaPorChave('a').estado).toBe('andamento');
    solta1(); await espera(0);
    expect(tarefaPorChave('a')).toMatchObject({ estado: 'ok', resumo: 'A.docx baixado', caso: 'Caso A' });
    expect(emAndamento()).toBe(false);
  });
  it('a mesma chave não roda duas vezes; o erro fica na tarefa; dispensar tira só o aviso', async () => {
    let solta;
    const t1 = iniciarTarefa({ chave: 'c', titulo: 'C', executar: () => new Promise((_, no) => { solta = () => no(new Error('A conexão caiu')); }) });
    const t2 = iniciarTarefa({ chave: 'c', titulo: 'C', executar: async () => ({ msg: 'não deveria' }) });
    expect(t2.id).toBe(t1.id);
    solta(); await espera(0);
    expect(tarefaPorChave('c')).toMatchObject({ estado: 'erro', erro: 'A conexão caiu' });
    dispensarTarefa(t1.id);
    expect(tarefaPorChave('c').dispensada).toBe(true);
    // novo envio com a mesma chave substitui o resultado anterior
    iniciarTarefa({ chave: 'c', titulo: 'C', executar: async () => ({ msg: 'ok' }) });
    await espera(0);
    expect(listaTarefas().filter((t) => t.chave === 'c')).toHaveLength(1);
    expect(tarefaPorChave('c').estado).toBe('ok');
  });
});
