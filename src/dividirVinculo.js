// Divide um vínculo em duas fases (mudança de função na mesma empresa): a fase nova começa na data informada,
// com o novo cargo/CBO, e herda o resto (empresa, CNPJ, fonte, atividades, entrevista, paradigmas). Afastamentos
// vão para a fase em que caem (o que atravessa a data é partido). Postos ligados ao vínculo passam às duas fases,
// e o posto cujo nome fala só de uma das funções (ex.: "Cobrador" × "Motorista") fica só com a fase dela.
import { db, createRecord, updateFields } from './db.js';

const iso = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) ? x : '');
const br = (s) => s.split('-').reverse().join('/');
const dia = (s, n) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const sem = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// afastamentos "13/11/2025 a 11/01/2026 – B31", um por linha, partidos na data
export function partirAfastamentos(txt = '', data) {
  const antes = [], depois = [];
  for (const l of String(txt).split('\n').map((x) => x.trim()).filter(Boolean)) {
    const m = l.match(/(\d{2})\/(\d{2})\/(\d{4})\s*a\s*(\d{2})\/(\d{2})\/(\d{4})(.*)$/);
    if (!m) { antes.push(l); continue; }
    const ini = `${m[3]}-${m[2]}-${m[1]}`, fim = `${m[6]}-${m[5]}-${m[4]}`, resto = m[7] || '';
    if (fim < data) antes.push(l);
    else if (ini >= data) depois.push(l);
    else { antes.push(`${br(ini)} a ${br(dia(data, -1))}${resto}`); depois.push(`${br(data)} a ${br(fim)}${resto}`); }
  }
  return { antes: antes.join('\n'), depois: depois.join('\n') };
}

// o que muda em cada fase (puro, para testar)
export function planoDivisao(d = {}, { data, cargo = '', cbo = '', funcao = '', cargoAntes = '', cboAntes = '' } = {}) {
  if (!iso(data)) throw new Error('Informe a data em que começa a nova função.');
  if (!iso(d.inicio)) throw new Error('O vínculo não tem data de início.');
  if (data <= d.inicio) throw new Error(`A data precisa ser depois do início do vínculo (${br(d.inicio)}).`);
  if (iso(d.fim) && data > d.fim) throw new Error(`A data precisa ser até o fim do vínculo (${br(d.fim)}).`);
  if (!String(cargo).trim()) throw new Error('Informe o cargo / função da nova fase.');
  const af = partirAfastamentos(d.afastamentos, data);
  // a fase que termina pode ganhar o cargo próprio (ex.: "Motorista e cobrador" → "Cobrador de ônibus")
  const antiga = { fim: dia(data, -1), fimAberto: false, afastamentos: af.antes, ...(String(cargoAntes).trim() ? { cargo: cargoAntes.trim() } : {}), ...(String(cboAntes).trim() ? { cbo: cboAntes.trim() } : {}) };
  const nova = { ...d, inicio: data, cargo: cargo.trim(), funcao: funcao.trim(), cbo: cbo.trim() || (d.cbo || ''), afastamentos: af.depois,
    notas: [d.notas, `Fase criada ao dividir o vínculo em ${br(data)} (mudança de função; antes: ${d.cargo || '?'}).`].filter(Boolean).join('\n') };
  delete nova.ordem;
  return { antiga, nova };
}

// postos: ligados às duas fases; o que fala só de uma função fica com a fase dela
export function postoServe(nomePosto, cargo) {
  const n = sem(nomePosto), c = sem(cargo);
  const funcoes = ['cobrador', 'motorista', 'ajudante', 'operador', 'auxiliar', 'tecnico', 'mecanico', 'soldador', 'eletricista'];
  const doPosto = funcoes.filter((f) => n.includes(f));
  if (doPosto.length !== 1) return true; // nenhuma ou várias funções no nome: serve às duas fases
  return c.includes(doPosto[0]);
}

export async function dividirVinculo(id, opcoes) {
  const r = await db.records.get(id);
  if (!r || r.deleted) throw new Error('Vínculo não encontrado.');
  const { antiga, nova } = planoDivisao(r.data, opcoes);
  const criado = await createRecord('periodo', r.caseId, { ...nova, ordem: (Number(r.data.ordem) || 0) + 0.5 });
  await updateFields(id, antiga);
  // postos do caso ligados a este vínculo
  const postos = (await db.records.where('[caseId+kind]').equals([r.caseId, 'posto']).toArray()).filter((p) => !p.deleted);
  let ajustados = 0;
  for (const p of postos) {
    const vs = Array.isArray(p.data.vinculos) ? p.data.vinculos : [];
    if (!vs.includes(id)) continue;
    const lista = vs.filter((x) => x !== id);
    if (postoServe(p.data.nome, antiga.cargo || r.data.cargo)) lista.push(id);
    if (postoServe(p.data.nome, nova.cargo)) lista.push(criado.id);
    await updateFields(p.id, { vinculos: lista.length ? lista : [id, criado.id] });
    ajustados += 1;
  }
  return { novoId: criado.id, ajustados, fimAntiga: antiga.fim };
}
