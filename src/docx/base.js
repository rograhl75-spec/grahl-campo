import { categoriaDoVinculo } from '../enquadramento.js';
import { db, caseChildren } from '../db.js';
import { revisarCampo } from '../ortografia.js';
import { empresaLimpa } from '../nomes.js';
import { herdarDoAnterior } from '../heranca.js';
import { acentuar } from '../ortografia.js';
import { resumoMedicao, calculados } from '../medicoes.js';
import { nen, num, fmt, fatorQ, doseJornada, horasDia, fmtHoras } from '../calc.js';
import { ORIGEM_QUESITO, contextoLegal, ehSuplementar , reuEhInss, localVistoria, vistoriasDoCaso, datasDasVistorias, variasVistorias, semDocsEmpresa } from '../schema.js';
import { tempoConducao } from './penosidade.js';
import { Doc, p, run, rich, montarDocx, ordinalDia1, FONTES_EMBUTIDAS, M, semRevisao, emissaoIso } from './ooxml.js';
import { nenParaJornada, certificadoVencido, rotuloParadigma, citacaoDe, num as numP, vibracaoDoParadigma, semNotas, deTerceiro, fonteDosParadigmas } from '../paradigmas.js';

export const PERFIL_ID = 'perfil';

export function dataBR(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
}
export function dataHoraBR(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function menosCincoAnos(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  // 29/02 de ano bissexto → 28/02 do ano sem o dia 29
  const ano = Number(m[1]) - 5, mes = Number(m[2]);
  const ultimo = new Date(ano, mes, 0).getDate();
  return `${String(Math.min(Number(m[3]), ultimo)).padStart(2, '0')}/${m[2]}/${ano}`;
}
// data de hoje no fuso do aparelho (toISOString é UTC: depois das 21 h em Brasília daria o dia seguinte)
export function hojeLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// comparação única com o limite: arredonda para 1 casa (a mesma exibida nos quadros) e exige superar
// compara com o limite na casa decimal exibida (1 casa no ruído; 2 na vibração), para o texto e o resultado baterem
export const superaLimite = (x, lim, casas = 1) => isFinite(x) && Math.round(x * 10 ** casas) / 10 ** casas > lim;
// prefixo do quesito sem repetir a numeração que o próprio texto já traz ("1) …", "a) …")
export function prefixoQuesito(q, sep = ') ') {
  const texto = String(q.data.texto || '').trim();
  const num = String(q.data.numero || '').trim();
  if (!num) return '';
  const lider = ((texto.match(/^\(?([0-9]+|[a-z]|[ivx]+)\s*[).\-–]/i) || [])[1] || '').toLowerCase();
  const partes = num.toLowerCase().split(/[-.\s]+/).filter(Boolean);
  if (lider && partes.includes(lider)) return partes.length > 1 && lider === partes[partes.length - 1] ? `${partes.slice(0, -1).join('.')}.` : '';
  return `${num}${sep}`;
}
const v = (x) => (x === undefined || x === null ? '' : String(x).trim());
export const ou = (x, pend) => (v(x) ? v(x) : `[[${pend}]]`);

export function limpaRefsPdf(t) {
  if (typeof t !== 'string' || !/Parte\s+\d|\d{4}-\d{2}-\d{2}|\(pp?\.\s*\d/.test(t) || /^\d{4}-\d{2}-\d{2}/.test(t.trim())) return t;
  return t
    .replace(/,?\s*Parte\s+\d+,?\s+(?:pp?\.|p[áa]g(?:inas?)?\.?)\s*\d+(?:\s*[-–]\s*\d+)?(?:\s*(?:,|e)\s*\d+(?:\s*[-–]\s*\d+)?)*/gi, '')
    .replace(/,?\s*Parte\s+\d+\b/gi, '')
    .replace(/\s*\(pp?\.\s*\d+(?:\s*[-–]\s*\d+)?\)/g, '')
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1')
    .replace(/\(\s*[,;–-]\s*/g, '(').replace(/\s*[,;]\s*\)/g, ')').replace(/\(\s*\)/g, '')
    .replace(/[ \t]+([,;.)])/g, '$1').replace(/([,;])\s*([,;])/g, '$1').replace(/[ \t]{2,}/g, ' ').trim();
}
// Texto pronto para o laudo: tira as anotações de trabalho que vêm da entrevista ou do pré-relatório
// (minutagem da gravação, "transcrição …", "transcrito como …", "(ver …)", "~" de aproximação, aspas simples)
// e transforma a nota entre colchetes simples ("[data a confirmar]") em pendência marcada ([[…]]).
// Com docsEmpresa = "Somente referência", tira também as citações do PGR, LTCAT, PCMSO… da empresa.
const SIGLAS_DOC = '(?:PGR|PPRA|PCMSO|LTCAT|PCMAT|AET)';
const RE_PAR_DOC = new RegExp(`\\s*\\([^()]*\\b${SIGLAS_DOC}\\b[^()]*\\)`, 'g');
const RE_CAB_DOC = new RegExp(`(^|[\\n:;.]\\s*|\\)\\s*)(?:(?:o|a)\\s+)?${SIGLAS_DOC}(?:\\s+\\d{4}(?:\\s*[–-]\\s*\\d{4})?)?(?:\\s+e\\s+(?:(?:o|a)\\s+)?${SIGLAS_DOC}(?:\\s+\\d{4}(?:\\s*[–-]\\s*\\d{4})?)?)*\\s*[–-]\\s+`, 'g');
const RE_CONF_DOC = new RegExp(`,?\\s*(?:conforme|segundo|de acordo com|cf\\.)\\s+(?:(?:o|a)\\s+)?${SIGLAS_DOC}\\b[^,.;)\\n]*`, 'gi');
function partesForaDeParenteses(t) {
  const out = []; let nivel = 0; let atual = '';
  for (const ch of String(t)) {
    if (ch === '(') nivel += 1; else if (ch === ')') nivel = Math.max(0, nivel - 1);
    if (!nivel && (ch === ';' || ch === ',')) { out.push(atual.trim()); atual = ''; } else atual += ch;
  }
  out.push(atual.trim());
  return out.filter(Boolean);
}
export function limpaTextoLaudo(t, { semDocs = false, campo = '' } = {}) {
  if (typeof t !== 'string' || !t.trim()) return t;
  let s = t;
  s = s.replace(/\s*\((?:\d{1,2}:)?\d{2}:\d{2}:\d{2}(?:\s*(?:[–-]|a)\s*(?:\d{1,2}:)?\d{2}:\d{2}:\d{2})?\)/g, '');
  s = s.replace(/\s*\([^()]*\btranscri(?:ção|cao|ções)\b[^()]*\)/gi, '');
  s = s.replace(/,?\s*transcrit[oa]s? como\s*['"‘“][^'"’”]{1,40}['"’”]/gi, '');
  s = s.replace(/\s*\(ver\s+[^()]{1,60}\)/gi, '');
  // minutagem da entrevista ("entrevista 00:19:48", "entrevista 00:18:59–00:19:48: \"Isso é o R11\"") e "transcrição de 23/10/2026"
  s = s.replace(/\b(entrevistas?)\s+(?:\d{1,2}:)?\d{2}:\d{2}(?::\d{2})?(?:\s*[–-]\s*(?:\d{1,2}:)?\d{2}:\d{2}(?::\d{2})?)?(?::\s*["“][^"”]{1,80}["”])?/gi, '$1');
  s = s.replace(/\btranscrição(?:\s+de)?\s+(?=\d{2}\/\d{2}\/\d{4})/gi, 'entrevista de ');
  s = s.replace(/(^|[\s(–-])~\s*(?=\d)/g, '$1cerca de ');
  // "07/1997 a:" (fim em aberto sem data) → "07/1997 em diante:"; "[, ]" de edição de citação → ","
  s = s.replace(/(\b\d{2}\/\d{4}|\b\d{4})\s+a\s*:/g, '$1 em diante:').replace(/\s*\[\s*,\s*\]\s*/g, ', ');
  // nota de trabalho entre colchetes simples → pendência marcada; reticências de citação ([...]) ficam
  s = s.replace(/(^|[^\[])\[(?!\[)([^\[\]\n]{2,120})\](?!\])/g, (m, pre, dentro) => (/^\s*(\.\.\.|…)\s*$/.test(dentro) ? m
    : /confirm|confer|verific|pendente|a definir|\?|data|preencher/i.test(dentro) ? `${pre}[[${dentro.trim()}]]` : m));
  // aspas simples em volta de palavras ('fresa') → aspas duplas
  s = s.replace(/(^|[\s(;:,])'([^'\n]{1,300}?)'(?=[\s).;:,!?]|$)/g, '$1"$2"');
  if (semDocs) {
    const temDoc = (x) => new RegExp(`\\b${SIGLAS_DOC}\\b`).test(x);
    // lista (fonte, setor): corta nos separadores fora de parênteses ("PGR 2026 (itens 11–12, 16)" é um item só)
    s = s.replace(RE_PAR_DOC, '');
    if (campo === 'fonte' || campo === 'setor') s = partesForaDeParenteses(s).filter((x) => !temDoc(x)).join('; ');
    s = s.replace(RE_CONF_DOC, '').replace(RE_CAB_DOC, '$1');
    // frase que ainda cita o documento ("O PGR 2026 recomenda…"): sai inteira
    s = s.split(/(?<=[.!?])\s+(?=\p{Lu})/u).filter((f) => !temDoc(f)).join(' ');
  }
  return s.replace(/[ \t]+([,;.)])/g, '$1').replace(/\(\s*\)/g, '').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+|[ \t]+$/gm, '').trim();
}
const NAO_LIMPA = new Set(['inicio', 'fim', 'cnpj', 'cas', 'cbo', 'expInicio', 'expFim', 'notas', 'vistoriaInicio', 'vistoriaFim', 'horaInicio', 'horaFim']);
// também revisa o texto digitado: acentos, crase em horários e linhas de instrução ao app (src/ortografia.js)
const limpaDados = (o, { semDocs = false } = {}) => {
  const out = {};
  for (const [k, val0] of Object.entries(o || {})) {
    const val = typeof val0 === 'string' && !NAO_LIMPA.has(k) && !/^ciente_/.test(k) ? limpaTextoLaudo(val0, { semDocs, campo: k }) : val0;
    const novo = revisarCampo(k, limpaRefsPdf(val));
    out[k] = novo;
    // o campo tinha só instruções ao app: fica vazio no texto, mas conta como respondido
    if (typeof val === 'string' && val.trim() && typeof novo === 'string' && !novo.trim()) out[`${k}Instrucao`] = val;
  }
  return out;
};

// arquivos que não puderam ser lidos na última geração (apêndices, anexos, ART, certificados): nome e motivo, para o aviso
let FALHAS_ARQ = [];
export const falhasDeArquivos = () => [...FALHAS_ARQ];
const falhou = (nome, e) => { FALHAS_ARQ.push(`${nome || 'arquivo'} – ${String(e?.message || e || 'erro').replace(/\s+/g, ' ').slice(0, 140)}`); };

export async function carregar(caseId) {
  FALHAS_ARQ = [];
  const caso = await db.records.get(caseId);
  if (!caso) throw new Error('Caso não encontrado.');
  const kinds = ['quesito', 'periodo', 'documento', 'epi', 'posto', 'medicao', 'foto', 'agenteAvaliado', 'fds'];
  const [quesitos, periodos, documentos, epis, postos, medicoes, fotos, agentes, produtos] = await Promise.all(kinds.map((k) => caseChildren(caseId, k)));
  const equipamentos = (await db.records.where('kind').equals('equip').toArray()).filter((e) => !e.deleted)
    .sort((a, b) => (a.data.ordem || 0) - (b.data.ordem || 0));
  // código do paradigma sem diferença de maiúsculas e espaços ("m07 " = "M07")
  const normCod = (k) => String(k ?? '').trim().toUpperCase();
  class MapaCodigos extends Map { get(k) { return super.get(normCod(k)); } has(k) { return super.has(normCod(k)); } }
  const paradigmas = new MapaCodigos((await db.records.where('kind').equals('paradigma').toArray()).filter((r) => !r.deleted && String(r.data.codigo || '').trim()).map((r) => [normCod(r.data.codigo), r]));
  const quimicos = (await db.records.where('kind').equals('quimico').toArray()).filter((r) => !r.deleted);
  const cfgPar = await db.records.get('cfg-paradigmas');
  const perfilRec = await db.records.get(PERFIL_ID);
  const perfil = { ...PERFIL_PADRAO, ...(perfilRec ? perfilRec.data : {}) };
  // número da ART escolhida no caso, quando o campo "art" do caso está vazio
  if (caso.data.artId && !v(caso.data.art)) {
    const a = await db.records.get(caso.data.artId);
    if (a && !a.deleted && v(a.data.numero)) caso.data = { ...caso.data, art: a.data.numero };
  }
  // duplicados de extrações repetidas não entram nos documentos
  const pers = unicos(periodos, (x) => [normTxt(x.empresa).slice(0, 30), x.inicio, x.fim]);
  pers.sort((a, b) => String(a.data.inicio || '').localeCompare(String(b.data.inicio || '')));
  // medição repetida: fica a mais recente (a última extração costuma ser a mais completa)
  // medição sem nenhum valor (aberta e não preenchida) não entra: senão ela seria a "medição representativa" do posto
  const comValor = (x) => ['lavg', 'nen', 'dose', 'aren', 'vdv', 'tbn', 'tg', 'ibutgLido', 'valor'].some((k) => v(x[k]));
  // o posto entra na chave pelo "nome-base" (as duas primeiras palavras, o mesmo critério dos postos repetidos abaixo):
  // a mesma dosimetria em postos diferentes (motorista e cobrador no mesmo ônibus) não é repetição; em dois postos
  // repetidos por extrações seguidas ("Scania 113" e "Scania 113 H"), é
  const basePosto = new Map(postos.map((p) => [p.id, normTxt(p.data.nome).split(' ').slice(0, 2).join(' ')]));
  const meds = unicos(medicoes.filter((m) => comValor(m.data)), (x) => [basePosto.get(x.postoId) ?? x.postoId ?? '', x.agente, x.lavg, x.dose, x.aren, x.vdv, x.tbn, x.valor, x.dataMedicao, x.horaInicio], true);
  const comMed = new Set(meds.map((m) => m.data.postoId));
  // posto sem medição que repete o veículo/posto de outro com medição = duplicado
  const chaveP = (x) => normTxt(x.nome).split(' ').slice(0, 2).join(' ');
  const psts = postos.filter((ps) => comMed.has(ps.id) || !postos.some((o) => o !== ps && comMed.has(o.id) && chaveP(o.data) === chaveP(ps.data)))
    .map((ps) => ({ ...ps, data: { ...ps.data } }));
  for (const ps of psts) { // completa o posto mantido com o que só o repetido tinha
    for (const o of postos) if (!psts.some((k) => k.id === o.id) && chaveP(o.data) === chaveP(ps.data)) {
      for (const [c, val] of Object.entries(o.data)) if (!v(ps.data[c]) && v(val)) ps.data[c] = val;
    }
  }
  // referências internas aos arquivos PDF (Parte N, p. X) e datas ISO no meio do texto não vão para o documento
  const semDocs = semDocsEmpresa(caso.data);
  const limpa = (lst) => lst.map((r) => ({ ...r, data: limpaDados(r.data, { semDocs }) }));
  const dados = { id: caseId, c: limpaDados(caso.data, { semDocs }), quesitos: limpa(quesitos), periodos: limpa(herdarDoAnterior(pers)), documentos: limpa(documentos), epis, postos: limpa(psts), agentes: limpa(agentes.filter((a) => v(a.data.nome))).sort((a, b) => (a.data.ordem ?? a.createdAt ?? 0) - (b.data.ordem ?? b.createdAt ?? 0)), medicoes: meds, fotos, equipamentos, perfil, paradigmas, quimicos,
    // produtos (FDS): o texto livre (uso, observações) passa pela mesma limpeza ("~2004" → "cerca de 2004")
    produtos: produtos.filter((p) => v(p.data.nome)).map((p) => ({ ...p, data: { ...p.data, uso: limpaTextoLaudo(p.data.uso, { semDocs }), observacoes: limpaTextoLaudo(p.data.observacoes, { semDocs }) } })).sort((a, b) => (a.data.ordem ?? a.createdAt ?? 0) - (b.data.ordem ?? b.createdAt ?? 0)),
    regraCertMeses: Number((cfgPar && cfgPar.data.regraCertMeses) || 24) };
  // nomes próprios do caso (empresas, pessoas, cidades dos trajetos) não são sublinhados pelo corretor do Word
  const nomes = [dados.c.autorNome, dados.c.reuNome, perfil.nome, ...dados.periodos.flatMap((r) => [r.data.empresa, empresaLimpa(r.data.empresa), r.data.vias, r.data.cargo])]
    .filter(Boolean).join(' ').match(/[A-ZÀ-Ý][\p{L}'’-]+/gu) || [];
  // a mesma palavra como sai nos quadros: "CLOPAN" → "Clopan"
  semRevisao([...nomes, ...nomes.map((w) => w.charAt(0) + w.slice(1).toLowerCase()), ...nomes.map((w) => w.toUpperCase())]);
  // nomes próprios citados nas atividades, no local e nas fontes (clientes, marcas, cidades: Grammer, Electrolux, Pentamix…)
  const livres = [...dados.periodos.flatMap((r) => [r.data.atividades, r.data.profissiografia, r.data.local, r.data.fonte]),
    ...dados.agentes.flatMap((a) => [a.data.fonte, a.data.circunstancias, a.data.efeitos, a.data.limites])].filter(Boolean).join(' ');
  semRevisao((livres.match(/(?<=\s|\(|^)[A-ZÀ-Ý][\p{L}'’-]{1,}/gu) || []).filter((w) => !/^(Até|A|O|Os|As|Em|No|Na|Nos|Nas|De|Do|Da|Com|Para|Por|Sem|Uso)$/.test(w)));
  // fichas das FDS: produto, fabricante e componentes (marcas, siglas e nomes químicos longos)
  const fds = dados.produtos.flatMap((p) => [p.data.nome, p.data.fabricante, p.data.revisao, p.data.uso, p.data.s2Classificacao, p.data.s2FrasesH, p.data.s3Componentes, p.data.s8Limites, p.data.s8Engenharia, p.data.s8Epi, p.data.s9Estado, p.data.observacoes]).filter(Boolean).join(' ');
  semRevisao((fds.match(/[\p{L}][\p{L}-]{1,}/gu) || []).filter((w) => /[A-Z].*[A-Z]|^[A-Z][a-z]+[A-Z]|^\p{L}{12,}$/u.test(w) || /^[A-ZÀ-Ý]/.test(w)));
  // componentes da seção 3 (nomes químicos): todas as palavras longas
  semRevisao(dados.produtos.flatMap((p) => String(p.data.s3Componentes || '').match(/\p{L}{8,}/gu) || []));
  // nomes de produtos e substâncias dos agentes avaliados (formocresol, TEGDMA…): o dicionário do Word não os tem
  semRevisao(dados.agentes.flatMap((a) => String(a.data.nome || '').match(/[\p{L}][\p{L}-]{3,}/gu) || []).filter((w) => /[A-Z]{2,}|[a-z]{9,}/.test(w)));
  // ordem cronológica: cada posto/veículo vai para a posição do primeiro vínculo que representa
  const ordemP = new Map(dados.postos.map((ps) => [ps.id, (periodosDoPosto(ps, dados)[0] || {}).data?.inicio || '9999']));
  dados.postos.sort((a, b) => ordemP.get(a.id).localeCompare(ordemP.get(b.id)) || (a.data.ordem ?? a.createdAt) - (b.data.ordem ?? b.createdAt));
  const posP = new Map(dados.postos.map((ps, i) => [ps.id, i]));
  meds.sort((a, b) => (posP.get(a.data.postoId) ?? 99) - (posP.get(b.data.postoId) ?? 99) || String(a.data.dataMedicao || '').localeCompare(String(b.data.dataMedicao || '')));

  // PPP: o que o app deduz quando o campo está vazio – todos os vínculos de contribuinte individual = o próprio segurado
  // emite (com o nome dele); NIT do campo "CPF / NIT" do segurado quando ele traz um NIT
  {
    const c = dados.c;
    const cis = dados.periodos.length && dados.periodos.every((r) => /Contribuinte individual/i.test(categoriaDoVinculo(r)));
    if (!v(c.pppEmitente) && cis) dados.c = { ...c, pppEmitente: 'Próprio segurado (contribuinte individual)', pppEmitenteDeduzido: true };
    if (!v(dados.c.pppEmitenteNome) && /Pr[oó]prio/.test(dados.c.pppEmitente || '') && v(c.autorNome)) dados.c = { ...dados.c, pppEmitenteNome: c.autorNome };
    const nit = String(c.autorCpf || '').match(/\b\d{3}\.?\d{5}\.?\d{2}-?\d\b/);
    if (!v(dados.c.pppNit) && nit) dados.c = { ...dados.c, pppNit: nit[0] };
  }
  return dados;
}

export const normTxt = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// mantém o primeiro de cada grupo, completando os campos vazios com os dos repetidos
function unicos(lista, chave, maisRecente = false) {
  const mapa = new Map();
  for (const r of [...lista].sort((a, b) => (maisRecente ? -1 : 1) * (a.createdAt - b.createdAt))) {
    const k = JSON.stringify(chave(r.data).map((x) => String(x ?? '').trim()));
    const ja = mapa.get(k);
    if (!ja) { mapa.set(k, { ...r, data: { ...r.data } }); continue; }
    for (const [c, val] of Object.entries(r.data)) if (!v(ja.data[c]) && v(val)) ja.data[c] = val;
  }
  return [...mapa.values()];
}

// Vínculos que um posto/veículo representa: pelo nome da empresa ou pelas datas citadas no posto
export function periodosDoPosto(ps, dados) {
  // 1º: vínculos marcados no posto (aba Campo); 2º: nome da empresa ou datas no nome do posto;
  // 3º: um só posto e um só vínculo → ligados
  const marcados = Array.isArray(ps.data.vinculos) ? ps.data.vinculos : [];
  if (marcados.length) return dados.periodos.filter((r) => marcados.includes(r.id));
  if (dados.postos.length === 1 && dados.periodos.length === 1 && !dados.postos.some((x) => (x.data.vinculos || []).length)) return dados.periodos.slice();
  const txt = normTxt(`${ps.data.nome} ${ps.data.descricao || ''} ${ps.data.infoEmpresa || ''}`);
  const datas = (`${ps.data.nome} ${ps.data.descricao || ''}`.match(/\d{4}-\d{2}-\d{2}/g) || []);
  return dados.periodos.filter((r) => {
    const palavras = normTxt(r.data.empresa).split(' ').filter((w) => w.length >= 5 && !['transportes', 'transporte', 'industria', 'comercio', 'rodoviarios', 'papeis', 'ltda'].includes(w));
    if (palavras.length && txt.includes(palavras[0])) return true;
    return datas.some((d) => d >= (r.data.inicio || '') && d <= (r.data.fim || '9999'));
  });
}
export function postosDoPeriodo(r, dados) {
  return dados.postos.filter((ps) => periodosDoPosto(ps, dados).includes(r));
}
export const nomeCurto = (nome) => String(nome || 'Posto').split(/\s+[–-]\s+(?=paradigma|zona|aplicado)/i)[0].trim();


export const PERFIL_PADRAO = {
  nome: 'ROGÉRIO GRAHL',
  titulos: 'Engenheiro Químico e Engenheiro de Segurança do Trabalho',
  crea: 'CREA-SC nº 10392239/D',
  vistoCrea: 'visto CREA-PR nº 081075',
  cidade: 'Londrina/PR',
};

export function credencial(perfil) {
  return [perfil.crea, perfil.vistoCrea].filter(Boolean).join(' – ');
}
// registros no Conselho Regional de Química (engenheiro químico): sai abaixo do CREA na capa e na assinatura
export function registrosCrq(perfil = {}) {
  const n = (x) => String(x || '').trim().replace(/^(CRQ[^\d]*)?(n[º°o.]\s*)?/i, '');
  return [perfil.crqSp && `CRQ-IV nº ${n(perfil.crqSp)}`, perfil.crqPr && `CRQ-IX nº ${n(perfil.crqPr)}`].filter(Boolean).join(' – ');
}

// Rótulos das partes conforme a matéria
export function partes(c) {
  // extrajudicial: não há processo – trabalhador ou segurado e empresa
  if (c.tipoAtuacao === 'Extrajudicial') {
    const prevX = contextoLegal(c).prev === true;
    const t = prevX ? 'Segurado' : 'Trabalhador';
    return { autor: t, reu: 'Empresa', autorCurto: t, reuCurto: 'Empresa', trab: false, prev: prevX, extra: true };
  }
  const trab = (c.materia === 'Trabalhista' || c.justica === 'Justiça do Trabalho') && !(reuEhInss(c) && c.justica !== 'Justiça do Trabalho');
  // prev = finalidade de tempo especial (legislação previdenciária); acidentária só muda os rótulos
  const prev = contextoLegal(c).prev === true;
  const inss = prev || c.materia === 'Acidentária';
  return {
    autor: trab ? 'Reclamante' : inss ? 'Autor' : 'Requerente',
    reu: trab ? 'Reclamada' : inss ? 'Réu' : 'Requerido(a)',
    autorCurto: trab ? 'Reclamante' : inss ? 'Autor' : 'Requerente',
    reuCurto: trab ? 'Reclamada' : inss ? 'INSS' : 'Requerido(a)',
    trab, prev,
  };
}

// artigos conforme a parte: "o Reclamante", "a Reclamada", "o Autor", "o INSS"
export function art(nome) {
  const fem = /Reclamada|Requerida|Empresa/.test(nome || '');
  return { o: fem ? 'a' : 'o', pelo: fem ? 'pela' : 'pelo', do: fem ? 'da' : 'do', O: fem ? 'A' : 'O' };
}

export function papelAssinatura(c) {
  const pt = partes(c);
  if (c.papel === 'Perito do Juízo') return 'Perito do Juízo';
  if (/autor/i.test(c.papel || '')) return `Assistente Técnico ${art(pt.autorCurto).do} ${pt.autorCurto}`;
  if (/réu/i.test(c.papel || '')) return `Assistente Técnico ${art(pt.reuCurto).do} ${pt.reuCurto}`;
  return 'Responsável Técnico';
}

// "EXCELENTÍSSIMO SENHOR JUIZ FEDERAL DA ...", "... JUIZ DO TRABALHO DA ...", "... DOUTOR JUIZ DE DIREITO DA ..."
// Juízo para o endereçamento: na carta precatória, o deprecado (onde a carta tramita), sem o nome do juiz,
// sem a unidade de autuação entre parênteses e sem "Juízo Federal da" antes da vara
export function juizoLimpo(c) {
  let j = v(c.juizo);
  let deprecante = v(c.juizoDeprecante);
  const mDep = j.match(/deprecante\s*:\s*([^;]+)/i);
  if (mDep && !deprecante) deprecante = mDep[1].trim();
  const mDo = j.match(/deprecado\s*:\s*([^;]+)/i);
  if (mDo) j = mDo[1];
  else if (mDep) j = j.replace(/;?\s*deprecante\s*:[^;]+/i, '');
  j = j.replace(/\s*\([^)]*\)/g, '').replace(/\s+[–-]\s+ju[ií]z[a]?\b.*$/i, '').replace(/\s+[–-]\s+(dr|dra)\.?\s.*$/i, '')
    .replace(/^ju[ií]zo\s+(federal\s+)?d[ao]\s+(?=\d+ª|\d+º)/i, '').replace(/[;,.\s]+$/, '').trim();
  return { juizo: j, deprecante };
}
export function enderecamentoTexto(c) {
  const j = juizoLimpo(c).juizo;
  const cidade = v(c.comarca).split(/[\/–-]/)[0].trim().toLowerCase();
  // a vara federal já traz a cidade ("6ª Vara Federal de Londrina"): não repete a comarca nem o local da perícia
  const comarcaLimpa = v(c.comarca).split(/;/)[0].replace(/\s*\([^)]*\)/g, '').trim();
  const comarca = comarcaLimpa && !(cidade && j.toLowerCase().includes(cidade)) && !/vara\b.*\bde\s+\S/i.test(j) ? ` – ${comarcaLimpa}` : '';
  const just = c.justica || '';
  const trat = /Federal/i.test(just) ? 'EXCELENTÍSSIMO SENHOR JUIZ FEDERAL'
    : /Trabalho/i.test(just) ? 'EXCELENTÍSSIMO SENHOR JUIZ DO TRABALHO'
      : /Estadual/i.test(just) ? 'EXCELENTÍSSIMO SENHOR DOUTOR JUIZ DE DIREITO' : 'EXCELENTÍSSIMO SENHOR DOUTOR JUIZ';
  const prep = /^(juizado|juízo|juizo|foro|tribunal)\b/i.test(j) ? 'DO ' : 'DA ';
  return `${trat} ${j ? prep + j : '[[VARA / JUÍZO]]'}${comarca}`;
}

export function linhasProcesso(c, extra = []) {
  const pt = partes(c);
  const classe = v(c.classe) ? `${c.classe} nº` : 'Processo nº';
  return [[classe, ou(c.numero, 'número do processo')], ['Juízo Deprecante', juizoLimpo(c).deprecante], [pt.autor, c.autorNome], [pt.reu, c.reuNome], ...extra];
}

export function qualificacaoCurta(perfil) {
  const visto = perfil.vistoCrea ? ` (${perfil.vistoCrea})` : '';
  const crq = registrosCrq(perfil);
  return `**${perfil.nome}**, ${perfil.titulos}, ${perfil.crea}${visto}${crq ? `, ${crq}` : ''}`;
}

// ---------- contas bancárias (duas, escolhidas a cada petição) ----------
export function contasDoPerfil(perfil) {
  const out = [];
  if (v(perfil.conta1) || v(perfil.dadosBancarios)) out.push({ id: 'conta1', rotulo: perfil.conta1Rotulo || 'Conta 1', dados: perfil.conta1 || perfil.dadosBancarios });
  if (v(perfil.conta2)) out.push({ id: 'conta2', rotulo: perfil.conta2Rotulo || 'Conta 2', dados: perfil.conta2 });
  return out;
}
export function dadosDaConta(perfil, escolha) {
  const contas = contasDoPerfil(perfil);
  const c = contas.find((x) => x.id === escolha) || contas[0];
  return c ? c.dados : '[[dados bancários – cadastre em Configurações → Meus dados]]';
}

// ---------- datas e valores por extenso ----------
const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export function dataPorExtenso(iso, { semana = false } = {}) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const txt = ordinalDia1(d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }));
  return semana ? `${txt} (${DIAS_SEMANA[d.getDay()]})` : txt;
}
export function horaPorExtenso(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/);
  if (!m) return v(hhmm);
  return `${Number(m[1])}h${m[2] === '00' ? '' : m[2]}`;
}

const UN = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const DEZ = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const CEM = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
function ate999(n) {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100), r = n % 100, d = Math.floor(r / 10), u = r % 10;
  const partes = [];
  if (c) partes.push(CEM[c]);
  if (r) partes.push(r < 20 ? UN[r] : [DEZ[d], u ? UN[u] : ''].filter(Boolean).join(' e '));
  return partes.join(' e ');
}
export function numeroPorExtenso(n, { feminino = false } = {}) {
  n = Math.floor(Number(n));
  if (!isFinite(n) || n <= 0) return '';
  if (feminino && n < 1000) return ate999(n).replace(/\bum$/, 'uma').replace(/\bdois$/, 'duas').replace(/^duzentos/, 'duzentas');
  if (n < 1000) return ate999(n);
  const mil = Math.floor(n / 1000), r = n % 1000;
  return [mil === 1 ? 'mil' : `${ate999(mil)} mil`, r ? ate999(r) : ''].filter(Boolean).join(r < 100 || r % 100 === 0 ? ' e ' : ' ');
}
export function reaisPorExtenso(valor) {
  const total = Math.round(Number(valor) * 100);
  if (!isFinite(total) || total < 0) return '';
  const inteiro = Math.floor(total / 100), cent = total % 100;
  const mil = Math.floor(inteiro / 1000), resto = inteiro % 1000;
  const p = [];
  if (mil) p.push(mil === 1 ? 'mil' : `${ate999(mil)} mil`);
  if (resto) p.push(ate999(resto));
  let txt = p.length === 2 && (resto < 100 || resto % 100 === 0) ? p.join(' e ') : p.join(' ');
  if (inteiro) txt += inteiro === 1 ? ' real' : ' reais';
  if (cent) txt += `${inteiro ? ' e ' : ''}${ate999(cent)} ${cent === 1 ? 'centavo' : 'centavos'}`;
  return txt.trim();
}
export function moeda(n) {
  return Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ');
}
export function lerValor(t) {
  const s = String(t ?? '').replace(/[^\d,.-]/g, '');
  if (!s) return NaN;
  return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
}

export function qualificacaoCompleta(perfil) {
  const partesQ = [`**${perfil.nome}**, ${perfil.titulos}`];
  if (perfil.cpf) partesQ.push(`portador do CPF nº ${perfil.cpf}${perfil.rg ? ` e do RG nº ${perfil.rg}` : ''}`);
  partesQ.push(`inscrito no ${credencial(perfil).replace(/^CREA-SC nº/, 'CREA/SC sob o nº')}`);
  if (perfil.endereco) partesQ.push(`com endereço profissional na ${perfil.endereco}`);
  const contatos = [perfil.telefone && `telefone ${perfil.telefone}`, perfil.email && `e-mail ${perfil.email}`].filter(Boolean).join(' e ');
  if (contatos) partesQ.push(`com contatos pelo ${contatos}`);
  return partesQ.join(', ');
}

// documentos ligados a motorista (penosidade) só quando o caso é de motorista
export const ehCasoMotorista = (dados) => /motorista|caminh|carreteir|cobrador|ônibus|onibus/i.test(`${dados.c.funcoes || ''} ${dados.periodos.map((r) => r.data.cargo || '').join(' ')}`);

export function blocoAssinatura(d, { c, perfil }, papel, { linha = false, data } = {}) {
  return d.assinatura({
    ...(data ? { data } : {}),
    local: perfil.cidade || 'Londrina – PR',
    nome: perfil.nome,
    linha,
    linhas: [perfil.titulos, credencial(perfil).replace(' – visto', ' – Visto'), registrosCrq(perfil), papel || papelAssinatura(c)].filter(Boolean),
  });
}

// ---------- quadros reutilizáveis ----------
export function equipamentosUsados(dados) {
  const { c, medicoes, equipamentos } = dados;
  const ids = new Set([...(c.equipamentos || []), ...medicoes.map((m) => m.data.equipamentoId).filter(Boolean)]);
  return equipamentos.filter((e) => ids.has(e.id));
}

// validade da calibração adotada pelo signatário: 24 meses (o fabricante recomenda 12; o alerta de 12 meses fica em
// Configurações → Equipamentos). No documento, só acima de 24 meses na data da vistoria.
function vencidoNaVistoria(dataCal, dataVis) {
  if (!dataCal || !dataVis) return false;
  const lim = new Date(`${dataCal}T12:00:00`); lim.setMonth(lim.getMonth() + 24);
  return new Date(`${dataVis}T12:00:00`) > lim;
}
export function quadroEquipamentos(d, lista, titulo = 'Instrumentos utilizados', dataVistoria = '') {
  if (!lista.length) return d.texto('[[Selecionar os equipamentos utilizados na aba Campo do caso.]]');
  return d.quadro(titulo, [['Equipamento', 'Marca / modelo', 'Nº de série', 'Certificado / laboratório', 'Calibração'],
    ...lista.map((e) => [e.data.nome, `${e.data.fabricante || ''} ${e.data.modelo || ''}`.trim(), ou(e.data.serie, 'série'),
      [e.data.certificado, e.data.laboratorio].filter(Boolean).join(' – ') || '[[certificado]]',
      `${dataBR(e.data.dataCalibracao) || '[[data]]'}${e.data.incerteza ? ` – incerteza ${String(e.data.incerteza).split(' – ')[0]}` : ''}${vencidoNaVistoria(e.data.dataCalibracao, dataVistoria) ? ' [[VERIFICAR: certificado com mais de 24 meses na data da vistoria]]' : ''}`])],
  { larguras: [0.21, 0.17, 0.17, 0.29, 0.16], alinhar: 'left', tam: 9 });
}

export function quadroDiligencia(d, c, titulo = c.tipoAtuacao === 'Extrajudicial' ? 'Registro da vistoria' : 'Registro da diligência') {
  const vs = vistoriasDoCaso(c).filter((v) => v.data);
  if (vs.length > 1) {
    // várias vistorias: um bloco de linhas por vistoria (data e horário, local quando muda, presentes, condições, o que foi feito)
    const hora = (v) => [v.inicio, v.fim].filter(Boolean).join(' às ');
    const linhas = [];
    for (const v of vs) {
      linhas.push([`${v.rotulo} – data e horário`, [dataBR(v.data), hora(v)].filter(Boolean).join(', ')]);
      const local = [v.local, String(v.endereco || '').replace(/\n/g, ' – ')].filter(Boolean).join(' – ');
      if (v.n === 1 || local !== [vs[0].local, String(vs[0].endereco || '').replace(/\n/g, ' – ')].filter(Boolean).join(' – ')) linhas.push([`${v.rotulo} – local`, local || '[[local]]']);
      if (v.gps) linhas.push([`${v.rotulo} – coordenadas`, v.gps]);
      if (v.objetivo) linhas.push([`${v.rotulo} – trabalhos realizados`, v.objetivo]);
      linhas.push([`${v.rotulo} – presentes`, v.presentes || '[[pessoas presentes]]']);
      if (v.condicoes) linhas.push([`${v.rotulo} – condições operacionais`, v.condicoes]);
    }
    if (c.vistoriaIntimacao) linhas.push(['Comunicação às partes e aos assistentes (art. 474 do CPC)', c.vistoriaIntimacao]);
    else if (c.papel === 'Perito do Juízo') linhas.push(['Comunicação às partes e aos assistentes (art. 474 do CPC)', '[[mov. / data da intimação]]']);
    return d.quadro(titulo, [['Campo', 'Informação'], ...linhas], { larguras: [0.3, 0.7], alinhar: 'left' });
  }
  return d.quadro(titulo, [['Campo', 'Informação'],
    ['Data e horário', [dataBR(c.vistoriaData) || dataBR(c.dataDiligencia), [c.vistoriaInicio || c.horaDiligencia, c.vistoriaFim].filter(Boolean).join(' às ')].filter(Boolean).join(', ') || '[[data e horário]]'],
    ['Local', [localVistoria(c), c.vistoriaEndereco].filter(Boolean).join(' – ') || '[[local]]'],
    ...(c.vistoriaGps ? [['Coordenadas', c.vistoriaGps]] : []),
    ['Presentes', c.vistoriaPresentes || '[[pessoas presentes]]'],
    ...(c.vistoriaIntimacao ? [['Comunicação às partes e aos assistentes (art. 474 do CPC)', c.vistoriaIntimacao]]
      : c.papel === 'Perito do Juízo' ? [['Comunicação às partes e aos assistentes (art. 474 do CPC)', '[[mov. / data da intimação]]']] : []),
    ...(c.vistoriaCondicoes ? [['Condições operacionais no dia', c.vistoriaCondicoes]] : []),
  ], { larguras: [0.3, 0.7], alinhar: 'left' });
}

export function quadroPeriodos(d, periodos, titulo = 'Períodos avaliados') {
  if (!periodos.length) return d.texto('[[Cadastrar os vínculos/períodos na aba Preparação.]]');
  return d.quadro(titulo, [['Empresa', 'Período', 'Cargo / setor', 'Fonte'],
    ...periodos.map((r) => [[r.data.empresa, r.data.cnpj && `CNPJ ${r.data.cnpj}`].filter(Boolean).join('\n'),
      `${dataBR(r.data.inicio)} a ${r.data.fim ? dataBR(r.data.fim) : 'atual'}`, [r.data.cargo, r.data.setor].filter(Boolean).join(' / '), r.data.fonte || ''])],
  { larguras: [0.32, 0.22, 0.26, 0.2], alinhar: 'left' });
}

export function quadroEpis(d, epis, { extra = false } = {}) {
  if (!epis.length) return d.texto(extra ? 'Não foram apresentados registros de fornecimento de EPI (fichas de entrega com CA, periodicidade de troca, treinamento e higienização), cuja guarda é de responsabilidade do empregador.' : 'Não foram apresentados nos autos registros de fornecimento de EPI (fichas de entrega com CA, periodicidade de troca, treinamento e higienização), cuja guarda é de responsabilidade do empregador.');
  return d.quadro('Equipamentos de proteção individual registrados', [['EPI', 'CA', 'Entrega', 'Observações'],
    ...epis.map((e) => [e.data.descricao, e.data.ca, dataBR(e.data.dataEntrega), e.data.obs])], { larguras: [0.34, 0.12, 0.16, 0.38] });
}

export function quadroDocumentos(d, documentos) {
  if (!documentos.length) return d;
  return d.quadro('Documentos analisados', [['Documento', 'Identificação', 'O que consta'],
    ...documentos.map((x) => [x.data.tipo || 'Documento', x.data.identificacao || '', x.data.analise || ''])], { larguras: [0.2, 0.2, 0.6] });
}

// ---------- ruído: critério legal por período (padrão do signatário) ----------
const JANELAS_RUIDO = [
  { ini: '0000-01-01', fim: '1997-03-05', crit: 'Lavg', lim: 80, fund: 'Lavg > 80 dB(A) – cód. 1.1.6 do Decreto 53.831/1964 (art. 292, I, da IN 128/2022)' },
  { ini: '1997-03-06', fim: '2003-11-18', crit: 'Lavg', lim: 90, fund: 'Lavg > 90 dB(A) – cód. 2.0.1 dos Decretos 2.172/1997 e 3.048/1999 (art. 292, II, da IN 128/2022, red. IN 170/2024; até 02/12/1998, com vários valores no período, todos acima = enquadra, todos abaixo = não enquadra, mistos = histograma ou memória de cálculo – § 2º). A legislação remetia ao Anexo 1 da NR-15 na íntegra; compara-se o Lavg com q = 5' },
  { ini: '2003-11-19', fim: '9999-12-31', crit: 'NEN', lim: 85, fund: 'NEN > 85 dB(A) – cód. 2.0.1 com a redação do Decreto 4.882/2003; NEN calculado para a jornada com q = 5 (Anexo 1 da NR-15), com os procedimentos de medição da NHO-01 (art. 292, IV, da IN 128/2022: obrigatória a partir de 01/01/2004, facultativa desde 19/11/2003)' },
];
const fimJanela = (j) => (j.fim === '9999-12-31' ? 'em diante' : dataBR(j.fim));

export function quadroCriteriosRuido(d) {
  return d.quadro('Critérios – Ruído', [['Período', 'Critério e fundamento'],
    ['Até 05/03/1997', JANELAS_RUIDO[0].fund], ['06/03/1997 a 18/11/2003', JANELAS_RUIDO[1].fund], ['A partir de 19/11/2003', JANELAS_RUIDO[2].fund]],
  { larguras: [0.27, 0.73], fonte: 'Elaborado pelo signatário com base em Brasil (2022, art. 292, red. IN 170/2024).' });
}

// vínculo com troca por veículo sem similar medido ("soPenosidadeDesde"): o subperíodo é cortado na data, e o trecho
// seguinte é marcado "somente penosidade" (o posto medido não o representa)
export function cortarSoPenosidade(subs) {
  const out = [];
  for (const s of subs) {
    const d = s.periodo.data.soPenosidadeDesde;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '') || d > s.fim) { out.push(s); continue; }
    if (d <= s.ini) { out.push({ ...s, soPen: true }); continue; }
    const antes = new Date(`${d}T12:00:00`); antes.setDate(antes.getDate() - 1);
    out.push({ ...s, fim: antes.toISOString().slice(0, 10) }, { ...s, ini: d, soPen: true });
  }
  return out;
}

// divide cada período cadastrado pelas janelas legais do ruído
export function subperiodosRuido(periodos) {
  const out = [];
  for (const r of periodos) {
    const ini = r.data.inicio, fim = r.data.fim || hojeLocal();
    if (!ini) continue;
    for (const j of JANELAS_RUIDO) {
      const a = ini > j.ini ? ini : j.ini;
      const b = fim < j.fim ? fim : j.fim;
      if (a <= b) out.push({ periodo: r, ini: a, fim: b, janela: j });
    }
  }
  return out;
}

export function quadroConfrontoRuido(d, dados) {
  const ruido = dados.medicoes.filter((m) => m.data.agente === 'Ruído');
  // vínculos com paradigma de ruído saem na memória de cálculo dos paradigmas
  const subs = cortarSoPenosidade(subperiodosRuido(dados.periodos.filter((r) => !r.data.paradigmaRuido)));
  if (!subs.length) return d;
  const nomeP = nomePostoFn(dados.postos);
  let semVinculo = false;
  const refDo = (r) => {
    const ids = new Set(postosDoPeriodo(r, dados).map((ps) => ps.id));
    const m = ruido.find((x) => ids.has(x.data.postoId));
    // sem posto vinculado, não se usa a medição de outro posto (evita confronto com o veículo errado)
    if (!m && ruido.length) semVinculo = true;
    return m;
  };
  return d.quadro('Confronto do ruído com o limite de cada período', [['Vínculo / subperíodo', 'Medição representativa', 'Critério', 'Valor', 'Limite', 'Resultado'],
    ...subs.map((s) => {
      if (s.soPen) return [`${s.periodo.data.empresa || ''}\n${dataBR(s.ini)} a ${dataBR(s.fim)}`, '—', s.janela.crit, 'Não avaliado', `${s.janela.lim} dB(A)`, 'Somente penosidade (veículo sem similar medido)'];
      const ref = refDo(s.periodo);
      const q = ref ? fatorQ(ref) : 5;
      // critério do signatário: q = 5 em todo o período; medição com q = 3 é refeita
      const q3antes = ref && q === 3;
      const val = !ref || q3antes ? NaN : s.janela.crit === 'Lavg' ? num(ref.data.lavg) : isFinite(num(ref.data.nen)) ? num(ref.data.nen) : nen(ref.data.lavg, isFinite(tempoConducao(s.periodo, dados).T) ? tempoConducao(s.periodo, dados).T : ref.data.jornada, q);
      const res = q3antes ? '[[critério do signatário: q = 5 em todo o período – refaça a leitura do dosímetro com q = 5]]' : isFinite(val) ? (superaLimite(val, s.janela.lim) ? 'Supera' : 'Não supera') : '[[medir]]';
      return [`${s.periodo.data.empresa || ''}\n${dataBR(s.ini)} a ${dataBR(s.fim)}`, ref ? nomeP(ref.data.postoId) : '—', s.janela.crit,
        isFinite(val) ? `${fmt(val)} dB(A)` : ref ? '[[valor]]' : '[[vincular posto]]', `${s.janela.lim} dB(A)`, ref ? res : '[[vincular posto ao vínculo]]'];
    })], { larguras: [0.3, 0.22, 0.1, 0.13, 0.11, 0.14],
    fonte: `Elaborado pelo signatário. Cada vínculo usa a medição do veículo/posto que o representa${semVinculo ? ' [[há vínculo sem posto vinculado: vincule o veículo/posto que o representa]]' : ''}; NEN calculado para o tempo diário de condução do vínculo, quando informado.` });
}

// ---------- medições por agente ----------
export function quadroMedicoesRuido(d, ms, eq, nomePosto, ctx = {}) {
  if (!ms.length) return d;
  const e0 = ms[0] && eq.get(ms[0].data.equipamentoId);
  const qs = [...new Set(ms.map(fatorQ))];
  const qTxt = 'q = 5 (NR-15, Anexo 1; procedimentos de medição da NHO-01)';
  const fonte = `Elaborado pelo signatário. ${e0 ? `Dosímetro ${e0.data.modelo}, série ${e0.data.serie}; ` : ''}critério 85 dB(A), limiar 80 dB(A), ${qTxt}, circuito A, resposta lenta.`;
  const rotNivel = qs.length === 1 ? (qs[0] === 3 ? 'Leq (q = 3)' : 'Lavg (q = 5)') : 'Lavg / Leq';
  if (ctx.prev) {
    return d.quadro('Resultados – Ruído', [['Posto / trabalhador', 'Amostragem', 'Dose', rotNivel, 'Jornada', 'NEN (q = 5)'],
      ...ms.map((m) => {
        const x = m.data;
        const q3 = fatorQ(m) === 3;
        const n = q3 ? NaN : isFinite(num(x.nen)) ? num(x.nen) : nen(x.lavg, x.jornada, 5);
        return [[nomePosto(x.postoId), x.posicao].filter(Boolean).join(' – '), [x.tempoAmostragem, x.horaInicio && x.horaFim && `${x.horaInicio}–${x.horaFim}`].filter(Boolean).join(', '),
          x.dose ? `${x.dose}%` : '', x.lavg ? `${x.lavg} dB(A)` : '', x.jornada || '', q3 ? '[[q = 3: refazer com q = 5]]' : isFinite(n) ? `${fmt(n)} dB(A)` : ''];
      })], { larguras: [0.28, 0.18, 0.1, 0.15, 0.12, 0.17], alinhar: 'left', tam: 9, fonte });
  }
  // trabalhista: NR-15, Anexo 1 – dose e nível médio; NEN não se aplica
  return d.quadro('Resultados – Ruído (NR-15, Anexo 1)', [['Posto / trabalhador', 'Amostragem', 'Jornada', 'Dose (jornada)', `${rotNivel}\n(tempo amostrado)`, 'Situação'],
    ...ms.map((m) => {
      const x = m.data;
      // dose projetada para a jornada; dosímetro com q = 3 não serve para a NR-15
      const dj = doseJornada(x.dose, x.tempoAmostragem, x.jornada, x.lavg);
      const proj = isFinite(dj) && Math.abs(dj - num(x.dose)) > 0.05;
      const sit = fatorQ(m) === 3 ? '[[q = 3: refazer com q = 5]]' : isFinite(dj) ? (Math.round(dj * 10) / 10 > 100 ? 'Acima do LT' : 'Dentro do LT') : '[[conferir]]';
      return [[nomePosto(x.postoId), x.posicao].filter(Boolean).join(' – '), [x.tempoAmostragem, x.horaInicio && x.horaFim && `${x.horaInicio}–${x.horaFim}`].filter(Boolean).join(', '),
        x.jornada || '', x.dose ? (proj ? `${fmt(dj)}%\n(medida ${x.dose}%)` : `${x.dose}%`) : '', x.lavg ? `${x.lavg} dB(A)` : '', sit];
    })], { larguras: [0.27, 0.17, 0.12, 0.12, 0.14, 0.18], alinhar: 'left', tam: 9, fonte: `${fonte} Dose projetada para a jornada: D × TE / T amostrado.` });
}

export function quadroMedicoesGenerico(d, titulo, ms, nomePosto, ctx = {}) {
  if (!ms.length) return d;
  const quando = (x) => [x.dataMedicao && dataBR(x.dataMedicao), x.horaInicio && `${x.horaInicio}${x.horaFim ? `–${x.horaFim}` : ''}`].filter(Boolean).join('\n');
  if (/corpo inteiro/i.test(ms[0].data.agente || '')) {
    return d.quadro(titulo, [['Posto / veículo', 'Data e horário', 'aren (m/s²)', 'VDVR (m/s^1,75)'],
      ...ms.map((m) => { const x = m.data; return [nomePosto(x.postoId), quando(x), x.aren || '', x.vdv || '']; })],
    { larguras: [0.4, 0.24, 0.18, 0.18], fonte: 'Elaborado pelo signatário. Valores de aceleração resultante de exposição normalizada (aren) e de dose de vibração resultante (VDVR) para a exposição diária.' });
  }
  if (/mãos e braços/i.test(ms[0].data.agente || '')) {
    return d.quadro(titulo, [['Posto / ferramenta', 'Data e horário', 'aren (m/s²)', 'T diária', 'Observações'],
      ...ms.map((m) => { const x = m.data; return [[nomePosto(x.postoId), x.ferramenta].filter(Boolean).join('\n'), quando(x), x.aren || '', x.tempoExposicao || '', x.obs || '']; })],
    { larguras: [0.25, 0.14, 0.12, 0.14, 0.35], tam: 9 });
  }
  if (/calor/i.test(ms[0].data.agente || '')) {
    return d.quadro(titulo, [['Posto', 'Data e horário', 'tbn (°C)', 'tbs (°C)', 'tg (°C)', 'IBUTG (°C)', 'Atividade / regime'],
      ...ms.map((m) => { const x = m.data; const c = calculados(m, ctx); const ib = (c.find(([r]) => /IBUTG/i.test(r)) || [])[1] || x.ibutgLido || '';
        return [nomePosto(x.postoId), quando(x), x.tbn || '', x.tbs || '', x.tg || '', ib, [x.atividade, x.regime, x.obs].filter(Boolean).join('\n')]; })],
    { larguras: [0.2, 0.14, 0.08, 0.08, 0.08, 0.1, 0.32], tam: 9 });
  }
  return d.quadro(titulo, [['Posto / atividade', 'Resultados'],
    ...ms.map((m) => [nomePosto(m.data.postoId), [resumoMedicao(m, ctx), m.data.obs].filter(Boolean).join('\n')])],
  { larguras: [0.3, 0.7], alinhar: 'left', tam: 9.5 });
}

// ---------- critérios por período (somente previdenciário) ----------
export function quadroCriteriosCalor(d) {
  return d.quadro('Critérios – Calor', [['Período', 'Critério e fundamento'],
    ['Até 05/03/1997', 'Cód. 1.1.1 do Decreto 53.831/1964: operações em locais com temperatura excessivamente alta, capaz de ser nociva à saúde e proveniente de fontes artificiais; jornada normal em locais com TE acima de 28 °C, sem exigência de IBUTG. Cód. 1.1.1 do Anexo I do Decreto 83.080/1979: alimentação de caldeiras a vapor a carvão ou a lenha (art. 293, I, da IN 128/2022)'],
    ['06/03/1997 a 10/12/2019', 'Cód. 2.0.4 dos Decretos 2.172/1997 e 3.048/1999: exposição ao calor acima dos limites de tolerância da NR-15, Anexo 3, na redação original (IBUTG e quadros de regime e taxa metabólica). A partir de 01/01/2004, avaliação conforme a NHO-06, facultativa desde 19/11/2003 (art. 293, II e III, da IN 128/2022)'],
    ['A partir de 11/12/2019', 'Cód. 2.0.4 do Decreto 3.048/1999, com os limites da NR-15, Anexo 3, na redação da Portaria SEPRT nº 1.359/2019 (DOU de 11/12/2019), avaliados conforme a NHO-06 (2ª ed., 2017)'],
  ], { larguras: [0.27, 0.73], fonte: 'Elaborado pelo signatário com base em Brasil (2022, art. 293). O Decreto 3.048/1999 prevalece sobre a redação mais restritiva da IN, que limita o calor a ambientes fechados ou com fonte artificial (hierarquia normativa).' });
}

export function quadroCriteriosVibracao(d) {
  return d.quadro('Critérios – Vibração', [['Período', 'Critério e fundamento'],
    ['Até 05/03/1997', 'Cód. 1.1.5 do Decreto 53.831/1964 (trepidações e vibrações industriais: operadores de perfuratrizes e marteletes pneumáticos, e outros; jornada normal com máquinas acionadas a ar comprimido e velocidade acima de 120 golpes por minuto) e cód. 1.1.4 do Anexo I do Decreto 83.080/1979 (trabalhos com perfuratrizes e marteletes pneumáticos) – art. 296, I, da IN 128/2022'],
    ['06/03/1997 a 13/08/2014', 'Cód. 2.0.2 dos Decretos 2.172/1997 e 3.048/1999 (perfuratrizes e marteletes pneumáticos), com os limites das normas ISO 2631 e ISO/DIS 5349 (art. 296, II, da IN 128/2022). Fora dessas atividades, apresentam-se as duas leituras, inclusive pela ISO (VCI: fronteira superior da zona de cautela da ISO 2631-1; VMB: 5 m/s², Diretiva 2002/44/CE)'],
    ['A partir de 14/08/2014', 'Cód. 2.0.2 do Decreto 3.048/1999, com os limites da NR-15, Anexo 8 (Portaria MTE nº 1.297, de 13/08/2014, vigente desde a publicação no DOU de 14/08/2014; a IN 128/2022 indica 13/08/2014): VCI aren 1,1 m/s² ou VDVR 21,0 m/s^1,75; VMB aren 5 m/s², avaliados conforme as NHO-09 e NHO-10 (art. 296, III, da IN 128/2022; facultativas desde 10/09/2012)'],
  ], { larguras: [0.27, 0.73], fonte: 'Elaborado pelo signatário com base em Brasil (2022, art. 296).' });
}

// documentos a requerer conforme a finalidade
export function documentosARequerer(ctx = {}) {
  if (ctx.prev) {
    return [
      'PPP do(a) segurado(a) e LTCAT ou laudos ambientais contemporâneos a cada período (PPRA, PGR, PCMSO, laudos de insalubridade da época)',
      'ficha de registro de empregado, descrição de cargo e ordens de serviço',
      'avaliações quantitativas dos agentes ambientais, com metodologia, equipamentos e certificados de calibração',
      'fichas de entrega de EPI com os números de CA e comprovantes de troca (para os períodos a partir de 03/12/1998)',
      'Fichas com Dados de Segurança (FDS/FISPQ) dos produtos químicos utilizados',
      ...(ctx.motorista ? ['registros de jornada e de viagem (tacógrafo, rastreamento, diários de bordo, controles de frete), para a avaliação da penosidade'] : []),
    ];
  }
  return [
    'PPRA (até 2021) e PGR com inventário de riscos e plano de ação (a partir de 2022), PCMSO e laudo de insalubridade e periculosidade, abrangendo o período discutido',
    'avaliações quantitativas dos agentes ambientais, com metodologia, equipamentos e certificados de calibração',
    'fichas de entrega de EPI com os números de CA, comprovantes de troca e registros de treinamento (NR-6)',
    'descrição de cargo, ordens de serviço (NR-1) e relação dos empregados do setor',
    'Fichas com Dados de Segurança (FDS/FISPQ) dos produtos químicos utilizados',
  ];
}

export function medicoesPorAgente(dados) {
  const g = {};
  for (const m of dados.medicoes) (g[m.data.agente || 'Outro'] = g[m.data.agente || 'Outro'] || []).push(m);
  return g;
}

export function nomePostoFn(postos) {
  const mp = new Map(postos.map((p) => [p.id, nomeCurto(p.data.nome)]));
  return (id) => mp.get(id) || 'Geral';
}

export function profissiografia(d, postos, dados, { numero, base } = {}) {
  if (!postos.length) return d.redigir('descrição do ambiente e das atividades observadas (cadastrar os postos na aba Campo).');
  // "veículo" só quando algum posto é veículo ou máquina conduzida
  const comVeiculo = postos.some((ps) => /caminh|ônibus|onibus|veículo|veiculo|trator|carreta|colhedora|empilhadeira|motociclet/i.test(`${ps.data.nome || ''} ${ps.data.descricao || ''}`));
  const rotPosto = comVeiculo ? 'Posto / veículo avaliado' : 'Posto avaliado';
  if (numero) d.h2(numero, comVeiculo ? 'Vistoria pericial – postos e veículos avaliados' : 'Vistoria – postos avaliados');
  postos.forEach((ps, i) => {
    const temMed = dados && dados.medicoes.some((m) => m.data.postoId === ps.id);
    const limpa = (t) => (temMed ? String(t || '').replace(/\s*\[\[[^\]]*medi[çc][õo]?[^\]]*\]\]/gi, '') : t);
    const x = Object.fromEntries(Object.entries(ps.data).map(([k, val]) => [k, typeof val === 'string' ? limpa(val) : val]));
    const vincs = dados ? periodosDoPosto(ps, dados) : [];
    const meds = dados ? dados.medicoes.filter((m) => m.data.postoId === ps.id) : [];
    const quando = meds.map((m) => [m.data.dataMedicao && dataBR(m.data.dataMedicao), m.data.horaInicio && `${m.data.horaInicio}${m.data.horaFim ? `–${m.data.horaFim}` : ''}`].filter(Boolean).join(', ')).filter(Boolean);
    const pref = numero || base;
    d.h3(pref ? `${pref}.${i + 1}` : `${i + 1}.`, nomeCurto(x.nome));
    const linhas = [[rotPosto, x.nome], ['Descrição', x.descricao],
      [vincs.length === 1 ? 'Vínculo representado' : 'Vínculos representados', vincs.map((r) => `${empresaCurta(r.data.empresa)} (${dataBR(x.desde && x.desde > (r.data.inicio || '') ? x.desde : r.data.inicio)} a ${x.ate && (!r.data.fim || x.ate < r.data.fim) ? dataBR(x.ate) : r.data.fim ? dataBR(r.data.fim) : 'atual'})`).join('\n')],
      ['Medições (data e horário)', [...new Set(quando)].join('\n')],
      ['Veículo avaliado', [x.veiculoAvaliado, x.placa && `placa ${x.placa}`].filter(Boolean).join(' – ')],
      ['Informações do trabalhador', x.infoTrabalhador], ['Informações da empresa / acompanhante', x.infoEmpresa],
      ['Agentes identificados', x.agentes], ['Fontes geradoras e localização', x.fontes], ['Via e periodicidade da exposição', x.viaPeriodicidade],
      ['Jornada / exposição', x.jornada], ['EPC', x.epc], ['EPI observado', x.epi]].filter(([, t]) => v(t));
    if (linhas.length) d.quadro(`Registro da vistoria – ${nomeCurto(x.nome)}`, [['Item', 'Registro'], ...linhas], { larguras: [0.27, 0.73], fonte: dados?.c?.tipoAtuacao === 'Extrajudicial' ? 'Vistoria e informações colhidas no local.' : 'Vistoria e informações colhidas na diligência.' });
  });
  return d;
}

// registro antigo (sem a origem gravada) e foto da câmera do app: valem; importada de arquivo sem EXIF: não
const daFoto = (f, k) => (f.data[k] ? f.data[k] === 'foto' : !f.data.nomeArquivo && !f.data.origem);
const FONTE_FOTOS = { 'Registro fotográfico do signatário': 'registro fotográfico do signatário', 'Fornecidas pelo contratante': 'fotos fornecidas pelo contratante',
  'Fornecidas pelo segurado': 'fotos fornecidas pelo segurado', 'Fornecidas pela empresa': 'fotos fornecidas pela empresa' };
export const fonteDasFotos = (c = {}, f = null) => `Fonte: ${FONTE_FOTOS[(f && f.data.autoria) || c.fotosAutoria] || 'registro fotográfico do signatário'}.`;
export async function figurasDoCaso(dados, filtro = () => true) {
  const nome = nomePostoFn(dados.postos);
  const lista = [];
  let faltando = 0;
  for (const f of dados.fotos.filter(filtro)) {
    let b = await db.blobs.get(f.id);
    // foto de outro aparelho (ou liberada deste): tenta baixar da nuvem antes de dar como faltando
    if (!b?.blob) { try { const { obterFoto } = await import('../sync.js'); const bl = await obterFoto(f.id); if (bl) b = { blob: bl }; } catch (e) { /* sem nuvem */ } }
    if (!b) { faltando++; continue; }
    const { reduzirFoto } = await import('../apendices.js');
    const red = typeof document !== 'undefined' ? await reduzirFoto(b.blob) : null;
    lista.push({
      bytes: red ? red.bytes : new Uint8Array(await b.blob.arrayBuffer()), w: (red && red.w) || f.data.largura || 4, h: (red && red.h) || f.data.altura || 3,
      legenda: f.data.legenda || (f.data.postoId ? nome(f.data.postoId) : 'Registro fotográfico'),
      // data e GPS só quando gravados pela câmera na própria foto (não a hora e o lugar da importação)
      detalhe: [daFoto(f, 'tiradaEmFonte') && dataHoraBR(f.data.tiradaEm), daFoto(f, 'gpsFonte') && f.data.gps && `GPS ${f.data.gps}`].filter(Boolean).join(' · '),
      fonte: fonteDasFotos(dados.c, f),
    });
  }
  return { lista, faltando };
}

// "da parte autora", "do INSS", "do Juízo"...
export function nomeOrigemQuesito(o, c) {
  const pt = partes(c);
  if (o === 'Autor / Reclamante') return pt.trab ? 'do Reclamante' : 'da parte autora';
  if (o === 'Réu / Reclamada') return pt.trab ? 'da Reclamada' : pt.reuCurto === 'INSS' ? 'do INSS' : 'da parte ré';
  if (o === 'Juízo') return 'do Juízo';
  if (o === 'INSS') return 'do INSS';
  if (o === 'Complementares') return 'de esclarecimento';
  return (o || '').toLowerCase();
}

// Quesitos do laudo: os suplementares (formulados depois do laudo) ficam de fora;
// eles saem na petição de resposta aos quesitos suplementares.
export function respostasQuesitos(d, quesitos, numBase, c) {
  const nomeOrigem = (o) => nomeOrigemQuesito(o, c);
  const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\s*(\d+|[a-z])\s*[).\-–]\s*/, '').replace(/\W+/g, ' ').trim();
  const vistos = new Map(); // quesito repetido por outra parte: remete à primeira resposta
  let n = 0;
  const rotulosVistos = new Set();
  for (const origem of ORIGEM_QUESITO) {
    const rot = nomeOrigem(origem);
    if (rotulosVistos.has(rot)) continue; // ex.: "Réu" e "INSS" quando o réu é o INSS → um título só
    rotulosVistos.add(rot);
    const lista = quesitos.filter((q) => !ehSuplementar(q) && nomeOrigem(q.data.origem || 'Outro') === rot);
    if (!lista.length) continue;
    n += 1;
    d.h2(`${numBase}.${n}`, `Quesitos ${rot}`);
    for (const q of lista) {
      const texto = String(q.data.texto || '').trim();
      const num = String(q.data.numero || '').trim();
      // não repete a numeração quando o próprio texto já começa com ela ("1) …", "a) …")
      // número composto ("1-b", "4-c"): o texto já traz a letra; mostra só o grupo antes dela ("1.b) …")
      const prefixo = prefixoQuesito(q, ' – ');
      void num;
      d.add(p([run(prefixo, { b: true }), rich(texto, { i: true })], { after: 100, keepNext: true }));
      const k = norm(texto);
      let resp;
      if (q.data.resposta) resp = [rich(q.data.resposta)];
      else if (k.length > 15 && vistos.has(k)) resp = [run(`Vide resposta ao quesito ${vistos.get(k)}.`)];
      else resp = [run('Responder', { b: true, hl: true })];
      if (k.length > 15 && !vistos.has(k)) vistos.set(k, `${num.replace(/-/g, '.')} ${nomeOrigem(origem)}`.trim());
      d.add(p([run('Resposta: ', { b: true })].concat(resp), { first: 709, after: 240 }));
    }
  }
  if (!n) d.texto('[[Não há quesitos cadastrados. Transcreva-os na aba Quesitos.]]');
  return d;
}

export function rodapeTecnico(d, c, dados) {
  void c; void dados;
  return d;
}

// Carrega o modelo timbrado (vertical ou paisagem)
export async function modelo(nome = 'timbrado-vertical.docx') {
  const r = await fetch(`${import.meta.env.BASE_URL}modelos/${nome}`);
  if (!r.ok) throw new Error('Não foi possível carregar o modelo timbrado.');
  return r.arrayBuffer();
}

// fontes do documento (Lato e Montserrat): carregadas uma vez; sem elas (offline sem cache), o Word usa Calibri/Arial
let cacheFontes = null;
export async function fontesEmbutidas() {
  if (cacheFontes) return cacheFontes;
  try {
    cacheFontes = await Promise.all(FONTES_EMBUTIDAS.map(async (f) => ({ ...f, bytes: new Uint8Array(await modelo(f.arquivo)) })));
  } catch { return []; }
  return cacheFontes;
}

// Nome do arquivo: tipo do documento, âmbito (Judicial / Extrajudicial), nome do autor ou segurado e, no judicial,
// o número do processo. Ex.: Laudo_Pericial_Previdenciario_Judicial_Fulano_de_Tal_0000000-00.2026.4.04.7001.docx
const PEQUENAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'em', 'para', 'por']);
export function nomeDoArquivo(arquivo, c = {}) {
  const limpo = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').replace(/^[_.-]+|[_.-]+$/g, '');
  const titulo = (t) => t.split('_').map((w, i) => (i && PEQUENAS.has(w.toLowerCase()) ? w.toLowerCase() : /^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w)).join('_');
  // título vindo do Claude com o processo ou o nome ("Laudo Pericial – Processo nº …"): só o tipo
  let tipo = String(arquivo || '').replace(/[_\s–-]*(processo|proc\.?|autos)(?![a-z]).*$/i, '');
  if (c.autorNome) tipo = tipo.replace(new RegExp(`[_\\s–-]*${limpo(c.autorNome).split('_')[0]}.*$`, 'i'), '');
  tipo = titulo(limpo(tipo)) || 'Documento';
  const extra = c.tipoAtuacao === 'Extrajudicial';
  const ambito = extra ? 'Extrajudicial' : 'Judicial';
  if (!(extra ? /extrajudicial/i : /(?<!extra)judicial/i).test(tipo)) tipo += `_${ambito}`;
  const pessoa = titulo(limpo(c.autorNome || c.reuNome || '')).slice(0, 50).replace(/_[^_]*$/, (m) => (limpo(c.autorNome || c.reuNome || '').length > 50 ? '' : m));
  const proc = extra ? '' : limpo(c.numero);
  return `${[tipo, pessoa, proc].filter(Boolean).join('_').slice(0, 150)}.docx`;
}

export async function finalizar(d, { titulo, arquivo, c }) {
  const nomeArq = nomeDoArquivo(arquivo, c);
  // pendências que apontam uma etapa: com o nome da etapa deste caso (Documentos, Parecer, Outros documentos)
  const { ajustarEtapas } = await import('../schema.js');
  const blob = await montarDocx(await modelo(), c ? ajustarEtapas(d.xml(), c) : d.xml(), { imagens: d.imagens, tituloDoc: titulo, comCampos: true, fontes: await fontesEmbutidas() });
  return { blob, nome: nomeArq };
}

// filete horizontal (cor do timbrado) para separar blocos da capa
const filete = (cor = 'C9A44C', after = 240) => `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="1" w:color="${cor}"/></w:pBdr><w:spacing w:before="0" w:after="${after}" w:line="240" w:lineRule="auto"/><w:ind w:left="2268" w:right="2268"/><w:jc w:val="center"/></w:pPr></w:p>`;

export function capaTecnica(d, { titulo, subtitulo, linha2, pares, perfil, data = new Date(), orgao = '' }) {
  d.add(p([run(perfil.nome, { b: true, color: '1B365D', size: 12, tit: true })], { align: 'center', after: 0 }));
  d.add(p([run(perfil.titulos, { size: 10, color: '475569' })], { align: 'center', after: 0 }));
  d.add(p([run(credencial(perfil), { size: 10, color: '475569' })], { align: 'center', after: registrosCrq(perfil) ? 0 : orgao ? 600 : 1400 }));
  if (registrosCrq(perfil)) d.add(p([run(registrosCrq(perfil), { size: 10, color: '475569' })], { align: 'center', after: orgao ? 600 : 1400 }));
  if (orgao) d.add(p([run(orgao.toUpperCase(), { b: true, size: 10, color: '475569' })], { align: 'center', after: 600, line: 276 }));
  d.add(filete('C9A44C', 360));
  d.add(p([run(titulo, { b: true, size: 21, color: '1B365D', tit: true })], { align: 'center', after: 120, line: 276 }));
  if (subtitulo) d.add(p([run(subtitulo, { size: 12, color: '475569' })], { align: 'center', after: 60, line: 276 }));
  if (linha2) d.add(p([run(linha2, { b: true, size: 12, color: '1B365D' })], { align: 'center', after: 120, line: 276 }));
  d.add(filete('C9A44C', 360));
  d.identificacao(pares);
  d.add(p('', { after: pares.length > 6 ? 600 : 1200 }));
  d.add(p([run(`${perfil.cidade || 'Londrina – PR'}`, { b: true, color: '1B365D' })], { align: 'center', after: 0 }));
  d.add(p([run(String(data.getFullYear()), { b: true, color: '1B365D' })], { align: 'center', after: 0 }));
  return d;
}

export { Doc, calculados };


// ======================================================================
// Paradigmas por vínculo (motorista / operador): quadros e memórias de cálculo
// no padrão do parecer do signatário (similaridade, normalização pela jornada)
// ======================================================================

const f2 = (x) => (isFinite(x) ? x.toFixed(2).replace('.', ',') : '—');
const f1 = (x) => (isFinite(x) ? (Math.round(x * 10) / 10).toFixed(1).replace('.', ',') : '—');
const vinculoNome = (r, i) => `V${i + 1} – ${empresaLimpa(r.data.empresa)}`.trim();
const per = (r) => `${dataBR(r.data.inicio)} a ${r.data.fim ? dataBR(r.data.fim) : 'atual'}`;

export function usaParadigmas(dados) {
  return dados.periodos.some((r) => r.data.paradigmaRuido || r.data.paradigmaVibracao);
}
// de onde vêm os paradigmas vinculados: 'terceiros' (só laudos juntados aos autos), 'misto' ou 'signatario'
export function origemParadigmas(dados) {
  const u = paradigmasUsados(dados); const t = u.filter(deTerceiro).length;
  return !u.length ? '' : t === u.length ? 'terceiros' : t ? 'misto' : 'signatario';
}

export function quadrosParadigmasMetodologia(d, dados) {
  if (!usaParadigmas(dados)) return false;
  const P = dados.paradigmas;
  const todosUsados = paradigmasUsados(dados);
  const terceiros = todosUsados.filter(deTerceiro);
  const peritos = [...new Set(terceiros.map((p) => String(p.data.peritoOrigem).trim()))];
  const listaPeritos = peritos.length > 1 ? `${peritos.slice(0, -1).join(', ')} e ${peritos.at(-1)}` : peritos[0];
  if (terceiros.length && terceiros.length === todosUsados.length) d.texto(`A quantificação do ruído e da vibração usa exclusivamente as medições constantes dos laudos periciais juntados aos autos (prova emprestada, art. 372 do CPC), elaborados ${peritos.length > 1 ? 'pelos peritos' : 'pelo perito'} ${listaPeritos} em outros processos, em veículos com características técnicas semelhantes às dos conduzidos pelo requerente. A similaridade considera, nesta ordem: posição do motor, geração e isolamento da cabine, suspensão da cabine e do assento, configuração do veículo e tipo de via predominante. Os valores e as condições de medição são os registrados nos laudos de origem; o que eles não informam consta como não informado.`);
  else if (terceiros.length) d.texto(`A quantificação do ruído e da vibração usa medições realizadas pelo signatário e medições constantes dos laudos periciais juntados aos autos, elaborados ${peritos.length > 1 ? 'pelos peritos' : 'pelo perito'} ${listaPeritos} (prova emprestada, art. 372 do CPC), em veículos com as mesmas características técnicas dos conduzidos pelo requerente. A similaridade considera, nesta ordem: posição do motor, geração e isolamento da cabine, suspensão da cabine e do assento, configuração do veículo e tipo de via predominante.`);
  else d.texto('A quantificação do ruído e da vibração usa medições realizadas pelo signatário em veículos com as mesmas características técnicas dos conduzidos pelo requerente (prova emprestada, art. 372 do CPC). A similaridade considera, nesta ordem: posição do motor, geração e isolamento da cabine, suspensão da cabine e do assento, configuração do veículo e tipo de via predominante.');
  d.quadro('Veículos do requerente e paradigmas de medição', [['Vínculo', 'Veículo do requerente', 'Família', 'Veículo efetivamente medido', 'Fonte (processo e data)', 'Jornada (h)'],
    ...dados.periodos.map((r, i) => {
      const pr = P.get(r.data.paradigmaRuido), pv = P.get(r.data.paradigmaVibracao);
      // vínculo encerrado até 28/04/1995: enquadramento pela categoria profissional, sem necessidade de paradigma
      const soCategoria = r.data.fim && r.data.fim <= '1995-04-28';
      const medido = [pr && `Ruído: ${rotuloParadigma(pr)}`, pv && pv !== pr && `VCI: ${rotuloParadigma(pv)}`].filter(Boolean).join('\n')
        || (soCategoria ? 'Não se aplica (categoria profissional até 28/04/1995)' : '[[PESQUISAR: sem paradigma no banco]]');
      const fontes = [...new Set([pr, pv].filter(Boolean).map((x) => citacaoDe(x)))].join('\n');
      return [vinculoNome(r, i), [r.data.veiculoMarca, r.data.veiculoModelo, r.data.veiculoAno].filter(Boolean).join(' ') || r.data.grupoVeiculo || (soCategoria ? '—' : '[[veículo]]'),
        (pr || pv) ? `${(pr || pv).data.familia}` : '', medido, fontes, (pr || pv) ? `${(pr || pv).data.jornadaLaudo || '?'} h` : ''];
    })], { larguras: [0.15, 0.17, 0.1, 0.22, 0.26, 0.1], tam: 8.5, alinhar: 'left', semRevisao: true, fonte: fonteDosParadigmas(todosUsados) });
  // equações em notação matemática do Word (Office Math), não em texto
  const T8 = M.frac(M.t('T'), M.n('8'));
  d.quadro('Equações de normalização pela jornada', [['Grandeza', 'Equação'],
    ['Ruído (q = 5)', { omml: `${M.t('NEN')}${M.n(' = ')}${M.sub(M.t('L'), M.n('avg'))}${M.n(' + 16,61 · ')}${M.log(M.par(T8))}` }],
    ['Vibração – aceleração', { omml: `${M.sub(M.t('a'), M.n('ren'))}${M.par(M.t('T'))}${M.n(' = ')}${M.sub(M.t('a'), M.n('rep'))}${M.n(' · ')}${M.raiz(T8)}` }],
    ['Vibração – dose', { omml: `${M.sub(M.t('VDV'), M.n('R'))}${M.par(M.t('T'))}${M.n(' = ')}${M.sub(M.t('VDV'), M.n('R, laudo'))}${M.n(' · ')}${M.sup(M.par(M.frac(M.t('T'), M.sub(M.t('T'), M.n('laudo')))), M.n('0,25'))}` }]],
  { larguras: [0.35, 0.65], fonte: 'Manual de Aposentadoria Especial do INSS (2017); NHO-09. T: tempo diário de condução (h); T laudo: jornada do laudo de origem (h).' });
  d.texto('Até 18/11/2003 o valor comparado ao limite é o Lavg, pois a legislação remetia integralmente ao Anexo 1 da NR-15; a partir de 19/11/2003, somente o NEN, normalizado para a jornada.');
  d.quadro('Tempo de condução adotado por vínculo', [['Vínculo', 'Período', 'T (h/dia)', 'Base da informação'],
    ...dados.periodos.map((r, i) => (r.data.fim && r.data.fim <= '1995-04-28' ? [vinculoNome(r, i), per(r), 'não se aplica', 'categoria profissional (até 28/04/1995): o tempo de condução não interfere no enquadramento'] : [vinculoNome(r, i), per(r), isFinite(tempoConducao(r, dados).T) ? fmtHoras(tempoConducao(r, dados).T) : r.data.conducaoH ? `[[T: "${r.data.conducaoH}" – informe um número de horas]]` : '[[T]]', tempoConducao(r, dados).base || r.data.conducaoBase || '[[base da informação]]']))],
  { larguras: [0.22, 0.2, 0.13, 0.45], alinhar: 'left' });
  const usados = [...new Set(dados.periodos.flatMap((r) => [r.data.paradigmaRuido, r.data.paradigmaVibracao]).filter(Boolean))].map((c) => P.get(c)).filter(Boolean);
  if (usados.length) {
    d.quadro('Instrumentação dos paradigmas', [['Paradigma', 'Fonte', 'Equipamento, número de série e calibração'],
      ...usados.map((p) => {
        const x = p.data;
        const partes = [];
        // paradigma da base: certificado fora da época da medição não é citado (cita-se o instrumento e a série)
        const certR = !certificadoVencido(x.ruidoCertData, x.dataMedicao, dados.regraCertMeses);
        if (x.ruidoEquip) partes.push(`${x.ruidoEquip}${x.ruidoSerie ? `, SN ${x.ruidoSerie}` : ''}${certR && x.ruidoCert ? `, certificado ${x.ruidoCert}` : ''}${certR && x.ruidoCertData ? ` (${x.ruidoCertData})` : ''}`);
        if (x.calibEquip) partes.push(`${/^calibrador/i.test(x.calibEquip) ? '' : 'calibrador '}${x.calibEquip}${x.calibSerie ? `, SN ${x.calibSerie}` : ''}${x.calibCertData ? ` (${x.calibCertData})` : ''}`);
        const certV = !certificadoVencido(x.vibCertData, x.dataMedicao, dados.regraCertMeses);
        if (x.vibEquip) partes.push(`${x.vibEquip}${x.vibSerie ? `, série ${x.vibSerie}` : ''}${certV && x.vibCertData ? ` (calibrado em ${x.vibCertData})` : ''}`);
        return [rotuloParadigma(p), citacaoDe(p) || '', partes.join('; ') || (deTerceiro(p) ? 'não informada no laudo de origem' : '[[instrumentação]]')];
      })], { larguras: [0.22, 0.28, 0.5], tam: 8.5, alinhar: 'left', semRevisao: true, fonte: 'Relatórios de medição dos laudos de origem.' });
  }
  return true;
}

// Janelas de vibração (previdenciário)
const LIM_ISO_AREN = 0.86; // fronteira superior da zona de cautela, ISO 2631-1 (8 h, Figura B.1), conforme a Nota Técnica ASPEJUDI nº 001/2013
const LIM_ISO_VDV = 17;
const LIM_NR15_AREN = 1.1;
const LIM_NR15_VDV = 21;

export function subperiodosVibracao(r) {
  const ini = r.data.inicio, fim = r.data.fim || hojeLocal();
  const J = [{ ini: '0000-01-01', fim: '1997-03-05', crit: 'cod115' }, { ini: '1997-03-06', fim: '2014-08-13', crit: 'iso' }, { ini: '2014-08-14', fim: '9999-12-31', crit: 'nr15' }];
  return J.map((j) => ({ ini: ini > j.ini ? ini : j.ini, fim: fim < j.fim ? fim : j.fim, crit: j.crit })).filter((x) => ini && x.ini <= x.fim);
}

export function memoriasParadigmas(d, dados, { numero = '' } = {}) {
  if (!usaParadigmas(dados)) return false;
  let sub = 0; let titulo = false;
  const cab = (t) => { if (!titulo && numero) { d.h2(numero, 'Memória de cálculo dos paradigmas'); titulo = true; } sub += 1; d.h3(numero ? `${numero}.${sub}` : '', t); };
  const P = dados.paradigmas;
  const linhasR = [];
  dados.periodos.forEach((r, i) => {
    const p = P.get(r.data.paradigmaRuido);
    if (!r.data.paradigmaRuido) return;
    for (const sp of subperiodosRuido([r])) {
      const lavg = p ? numP(p.data.lavg) : NaN;
      const T = tempoConducao(r, dados).T;
      const nen = sp.janela.crit === 'NEN' && isFinite(T) ? nenParaJornada(lavg, T) : NaN;
      const valor = sp.janela.crit === 'Lavg' ? lavg : nen;
      const supera = isFinite(valor) ? (superaLimite(valor, sp.janela.lim) ? 'SIM' : 'NÃO') : '[[?]]';
      linhasR.push([`V${i + 1} – ${dataBR(sp.ini)} a ${!r.data.fim && sp.fim === hojeLocal() ? "atual" : dataBR(sp.fim)}`, p ? [semNotas(p.data.marca), semNotas(p.data.modelo)].filter(Boolean).join(' ') : `[[${r.data.paradigmaRuido}?]]`,
        f1(lavg), isFinite(T) ? fmtHoras(T) : '[[T]]', sp.janela.crit === 'NEN' ? f1(nen) : '—',
        `${sp.janela.crit} > ${sp.janela.lim}`, f1(valor), supera]);
    }
  });
  if (linhasR.length) {
    cab('Ruído (q = 5)');
    d.quadro('Memória de cálculo do ruído (q = 5)', [['Subperíodo', 'Paradigma', 'Lavg (dB(A))', 'T', 'NEN (dB(A))', 'Critério da época', 'Valor comparado', 'Supera?'], ...linhasR],
      { larguras: [0.19, 0.14, 0.09, 0.07, 0.1, 0.13, 0.15, 0.13], tam: 8.5, alinhar: 'left', semRevisao: true });
  }
  const linhasV = [];
  dados.periodos.forEach((r, i) => {
    if (!r.data.paradigmaVibracao) return;
    const p = P.get(r.data.paradigmaVibracao);
    const T = tempoConducao(r, dados).T;
    // a mesma normalização da conclusão (paradigmas.js): arep·√(T/8) ou, sem arep, aren do laudo·√(T/Tlaudo)
    const vb = p ? vibracaoDoParadigma(p, T) : { aren: NaN, vdv: NaN, base: NaN, temArep: true };
    const { aren, vdv } = vb;
    const arep = vb.base;
    for (const sp of subperiodosVibracao(r)) {
      let crit, res;
      if (sp.crit === 'cod115') { crit = 'Cód. 1.1.5 (Dec. 53.831/64)'; res = '[[avaliar: perfuratrizes e marteletes]]'; }
      else if (sp.crit === 'iso') {
        crit = 'ISO 2631-1 – zona de cautela';
        res = !isFinite(aren) ? 'Sem dados' : (superaLimite(aren, LIM_ISO_AREN, 2) || superaLimite(vdv, LIM_ISO_VDV, 2)) ? 'Acima da fronteira superior' : 'Até a fronteira superior';
      } else {
        crit = 'NR-15, Anexo 8';
        res = !isFinite(aren) ? 'Sem dados' : (superaLimite(aren, LIM_NR15_AREN, 2) || superaLimite(vdv, LIM_NR15_VDV, 2)) ? 'Acima do LE' : 'Abaixo do LE';
      }
      linhasV.push([`V${i + 1} – ${dataBR(sp.ini)} a ${!r.data.fim && sp.fim === hojeLocal() ? "atual" : dataBR(sp.fim)}`, p ? [semNotas(p.data.marca), semNotas(p.data.modelo)].filter(Boolean).join(' ') : 'Sem dados',
        vb.temArep ? f2(arep) : `${f2(arep)} (aren, ${String(vb.tLaudo).replace('.', ',')} h)`, isFinite(T) ? fmtHoras(T) : '[[T]]', f2(aren), f2(vdv), crit, res]);
    }
  });
  if (linhasV.length) {
    cab('Vibração de corpo inteiro');
    d.quadro('Memória de cálculo da vibração de corpo inteiro', [['Subperíodo', 'Paradigma', 'arep (m/s²)', 'T', 'aren(T) (m/s²)', 'VDVR(T)', 'Critério da época', 'Resultado'], ...linhasV],
      { larguras: [0.18, 0.15, 0.09, 0.07, 0.09, 0.1, 0.16, 0.16], tam: 8.5, alinhar: 'left', semRevisao: true,
        fonte: `Elaborado pelo signatário. ISO 2631-1: fronteira superior da zona de cautela (aren ${String(LIM_ISO_AREN).replace('.', ',')} m/s² para 8 h, conforme a Nota Técnica ASPEJUDI nº 001/2013, ou VDV ${LIM_ISO_VDV} m/s^1,75); NR-15, Anexo 8: limite de exposição aren 1,1 m/s² ou VDVR 21,0 m/s^1,75.` });
  }
  return sub > 0;
}


// Forma de enquadramento, prova e medidas de controle por período (IN 128/2022)
// Linha do tempo: cada vínculo dividido pelos marcos legais (o trecho de cada regime aparece destacado)
const MARCOS_PREV = [
  ['Até 28/04/1995', 'Categoria ou agente; ruído > 80 dB(A)', '1900-01-01', '1995-04-28'],
  ['29/04/1995 a 05/03/1997', 'Exposição efetiva; ruído > 80 dB(A)', '1995-04-29', '1997-03-05'],
  ['06/03/1997 a 18/11/2003', 'Dec. 2.172/1997; ruído > 90 dB(A)', '1997-03-06', '2003-11-18'],
  ['19/11/2003 a 13/11/2019', 'Dec. 4.882/2003; NEN > 85 dB(A)', '2003-11-19', '2019-11-13'],
  ['A partir de 14/11/2019', 'EC nº 103/2019', '2019-11-14', '2999-12-31'],
];
const cortaNaPalavra = (t, n) => (t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '')}…`);
const MARCOS_SEM_RUIDO = ['Categoria profissional ou agente nocivo', 'Agente nocivo (Dec. 53.831/64 e 83.080/79)', 'Anexo IV (Dec. 2.172/97 e 3.048/99)', 'Anexo IV; NHO a partir de 01/01/2004', 'EC nº 103/2019'];
export function linhaDoTempo(d, periodos, { ruido = true } = {}) {
  const ps = (periodos || []).filter((r) => r.data.inicio);
  if (!ps.length) return d;
  const hoje = new Date().toISOString().slice(0, 10);
  const lin = ps.map((r, i) => [`${ps.length > 1 ? `V${i + 1} – ` : ''}${cortaNaPalavra(empresaLimpa(r.data.empresa), 60) || 'vínculo'}`, ...MARCOS_PREV.map(([, , a, b]) => {
    const ini = r.data.inicio > a ? r.data.inicio : a;
    const fimV = r.data.fim || hoje;
    const fim = fimV < b ? fimV : b;
    if (ini > fim) return { t: '–', corTexto: 'A6B4C8' };
    return { t: `${dataBR(ini)}\na\n${r.data.fim || fim < fimV ? dataBR(fim) : 'atual'}`, cor: 'DCE6F2', b: true, corTexto: '1B365D' };
  })]);
  return d.quadroDestaque('Linha do tempo dos vínculos e marcos legais', [['Vínculo', ...MARCOS_PREV.map(([t, x], i) => `${t}\n${ruido ? x : MARCOS_SEM_RUIDO[i]}`)], ...lin],
    { larguras: [0.2, 0.16, 0.16, 0.16, 0.16, 0.16], fonte: ruido ? 'Elaborado pelo signatário. Vibração de corpo inteiro: ISO 2631 até 13/08/2014 e NR-15, Anexo 8, a partir de 14/08/2014.' : 'Elaborado pelo signatário.' });
}

// Fluxo da avaliação (figura), conforme o tipo de documento; usa as datas das vistorias quando houver
export function fluxoAvaliacao(d, dados, tipo) {
  const c = dados.c || {};
  const vist = datasDasVistorias(c);
  const dil = vist ? `Vistoria${variasVistorias(c) ? 's' : ''} em ${vist}` : 'Inspeção no local';
  const extra = c.tipoAtuacao === 'Extrajudicial';
  const F = {
    trab: [extra ? { t: 'Documentos', d: 'Documentos de SST, PPP, LTCAT/PGR e fichas de EPI' } : { t: 'Autos e quesitos', d: 'Despacho, inicial, defesa e documentos de SST' }, { t: extra ? 'Vistoria' : 'Diligência', d: `${dil}; entrevistas ${extra ? 'no local' : 'com as partes'}` },
      { t: 'Avaliações ambientais', d: 'NHO da FUNDACENTRO; equipamentos calibrados' }, { t: 'Confronto e conclusão', d: 'NR-15 e NR-16; EPI; respostas aos quesitos' }],
    prev: [{ t: extra ? 'Documentos e formulários' : 'Autos e formulários', d: 'PPP, LTCAT, CTPS e vínculos' }, { t: dados.periodos?.some((r) => r.data.paradigmaRuido || r.data.paradigmaVibracao) ? 'Similaridade' : extra ? 'Vistoria' : 'Diligência', d: dados.periodos?.some((r) => r.data.paradigmaRuido || r.data.paradigmaVibracao) ? 'Paradigmas medidos em veículos e máquinas equivalentes' : dil },
      { t: 'Normalização', d: 'Jornada efetiva: NEN, aren e VDVR' }, { t: 'Enquadramento por período', d: 'Legislação vigente à época (tempus regit actum)' }],
    penosidade: [{ t: 'Entrevista do segurado', d: 'Vínculos, veículos, cargas, trajetos e jornadas' }, { t: 'Veículo e família técnica', d: 'Cabine, motor, suspensão, época' },
      { t: 'Paradigmas e normalização', d: 'Ruído e vibração medidos; jornada de condução' }, { t: 'Penosidade e enquadramento', d: 'IAC 5 do TRF4; marcos legais por período' }],
    at: [{ t: 'Laudo pericial', d: 'Metodologia, medições e conclusões' }, { t: 'Acompanhamento', d: vist ? `Diligência${variasVistorias(c) ? 's' : ''} de ${vist}` : 'Registros da diligência' },
      { t: 'Análise técnica', d: 'Confronto com normas, NHO e documentos' }, { t: 'Manifestação', d: 'Divergências, quesitos e conclusão' }],
  }[tipo];
  if (!F) return d;
  return d.fluxo('Etapas da avaliação', F);
}

export function quadroFormaEnquadramento(d, dados) {
  // sem ruído ou vibração no caso (medição, paradigma ou motorista), os marcos não falam em dB(A)
  const ruido = dados.medicoes?.some((m) => /Ru[ií]do|Vibra/.test(m.data.agente || ''))
    || dados.periodos?.some((r) => r.data.paradigmaRuido || r.data.paradigmaVibracao || /motorista|caminh|ônibus|cobrador|tratorist/i.test(`${r.data.cargo || ''}`));
  if (dados?.periodos?.length) linhaDoTempo(d, dados.periodos, { ruido });
  return d.quadro('Forma de enquadramento, prova e medidas de controle', [['Período', 'Enquadramento', 'Documentos', 'Permanência', 'EPC / EPI'],
    ['Até 28/04/1995', 'Categoria profissional ou agente nocivo', ruido ? 'CTPS para categoria; formulário e laudo para ruído' : 'Comprovação do exercício da profissão para categoria; formulário para agente', 'Não exigida (art. 286, § 2º)', 'Não considerados'],
    ['29/04/1995 a 13/10/1996', 'Agente nocivo', ruido ? 'Formulário; laudo para ruído' : 'Formulário', 'Exigida', 'Não considerados'],
    ['14/10/1996 a 02/12/1998', 'Agente nocivo', 'Formulário com base em LTCAT ou PPP', 'Exigida', 'EPC informado; EPI não considerado'],
    ['03/12/1998 a 31/12/2003', 'Agente nocivo', 'Formulário com base em LTCAT ou PPP', 'Exigida', 'EPC e EPI considerados (art. 291), exceto para o ruído (art. 291, § 2º; STF, Tema 555)'],
    ['A partir de 01/01/2004', 'Agente nocivo', 'PPP com base em LTCAT', 'Exigida', 'EPC e EPI considerados, exceto para o ruído (art. 291, § 2º; STF, Tema 555); NHO exigidas nas avaliações realizadas a partir de 01/01/2004 (art. 289, parágrafo único)']],
  { larguras: [0.2, 0.18, 0.24, 0.14, 0.24], tam: 9, fonte: 'Elaborado pelo signatário com base em Brasil (2022, arts. 274, 281, 286, 289 e 291).' });
}

// Requisitos cumulativos do EPI (art. 291 da IN 128/2022), para preencher por período
export function quadroRequisitosEpi(d, dados) {
  const extra = dados?.c?.tipoAtuacao === 'Extrajudicial';
  if (dados && !dados.epis.length) {
    d.quadro('Requisitos do EPI – art. 291 da IN 128/2022', [['Requisito', 'Situação', 'Evidência'],
      ...['I – Hierarquia: medidas coletivas e administrativas antes do EPI', 'II – Funcionamento e uso ininterrupto, conforme o fabricante', 'III – Certificado de Aprovação válido', 'IV – Periodicidade de troca comprovada por recibo', 'V – Higienização'].map((t) => [t, 'Não comprovado', extra ? 'Sem registros' : 'Sem registros nos autos'])],
    { larguras: [0.5, 0.18, 0.32], tam: 9, fonte: 'Elaborado pelo signatário com base em Brasil (2022, art. 291). Os requisitos são cumulativos.' });
    return d.texto('Não comprovados os requisitos cumulativos do art. 291, não se considera neutralizada a exposição pelo uso de EPI.');
  }
  return d.quadro('Requisitos do EPI – art. 291 da IN 128/2022', [['Requisito', 'Atendido?', 'Evidência'],
    ['I – Hierarquia: medidas coletivas e administrativas antes do EPI', '[[S/N]]', '[[PGR/PPRA, inventário de riscos]]'],
    ['II – Funcionamento e uso ininterrupto, conforme o fabricante', '[[S/N]]', '[[observação / ordens de serviço]]'],
    ['III – Certificado de Aprovação válido', '[[S/N]]', '[[nº do CA e validade]]'],
    ['IV – Periodicidade de troca comprovada por recibo', '[[S/N]]', '[[fichas de entrega]]'],
    ['V – Higienização', '[[S/N]]', '[[procedimento / registros]]']],
  { larguras: [0.5, 0.14, 0.36], tam: 9, alinhar: 'left', fonte: 'Elaborado pelo signatário com base em Brasil (2022, art. 291). Os requisitos são cumulativos e só se aplicam a partir de 03/12/1998.' });
}


// Códigos de enquadramento previdenciário sugeridos pelos agentes do período
// (antes de 06/03/1997: Decretos 53.831/64 e 83.080/79; depois: Anexo IV dos Decretos 2.172/97 e 3.048/99)
const COD = [
  [/ru[ií]do/i, '1.1.6', '2.0.1'], [/calor|temperatura/i, '1.1.1', '2.0.4'], [/vibra|trepida/i, '1.1.5', '2.0.2'],
  [/biol|microrganism|hospital/i, '1.3.2', '3.0.1'], [/esgoto|lixo/i, '', '3.0.1'], [/[óo]leo|graxa|hidrocarb|mineral/i, '1.2.11', '1.0.7 (óleos minerais) ou 1.0.17 (derivados de petróleo)'],
  [/s[ií]lica|poeira/i, '1.2.10', '1.0.18'], [/benzeno/i, '1.2.11', '1.0.3'], [/eletric/i, '1.1.8', ''],
];
export function codigosEnquadramento(agentes, inicio, fim) {
  const t = String(agentes || '');
  const ini = inicio || '0000', f = fim || '9999';
  const antes = ini <= '1997-03-05', depois = f >= '1997-03-06';
  const out = [];
  for (const [re, a, b] of COD) {
    if (!re.test(t)) continue;
    const c = [antes && a, depois && b].filter(Boolean).join(' / ');
    if (c) out.push(c);
  }
  if (ini <= '1995-04-28' && /motorista|caminh|[ôo]nibus|cobrador/i.test(t)) out.push('2.4.4 (categoria)');
  return out.length ? out.join('; ') : '[[cód.]]';
}

// Texto da determinação judicial a partir do cadastro
export function textoDeterminacao(dados, prev) {
  const c = dados.c;
  if (!v(c.despachoRef)) return '';
  // usa só a decisão principal (primeiro item); o histórico de intimações não entra no laudo
  const seg = v(c.despachoRef).split(/;\s*/)[0];
  const ev = seg.match(/\b(?:ev(?:ento)?\.?\s*(\d+)|mov(?:\.|imento)?\s*(\d+(?:\.\d+)?)|ID\s*([\w.-]+)|fls?\.\s*([\d\-–]+))/i);
  const dt = seg.match(/\b(\d{4})-(\d{2})-(\d{2})\b/) || seg.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
  const data = dt ? (dt[1].length === 4 ? `${dt[3]}/${dt[2]}/${dt[1]}` : dt[0]) : '';
  let ref;
  if (ev) ref = ev[1] ? `da decisão do evento ${ev[1]}` : ev[2] ? `da decisão do mov. ${ev[2]}` : ev[3] ? `da decisão de ID ${ev[3]}` : `do despacho de fls. ${ev[4]}`;
  else ref = /^(d[ae]|conforme)\b/i.test(seg) ? seg.replace(/^conforme\s+/i, '') : `de ${seg.replace(/\s*\(.*$/, '')}`;
  // só o laudo previdenciário traz os períodos no Quadro 1; nos demais, o 1º quadro é o registro da diligência
  const onde = prev ? (dados.periodos.length > 1 ? ' indicados no Quadro 1' : ' indicado no Quadro 1') : '';
  const vinc = dados.periodos.length ? ` nos ${dados.periodos.length > 1 ? `${dados.periodos.length} períodos controvertidos${onde}` : `período controvertido${onde}`}` : '';
  const obj = prev ? `apurar as condições de trabalho da parte autora e a exposição a agentes nocivos à saúde ou à integridade física${vinc}, para fins de reconhecimento de tempo especial`
    : `apurar as condições de trabalho e a caracterização ou não de ${(c.objeto || []).join(' e ').toLowerCase() || 'insalubridade e/ou periculosidade'}${vinc}`;
  const extras = [/IAC/i.test(c.despachoRef) && 'observados, quanto à penosidade, os parâmetros do IAC nº 5 do TRF4',
    dados.quesitos.some((q) => q.data.origem === 'Juízo') && 'com resposta aos quesitos do Juízo e das partes'].filter(Boolean);
  return `Por meio ${ref}${data ? `, de ${data}` : ''}, foi determinada a realização de perícia técnica para ${obj}${extras.length ? `, ${extras.join(', ')}` : ''}.`;
}

// ---------- Apêndices: relatórios das medições anexados na aba Campo ----------
export async function apendicesDoCaso(dados) {
  const { apendicesRegistros, paginasDoArquivo, LETRAS, lerFaixaPaginas, paginasDeRelatorio, textosDoPdf, tituloApendice } = await import('../apendices.js');
  const { obterAnexo } = await import('../sync.js');
  const regs = await apendicesRegistros(dados.id);
  const out = []; let falhas = 0; const semRelatorios = []; const semRelatoriosLgpd = [];
  for (const r of regs) {
    try {
      const blob = await obterAnexo(r.id);
      const paginas = await paginasDoArquivo(blob, r.data.mime);
      out.push({ letra: LETRAS[out.length] || String(out.length + 1), titulo: tituloApendice(r.data.titulo || r.data.nome), paginas });
    } catch (e) { falhas++; falhou(r.data.titulo || r.data.nome, e); }
  }
  // certificados de calibração dos equipamentos usados (anexados em Configurações → Equipamentos)
  for (const e of equipamentosUsados(dados)) {
    if (!e.data.certificadoAnexoId) continue;
    try {
      const reg = await db.records.get(e.data.certificadoAnexoId);
      if (!reg || reg.deleted) continue;
      const blob = await obterAnexo(reg.id);
      const paginas = await paginasDoArquivo(blob, reg.data.mime || blob.type);
      out.push({ letra: LETRAS[out.length] || String(out.length + 1), titulo: `Certificado de calibração – ${[e.data.nome, e.data.modelo].filter(Boolean).join(' ')}${e.data.serie ? ` (série ${e.data.serie})` : ''}`, paginas });
    } catch (err) { falhas++; falhou(`certificado de calibração – ${[e.data.nome, e.data.modelo].filter(Boolean).join(' ')}`, err); }
  }
  // paradigmas usados: a ficha de cada um (dados da base) e os relatórios de medição originais anexados ao paradigma
  const usados = paradigmasUsados(dados);
  if (usados.length) {
    out.push({ letra: LETRAS[out.length] || String(out.length + 1), titulo: 'Fichas dos paradigmas de medição utilizados', fichas: usados });
    // relatórios de cada paradigma: o arquivo próprio de relatórios ou, sem ele, as páginas dos relatórios
    // dentro do laudo de origem (as informadas no paradigma ou as achadas pelo texto do aparelho)
    const vistos = new Map(); // mesmo arquivo e mesmas páginas em vários paradigmas: um apêndice só
    for (const p of usados) {
      const idArq = p.data.relatoriosAnexoId || p.data.anexoId;
      if (!idArq) { semRelatorios.push(p.data.codigo); continue; }
      // extrajudicial: os relatórios do medidor trazem trabalhador e empresa avaliada; só vão se marcados "sem nomes" (LGPD)
      if (/extrajudicial/i.test(p.data.fonteTipo || '') && !/^sim/i.test(String(p.data.relatoriosSemNomes || ''))) { semRelatoriosLgpd.push(p.data.codigo); continue; }
      // relatórios em vários arquivos (ex.: ruído, VCI e VMB separados): o principal e os extras, em sequência
      const extras = p.data.relatoriosAnexoId ? String(p.data.relatoriosExtras || '').split(/[\s,;]+/).filter(Boolean) : [];
      const chave = `${idArq}|${extras.join(',')}|${p.data.relatoriosAnexoId ? '' : p.data.paginasRelatorios || ''}`;
      if (vistos.has(chave)) {
        const ap = vistos.get(chave);
        ap.cods.push(rotuloParadigma(p));
        ap.titulo = `Relatórios de medição dos paradigmas ${ap.cods.join(', ')}`;
        continue;
      }
      try {
        const reg = await db.records.get(idArq);
        const blob = await obterAnexo(idArq);
        const mime = reg?.data?.mime || blob.type;
        let sel = null;
        if (!p.data.relatoriosAnexoId) {
          sel = lerFaixaPaginas(p.data.paginasRelatorios);
          if (!sel.length && /pdf/i.test(mime)) sel = paginasDeRelatorio(await textosDoPdf(blob));
          if (!sel.length) { semRelatorios.push(p.data.codigo); continue; } // laudo digitalizado sem texto: informe as páginas no paradigma
        }
        const paginas = await paginasDoArquivo(blob, mime, { paginas: sel });
        for (const ex of extras) {
          try {
            const rx = await db.records.get(ex);
            if (!rx || rx.deleted) continue;
            const bx = await obterAnexo(ex);
            paginas.push(...await paginasDoArquivo(bx, rx.data?.mime || bx.type));
          } catch (e) { falhas++; falhou(`relatório extra do paradigma ${p.data.codigo}`, e); }
        }
        if (paginas.length) {
          const ap = { letra: LETRAS[out.length] || String(out.length + 1), titulo: `Relatórios de medição do paradigma ${rotuloParadigma(p)}`, paginas, cods: [rotuloParadigma(p)] };
          out.push(ap); vistos.set(chave, ap);
        }
      } catch (e) { falhas++; falhou(`relatórios do paradigma ${p.data.codigo}`, e); semRelatorios.push(p.data.codigo); }
    }
  }
  return { apendices: out, falhasApendice: falhas, semRelatorios, semRelatoriosLgpd };
}

// paradigmas citados nos vínculos (ruído e vibração), na ordem dos vínculos
export function paradigmasUsados(dados) {
  const P = dados.paradigmas || new Map();
  return [...new Set((dados.periodos || []).flatMap((r) => [r.data.paradigmaRuido, r.data.paradigmaVibracao]).filter(Boolean))].map((c) => P.get(c)).filter(Boolean);
}

// ficha de um paradigma: tudo o que a base tem da medição, para o leitor conferir a origem dos valores
// NEN da ficha sempre com q = 5: calculado do Lavg e da jornada do laudo de origem (o "NEN no laudo" cadastrado pode
// ter vindo do Leq, q = 3); sem esses dois dados, o valor cadastrado
export function nenFicha(x = {}) {
  const lavg = Number(String(x.lavg ?? '').replace(',', '.')), t = Number(String(x.jornadaLaudo ?? '').replace(',', '.'));
  // só o NEN calculado com q = 5 (Lavg e jornada do laudo de origem); o valor digitado pode ser de q = 3
  if (!String(x.lavg ?? '').trim() || !(t > 0) || !isFinite(lavg)) return '';
  return fmt(lavg + 16.61 * Math.log10(t / 8), 1);
}

export function fichaParadigma(d, p, dados) {
  const x = p.data;
  const n = (t) => semNotas(t);
  const num = (t, dec = 2) => { const k = Number(String(t ?? '').replace(',', '.')); return isFinite(k) && String(t ?? '').trim() !== '' ? fmt(k, dec) : ''; };
  const ano = /^\d{4}/.test(String(x.ano || '')) ? String(x.ano).trim() : '';
  const epoca = n(x.epocaFabricacao);
  // trabalhista: sem NEN (critério previdenciário); dB(A) com uma casa decimal
  const prevF = contextoLegal(dados?.c || {}).prev !== false;
  const ruido = [num(x.lavg, 1) && `Lavg de ${num(x.lavg, 1)} dB(A) (dosimetria com q = 5)`, num(x.leq, 1) && `Leq de ${num(x.leq, 1)} dB(A) (q = 3)`,
    !prevF ? '' : nenFicha(x) ? `NEN de ${nenFicha(x)} dB(A) (q = 5) para a jornada de ${String(x.jornadaLaudo).trim()} h do laudo de origem`
      : num(x.nenLaudo, 1) && `NEN de ${num(x.nenLaudo, 1)} dB(A) no laudo de origem [[conferir: informe o Lavg e a jornada do laudo no paradigma para o cálculo com q = 5]]`,
    num(x.duracaoRuidoMin, 1) && `amostra de ${num(x.duracaoRuidoMin, 1)} min`].filter(Boolean);
  const vci = [num(x.arep) && `aceleração (arep) de ${num(x.arep)} m/s²`, num(x.arenLaudo) && `aren de ${num(x.arenLaudo)} m/s²`, num(x.vdvrLaudo) && `VDVR de ${num(x.vdvrLaudo)} m/s^1,75`,
    n(x.eixoDominante) && `eixo dominante ${n(x.eixoDominante)}`, n(x.tempoVibracao) && `amostra de ${n(x.tempoVibracao)}`].filter(Boolean);
  // certificado fora da época da medição não é citado (cita-se o instrumento e a série)
  const okR = !certificadoVencido(x.ruidoCertData, x.dataMedicao), okV = !certificadoVencido(x.vibCertData, x.dataMedicao);
  const linhas = [
    ['Veículo ou máquina', [n(x.tipo), [n(x.marca), n(x.modelo)].filter(Boolean).join(' ')].filter(Boolean).join(' – ')],
    ['Ano de fabricação', ano || (epoca ? `não informado no laudo de origem (modelo fabricado em ${epoca})` : 'não informado no laudo de origem')],
    ['Família técnica', n(x.familia)],
    ['Cabine e configuração', [n(x.cabine), n(x.arCondicionado) && `ar-condicionado: ${n(x.arCondicionado).toLowerCase()}`, n(x.configuracao), n(x.via) && `via: ${n(x.via)}`].filter(Boolean).join('; ')],
    ['Fonte da medição', citacaoDe(p)],
    ['Ruído', ruido.join('; ')],
    ['Vibração de corpo inteiro', vci.join('; ')],
    ['Vibração de mãos e braços', num(x.arenVmb) && `aren de ${num(x.arenVmb)} m/s²`],
    ['Instrumentos', [n(x.ruidoEquip) && `${n(x.ruidoEquip)}${x.ruidoSerie ? `, série ${x.ruidoSerie}` : ''}${okR && n(x.ruidoCert) ? `, certificado ${n(x.ruidoCert)}` : ''}${okR && n(x.ruidoCertData) ? ` de ${n(x.ruidoCertData)}` : ''}`,
      n(x.vibEquip) && `${n(x.vibEquip)}${x.vibSerie ? `, série ${x.vibSerie}` : ''}${okV && n(x.vibCertData) ? `, certificado de ${n(x.vibCertData)}` : ''}`].filter(Boolean).join('\n')],
  ].filter(([, v]) => String(v || '').trim());
  return d.quadro(`Ficha do paradigma ${rotuloParadigma(p)}`, [['Item', 'Registro'], ...linhas],
    { larguras: [0.26, 0.74], tam: 9, alinhar: 'left', semRevisao: true,
      fonte: `${deTerceiro(p) ? 'Laudo pericial juntado aos autos (prova emprestada)' : 'Banco de paradigmas do signatário'}. Valores normalizados (${prevF ? 'NEN, ' : ''}aren, VDVR) referem-se à jornada do laudo de origem; a aplicação a este caso está na memória de cálculo.` });
}

// "Integram o presente laudo o Anexo I – ... e os Apêndices A a C – ..."
export function textoIntegram(d, { fotos = false, rotuloFotos = 'Anexo I – Relatório fotográfico da diligência', apendices = [], anexos = [], doc = 'laudo' }) {
  const itens = [];
  if (fotos) itens.push(`o ${rotuloFotos}`);
  for (const a of anexos) itens.push(`o Anexo ${a.letra} – ${a.titulo}`);
  for (const a of apendices) itens.push(`o Apêndice ${a.letra} – ${a.titulo}`);
  if (!itens.length) return;
  const lista = itens.length > 1 ? `${itens.slice(0, -1).join('; ')}; e ${itens[itens.length - 1]}` : itens[0];
  d.texto(`${itens.length > 1 ? 'Integram' : 'Integra'} o presente ${doc} ${lista}.`);
}

// Anexos do documento (ART, CNIS, certidões): arquivos anexados ao caso, com todas as páginas
// romanos: no laudo judicial, o Anexo I é o relatório fotográfico e os demais seguem II, III…
const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV'];
export async function anexosDoCaso(dados, { romanos = false, inicio = 0 } = {}) {
  const { apendicesRegistros, paginasDoArquivo, LETRAS, DESC_ANEXO_DOC } = await import('../apendices.js');
  const { obterAnexo } = await import('../sync.js');
  const out = []; let falhas = 0;
  // ART escolhida no caso (Configurações → ARTs): primeiro anexo
  const art = dados.c.artId ? await db.records.get(dados.c.artId) : null;
  if (art && !art.deleted && art.data.anexoId) {
    try {
      const reg = await db.records.get(art.data.anexoId);
      out.push({ letra: (romanos ? ROMANOS : LETRAS)[inicio] || String(inicio + 1), titulo: `ART${art.data.numero ? ` nº ${art.data.numero}` : ''}${art.data.conselho ? ` (${art.data.conselho})` : ''}`, paginas: await paginasDoArquivo(await obterAnexo(art.data.anexoId), reg?.data?.mime, { recortar: true }) });
    } catch (e) { falhas++; falhou(`ART${art.data.numero ? ` nº ${art.data.numero}` : ''}`, e); }
  }
  for (const r of await apendicesRegistros(dados.id, DESC_ANEXO_DOC)) {
    if (art && art.data.anexoId && r.id === art.data.anexoId) continue;
    try { out.push({ letra: (romanos ? ROMANOS : LETRAS)[inicio + out.length] || String(inicio + out.length + 1), titulo: acentuar(r.data.titulo || r.data.nome).replace(/^\p{Ll}/u, (c) => c.toUpperCase()), paginas: await paginasDoArquivo(await obterAnexo(r.id), r.data.mime, { recortar: true }) }); } catch (e) { falhas++; falhou(r.data.titulo || r.data.nome, e); }
  }
  return { anexos: out, falhasAnexo: falhas };
}
export function inserirAnexos(d, anexos) {
  for (const a of anexos) { d.h1('', `Anexo ${a.letra} – ${a.titulo}`); d.paginasInteiras(a.paginas, { semLegenda: true }); }
}

// LTCAT e PPP: vínculo em aberto termina na data de emissão do documento (em vez de "atual")
export function fimNaEmissao(dados) {
  // vínculo em aberto termina na data de emissão do documento (a fixada no caso, se houver)
  const hoje = emissaoIso() || hojeLocal();
  // em aberto: fim vazio ou texto ("atual", "atualmente", "até a presente data"…) em vez de data
  const aberto = (f) => !/^\d{4}-\d{2}-\d{2}$/.test(String(f || '').trim());
  return { ...dados, periodos: dados.periodos.map((r) => (aberto(r.data.fim) ? { ...r, data: { ...r.data, fim: hoje, fimNaEmissao: true } } : r)) };
}

export function inserirApendices(d, apendices, dados) {
  for (const a of apendices) {
    d.h1('', `Apêndice ${a.letra} – ${a.titulo}`);
    if (a.fichas) {
      const nTerc = a.fichas.filter(deTerceiro).length;
      const origem = nTerc === a.fichas.length ? 'como constam dos laudos periciais juntados aos autos' : nTerc ? 'como registrados no banco do signatário ou nos laudos periciais juntados aos autos' : 'como registrados no banco do signatário';
      d.texto(`Dados das medições usadas como paradigma neste documento, ${origem}. Os relatórios de medição originais, quando disponíveis, seguem nos apêndices seguintes.`);
      for (const p of a.fichas) fichaParadigma(d, p, dados);
    } else d.paginasInteiras(a.paginas, { nota: `Apêndice ${a.letra}` });
  }
}

// ---------- Vínculos: título e descrição (item "Ambiente de trabalho e profissiografia") ----------
// nome da empresa sem os parênteses de situação ("(ativa – Ponta Grossa/PR)"), para títulos
export function empresaCurta(nome = '') {
  return String(nome).replace(/\s*\([^)]*\)/g, '').replace(/\s*[–-]\s*(baixada|ativa|falida|inativa)[^–]*$/i, '').replace(/\s{2,}/g, ' ').trim();
}
export function tituloVinculo(r, { prefixo = '' } = {}) {
  return `${prefixo}${empresaCurta(r.data.empresa) || 'Empresa'} – ${dataBR(r.data.inicio)} a ${r.data.fim ? dataBR(r.data.fim) : 'atual'}`;
}
const minuscula = (t) => (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

// Parágrafos do vínculo: quem, onde, quando, cargo; atividades com a fonte; veículo; como foi avaliado
export function descricaoVinculo(d, r, dados, { refVistoria = '' } = {}) {
  const x = r.data;
  const per = x.fim ? `No período de ${dataBR(x.inicio)} a ${dataBR(x.fim)}` : `Desde ${dataBR(x.inicio)}`;
  const parens = [...String(x.empresa || '').matchAll(/\(([^)]*)\)/g)].map((m) => m[1]).filter(Boolean);
  const situacao = parens.length ? ` (${parens.join('; ')})` : '';
  const cargo = v(x.cargo) ? `, no cargo de ${minuscula(v(x.cargo))}` : '';
  const setor = v(x.setor) ? `, setor ${v(x.setor)}` : '';
  d.texto(`${per}, ${dados.c.tipoAtuacao === 'Extrajudicial' ? 'o segurado' : 'o autor'} trabalhou na empresa ${empresaCurta(x.empresa) || '[[empresa]]'}${v(x.cnpj) ? `, CNPJ ${x.cnpj}` : ''}${situacao}${cargo}${setor}.`);
  let ativ = v(x.atividades);
  if (ativ) {
    let fonte = '';
    const m = ativ.match(/\s*\(([^()]*(?:PPP|Ev\s?\d|evento|inicial|LTCAT|CTPS|laudo|entrevista)[^()]*)\)\.?\s*$/i);
    if (m) { fonte = m[1].trim(); ativ = ativ.slice(0, m.index).trim(); }
    if (!fonte && v(x.fonte) && /PPP|descri/i.test(x.fonte)) fonte = v(x.fonte).split(/[;\n]/)[0];
    ativ = ativ.replace(/\.$/, '');
    // atividade escrita com verbo conjugado ("conduzia caminhão") → "o autor conduzia…"; senão "as atividades consistiam em…"
    const verbo = /^\S+(ia|va|iam|vam)\b/i.test(ativ);
    const abre = fonte ? `Conforme a descrição ${/^PPP/i.test(fonte) ? `do ${fonte}` : `constante de ${fonte}`}, ` : '';
    const corpo = verbo ? `o autor ${minuscula(ativ)}` : `as atividades do autor consistiam em ${minuscula(ativ)}`;
    d.texto(`${abre}${abre ? corpo : corpo.replace(/^./, (k) => k.toUpperCase())}.`);
  } else d.redigir('atividades do vínculo (PPP, descrição do cargo ou entrevista).');
  const veic = [x.veiculoTipo, x.veiculoMarca, x.veiculoModelo, x.veiculoAno].filter(Boolean).join(' ');
  const comp = [veic && `veículo conduzido: ${veic}`, v(x.tipoTransporte) && `transporte: ${minuscula(v(x.tipoTransporte))}`,
    isFinite(tempoConducao(r, dados).T) && `tempo diário de condução: cerca de ${fmtHoras(tempoConducao(r, dados).T)}${tempoConducao(r, dados).regra ? ` (${tempoConducao(r, dados).base})` : ''}`].filter(Boolean);
  if (comp.length) d.texto(`Informações complementares do vínculo – ${comp.join('; ')}.`);
  const ps = postosDoPeriodo(r, dados);
  if (/^\d{4}-\d{2}-\d{2}$/.test(x.soPenosidadeDesde || '')) d.texto(`A partir de ${dataBR(x.soPenosidadeDesde)}, o autor passou a conduzir ${v(x.veiculoDepois) || 'outro veículo'}, sem similar avaliado nesta perícia; nesse trecho, o ruído e a vibração não foram avaliados, e a análise se limita à penosidade.`);
  if (ps.length) d.texto(`Na perícia, este vínculo é representado ${ps.length > 1 ? 'pelos veículos/postos' : 'pelo veículo/posto'} ${ps.map((p) => nomeCurto(p.data.nome)).join('; ')}${refVistoria ? `, descrito${ps.length > 1 ? 's' : ''} no item ${refVistoria}` : ''}.`);
}

// "ruído acima do limite (ID 5, p. 6); calor..." -> "ruído, calor e poeira" (só os agentes, sem as fontes)
const AGENTES_CONHECIDOS = [['ru[ií]do', 'ruído'], ['calor', 'calor'], ['vibra', 'vibração'], ['poeira|particulad|s[íi]lica', 'poeiras'],
  ['qu[íi]mic|solvente|hidrocarbonet|[óo]leo|graxa|fumos?', 'agentes químicos'], ['biol[óo]g|esgoto|lixo|hospital', 'agentes biológicos'],
  ['umidade', 'umidade'], ['frio', 'frio'], ['radia[çc]', 'radiações'], ['eletricidade|el[ée]tric', 'eletricidade'], ['inflam[áa]ve', 'inflamáveis'], ['explosiv', 'explosivos']];
export function agentesCurtos(t) {
  const txt = v(t);
  if (!txt) return '';
  const achados = AGENTES_CONHECIDOS.filter(([re]) => new RegExp(re, 'i').test(txt)).map(([, n]) => n);
  if (!achados.length) return txt.length < 80 ? txt.replace(/\n+/g, ', ') : '';
  return achados.length > 1 ? `${achados.slice(0, -1).join(', ')} e ${achados[achados.length - 1]}` : achados[0];
}

// referências do despacho para a abertura das petições: "às decisões dos eventos 10, 11 e 14"
export function refDespachos(c) {
  const t = v(c.despachoRef);
  if (!t) return '';
  // só o evento que abre cada referência ("Ev194 DESPADEC1 – ... indicado no Ev192"): os citados na descrição não são decisões
  const cabecas = t.split(/;\s*/).map((s) => s.split(/\s[–-]\s/)[0]);
  const achar = (txt) => [...txt.matchAll(/\bev(?:ento)?\.?\s*(\d+)/gi)].map((m) => Number(m[1]));
  const evs = [...new Set(cabecas.flatMap(achar))].sort((a, b) => a - b);
  if (evs.length) {
    const lista = evs.length > 1 ? `${evs.slice(0, -1).join(', ')} e ${evs[evs.length - 1]}` : String(evs[0]);
    return evs.length > 1 ? `às decisões dos eventos ${lista}` : `à decisão do evento ${lista}`;
  }
  const seg = t.split(/;\s*/)[0].replace(/\s*\(.*$/, '').trim();
  return /^(decisão|sentença|r\.)/i.test(seg) ? `à ${seg}` : `ao ${seg}`;
}

// Perícia por similaridade e empresa da vistoria, também quando só constam do texto do despacho
// ("perícia por similaridade na Pennacchi")
export function ehSimilaridade(c) {
  return c.similaridade === 'Sim' || (c.similaridade !== 'Não' && (!!v(c.empresaOriginal) || /similaridade|paradigma/i.test(v(c.despachoRef))));
}
export function empresaDoDespacho(c) {
  const t = `${v(c.despachoRef)} ${v(c.observacoes)} ${v(c.roteiro)}`;
  const m = t.match(/(?:similaridade|vistoria|per[íi]cia)\s+(?:ser[áa]\s+realizada\s+)?(?:na|no|em)\s+(?:empresa\s+)?([A-ZÁÉÍÓÚÂÊÔÃÕÇ][\wÀ-ÿ&.\- ]{2,60}?)(?=\s*[);,:]|\s+[–-]\s|\s+(?:em|no|na)\s+[A-Z]|$)/);
  return m ? m[1].trim() : '';
}
