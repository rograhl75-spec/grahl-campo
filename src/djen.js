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
// nome sem acento, em maiúsculas, em palavras ("Rogério Grahl" → ["ROGERIO", "GRAHL"])
const LIGA = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E']);
export const palavrasNome = (n) => v(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z]+/).filter((w) => w && !LIGA.has(w));
// o nome de um destinatário é o do perito: mesmo primeiro e último nome, e os do meio do perito (se houver) na ordem
export function mesmoNome(nomeDest, nomePerito) {
  const a = palavrasNome(nomeDest), b = palavrasNome(nomePerito);
  if (a.length < 2 || b.length < 2 || a[0] !== b[0] || a.at(-1) !== b.at(-1)) return false;
  let j = 0; for (const w of a) if (w === b[j]) j += 1;
  return j === b.length || b.every((w) => a.includes(w));
}
// o nome completo do perito no texto, sem fazer parte de um nome mais longo ("ANDERSON ROGERIO GRAHL" não é "Rogério Grahl")
const ANTES_OK = /(?:^|[\s:;,.()–-])(?:perit[oa]|sr\.?|sra\.?|senhora?|dr\.?|dra\.?|eng(?:enheir[oa])?\.?|expert|nomeio|nomead[oa]|intime-se|intimem-se|intime|o|a|ao|à|como|para|e)\s*$/i;
export function nomeNoTexto(texto, nomePerito) {
  const b = palavrasNome(nomePerito);
  if (b.length < 2) return false;
  const norm = v(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const re = new RegExp(b.join('(?:\\s+(?:de|da|do|das|dos|e)?\\s*|\\s+[A-Za-z]+\\s+)'), 'gi');
  let m;
  while ((m = re.exec(norm))) {
    const antes = norm.slice(Math.max(0, m.index - 40), m.index);
    // início do texto, pontuação ou palavra de tratamento antes: é o perito; outra palavra com inicial maiúscula: é outro nome
    if (!antes.trim() || /[:;,.()–-]\s*$/.test(antes) || ANTES_OK.test(antes) || !/[A-Z][A-Za-z]*\s+$/.test(antes)) return true;
  }
  return false;
}

export function prazoNoTexto(texto = '', nomePerito = '') {
  const t = v(texto).replace(/\s+/g, ' ');
  const m = t.match(/prazo (?:comum )?de (\d{1,3}|[a-zçãéê]+)\s*(?:\([^)]*\))?\s*dias?(\s+[úu]teis|\s+corridos)?/i) || t.match(/\b(?:em|no prazo de) (\d{1,3})\s*(?:\([^)]*\))?\s*dias?(\s+[úu]teis|\s+corridos)?/i);
  const n = m ? (Number(m[1]) || NUM[String(m[1]).toLowerCase()] || 0) : 0;
  const aoPerito = /\bperit[oa]\b|\bexpert\b|assistente t[ée]cnic/i.test(t) || (!!nomePerito && nomeNoTexto(t, nomePerito));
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
    disponibilizacao: disp, publicacao: publicacaoDe(disp), texto: v(g('texto')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
    // só endereço web (nunca "javascript:" vindo da resposta)
    link: /^https?:\/\//i.test(v(g('link'))) ? v(g('link')) : '',
    destinatarios: [...(Array.isArray(x.destinatarios) ? x.destinatarios.map((d) => v(d && (d.nome || d.nomeDestinatario))) : []),
      ...(Array.isArray(x.destinatarioadvogados) ? x.destinatarioadvogados.map((d) => v(d && d.advogado && d.advogado.nome)) : [])].filter(Boolean),
  };
}

// a mesma comunicação vem uma vez por destinatário: une pelo processo, data, tipo e começo do texto
export function semRepetidas(lista = []) {
  const m = new Map();
  for (const x of lista) {
    const k = `${x.digitos}|${x.disponibilizacao}|${x.tipo}|${x.texto.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 300)}`;
    const ja = m.get(k);
    if (ja) ja.destinatarios = [...new Set([...ja.destinatarios, ...(x.destinatarios || [])])];
    else m.set(k, { ...x, destinatarios: [...(x.destinatarios || [])] });
  }
  return [...m.values()];
}

// é para o perito? destinatário com o nome dele, ou o nome/"perito" no texto. Devolve { minha, motivo }
export function paraOPerito(x, nomePerito = '', { processoCadastrado = false } = {}) {
  if (nomePerito && x.destinatarios?.some((d) => mesmoNome(d, nomePerito))) return { minha: true, motivo: 'você é destinatário' };
  if (nomePerito && nomeNoTexto(x.texto, nomePerito)) return { minha: true, motivo: 'cita o seu nome' };
  if (processoCadastrado && /\bperit[oa]\b|\bexpert\b|assistente t[ée]cnic/i.test(x.texto)) return { minha: true, motivo: 'cita o perito' };
  const outros = (x.destinatarios || []).filter(Boolean);
  if (outros.length) return { minha: false, motivo: `destinatário: ${outros.slice(0, 3).join(', ')}${outros.length > 3 ? '…' : ''}` };
  if (/pauta|ata de sess/i.test(x.tipo)) return { minha: false, motivo: `${x.tipo.toLowerCase()} sem citar o perito` };
  return { minha: false, motivo: 'não cita o perito nem o seu nome' };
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
