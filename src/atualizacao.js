// ======================================================================
// Atualização automática: o app procura versão nova a cada minuto, ao voltar para a tela e quando a
// internet volta. Achou: avisa no topo ("Atualizando para a vX…") e recarrega sozinho assim que for seguro –
// sem gravação de áudio, sem envio ao Claude/Gemini em andamento e sem campo em edição.
// Várias abas/janelas do app: a versão nova só é ativada quando NENHUMA aba está ocupada (cada aba ocupada
// deixa um sinal no localStorage); e, se outra aba ativar a versão nova, esta só recarrega quando estiver
// livre – o envio ao Claude em andamento não é cortado (antes, a troca de versão recarregava todas as abas).
// ======================================================================
import { Workbox } from 'workbox-window';
import { estado as estadoGravador } from './gravador.js';
import { emAndamento } from './ocupado.js';

let atualizar = null;
let nova = '';
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((f) => f({ pendente: !!atualizar, versao: nova }));
export function ouvirAtualizacao(f) { ouvintes.add(f); f({ pendente: !!atualizar, versao: nova }); return () => ouvintes.delete(f); }

// ---- sinal de "aba ocupada" compartilhado entre as abas ----
const PREF = 'campo-ocupado-';
const aba = Math.random().toString(36).slice(2);
const ocupadaAqui = () => !!(estadoGravador().gravando || emAndamento());
function marcarAba() {
  try {
    if (ocupadaAqui()) localStorage.setItem(PREF + aba, String(Date.now()));
    else localStorage.removeItem(PREF + aba);
  } catch { /* sem localStorage */ }
}
export function outraAbaOcupada(agora = Date.now()) {
  try {
    for (const k of Object.keys(localStorage)) {
      if (!k.startsWith(PREF) || k === PREF + aba) continue;
      const t = Number(localStorage.getItem(k)) || 0;
      if (agora - t < 15000) return true;
      if (agora - t > 60000) localStorage.removeItem(k); // aba fechada sem limpar
    }
  } catch { /* sem localStorage */ }
  return false;
}

function editando() {
  const a = document.activeElement;
  return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable);
}
// ativar a versão nova (afeta todas as abas): só com todas livres
function tentar() {
  if (!atualizar) return;
  if (ocupadaAqui() || editando() || outraAbaOcupada()) { setTimeout(tentar, 5000); return; }
  atualizar();
}
// a versão nova assumiu (por esta ou por outra aba): recarrega esta aba só quando ela estiver livre
function recarregarQuandoLivre() {
  if (ocupadaAqui() || editando()) { setTimeout(recarregarQuandoLivre, 5000); return; }
  window.location.reload();
}
async function lerVersaoNova() {
  try { const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' }); nova = (await r.json()).version || ''; } catch { nova = ''; }
}

export function iniciarAtualizacao() {
  if (typeof window === 'undefined') return;
  setInterval(marcarAba, 4000);
  window.addEventListener('pagehide', () => { try { localStorage.removeItem(PREF + aba); } catch { /* ignora */ } });
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const wb = new Workbox('./sw.js', { scope: './' });
  const tinhaControlador = !!navigator.serviceWorker.controller;
  let recarregando = false;
  const precisaAtualizar = async () => {
    atualizar = () => wb.messageSkipWaiting();
    await lerVersaoNova(); avisar(); setTimeout(tentar, 2000);
  };
  wb.addEventListener('waiting', precisaAtualizar);
  wb.addEventListener('controlling', () => {
    if (!tinhaControlador || recarregando) return;
    recarregando = true;
    if (!atualizar) { atualizar = () => {}; lerVersaoNova().then(avisar); }
    recarregarQuandoLivre();
  });
  wb.register({ immediate: true }).then((reg) => {
    if (!reg) return;
    const checar = () => { if (navigator.onLine !== false) reg.update().catch(() => {}); };
    setInterval(checar, 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checar(); });
    window.addEventListener('online', checar);
  }).catch(() => {});
}
