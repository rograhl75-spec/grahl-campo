// ======================================================================
// Atualização automática: o app procura versão nova a cada minuto, ao voltar para a tela e quando a
// internet volta. Achou: avisa no topo ("Atualizando para a vX…") e recarrega sozinho assim que for seguro –
// sem gravação de áudio, sem envio ao Claude/Gemini em andamento e sem campo em edição.
// ======================================================================
import { registerSW } from 'virtual:pwa-register';
import { estado as estadoGravador } from './gravador.js';
import { emAndamento } from './ocupado.js';

let atualizar = null;
let nova = '';
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((f) => f({ pendente: !!atualizar, versao: nova }));
export function ouvirAtualizacao(f) { ouvintes.add(f); f({ pendente: !!atualizar, versao: nova }); return () => ouvintes.delete(f); }

function ocupado() {
  if (estadoGravador().gravando || emAndamento()) return true;
  const a = document.activeElement;
  return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable);
}
function tentar() {
  if (!atualizar) return;
  if (ocupado()) { setTimeout(tentar, 5000); return; }
  atualizar(true); // ativa a versão nova e recarrega
}
async function lerVersaoNova() {
  try { const r = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' }); nova = (await r.json()).version || ''; } catch { nova = ''; }
}

export function iniciarAtualizacao() {
  const fn = registerSW({
    immediate: true,
    async onNeedRefresh() { atualizar = fn; await lerVersaoNova(); avisar(); setTimeout(tentar, 2000); },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const checar = () => { if (navigator.onLine !== false) reg.update().catch(() => {}); };
      setInterval(checar, 60 * 1000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checar(); });
      window.addEventListener('online', checar);
    },
  });
}
