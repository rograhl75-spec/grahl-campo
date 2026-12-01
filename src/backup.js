import JSZip from 'jszip';
import { db, setMeta, mergeIncoming } from './db.js';
import { processarFoto } from './photos.js';
import { obterAnexo } from './sync.js';

export const BACKUP_SCHEMA = 'grahl-campo-backup-v1';

// Gera um ZIP com todos os registros (inclusive os da lixeira), o histórico de
// alterações e as fotos. É uma cópia completa e independente do app.
// arquivos: filtro dos registros cujos arquivos (fotos, anexos) entram no ZIP; os registros entram todos
export async function exportarBackup({ caseId = null, arquivos = null } = {}) {
  let records = await db.records.toArray();
  if (caseId) records = records.filter((r) => r.id === caseId || r.caseId === caseId);
  const comArquivo = arquivos || (() => true);
  const ids = new Set(records.map((r) => r.id));
  const history = (await db.history.toArray()).filter((h) => ids.has(h.recordId));
  const zip = new JSZip();
  zip.file('backup.json', JSON.stringify({
    schema: BACKUP_SCHEMA, exportadoEm: new Date().toISOString(), caso: caseId,
    records: records.map(({ dirty, ...r }) => r), history,
  }, null, 1));
  const fotos = records.filter((r) => r.kind === 'foto' && comArquivo(r));
  let semArquivo = 0;
  for (const f of fotos) {
    let b = await db.blobs.get(f.id);
    // foto liberada do aparelho ou de outro aparelho: baixa da nuvem para entrar no backup
    if (!b?.blob) { try { const { obterFoto } = await import('./sync.js'); const bl = await obterFoto(f.id); if (bl) b = { blob: bl }; } catch { /* sem internet */ } }
    if (b?.blob) zip.file(`fotos/${f.id}.jpg`, b.blob);
    else semArquivo += 1;
  }
  // anexos (PDFs de laudos antigos e outros arquivos): os acima de 39 MB existem só neste aparelho
  const anexos = records.filter((r) => r.kind === 'anexo' && comArquivo(r));
  let anexosSemArquivo = 0, soAqui = 0;
  const indiceAnexos = [];
  for (const a of anexos) {
    let b = await db.blobs.get(a.id);
    if (!b?.blob) {
      // anexo que está só na nuvem: baixa para entrar no backup
      try { await obterAnexo(a.id); b = await db.blobs.get(a.id); } catch (e) { /* sem internet ou sem nuvem */ }
    }
    if (!b?.blob) { anexosSemArquivo += 1; continue; }
    const nome = `anexos/${a.id}${extensao(a.data.nome, b.mime || a.data.mime)}`;
    zip.file(nome, b.blob);
    if (b.uploaded === 2) soAqui += 1;
    indiceAnexos.push({ id: a.id, arquivo: nome, nome: a.data.nome || '', mime: b.mime || a.data.mime || '', soLocal: b.uploaded === 2 });
  }
  if (indiceAnexos.length) zip.file('anexos/indice.json', JSON.stringify(indiceAnexos, null, 1));
  zip.file('LEIA-ME.txt', [
    'Backup do app GRAHL Campo.',
    `Gerado em ${new Date().toLocaleString('pt-BR')}.`,
    `Registros: ${records.length}. Fotos: ${fotos.length - semArquivo} de ${fotos.length}. Anexos: ${anexos.length - anexosSemArquivo} de ${anexos.length}${soAqui ? ` (${soAqui} grande(s) demais para a nuvem: este backup é a única cópia fora do aparelho)` : ''}.`,
    anexosSemArquivo ? `${anexosSemArquivo} anexo(s) não estavam neste aparelho e ficaram fora do ZIP (abra-os uma vez com internet e gere o backup de novo).` : '',
    'Para restaurar: Configurações → Backup → Restaurar backup (nada é apagado; os dados são mesclados).',
    'As fotos estão na pasta "fotos" e os anexos (PDFs) na pasta "anexos"; podem ser abertos diretamente. O nome original de cada anexo está em anexos/indice.json.',
  ].filter(Boolean).join('\r\n'));
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  if (!caseId && !arquivos) await setMeta('ultimoBackup', Date.now());
  return { blob, total: records.length, fotos: fotos.length, semArquivo, anexos: anexos.length, anexosSemArquivo, anexosSoLocal: soAqui };
}

// backup grande (áudios, PDFs dos autos): um ZIP só pode passar de centenas de MB e travar o tablet. Em partes: o
// 1º ZIP tem todos os registros e os arquivos que não são de caso (paradigmas, bases); depois, um ZIP por caso com
// arquivos. Cada parte restaura sozinha (os dados são mesclados). entregar(blob, nome) baixa cada parte assim que fica pronta.
export const LIMITE_BACKUP_UNICO = 250 * 1024 * 1024;
export async function exportarBackupEmPartes(entregar, onEtapa, limite = LIMITE_BACKUP_UNICO) {
  let total = 0;
  await db.blobs.each((b) => { total += b.blob?.size || 0; });
  if (total <= limite) { const r = await exportarBackup(); entregar(r.blob, ''); return { ...r, partes: 1 }; }
  onEtapa?.('Parte 1: registros e arquivos gerais…');
  const geral = await exportarBackup({ arquivos: (r) => !r.caseId });
  entregar(geral.blob, '_parte1_geral');
  const recs = await db.records.toArray();
  const casos = recs.filter((r) => r.kind === 'caso' && !r.deleted);
  const comArq = new Set(recs.filter((r) => (r.kind === 'foto' || r.kind === 'anexo') && r.caseId).map((r) => r.caseId));
  let n = 1;
  for (const c of casos.filter((x) => comArq.has(x.id))) {
    n += 1;
    onEtapa?.(`Parte ${n}: ${c.data.numero || c.data.autorNome || 'caso'}…`);
    const r = await exportarBackup({ caseId: c.id });
    entregar(r.blob, `_parte${n}_${String(c.data.numero || c.data.autorNome || c.id).replace(/[^\w.-]+/g, '_').slice(0, 40)}`);
  }
  await setMeta('ultimoBackup', Date.now());
  return { ...geral, partes: n, tamanho: total };
}

function extensao(nome, mime) {
  const m = String(nome || '').match(/\.[a-z0-9]{1,5}$/i);
  if (m) return m[0].toLowerCase();
  if (/pdf/.test(mime || '')) return '.pdf';
  if (/jpe?g/.test(mime || '')) return '.jpg';
  if (/png/.test(mime || '')) return '.png';
  return '';
}

export const LIMITE_NUVEM_BACKUP = 39 * 1024 * 1024;

export async function importarBackup(file) {
  const zip = await JSZip.loadAsync(file);
  const jf = zip.file('backup.json');
  if (!jf) throw new Error('Arquivo não é um backup do GRAHL Campo (falta backup.json).');
  const dados = JSON.parse(await jf.async('string'));
  if (dados.schema !== BACKUP_SCHEMA) throw new Error('Versão de backup não reconhecida.');
  let novos = 0, atualizados = 0, fotos = 0, anexos = 0;
  for (const r of dados.records) {
    const existia = await db.records.get(r.id);
    const { changed } = await mergeIncoming({ ...r, dirty: 0 }, { markDirtyIfLocalNewer: true });
    if (changed) {
      // o que veio do backup precisa subir para a nuvem também
      await db.records.update(r.id, { dirty: 1 });
      existia ? atualizados++ : novos++;
    }
  }
  for (const h of dados.history || []) {
    const { seq, ...rest } = h;
    const dup = await db.history.where('recordId').equals(rest.recordId).filter((x) => x.at === rest.at && x.field === rest.field).first();
    if (!dup) await db.history.add(rest);
  }
  for (const name of Object.keys(zip.files)) {
    const m = name.match(/^fotos\/(.+)\.jpg$/);
    if (!m) continue;
    if ((await db.blobs.get(m[1]))?.blob) continue;
    const blob = await zip.file(name).async('blob');
    const jpeg = new Blob([blob], { type: 'image/jpeg' });
    const { thumb } = await processarFoto(jpeg);
    await db.blobs.put({ id: m[1], blob: jpeg, thumb, uploaded: 0 });
    fotos += 1;
  }
  // anexos: voltam como estão (PDF não passa pelo tratamento de foto); os grandes continuam só no aparelho
  const ij = zip.file('anexos/indice.json');
  const indice = ij ? JSON.parse(await ij.async('string')) : [];
  for (const a of indice) {
    if ((await db.blobs.get(a.id))?.blob) continue;
    const f = zip.file(a.arquivo);
    if (!f) continue;
    const mime = a.mime || 'application/pdf';
    const blob = new Blob([await f.async('blob')], { type: mime });
    await db.blobs.put({ id: a.id, blob, mime, uploaded: a.soLocal || blob.size > LIMITE_NUVEM_BACKUP ? 2 : 0 });
    anexos += 1;
  }
  return { novos, atualizados, fotos, anexos };
}

export function baixarArquivo(blob, nome) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

export function carimbo() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}
