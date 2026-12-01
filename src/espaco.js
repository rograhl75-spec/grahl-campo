// Espaço do aparelho: aviso perto do limite e liberação dos arquivos de casos encerrados que já estão na nuvem
// (fotos, PDFs e áudios). Fica a miniatura das fotos; o arquivo volta a ser baixado da nuvem quando for aberto.
import { db } from './db.js';

export async function estadoEspaco() {
  try {
    const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : {};
    const pct = est.quota ? (est.usage / est.quota) * 100 : NaN;
    return { uso: est.usage || 0, cota: est.quota || 0, pct };
  } catch { return { uso: 0, cota: 0, pct: NaN }; }
}

export const FASES_ENCERRADAS = ['Concluído', 'Arquivado'];

// o que pode ser liberado: arquivos já na nuvem (uploaded 1) de fotos e anexos de casos encerrados
export async function liberaveis() {
  const casos = (await db.records.where('kind').equals('caso').toArray()).filter((c) => FASES_ENCERRADAS.includes(c.data.fase));
  const ids = new Set(casos.map((c) => c.id));
  const recs = (await db.records.toArray()).filter((r) => ids.has(r.caseId) && (r.kind === 'foto' || r.kind === 'anexo'));
  const out = [];
  let bytes = 0;
  for (const r of recs) {
    const b = await db.blobs.get(r.id);
    if (!b?.blob || b.uploaded !== 1) continue;
    out.push(r.id); bytes += b.blob.size || 0;
  }
  return { ids: out, bytes, casos: casos.length };
}

export async function liberarEncerrados() {
  const { ids, bytes } = await liberaveis();
  for (const id of ids) {
    const b = await db.blobs.get(id);
    if (!b?.blob || b.uploaded !== 1) continue;
    await db.blobs.put({ ...b, blob: null, liberado: 1 });
  }
  return { n: ids.length, bytes };
}
