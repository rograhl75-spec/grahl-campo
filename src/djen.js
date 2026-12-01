// ======================================================================
// Intimações no Diário de Justiça Eletrônico Nacional (DJEN – Comunica PJe): consulta pública, feita do aparelho
// do perito (a API só responde a acessos do Brasil). Para cada comunicação: o processo, a data de disponibilização,
// a data da publicação (1º dia útil seguinte – Lei 11.419/2006, art. 4º, § 3º), o texto e o prazo achado no texto.
// Sem resposta da API (rede, bloqueio do navegador), o texto da intimação pode ser colado no caso.
// ======================================================================
import { ehDiaUtil, emRecesso } from './prazos.js';

const API = 'https://comunicaapi.pje.jus.br/api/v1/comunicacao';
export const SITE_DJEN = 'https://comunica.pje.jus.br/';
const v = (x) => (x === undefined || x === null ? '' : String(x).trim());
export const soDigitos = (x) => v(x).replace(/\D/g, '');
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const soma = (s, n) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };
const dataIso = (x) => { const s = v(x); const m = s.match(/(\d{4})-(\d{2})-(\d{2})/) || s.match(/(\d{2})\/(\d{2})\/(\d{4})/); return !m ? '' : m[1].length === 4 ? `${m[1]}-${m[2]}-${m[3]}` : `${m[3]}-${m[2]}-${m[1]}`; };

// publicação = 1º dia útil seguinte à disponibilização; o prazo corre do dia útil seguinte à publicação
export function publicacaoDe(disponibilizacao) {
  let d = dataIso(disponibilizacao);
  if (!d) return '';
  do { d = soma(d, 1); } while (!ehDiaUtil(d) || emRecesso(d));
  return d;
}

// prazo citado no texto da intimação ("no prazo de 5 (cinco) dias úteis", "em 15 dias") e se é dirigida ao perito
const NUM = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, 'três': 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, quinze: 15, vinte: 20, trinta: 30 };
export function prazoNoTexto(texto = '', nomePerito = '') {
  const t = v(texto).replace(/\s+/g, ' ');
  const m = t.match(/prazo (?:comum )?de (\d{1,3}|[a-zçãéê]+)\s*(?:\([^)]*\))?\s*dias?(\s+[úu]teis|\s+corridos)?/i) || t.match(/\b(?:em|no prazo de) (\d{1,3})\s*(?:\([^)]*\))?\s*dias?(\s+[úu]teis|\s+corridos)?/i);
  const n = m ? (Number(m[1]) || NUM[String(m[1]).toLowerCase()] || 0) : 0;
  const sobrenome = v(nomePerito).split(/\s+/).filter((x) => x.length > 3).slice(-1)[0] || '';
  const aoPerito = /\bperit[oa]\b|\bexpert\b|assistente t[ée]cnic/i.test(t) || (sobrenome && new RegExp(sobrenome, 'i').test(t));
  // o que fazer: a frase que contém o prazo, curta
  let oque = '';
  if (m) { const i = t.toLowerCase().indexOf(m[0].toLowerCase()); oque = t.slice(Math.max(0, t.lastIndexOf('.', i) + 1), t.indexOf('.', i) > 0 ? t.indexOf('.', i) : i + 160).trim().slice(0, 180); }
  return { dias: n || '', uteis: !(m && /corridos/i.test(m[2] || '')), aoPerito, oque };
}

function normalizar(x) {
  const g = (...ks) => { for (const k of ks) if (x[k] !== undefined && x[k] !== null && v(x[k])) return x[k]; return ''; };
  const disp = dataIso(g('data_disponibilizacao', 'dataDisponibilizacao', 'datadisponibilizacao'));
  return {
    id: v(g('id', 'hash', 'idComunicacao')) || `${soDigitos(g('numero_processo', 'numeroProcesso', 'numeroprocessocommascara'))}-${disp}-${v(g('texto')).length}`,
    processo: v(g('numeroprocessocommascara', 'numero_processo', 'numeroProcesso')), digitos: soDigitos(g('numero_processo', 'numeroProcesso', 'numeroprocessocommascara')),
    tribunal: v(g('siglaTribunal', 'sigla_tribunal')), tipo: v(g('tipoComunicacao', 'tipo_comunicacao', 'tipoDocumento')), orgao: v(g('nomeOrgao', 'nome_orgao')),
    disponibilizacao: disp, publicacao: publicacaoDe(disp), texto: v(g('texto')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), link: v(g('link')),
  };
}

// consulta (um processo, ou pelo nome); devolve a lista normalizada; erro de rede/bloqueio sobe com mensagem clara
export async function buscarDjen({ numeroProcesso = '', nomeParte = '', desde = '', ate = '' } = {}) {
  const q = new URLSearchParams();
  if (numeroProcesso) q.set('numeroProcesso', soDigitos(numeroProcesso));
  if (nomeParte) q.set('nomeParte', nomeParte);
  if (desde) q.set('dataDisponibilizacaoInicio', desde);
  if (ate) q.set('dataDisponibilizacaoFim', ate);
  q.set('pagina', '1'); q.set('itensPorPagina', '100');
  let r;
  try { r = await fetch(`${API}?${q}`, { headers: { Accept: 'application/json' } }); } catch (e) {
    throw new Error('A consulta ao DJEN não respondeu neste aparelho (rede ou bloqueio do navegador). Abra o site do DJEN e cole o texto da intimação no caso (Datas e prazos → Colar intimação).');
  }
  if (!r.ok) throw new Error(`O DJEN recusou a consulta (${r.status}). Tente mais tarde, ou abra o site do DJEN e cole o texto da intimação no caso.`);
  const j = await r.json();
  const itens = Array.isArray(j) ? j : j.items || j.itens || j.content || j.data || [];
  return itens.map(normalizar);
}
