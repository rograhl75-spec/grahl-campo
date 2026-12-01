// Gravador de áudio da vistoria, fora dos componentes: a gravação continua quando se troca de aba
// (ler um quesito, tirar foto) e cada pedaço de 10 s fica salvo no aparelho. Se o navegador fechar
// a página no meio, o que já foi gravado é recuperado como áudio da vistoria ao reabrir o app.
import { db, getMeta, setMeta } from './db.js';
import { guardarAnexo } from './paradigmas.js';
import { updateFields } from './db.js';
import { DESC_AUDIO } from './schema.js';

const PARCIAL = 'gravacaoParcial';
let atual = null; // { mr, stream, inicio, caseId, n, partes, mime, wake }
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((f) => f(estado()));

export function estado() {
  return atual ? { gravando: true, caseId: atual.caseId, n: atual.n, inicio: atual.inicio } : { gravando: false };
}
export function ouvir(f) { ouvintes.add(f); f(estado()); return () => ouvintes.delete(f); }

async function pedirTelaLigada() {
  try { if (atual && navigator.wakeLock) atual.wake = await navigator.wakeLock.request('screen'); } catch { /* sem bloqueio de tela */ }
}
// o bloqueio de tela cai quando a página fica oculta: pede de novo ao voltar
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (atual && document.visibilityState === 'visible') pedirTelaLigada(); });

async function salvarAudio({ blob, mime, caseId, n, inicio, fim, recuperado = false, chamada = false }) {
  const quando = new Date(inicio);
  const ext = mime.includes('mp4') ? 'm4a' : 'webm';
  const nome = `${chamada ? 'Entrevista_online' : `Vistoria${n}`}_${quando.toISOString().slice(0, 10)}_${quando.toTimeString().slice(0, 5).replace(':', 'h')}${recuperado ? '_recuperado' : ''}.${ext}`;
  const id = await guardarAnexo(new File([blob], nome, { type: mime }), DESC_AUDIO, caseId);
  await updateFields(id, { vistoria: String(n), duracaoSeg: Math.round((fim - inicio) / 1000), inicioGravacao: quando.toTimeString().slice(0, 5), ...(recuperado ? { recuperado: true } : {}) });
  return { id, nome, mb: blob.size / 1048576 };
}

// a chamada (Meet / WhatsApp Web) é capturada da aba compartilhada, com o áudio, e misturada ao microfone
// só Chrome e Edge no computador capturam o áudio da aba (Safari e Firefox compartilham a tela sem o som)
export const podeGravarChamada = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia && typeof MediaRecorder !== 'undefined'
  && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '') && /Chrome|Edg\//.test(navigator.userAgent || '') && !/Firefox/.test(navigator.userAgent || '');
export const motivoSemGravarChamada = () => (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || '')
  ? 'No celular o navegador não grava o áudio da chamada. Faça a chamada no computador (Chrome ou Edge) – no WhatsApp, dá para transferir a chamada para o WhatsApp Web – ou anote/dite as respostas.'
  : 'Este navegador não grava o áudio da aba da chamada. Use o Chrome ou o Edge no computador.');
async function streamDaChamada() {
  const tela = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false }, preferCurrentTab: false, systemAudio: 'include' });
  tela.getVideoTracks().forEach((t) => t.stop());
  if (!tela.getAudioTracks().length) {
    tela.getTracks().forEach((t) => t.stop());
    throw new Error('o compartilhamento veio sem áudio. Escolha a ABA do Meet (ou do WhatsApp Web) e marque "Compartilhar áudio da guia".');
  }
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch(() => null);
  const ctx = new AudioContext();
  const destino = ctx.createMediaStreamDestination();
  destino.channelCount = 1; // voz: mono (arquivo menor)
  ctx.createMediaStreamSource(new MediaStream(tela.getAudioTracks())).connect(destino);
  if (mic) ctx.createMediaStreamSource(mic).connect(destino);
  return { stream: destino.stream, extras: [tela, ...(mic ? [mic] : [])], ctx, semMic: !mic };
}

export async function iniciarGravacao(caseId, n, { chamada = false } = {}) {
  if (atual) throw new Error('Já existe uma gravação em andamento.');
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Este navegador não grava áudio.');
  const ch = chamada ? await streamDaChamada() : null;
  const stream = ch ? ch.stream : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const tipo = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
  const mr = new MediaRecorder(stream, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32000 });
  const mime = (mr.mimeType || tipo || 'audio/webm').split(';')[0];
  atual = { mr, stream, inicio: Date.now(), caseId, n, partes: [], mime, ch };
  // a pessoa encerrou o compartilhamento pelo navegador: a gravação termina e é salva
  if (ch) ch.extras[0].getAudioTracks()[0].addEventListener('ended', () => { if (atual?.ch === ch) pararGravacao(); });
  mr.ondataavailable = async (e) => {
    if (!e.data?.size || !atual) return;
    atual.partes.push(e.data);
    // cópia de segurança do que já foi gravado (substitui a anterior)
    try { await setMeta(PARCIAL, { blob: new Blob(atual.partes, { type: mime }), mime, caseId, n, inicio: atual.inicio, fim: Date.now() }); } catch { /* sem espaço */ }
  };
  mr.start(10000);
  await pedirTelaLigada();
  avisar();
  return { semMic: !!(ch && ch.semMic) };
}

// para e salva; devolve { nome, mb, seg } ou null
export function pararGravacao() {
  const g = atual;
  if (!g) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    g.mr.onstop = async () => {
     try {
      g.stream.getTracks().forEach((t) => t.stop());
      if (g.ch) { g.ch.extras.forEach((x) => x.getTracks().forEach((t) => t.stop())); try { await g.ch.ctx.close(); } catch { /* ok */ } }
      try { await g.wake?.release(); } catch { /* ok */ }
      atual = null;
      avisar();
      const blob = new Blob(g.partes, { type: g.mime });
      if (!blob.size) { await setMeta(PARCIAL, null); return resolve(null); }
      const fim = Date.now();
      // a cópia de segurança só é apagada depois que o áudio foi salvo no caso: se salvar falhar (aparelho sem
      // espaço), o áudio continua recuperável ao reabrir o app
      try { await setMeta(PARCIAL, { blob, mime: g.mime, caseId: g.caseId, n: g.n, inicio: g.inicio, fim }); } catch { /* sem espaço: segue tentando salvar */ }
      const r = await salvarAudio({ blob, mime: g.mime, caseId: g.caseId, n: g.n, inicio: g.inicio, fim, chamada: !!g.ch });
      await setMeta(PARCIAL, null);
      resolve({ ...r, seg: (fim - g.inicio) / 1000 });
     } catch (e) {
      reject(new Error(`Não foi possível salvar a gravação (${e.message || e}). Ela fica guardada como cópia de segurança e é recuperada ao reabrir o app; libere espaço no aparelho.`));
     }
    };
    try { g.mr.requestData?.(); g.mr.stop(); } catch { g.mr.onstop(); }
  });
}

// ao abrir o app: gravação interrompida (página fechada pelo sistema) vira áudio "recuperado"
export async function recuperarGravacao() {
  if (atual) return null;
  const p = await getMeta(PARCIAL);
  if (!p || !p.blob || !p.blob.size) return null;
  const caso = await db.records.get(p.caseId);
  if (!caso) { await setMeta(PARCIAL, null); return null; }
  const r = await salvarAudio({ ...p, recuperado: true });
  await setMeta(PARCIAL, null);
  return r;
}
