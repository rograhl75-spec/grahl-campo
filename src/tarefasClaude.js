// ======================================================================
// Tarefas do Claude em segundo plano: o envio continua enquanto o usuário abre outro caso e manda outro
// documento. Cada tarefa tem uma chave (tela + botão): o botão, ao ser mostrado de novo, acompanha a sua
// tarefa; o painel no canto da tela lista as em andamento e avisa quando cada uma termina.
// O app precisa continuar aberto (no celular, a tela apagada pode cortar a conexão: a tarefa falha e é avisada).
// ======================================================================
import { enquanto } from './ocupado.js';

const tarefas = new Map();
const ouvintes = new Set();
let seq = 0;
const avisa = () => { for (const f of ouvintes) f(); };

export const listaTarefas = () => [...tarefas.values()];
export const emAndamentoClaude = () => listaTarefas().filter((t) => t.estado === 'andamento');
export const tarefaPorChave = (chave) => listaTarefas().reverse().find((t) => t.chave === chave) || null;
export function ouvirTarefas(f) { ouvintes.add(f); return () => ouvintes.delete(f); }

function atualizar(id, campos) {
  const t = tarefas.get(id);
  if (!t) return;
  tarefas.set(id, { ...t, ...campos });
  avisa();
}

// notificação do sistema só com o app em segundo plano (com ele na tela, basta o aviso do próprio app)
export function pedirPermissaoNotificacao() {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  } catch { /* navegador sem notificações */ }
}
function notificarSistema(t) {
  try {
    if (typeof document === 'undefined' || !document.hidden || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const n = new Notification(t.estado === 'ok' ? `Pronto: ${t.titulo}` : `Falhou: ${t.titulo}`, { body: [t.caso, t.estado === 'ok' ? t.resumo : t.erro].filter(Boolean).join(' – '), tag: `claude-${t.id}` });
    n.onclick = () => { window.focus(); if (t.link) location.hash = t.link; n.close(); };
  } catch { /* ignora */ }
}

// executar(setEtapa) → { msg, resumo }; a mesma chave não roda duas vezes ao mesmo tempo
export function iniciarTarefa({ chave, titulo, caso = '', caseId = null, link = '', executar }) {
  const atual = tarefaPorChave(chave);
  if (atual?.estado === 'andamento') return atual;
  for (const [id, t] of tarefas) if (t.chave === chave) tarefas.delete(id);
  const id = ++seq;
  tarefas.set(id, { id, chave, titulo, caso, caseId, link, estado: 'andamento', etapa: 'Preparando…', inicio: Date.now(), dispensada: false });
  avisa();
  enquanto(async () => {
    try {
      const r = await executar((etapa) => atualizar(id, { etapa }));
      atualizar(id, { estado: 'ok', etapa: '', msg: r?.msg || '', resumo: r?.resumo || 'Resposta recebida.', fim: Date.now() });
    } catch (e) {
      atualizar(id, { estado: 'erro', etapa: '', erro: e?.message || String(e), fim: Date.now() });
    }
    notificarSistema(tarefas.get(id));
  });
  return tarefas.get(id);
}

// tirar o aviso da tela (a tarefa concluída continua ligada ao botão, que mostra o resultado)
export function dispensarTarefa(id) { atualizar(id, { dispensada: true }); }
// limpar o resultado ao enviar de novo ou ao fechar a mensagem do botão
export function esquecerTarefa(id) { if (tarefas.delete(id)) avisa(); }
