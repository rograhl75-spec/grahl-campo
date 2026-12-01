import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  onAuthStateChanged, signOut,
} from 'firebase/auth';
import {
  getFirestore, collection, doc, onSnapshot, query, where, runTransaction,
  serverTimestamp, Timestamp,
} from 'firebase/firestore';
import { getStorage, ref as sref, uploadBytes, getBlob } from 'firebase/storage';
import { db, getMeta, setMeta, mergeIncoming } from './db.js';
import { mergeRecords, normalize } from './merge.js';
import { processarFoto } from './photos.js';
import { resolverCodigosDuplicados } from './paradigmas.js';

// ---------- estado observável (mostrado no topo da tela) ----------
const state = {
  configured: false, user: null, online: typeof navigator === 'undefined' ? true : navigator.onLine, pending: 0, fotosPendentes: 0,
  lastSync: null, error: '', busy: false,
};
const listeners = new Set();
export function syncState() { return { ...state }; }
export function onSyncState(fn) { listeners.add(fn); fn(syncState()); return () => listeners.delete(fn); }
function set(patch) { Object.assign(state, patch); listeners.forEach((fn) => fn(syncState())); }

let app = null, auth = null, fs = null, st = null, unsubSnap = null, timer = null;

export function parseConfig(text) {
  // aceita o JSON puro ou o trecho "const firebaseConfig = {...}" do Console
  let t = String(text || '').trim();
  const m = t.match(/\{[\s\S]*\}/);
  if (m) t = m[0];
  let obj;
  try { obj = JSON.parse(t); } catch (e) {
    // aceita chaves sem aspas (formato JavaScript)
    const js = t.replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":').replace(/'/g, '"').replace(/,\s*}/g, '}');
    obj = JSON.parse(js);
  }
  for (const k of ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'appId']) {
    if (!obj[k]) throw new Error(`Configuração incompleta: falta "${k}".`);
  }
  return obj;
}

// Projeto Firebase da GRAHL (estes dados não são senha: a proteção está no
// login Google e nas regras de segurança do Firestore/Storage).
export const FIREBASE_PADRAO = {
  apiKey: 'AIzaSyCbLcMj-PoQsaqYOrbIF-d5T1NkeSXDpmA',
  authDomain: 'grahl-pericias-app.firebaseapp.com',
  projectId: 'grahl-pericias-app',
  storageBucket: 'grahl-pericias-app.firebasestorage.app',
  messagingSenderId: '917585497215',
  appId: '1:917585497215:web:b6a1c7ca7011150e96034a',
};

export async function iniciarSync() {
  await refreshPending();
  // nuvem desligada neste aparelho: tudo continua só no IndexedDB (religar em Configurações → Nuvem)
  if (await getMeta('nuvemDesligada')) { set({ configured: false, desligada: true }); return; }
  const cfg = (await getMeta('firebaseConfig')) || FIREBASE_PADRAO;
  if (!cfg) { set({ configured: false }); return; }
  try {
    app = getApps()[0] || initializeApp(cfg);
    auth = getAuth(app);
    fs = getFirestore(app);
    st = getStorage(app);
    // rede fraca em campo: cada download desiste em 20 s (o padrão do Firebase insiste por até 2 minutos por arquivo)
    st.maxOperationRetryTime = 20000;
    set({ configured: true, error: '' });
    getRedirectResult(auth).catch((e) => set({ error: traduzErro(e) }));
    onAuthStateChanged(auth, (user) => {
      set({ user: user ? { uid: user.uid, email: user.email, nome: user.displayName } : null });
      if (user) começar(); else parar();
    });
  } catch (e) {
    set({ configured: false, error: 'Configuração do Firebase inválida: ' + traduzErro(e) });
  }
}

export function firebaseHandles() { return { app, auth, fs, st, user: auth && auth.currentUser }; }

export async function entrar() {
  if (!auth) throw new Error('Configure o Firebase primeiro.');
  const p = new GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, p);
  } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
      await signInWithRedirect(auth, p);
    } else throw new Error(traduzErro(e));
  }
}

export async function sair() { if (auth) await signOut(auth); }

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { set({ online: true }); agendar(500); });
  window.addEventListener('offline', () => set({ online: false }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') agendar(300); });
}

function colRef() { return collection(fs, 'usuarios', auth.currentUser.uid, 'registros'); }
function fotoRef(id) { return sref(st, `usuarios/${auth.currentUser.uid}/fotos/${id}.jpg`); }
function anexoRef(id) { return sref(st, `usuarios/${auth.currentUser.uid}/anexos/${id}`); }

// Foto que não está neste aparelho (tirada em outro): baixa da nuvem na hora de montar o documento
export async function obterFoto(id) {
  const local = await db.blobs.get(id);
  // arquivo liberado do aparelho (caso encerrado, já na nuvem): só a miniatura ficou; baixa de novo
  if (local?.blob) return local.blob;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  if (!auth || !auth.currentUser) return null;
  try {
    const blob = await getBlob(fotoRef(id));
    const { thumb } = await processarFoto(blob);
    await db.blobs.put({ id, blob, thumb, uploaded: 1, liberado: 0 });
    return blob;
  } catch (e) { return null; }
}

// Anexos (PDF de laudos antigos etc.): baixados da nuvem só quando abertos
export async function obterAnexo(id) {
  const local = await db.blobs.get(id);
  if (local?.blob) return local.blob;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('o arquivo não está neste aparelho e não há internet para baixá-lo');
  if (!auth || !auth.currentUser) throw new Error('Arquivo não está neste aparelho. Entre na nuvem para baixá-lo.');
  let blob;
  try { blob = await getBlob(anexoRef(id)); } catch (e) {
    if (!/object-not-found/.test(String(e.code || e.message))) throw e;
    // anexo em JPEG enviado por versões anteriores ficou na pasta de fotos
    try { blob = await getBlob(fotoRef(id)); } catch { blob = null; }
  }
  if (!blob) {
    // arquivo grande (acima do limite da nuvem) ou envio interrompido: existe só no aparelho em que foi anexado
    const rec = await db.records.get(id);
    const nome = rec?.data?.nome ? `"${rec.data.nome}"` : 'Este arquivo';
    throw new Error(rec?.data?.soLocal
      ? `${nome} tem mais de 39 MB e ficou guardado só no aparelho em que foi anexado (não vai para a nuvem). Abra-o naquele aparelho ou anexe o arquivo de novo neste.`
      : `${nome} não chegou à nuvem (o envio foi interrompido no aparelho em que foi anexado). Abra o caso naquele aparelho, com internet, para concluir o envio, ou anexe o arquivo de novo.`);
  }
  await db.blobs.put({ ...(local || {}), id, blob, uploaded: 1, liberado: 0, mime: blob.type || 'application/pdf' });
  return blob;
}

async function começar() {
  parar();
  reenviarRecusados().catch(() => {}); // uma tentativa por sessão para o que a nuvem recusou antes
  const lastSrv = (await getMeta('lastSrv:' + auth.currentUser.uid)) || 0;
  let maxSrv = lastSrv;
  // só baixa o que mudou desde a última sincronização (margem de 5 min)
  const q = query(colRef(), where('srv', '>', Timestamp.fromMillis(Math.max(0, lastSrv - 300000))));
  unsubSnap = onSnapshot(q, async (snap) => {
    let novos = 0;
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') continue;
      const d = ch.doc.data({ serverTimestamps: 'estimate' });
      if (!ch.doc.metadata.hasPendingWrites && d.srv && d.srv.toMillis) maxSrv = Math.max(maxSrv, d.srv.toMillis());
      const remote = normalize({ id: ch.doc.id, kind: d.kind, caseId: d.caseId ?? null, createdAt: d.createdAt, data: d.data || {}, ts: d.ts || {} });
      const { changed } = await mergeIncoming(remote);
      if (changed) novos += 1;
    }
    if (maxSrv > lastSrv) await setMeta('lastSrv:' + auth.currentUser.uid, maxSrv);
    set({ lastSync: Date.now(), error: '' });
    await refreshPending();
    if (novos) {
      baixarFotosFaltantes();
      // paradigmas criados em dois aparelhos offline com o mesmo código: renumera o mais novo
      try { if ((await resolverCodigosDuplicados()).length) agendar(500); } catch (e) { /* tenta de novo na próxima sincronização */ }
    }
  }, (e) => set({ error: 'Leitura da nuvem: ' + traduzErro(e) }));
  agendar(200);
  baixarFotosFaltantes();
}

function parar() {
  if (unsubSnap) { unsubSnap(); unsubSnap = null; }
}

export function agendar(ms = 1500) {
  clearTimeout(timer);
  timer = setTimeout(rodar, ms);
}

// chamado pelo app sempre que algo é gravado localmente
export function avisarAlteracao() { refreshPending(); agendar(2000); }

let rodando = false;
let ultimaBaixa = 0;
async function rodar() {
  clearTimeout(timer);
  if (rodando) return;
  if (!auth || !auth.currentUser || !navigator.onLine) { await refreshPending(); return; }
  rodando = true;
  set({ busy: true });
  try {
    await enviarRegistros();
    const falhas = await enviarFotos();
    set({ lastSync: Date.now(), error: falhas ? `${falhas} arquivo(s) não subiram depois de várias tentativas; os outros seguiram. Toque em "Sincronizar agora" para tentar de novo.` : '' });
    // fotos que não baixaram (ex.: sem internet na hora) são tentadas de novo, no máximo a cada 5 min
    if (Date.now() - ultimaBaixa > 5 * 60 * 1000) { ultimaBaixa = Date.now(); baixarFotosFaltantes(); }
  } catch (e) {
    console.error(e);
    set({ error: traduzErro(e) });
  } finally {
    rodando = false;
    set({ busy: false });
    await refreshPending();
    // nova tentativa periódica enquanto houver pendências
    if (state.pending || state.fotosPendentes) agendar(state.error ? 30000 : 3000);
    else agendar(60000);
  }
}

async function enviarRegistros() {
  const sujos = await db.records.where('dirty').equals(1).limit(100).toArray();
  for (const local of sujos) {
    const ref = doc(colRef(), local.id);
    let enviado;
    // um registro recusado pela nuvem (grande demais, formato inválido) não trava a fila: fica marcado (dirty 2) e
    // volta a ser enviado na próxima alteração dele; erro de rede para a fila e tenta tudo depois
    try { enviado = await runTransaction(fs, async (tx) => {
      const snap = await tx.get(ref);
      const remoto = snap.exists() ? snap.data() : null;
      const merged = remoto ? mergeRecords(local, { id: local.id, ...remoto }) : normalize(local);
      tx.set(ref, {
        kind: merged.kind, caseId: merged.caseId ?? null, createdAt: merged.createdAt,
        data: limpar(merged.data), ts: merged.ts, srv: serverTimestamp(),
      });
      return merged;
    }); } catch (e) {
      if (ehErroDeRede(e)) throw e;
      await db.records.update(local.id, { dirty: 2, erroSync: String(e.code || e.message || e).slice(0, 200) });
      console.warn('registro não enviado à nuvem', local.id, e);
      continue;
    }
    // grava de volta o resultado; se houve edição durante o envio, continua pendente
    await db.transaction('rw', db.records, async () => {
      const atual = await db.records.get(local.id);
      const merged = mergeRecords(atual, enviado);
      merged.dirty = atual && atual.updatedAt !== local.updatedAt ? 1 : 0;
      await db.records.put(merged);
    });
  }
  if (sujos.length === 100) await enviarRegistros();
}

// Estados do arquivo em db.blobs.uploaded: 0 = a enviar; 1 = na nuvem; 2 = só no aparelho (grande demais
// ou recusado pelas regras); 3 = sem registro (aguarda o registro chegar); 4 = falhou várias vezes (pausado)
export const MAX_TENTATIVAS = 5;
const ehErroDeRede = (e) => !navigator.onLine || /network|retry-limit|unavailable|timeout|canceled/i.test(String((e && (e.code || e.message)) || ''));

async function enviarFotos() {
  // arquivos sem registro que agora têm registro voltam para a fila
  for (const b of await db.blobs.where('uploaded').equals(3).toArray()) if (await db.records.get(b.id)) await db.blobs.update(b.id, { uploaded: 0 });
  const pend = await db.blobs.where('uploaded').equals(0).toArray();
  for (const b of pend) {
    const rec = await db.records.get(b.id);
    if (!rec) { await db.blobs.update(b.id, { uploaded: 3 }); continue; } // não fica sendo tentado a cada 3 s
    if (rec.deleted) continue;
    // destino pelo tipo do registro: anexo em JPEG (ART fotografada, relatório em imagem) vai para a pasta de anexos
    const anexo = rec.kind === 'anexo' || (b.mime && b.mime !== 'image/jpeg');
    try {
      await uploadBytes(anexo ? anexoRef(b.id) : fotoRef(b.id), b.blob, { contentType: anexo ? b.mime : 'image/jpeg' });
    } catch (e) {
      // anexo recusado pelas regras (tamanho/tipo): fica só no aparelho e entra no backup
      if (anexo && /unauthorized|permission/i.test(String(e.code || e.message))) {
        await db.blobs.update(b.id, { uploaded: 2, ultimoErro: 'recusado pelas regras do Storage' });
        // o registro do anexo leva o motivo para os outros aparelhos ("Ouvir" explica em vez do erro do Firebase)
        if (rec.kind === 'anexo' && rec.data.nuvem !== 'recusado') await marcarNuvem(rec.id, 'recusado');
        continue;
      }
      if (ehErroDeRede(e)) throw e; // sem rede: para a fila e tenta tudo depois
      // falha só deste arquivo: conta a tentativa e segue com os outros (não trava a fila)
      const tentativas = (b.tentativas || 0) + 1;
      await db.blobs.update(b.id, { tentativas, ultimoErro: String(e.code || e.message || e), uploaded: tentativas >= MAX_TENTATIVAS ? 4 : 0 });
      continue;
    }
    await db.blobs.update(b.id, { uploaded: 1, tentativas: 0, ultimoErro: '' });
    if (rec.kind === 'anexo' && rec.data.nuvem && rec.data.nuvem !== 'ok') await marcarNuvem(rec.id, 'ok');
    await refreshPending();
  }
  return db.blobs.where('uploaded').equals(4).count();
}

let baixando = false;
async function baixarFotosFaltantes() {
  if (baixando || !auth || !auth.currentUser) return;
  baixando = true;
  try {
    const fotos = await db.records.where('kind').equals('foto').toArray();
    for (const f of fotos) {
      if (f.deleted) continue;
      // existe (mesmo liberada, só com a miniatura): não baixa de novo sozinha
      if (await db.blobs.get(f.id)) continue;
      try {
        const blob = await getBlob(fotoRef(f.id));
        const { thumb } = await processarFoto(blob);
        await db.blobs.put({ id: f.id, blob, thumb, uploaded: 1 });
      } catch (e) {
        if (e.code !== 'storage/object-not-found') console.warn('foto', f.id, e);
      }
    }
  } finally { baixando = false; }
}

export async function refreshPending() {
  const pending = await db.records.where('dirty').equals(1).count();
  const fotosPendentes = await db.blobs.where('uploaded').equals(0).count();
  const fotosComFalha = await db.blobs.where('uploaded').equals(4).count();
  set({ pending, fotosPendentes, fotosComFalha, online: navigator.onLine });
}

// toque manual: os arquivos pausados por falha voltam para a fila
// anexos recusados pelas regras (ex.: áudio antes de publicar as regras que aceitam audio/*) voltam para a fila:
// depois de publicar as regras, sobem sozinhos. Os grandes demais (só no aparelho por tamanho) continuam onde estão.
const LIMITE_NUVEM_ANEXO = 39 * 1024 * 1024;
async function reenviarRecusados() {
  for (const b of await db.blobs.where('uploaded').equals(2).toArray()) {
    if (b.blob && b.blob.size <= LIMITE_NUVEM_ANEXO) await db.blobs.update(b.id, { uploaded: 0, tentativas: 0 });
  }
}
async function marcarNuvem(id, estado) {
  const { updateFields } = await import('./db.js');
  await updateFields(id, { nuvem: estado });
}

export async function sincronizarAgora() {
  for (const b of await db.blobs.where('uploaded').equals(4).toArray()) await db.blobs.update(b.id, { uploaded: 0, tentativas: 0 });
  await reenviarRecusados();
  ultimaBaixa = 0;
  agendar(0);
}

function limpar(obj) {
  // Firestore não aceita undefined
  return JSON.parse(JSON.stringify(obj, (k, v) => (v === undefined ? null : v)));
}

export function traduzErro(e) {
  const c = String((e && e.code) || '');
  const map = {
    'permission-denied': 'Permissão negada pelo Firebase: confira se esta conta Google está na lista de contas autorizadas das regras (firebase/firestore.rules). Os dados continuam salvos no aparelho.',
    'auth/unauthorized-domain': 'Este endereço não está autorizado no Firebase (Authentication → Settings → Authorized domains).',
    'auth/popup-closed-by-user': 'Janela de login fechada antes de concluir.',
    'auth/network-request-failed': 'Sem conexão com a internet.',
    'unavailable': 'Nuvem indisponível no momento (sem conexão). Os dados continuam salvos no aparelho.',
    'storage/unauthorized': 'Sem permissão no Storage: confira a lista de contas autorizadas em firebase/storage.rules (fotos JPEG até 15 MB; anexos até 40 MB).',
    'storage/retry-limit-exceeded': 'Conexão instável ao enviar fotos; nova tentativa em seguida.',
  };
  return map[c] || map[c.replace('firestore/', '')] || (e && e.message) || String(e);
}
