import JSZip from 'jszip';

// Gerador de WordprocessingML que insere o conteúdo no corpo do modelo
// timbrado (cabeçalho, rodapé e moldura do modelo são preservados).
// Padrão visual dos documentos da GRAHL: Lato no texto e Montserrat nos títulos (a fonte do timbrado),
// ambas embutidas no .docx (SIL Open Font License) para saírem iguais em qualquer computador;
// 1,5, justificado, recuo de primeira linha, títulos numerados em azul-marinho, quadros com
// título acima e "Fonte" abaixo, figuras duas por linha.

export const FONTE = 'Lato';
export const FONTE_TITULO = 'Montserrat';
// fontes embutidas (arquivos .odttf em public/modelos, já ofuscados com a chave de cada um – ECMA-376, Parte 1, 17.8.1)
export const FONTES_EMBUTIDAS = [
  { familia: 'Lato', estilo: 'Regular', arquivo: 'Lato-Regular.odttf', chave: '{61352692-366E-5B84-A1CC-C1D60AAEEB23}' },
  { familia: 'Lato', estilo: 'Bold', arquivo: 'Lato-Bold.odttf', chave: '{AD914837-1B5D-5F08-85B1-E54E5F5187ED}' },
  { familia: 'Lato', estilo: 'Italic', arquivo: 'Lato-Italic.odttf', chave: '{395B4ED0-439A-55EE-8AF9-5A1F27FAC270}' },
  { familia: 'Lato', estilo: 'BoldItalic', arquivo: 'Lato-BoldItalic.odttf', chave: '{6414058E-EC09-55B3-AA34-B16CEA605189}' },
  { familia: 'Montserrat', estilo: 'Regular', arquivo: 'Montserrat-Regular.odttf', chave: '{F75AB47E-9CE7-569D-BB50-E881B5FFAE37}' },
  { familia: 'Montserrat', estilo: 'Bold', arquivo: 'Montserrat-Bold.odttf', chave: '{E0DA1E0B-1002-5723-B6A6-653396CC155C}' },
];
export const AZUL = '1B365D';
export const AZUL_CLARO = 'DCE6F2';
const CINZA = '64748B';
const LARGURA = 8504; // A4 com margens de 3 cm do modelo
const RECUO = 709; // 1,25 cm

export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
}

function rPr({ b, i, size = 12, color, caps, hl, sup, tit, np, lang = 'pt-BR' } = {}) {
  const F = tit ? FONTE_TITULO : FONTE;
  return `<w:rPr><w:rFonts w:ascii="${F}" w:hAnsi="${F}" w:cs="${F}" w:eastAsia="${F}"/>` + (np ? '<w:noProof/>' : '') +
    (b ? '<w:b/><w:bCs/>' : '') + (i ? '<w:i/><w:iCs/>' : '') + (caps ? '<w:caps/>' : '') +
    (color ? `<w:color w:val="${color}"/>` : '') + `<w:sz w:val="${Math.round(size * 2)}"/><w:szCs w:val="${Math.round(size * 2)}"/>` +
    (hl ? '<w:highlight w:val="yellow"/>' : '') + (sup ? '<w:vertAlign w:val="superscript"/>' : '') + `<w:lang w:val="${lang}"/></w:rPr>`;
}

// unidade do VDV (m/s elevado a 1,75), escrita de várias formas nos textos, sai sempre com o expoente sobrescrito
const RE_VDV = /m\/s(?:\^\s*\{?1[,.]75\}?|¹[·,.]?⁷⁵|1[,.]75(?!\d))/g;
// tabulação literal dentro de <w:t> não é válida no Word: vira <w:tab/>
const tx = (t) => esc(t).replace(/\t/g, '</w:t><w:tab/><w:t xml:space="preserve">');
// Termos técnicos, abreviaturas e nomes próprios que o dicionário do Word não conhece saem sem revisão
// ortográfica (<w:noProof/>): o Word não os sublinha e continua revisando o resto do texto.
const TERMOS_TECNICOS = ['aren', 'arep', 'areq', 'Lavg', 'Leq', 'NEN', 'VDVR', 'VDV', 'VCI', 'VMB', 'IBUTG', 'NHO', 'truck', 'Truck', 'toco', 'bitrem', 'rodotrem',
  'Ltda', 'LTDA', 'EIRELI', 'fl.', 'fls.', 'cód.', 'Cód.', 'seq.', 'últ.', 'remun.', 'veic.', 'Proc.', 'subperíodo', 'subperíodos', 'Subperíodo', 'Subperíodos',
  'semiavançada', 'semiavançado', 'Semiavançada', 'art.', 'arts.', 'Art.', 'Dec.', 'rel.', 'inc.', 'ii', 'iii', 'iv', 'vi', 'vii', 'app', 'decidendi', 'ratio', 'stare', 'decisis', 'tempus', 'regit', 'actum', 'DJe', 'DJEN', 'REsp', 'AREsp', 'AgRg', 'AgInt', 'EDcl', 'PEDILEF', 'Pet', 'RE', 'ARE', 'IAC', 'IRDR', 'TLVs', 'BEIs', 'ACGIH', 'Fundacentro', 'FUNDACENTRO', 'FISPQ', 'FISPQs', 'KM', 'MSX', 'MSX2', 'SMD', 'CONAMA', 'Conama', 'pc', 'cl', 'Di', 'TWA', 'STEL', 'TLV', 'TLVs', 'GHS', 'DNEL', 'PNEC', 'IDLH', 'UVCB', 'vPvB', 'PBT', 'NSF', 'HCFC', 'CFC', 'DOP', 'TDI', 'MDI', 'PMDI', 'VG', 'Av', 'mPa', 'hPa', 'cP', 'Irrit', 'Aq', 'Asp', 'SKIN', 'WEEL', 'TRGS', 'SNC', 'DMSO', 'rev', 'pentanizadas', 'pentanizada', 'pentanização', 'display', 'NIRE', 'JUCESP', 'GmbH', 'dicloro', 'exaustora', 'exaustoras', 'cutaneomucoso', 'cutaneomucosa', 'RDC', 'Anvisa', 'ANVISA', 'CFM', 'ASPEJUDI',
  'Grahl', 'Benz', 'Mercedes', 'Volkswagen', 'Volvo', 'Scania', 'Agrale', 'Atego', 'Iveco', 'Perkins', 'Chevrolet', 'Constellation', 'Worker', 'Delivery',
  'Sonus', 'Criffer', 'Chrompack', 'SmartVib', 'Instrutherm', 'Inlite', 'Rodofrio', 'Jumper', 'Ducato', 'Boxer', 'Cincinnati', 'UFs', 'CNIS', 'CTPS', 'CBO', 'PPP', 'LTCAT',
  'NIT', 'EPC', 'TNU', 'GFIP', 'CAEPF', 'RPS', 'LINACH', 'CRO', 'CRQ', 'CNAE', 'SST', 'MTE', 'PRES', 'PREC', 'PDH', 'SEPRT', 'eSocial', 'CNEN', 'FDS', 'PGRSS', 'ASB', 'TSB',
  'IARC', 'NIOSH', 'Acid', 'Gel', 'Bis', 'Bis-GMA', 'Pocket', 'Guide', 'EDTA', 'PVPI', 'glutaraldeído', 'formocresol', 'Formocresol', 'paramonoclorofenol', 'Paramonoclorofenol', 'tricresol', 'Tricresol', 'TEGDMA', 'Bis-GMA', 'HEMA', 'GMA',
  'metilmercúrio', 'etilmercúrio', 'ésteres', 'metilmetacrilato', 'Metilmetacrilato', 'metacrilatos', 'metacrílicos', 'fotopolimerizador', 'amalgamador', 'Spectro', 'Dabi', 'Atlante', 'Villevie', 'Uniodonto'];
const extras = new Set();
let reTec = null;
// nomes do caso (empresas, pessoas, cidades): acrescentados ao carregar os dados
export function semRevisao(palavras) {
  let mudou = false;
  for (const w of palavras) if (w && w.length > 2 && !extras.has(w)) { extras.add(w); mudou = true; }
  if (mudou) reTec = null;
}
const escRe = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function regexTec() {
  if (!reTec) {
    const lst = [...new Set([...TERMOS_TECNICOS, ...extras])].sort((a, b) => b.length - a.length).map(escRe);
    reTec = new RegExp(`(?<![\\p{L}\\d])(?:${lst.join('|')})(?![\\p{L}\\d])`, 'gu');
  }
  reTec.lastIndex = 0;
  return reTec;
}
function runTexto(t, opts, br) {
  if (opts.np || !t || (opts.lang && opts.lang !== 'pt-BR')) return `<w:r>${rPr(opts)}${br}<w:t xml:space="preserve">${tx(t)}</w:t></w:r>`;
  const re = regexTec();
  const out = []; let last = 0, m, primeiro = true;
  const r = (pt, np) => { out.push(`<w:r>${rPr(np ? { ...opts, np: true } : opts)}${primeiro ? br : ''}<w:t xml:space="preserve">${tx(pt)}</w:t></w:r>`); primeiro = false; };
  while ((m = re.exec(t))) {
    if (m.index > last) r(t.slice(last, m.index), false);
    r(m[0], true);
    last = m.index + m[0].length;
  }
  if (last < t.length || primeiro) r(t.slice(last), false);
  return out.join('');
}
// grafias que o Word marca mesmo corretas ou que mudaram: corrigidas em qualquer texto (inclusive o gravado no caso)
const GRAFIAS = [[/cut[âa]neo-mucos/gi, (m) => (/^C/.test(m) ? 'Cutaneomucos' : 'cutaneomucos')], [/\bBis-GMA\b/g, 'BIS-GMA'], [/\b(\p{L}{2,}) e também\b/gu, '$1 e']];
export const grafia = (t) => GRAFIAS.reduce((s, [re, sub]) => s.replace(re, sub), String(t ?? ''));
export function run(text, opts = {}) {
  return grafia(text).split(/\r?\n/).map((t, i) => {
    const br = i ? '<w:br/>' : '';
    if (!RE_VDV.test(t)) return runTexto(t, opts, br);
    RE_VDV.lastIndex = 0;
    const partes = t.split(RE_VDV);
    return partes.map((pt, k) => runTexto(`${pt}${k < partes.length - 1 ? 'm/s' : ''}`, opts, k === 0 ? br : '')
      + (k < partes.length - 1 ? `<w:r>${rPr({ ...opts, sup: true })}<w:t xml:space="preserve">1,75</w:t></w:r>` : '')).join('');
  }).join('');
}

// Texto com marcações: **negrito**, *itálico* e [[pendência]] (amarelo, para conferir)
export function rich(text, base = {}) {
  const out = [];
  const re = /(\*\*([^*]+)\*\*|\[\[([^\]]+)\]\]|\*([^*]+)\*|\{\{(en|es|fr|de):([^}]+)\}\}|(?<![\p{L}\d])\$(?!\s)([^$\n]+?)(?<!\s)\$)/gu;
  let last = 0, m;
  const s = String(text ?? '');
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(run(s.slice(last, m.index), base));
    if (m[2] !== undefined) out.push(run(m[2], { ...base, b: true }));
    else if (m[3] !== undefined) out.push(run(m[3], { ...base, b: true, hl: true }));
    else if (m[4] !== undefined) out.push(run(m[4], { ...base, i: true }));
    else if (m[7] !== undefined) out.push(`<m:oMath>${formulaOmml(m[7], base.size)}</m:oMath>`);
    else out.push(run(m[6], { ...base, np: false, lang: { en: 'en-US', es: 'es-ES', fr: 'fr-FR', de: 'de-DE' }[m[5]] }));
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(run(s.slice(last), base));
  return out.join('');
}

// ---------- Fórmulas (Office Math / OMML): equações de verdade no Word, não texto ----------
// número com vírgula decimal ("16,61"): texto normal (<m:nor/>), senão o editor de equações separa "16 , 61"
const mt = (t, { normal = false, size } = {}) => `<m:r>${normal ? `<m:rPr>${/\d,\d/.test(t) ? '<m:nor/>' : ''}<m:sty m:val="p"/></m:rPr>` : ''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>${size ? `<w:sz w:val="${Math.round(size * 2)}"/><w:szCs w:val="${Math.round(size * 2)}"/>` : ''}<w:lang w:val="pt-BR"/></w:rPr><m:t xml:space="preserve">${esc(t)}</m:t></m:r>`;
export const M = {
  t: (x) => mt(x),
  n: (x) => mt(x, { normal: true }), // texto reto (números, operadores, palavras)
  sub: (base, sub) => `<m:sSub><m:e>${base}</m:e><m:sub>${sub}</m:sub></m:sSub>`,
  sup: (base, sup) => `<m:sSup><m:e>${base}</m:e><m:sup>${sup}</m:sup></m:sSup>`,
  frac: (num, den) => `<m:f><m:num>${num}</m:num><m:den>${den}</m:den></m:f>`,
  raiz: (x) => `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${x}</m:e></m:rad>`,
  par: (x) => `<m:d><m:e>${x}</m:e></m:d>`,
  log: (x) => `<m:func><m:fName>${mt('log', { normal: true })}</m:fName><m:e>${x}</m:e></m:func>`,
};

// Fórmula em notação simples (estilo LaTeX) → OMML: L_{avg}, T^{0,25}, \sqrt{T/8}, \frac{a}{b}, \cdot, \log, \text{…}
// Palavras de 2+ letras saem retas (NEN, VDV, log); letras isoladas, em itálico (T, a, L), como no editor do Word.
const SIMBOLOS = { cdot: '·', times: '×', le: '≤', leq: '≤', ge: '≥', geq: '≥', approx: '≈', pm: '±', Delta: 'Δ', mu: 'μ', log: 'log', ln: 'ln', sum: '∑' };
export function formulaOmml(src, size) {
  const s = String(src); let i = 0;
  const run = (x, normal) => mt(x, { normal, size });
  const grupo = () => { // {…} ou um átomo
    if (s[i] === '{') { i++; const r = seq('}'); i++; return r; }
    return atomo() || '';
  };
  const atomo = () => {
    const c = s[i];
    if (c === undefined) return null;
    if (c === '\\') {
      const m = s.slice(i + 1).match(/^[A-Za-z]+/); const nome = m ? m[0] : s[i + 1] || ''; i += 1 + nome.length;
      if (nome === 'sqrt') return M.raiz(grupo());
      if (nome === 'overline' || nome === 'bar') return `<m:bar><m:barPr><m:pos m:val="top"/></m:barPr><m:e>${grupo()}</m:e></m:bar>`;
      if (nome === 'frac') { const a = grupo(); return M.frac(a, grupo()); }
      if (nome === 'text' || nome === 'mathrm') { i++; const ini = i; let n = 1; while (i < s.length && n) { if (s[i] === '{') n++; else if (s[i] === '}') n--; i++; } return run(s.slice(ini, i - 1), true); }
      if (nome === 'left' || nome === 'right') return '';
      return run(SIMBOLOS[nome] ?? nome, true);
    }
    if (c === '{') { i++; const r = seq('}'); i++; return r; }
    let m;
    if ((m = s.slice(i).match(/^\d+(?:[.,]\d+)*/))) { i += m[0].length; return run(m[0], true); }
    if ((m = s.slice(i).match(/^\p{L}+/u))) { i += m[0].length; return run(m[0], m[0].length > 1); }
    if (c === ' ') { i++; return ''; }
    i++;
    return run({ '*': '·', '-': '−' }[c] || (/[=+<>≤≥]/.test(c) ? ` ${c} ` : c), true);
  };
  const seq = (fim) => {
    let out = '';
    while (i < s.length && s[i] !== fim) {
      let base = atomo();
      if (base === null) break;
      let sub = null, sup = null;
      while (s[i] === '_' || s[i] === '^') { const k = s[i++]; if (k === '_') sub = grupo(); else sup = grupo(); }
      if (sub !== null && sup !== null) base = `<m:sSubSup><m:e>${base}</m:e><m:sub>${sub}</m:sub><m:sup>${sup}</m:sup></m:sSubSup>`;
      else if (sub !== null) base = M.sub(base, sub);
      else if (sup !== null) base = M.sup(base, sup);
      out += base;
    }
    return out;
  };
  return seq(undefined);
}

export const NUM_MARCADOR = 901; // numId da lista com marcador ▪ azul (acrescentada em montarDocx)
function pPr({ style, align = 'both', before = 0, after = 120, line = 360, keepNext, keepLines, pageBreakBefore, left, hanging, first, outline, lista } = {}) {
  return '<w:pPr>' + (style ? `<w:pStyle w:val="${style}"/>` : '') +
    (keepNext ? '<w:keepNext/>' : '') + (keepLines ? '<w:keepLines/>' : '') + (pageBreakBefore ? '<w:pageBreakBefore/>' : '') +
    (lista ? `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${NUM_MARCADOR}"/></w:numPr>` : '') +
    `<w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>` +
    (left || hanging || first ? `<w:ind${left ? ` w:left="${left}"` : ''}${hanging ? ` w:hanging="${hanging}"` : ''}${first ? ` w:firstLine="${first}"` : ''}/>` : '') +
    `<w:jc w:val="${align}"/>` + (outline !== undefined ? `<w:outlineLvl w:val="${outline}"/>` : '') + '<w:rPr><w:lang w:val="pt-BR"/></w:rPr></w:pPr>';
}

export function p(content, opts = {}) {
  const runs = Array.isArray(content) ? content.join('') : rich(content, opts.run || {});
  return `<w:p>${pPr(opts)}${runs}</w:p>`;
}

const vazio = (t) => !t || !String(t).trim();

export class Doc {
  constructor() {
    this.x = [];
    this.nQuad = 0;
    this.nFig = 0;
    this.imagens = [];
    // entradas do sumário e das listas, para montá-los já preenchidos (sem depender de "Atualizar campo")
    this.entradas = { toc: [], Quadro: [], Figura: [] };
    this.nMarca = 7000;
  }
  add(...xs) { this.x.push(...xs.filter(Boolean)); return this; }
  xml() {
    return this.x.join('').replace(/<!--LISTA:(toc|Quadro|Figura)-->/g, (m, tipo) => listaPronta(tipo, this.entradas[tipo]));
  }
  // marcador (bookmark) para o número de página no sumário e nas listas
  marca(tipo, texto, nivel = 1) {
    const id = ++this.nMarca;
    const nome = `_Grahl${id}`;
    this.entradas[tipo].push({ nome, texto, nivel });
    return [`<w:bookmarkStart w:id="${id}" w:name="${nome}"/>`, `<w:bookmarkEnd w:id="${id}"/>`];
  }

  // parágrafos de corpo: recuo de primeira linha; "- " vira marcador; "a) " vira alínea
  texto(t, { recuo = true, size } = {}) {
    if (vazio(t)) return this;
    for (const linha of String(t).split(/\r?\n/)) {
      const l = linha.trim();
      if (!l) continue;
      const run = size ? { size } : {};
      if (/^[-•▪]\s+/.test(l)) {
        // lista de verdade (numbering.xml): ao editar no Word, Enter continua a lista com o mesmo marcador
        this.add(p([rich(l.replace(/^[-•▪]\s+/, ''), run)], { left: 1069, hanging: 360, after: 100, lista: true }));
      } else if (/^[a-z]\)\s+/i.test(l) || /^[ivx]+\)\s+/i.test(l)) {
        this.add(p(l, { left: 1069, hanging: 360, after: 100, run }));
      } else {
        this.add(p(l, { first: recuo ? RECUO : 0, after: 160, run }));
      }
    }
    return this;
  }
  // texto ainda não redigido: aparece em amarelo, com a orientação do que escrever
  redigir(orientacao) {
    return this.add(p(`[[Redigir: ${orientacao}]]`, { first: RECUO, after: 160 }));
  }
  // novaPagina: padrão do documento (this.h1NovaPagina), para pareceres curtos não virarem páginas quase vazias
  h1(num, titulo, { novaPagina = this.h1NovaPagina ?? true } = {}) {
    // filete azul abaixo do título primário (padrão visual dos laudos)
    const pp = pPr({ style: 'Ttulo1', align: 'left', before: novaPagina ? 0 : 360, after: 240, keepNext: true, pageBreakBefore: novaPagina, outline: 0 })
      .replace('<w:spacing', `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${AZUL}"/></w:pBdr><w:spacing`);
    const t1 = `${num ? num + ' ' : ''}${String(titulo).toUpperCase()}`;
    const [a1, z1] = this.marca('toc', t1, 1);
    return this.add(`<w:p>${pp}${a1}` +
      `${run(t1, { b: true, size: 12, color: AZUL, tit: true })}${z1}</w:p>`);
  }
  h2(num, titulo, { novaPagina = false } = {}) {
    const t2 = `${num ? num + ' ' : ''}${String(titulo).toUpperCase()}`;
    const [a2, z2] = this.marca('toc', t2, 2);
    return this.add(`<w:p>${pPr({ style: 'Ttulo2', align: 'left', before: novaPagina ? 0 : 360, after: 160, keepNext: true, outline: 1, pageBreakBefore: novaPagina })}${a2}` +
      `${run(t2, { b: true, size: 11, color: AZUL, tit: true })}${z2}</w:p>`);
  }
  // seção terciária (ABNT NBR 6024): número progressivo e título em negrito, sem caixa alta
  h3(num, titulo) {
    if (titulo === undefined) { titulo = num; num = ''; }
    const t3 = `${num ? `${num} ` : ''}${titulo}`;
    const [a3, z3] = this.marca('toc', t3, 3);
    return this.add(p([a3, run(t3, { b: true, size: 11, color: AZUL, tit: true }), z3], { style: 'Ttulo3', align: 'left', before: 240, after: 120, keepNext: true, outline: 2 }));
  }
  // Quadro numerado: título acima, tabela, fonte abaixo
  // semNumero: formulário (PPP) com a numeração de campos própria – título sem "Quadro N" e fora da lista de quadros
  quadro(titulo, linhas, { larguras, header = true, fonte = 'Elaborado pelo signatário.', tam = 10, alinhar = 'both', juntar, semRevisao, semNumero = false } = {}) {
    if (!linhas || linhas.length <= (header ? 1 : 0)) return this;
    if (semNumero) {
      this.add(p([run(titulo, { b: true, size: 9.5, color: AZUL, tit: true })], { align: 'left', before: 240, after: 100, line: 276, keepNext: true }));
      this.add(tabela(linhas, { larguras, header, tam, alinhar, juntar, semRevisao }));
      this.add(p([run(fonte ? 'Fonte: ' : '', { size: 9, b: true, color: CINZA }), rich(fonte || '', { size: 9, color: CINZA })], { align: 'left', before: 60, after: 280, line: 240 }));
      return this;
    }
    this.nQuad += 1;
    const n = this.nQuad;
    const [aq, zq] = this.marca('Quadro', `Quadro ${n} – ${titulo}`);
    this.add(legenda('Quadro', n, titulo, aq, zq));
    this.add(tabela(linhas, { larguras, header, tam, alinhar, juntar, semRevisao }));
    // ABNT/IBGE: "Fonte" alinhada à esquerda, logo abaixo do quadro
    this.add(p([run(fonte ? 'Fonte: ' : '', { size: 9, b: true, color: CINZA }), rich(fonte || '', { size: 9, color: CINZA })], { align: 'left', before: 60, after: 280, line: 240 }));
    return this;
  }
  // tabela chave–valor da capa (rótulo em negrito azul, linhas finas)
  identificacao(pares) {
    const linhas = pares.filter(([, v]) => !vazio(v));
    if (!linhas.length) return this;
    const rows = linhas.map(([k, v]) => `<w:tr>${celula(k, 2600, { b: true, color: AZUL, tam: 10, borda: 'bottom', align: 'left' })}${celula(v, LARGURA - 2600, { tam: 10, borda: 'bottom', align: String(v).length > 90 ? 'both' : 'left' })}</w:tr>`).join('');
    return this.add(`<w:tbl><w:tblPr><w:tblW w:w="${LARGURA}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${MARGEM_CELULA}</w:tblPr><w:tblGrid><w:gridCol w:w="2600"/><w:gridCol w:w="${LARGURA - 2600}"/></w:tblGrid>${rows}</w:tbl>`, p('', { after: 200, line: 240 }));
  }
  // Figuras, duas por linha, legenda acima
  // rotulo 'Foto': numeração própria (Foto 1, 2…), fora da lista de figuras – é como o texto do Claude cita as fotos
  figuras(lista, { rotulo = 'Figura' } = {}) {
    if (!lista.length) return this;
    const foto = rotulo !== 'Figura';
    const meia = Math.floor(LARGURA / 2);
    for (let i = 0; i < lista.length; i += 2) {
      const par = lista.slice(i, i + 2);
      const cells = par.map((f) => {
        let n;
        if (foto) { this.nFoto = (this.nFoto || 0) + 1; n = 3000 + this.nFoto; } else { this.nFig += 1; n = this.nFig; }
        const rId = `rIdImg${n}`;
        this.imagens.push({ rId, nome: `figura${n}.jpg`, bytes: f.bytes });
        const larg = 7.2;
        let alt = (larg * f.h) / f.w;
        let lg = larg;
        if (alt > 9.5) { alt = 9.5; lg = (9.5 * f.w) / f.h; }
        const [af, zf] = foto ? ['', ''] : this.marca('Figura', `Figura ${n} – ${String(f.legenda || 'Registro fotográfico.').replace(/\*\*|\[\[|\]\]/g, '')}`);
        const rot = foto ? run(`${rotulo} ${this.nFoto} – `, { b: true, size: 9 }) : `${run('Figura ', { b: true, size: 9 })}${campoSeq('Figura', n, { b: true, size: 9 })}${run(' – ', { b: true, size: 9 })}`;
        const cap = `<w:p>${pPr({ align: 'center', after: 60, line: 240, keepNext: true })}${af}${zf}${rot}${rich(f.legenda || 'Registro fotográfico.', { size: 9 })}</w:p>`;
        const det = f.detalhe ? p([run(f.detalhe, { size: 8, color: CINZA })], { align: 'center', after: 0, line: 240 }) : '';
        return `<w:tc><w:tcPr><w:tcW w:w="${meia}" w:type="dxa"/>${bordas('all')}</w:tcPr>${cap}${imagemXml(rId, 2000 + n, lg, alt)}${det}</w:tc>`;
      });
      if (cells.length === 1) cells.push(`<w:tc><w:tcPr><w:tcW w:w="${meia}" w:type="dxa"/>${bordas('all')}</w:tcPr><w:p/></w:tc>`);
      this.add(`<w:tbl><w:tblPr><w:tblW w:w="${meia * 2}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="${meia}"/><w:gridCol w:w="${meia}"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${cells.join('')}</w:tr></w:tbl>`);
      const fontes = [...new Set(par.map((f) => f.fonte || 'Fonte: registro fotográfico do signatário.'))];
      this.add(p([run(fontes.length === 1 ? fontes[0] : `Fonte: ${fontes.map((x) => x.replace(/^Fonte:\s*|\.$/g, '')).join('; ')}.`, { size: 8, color: CINZA })], { align: 'left', before: 40, after: 160, line: 240 }));
    }
    return this;
  }
  // Páginas inteiras de um apêndice (relatório de medição): uma imagem por página, largura útil
  paginasInteiras(paginas, { nota = '', semLegenda = false } = {}) {
    const largMax = (LARGURA / 1440) * 2.54; // cm
    const altMax = 21.5;
    const medida = (pg) => { let lg = largMax; let alt = (lg * pg.h) / pg.w; if (alt > altMax) { alt = altMax; lg = (altMax * pg.w) / pg.h; } return { lg, alt }; };
    // páginas baixas (paisagem, como o CNIS, ou com o branco recortado) vão duas por folha, levemente reduzidas se preciso
    const meia = (altMax - 0.6) / 2;
    let naFolha = 0; let usada = 0;
    paginas.forEach((pg, i) => {
      this.nImgAp = (this.nImgAp || 0) + 1;
      const n = 5000 + this.nImgAp;
      const rId = `rIdAp${this.nImgAp}`;
      this.imagens.push({ rId, nome: `apendice${this.nImgAp}.jpg`, bytes: pg.bytes });
      let { lg, alt } = medida(pg);
      const baixa = alt <= altMax * 0.6;
      if (baixa && alt > meia) { lg = (lg * meia) / alt; alt = meia; }
      if (i > 0) {
        if (baixa && naFolha === 1 && usada + alt <= altMax) this.add(p('', { after: 0, line: 240 }));
        else { this.quebra(); naFolha = 0; usada = 0; }
      }
      this.add(imagemXml(rId, n, lg, alt));
      naFolha = baixa ? naFolha + 1 : 2; usada += alt + 0.6;
      if (!semLegenda) this.add(p([run(`${nota ? `${nota} – ` : ''}página ${i + 1} de ${paginas.length}`, { size: 8, color: CINZA })], { align: 'center', after: 0, line: 240 }));
    });
    return this;
  }
  // Endereçamento ao juízo (petições, laudos e pareceres judiciais)
  enderecamento(texto, linhasProcesso = []) {
    this.add(p([run(String(texto).toUpperCase(), { b: true })], { align: 'both', after: 480 }));
    for (const [k, v] of linhasProcesso) if (!vazio(v)) this.add(p([run(/nº$/.test(k) ? `${k} ` : `${k}: `, { b: true }), rich(v)], { align: 'left', after: 0 }));
    return this.add(p('', { after: 240 }));
  }
  assinatura({ local = 'Londrina – PR', data = dataExtenso(), nome = 'ROGÉRIO GRAHL', linhas = [], linha = false } = {}) {
    this.add(p([run(`${local}, ${data}.`)], { align: 'right', before: 240, after: linha ? 480 : 720, keepNext: true }));
    if (linha) this.add(p([run('_____________________________________')], { align: 'center', after: 0, keepNext: true }));
    this.add(p([run(nome, { b: true, np: true })], { align: 'center', after: 0, keepNext: true }));
    // bloco fixo (títulos, CREA, ART): sem revisão – o Word detecta linha curta com siglas como inglês
    linhas.forEach((l, i) => this.add(p([rich(l, { size: 11, np: true })], { align: 'center', after: 0, keepNext: i < linhas.length - 1 })));
    return this;
  }
  sumario(titulo = 'SUMÁRIO') {
    return this.add(p([run(titulo, { b: true, color: AZUL, tit: true })], { align: 'center', pageBreakBefore: true, after: 240 }), '<!--LISTA:toc-->');
  }
  listaQuadros() {
    return this.add(p([run('LISTA DE QUADROS', { b: true, color: AZUL, tit: true })], { align: 'center', pageBreakBefore: true, after: 240 }), '<!--LISTA:Quadro-->');
  }
  listaFiguras({ novaPagina = false } = {}) {
    return this.add(p([run('LISTA DE FIGURAS', { b: true, color: AZUL, tit: true })], { align: 'center', before: novaPagina ? 0 : 480, after: 240, pageBreakBefore: novaPagina }), '<!--LISTA:Figura-->');
  }
  // Fluxo (figura): etapas em caixas ligadas por setas, até 4 por linha. etapas: [{ t: 'título', d: 'descrição' }]
  fluxo(titulo, etapas, { fonte = 'Elaborado pelo signatário.' } = {}) {
    if (!etapas.length) return this;
    this.nFig += 1;
    const n = this.nFig;
    const [af, zf] = this.marca('Figura', `Figura ${n} – ${titulo}`);
    this.add(legenda('Figura', n, titulo, af + zf, ''));
    const porLinha = Math.min(4, etapas.length);
    const seta = 420;
    const wCaixa = Math.floor((LARGURA - seta * (porLinha - 1)) / porLinha);
    const ws = []; for (let i = 0; i < porLinha; i++) { ws.push(wCaixa); if (i < porLinha - 1) ws.push(seta); }
    const caixa = (e, k) => `<w:tc><w:tcPr><w:tcW w:w="${wCaixa}" w:type="dxa"/>${bordas('caixa')}<w:shd w:val="clear" w:color="auto" w:fill="F1F5FA"/><w:vAlign w:val="top"/></w:tcPr>`
      + p([run(`${k}`, { b: true, size: 14, color: 'C49A3A', tit: true })], { align: 'left', after: 0, line: 240, keepNext: true })
      + p([run(e.t, { b: true, size: 9, color: AZUL, tit: true })], { align: 'left', after: 40, line: 252, keepNext: true })
      + (e.d ? p([rich(e.d, { size: 8.5, color: '475569' })], { align: 'left', after: 0, line: 252, keepNext: true }) : '') + '</w:tc>';
    const vazia = (w) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${bordas('nenhuma')}</w:tcPr><w:p/></w:tc>`;
    const flecha = `<w:tc><w:tcPr><w:tcW w:w="${seta}" w:type="dxa"/>${bordas('nenhuma')}<w:vAlign w:val="center"/></w:tcPr>${p([run('→', { b: true, size: 14, color: 'C49A3A', tit: true })], { align: 'center', after: 0, line: 240, keepNext: true })}</w:tc>`;
    let linhas = '';
    for (let i = 0; i < etapas.length; i += porLinha) {
      const grupo = etapas.slice(i, i + porLinha);
      const cells = [];
      for (let k = 0; k < porLinha; k++) {
        const e = grupo[k];
        cells.push(e ? caixa(e, i + k + 1) : vazia(wCaixa));
        if (k < porLinha - 1) cells.push(e && grupo[k + 1] ? flecha : vazia(seta));
      }
      linhas += `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells.join('')}</w:tr>`;
      if (i + porLinha < etapas.length) linhas += `<w:tr><w:trPr><w:trHeight w:val="160"/></w:trPr>${ws.map((w) => vazia(w)).join('')}</w:tr>`;
    }
    this.add(`<w:tbl><w:tblPr><w:tblW w:w="${LARGURA}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:left w:w="110" w:type="dxa"/><w:bottom w:w="110" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr>`
      + `<w:tblGrid>${ws.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${linhas}</w:tbl>`);
    this.add(p([run(fonte ? 'Fonte: ' : '', { size: 9, b: true, color: CINZA }), rich(fonte || '', { size: 9, color: CINZA })], { align: 'left', before: 60, after: 280, line: 240 }));
    return this;
  }
  // Quadro com células destacadas (linha do tempo): célula { t, cor } pinta o fundo; texto simples também vale
  quadroDestaque(titulo, linhas, { larguras, fonte = 'Elaborado pelo signatário.', tam = 8.5 } = {}) {
    if (!linhas || linhas.length < 2) return this;
    this.nQuad += 1;
    const n = this.nQuad;
    const [aq, zq] = this.marca('Quadro', `Quadro ${n} – ${titulo}`);
    this.add(legenda('Quadro', n, titulo, aq, zq));
    const ncol = Math.max(...linhas.map((l) => l.length));
    const ws = larguras ? larguras.map((f) => Math.round(f * LARGURA)) : Array(ncol).fill(Math.round(LARGURA / ncol));
    const rows = linhas.map((l, ri) => {
      const isH = ri === 0;
      const cells = l.map((c, ci) => {
        const o = typeof c === 'object' && c ? c : { t: c };
        // quadro grande (muitos vínculos) pode continuar na página seguinte; só o pequeno fica inteiro
        return celula(o.t ?? '', ws[ci], { b: isH || o.b, tit: isH, color: isH ? 'FFFFFF' : o.corTexto, tam: isH ? Math.min(tam, 8) : tam, fill: isH ? AZUL : o.cor, align: ci === 0 && !isH ? 'left' : 'center', borda: 'all', keepNext: isH || linhas.length <= 7 });
      }).join('');
      return `<w:tr><w:trPr><w:cantSplit/>${isH ? '<w:tblHeader/>' : ''}</w:trPr>${cells}</w:tr>`;
    }).join('');
    this.add(`<w:tbl><w:tblPr><w:tblW w:w="${LARGURA}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>${MARGEM_CELULA}</w:tblPr><w:tblGrid>${ws.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>`);
    this.add(p([run(fonte ? 'Fonte: ' : '', { size: 9, b: true, color: CINZA }), rich(fonte || '', { size: 9, color: CINZA })], { align: 'left', before: 60, after: 280, line: 240 }));
    return this;
  }
  quebra() { return this.add('<w:p><w:r><w:br w:type="page"/></w:r></w:p>'); }
}

// Legenda de quadro e de figura: a formatação vem do estilo "Legenda" (e não direto no texto). Assim, quando o
// Word atualiza as listas de quadros e de figuras, as entradas saem no estilo da lista (igual ao sumário),
// e não em Montserrat azul e negrito como a legenda
function legenda(tipo, n, titulo, a = '', z = '') {
  const lg = '<w:rPr><w:lang w:val="pt-BR"/></w:rPr>';
  const r = (t) => `<w:r>${lg}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const f = (x) => `<w:r>${lg}${x}</w:r>`;
  return `<w:p><w:pPr><w:pStyle w:val="Legenda"/><w:keepNext/><w:spacing w:before="240" w:after="100" w:line="276" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>${a}`
    + `${r(`${tipo} `)}${f('<w:fldChar w:fldCharType="begin"/>')}${f(`<w:instrText xml:space="preserve"> SEQ ${tipo} \\* ARABIC </w:instrText>`)}`
    + `${f('<w:fldChar w:fldCharType="separate"/>')}${r(String(n))}${f('<w:fldChar w:fldCharType="end"/>')}${r(` – ${String(titulo).replace(/\*\*|\[\[|\]\]/g, '')}`)}${z}</w:p>`;
}

function campoSeq(nome, n, opts) {
  return `<w:r>${rPr(opts)}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${rPr(opts)}<w:instrText xml:space="preserve"> SEQ ${nome} \\* ARABIC </w:instrText></w:r>` +
    `<w:r>${rPr(opts)}<w:fldChar w:fldCharType="separate"/></w:r>${run(String(n), opts)}<w:r>${rPr(opts)}<w:fldChar w:fldCharType="end"/></w:r>`;
}

// Sumário / lista já preenchidos: cada entrada com o título, pontilhado e o número da página (PAGEREF ao marcador).
// Continua sendo um campo TOC: no Word, "Atualizar campo" refaz tudo; sem atualizar, os títulos já aparecem
// (antes ficava só o texto "Para montar: clique…", que ia para o PDF se ninguém atualizasse).
const INSTR_LISTA = { toc: 'TOC \\o "1-3" \\h \\z \\u', Quadro: 'TOC \\h \\z \\c "Quadro"', Figura: 'TOC \\h \\z \\c "Figura"' };
function listaPronta(tipo, entradas) {
  if (!entradas.length) return campoToc(INSTR_LISTA[tipo]);
  const r = (x) => `<w:r>${x}</w:r>`;
  const fld = (t) => r(`<w:fldChar w:fldCharType="${t}"/>`);
  return entradas.map((e, i) => {
    const estilo = tipo === 'toc' ? `Sumrio${e.nivel}` : 'ndicedeilustraes';
    const ini = i === 0 ? `${r('<w:fldChar w:fldCharType="begin"/>')}${r(`<w:instrText xml:space="preserve"> ${INSTR_LISTA[tipo]} </w:instrText>`)}${fld('separate')}` : '';
    const fim = i === entradas.length - 1 ? fld('end') : '';
    const pagina = `${fld('begin')}${r(`<w:instrText xml:space="preserve"> PAGEREF ${e.nome} \\h </w:instrText>`)}${fld('separate')}${r('<w:rPr><w:lang w:val="pt-BR"/></w:rPr><w:t>–</w:t>')}${fld('end')}`;
    return `<w:p><w:pPr><w:pStyle w:val="${estilo}"/><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="8494"/></w:tabs></w:pPr>${ini}`
      + `<w:hyperlink w:anchor="${e.nome}" w:history="1">${run(e.texto, { size: 11, b: tipo === 'toc' && e.nivel === 1 })}${r('<w:tab/>')}${pagina}</w:hyperlink>${fim}</w:p>`;
  }).join('');
}

function campoToc(instr) {
  return '<w:p><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="8494"/></w:tabs><w:spacing w:line="360" w:lineRule="auto"/></w:pPr>' +
    '<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>' +
    `<w:r><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r>` +
    '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' +
    run('Para montar: clique com o botão direito aqui e escolha "Atualizar campo" (ou Ctrl+A e F9).', { i: true, color: CINZA, size: 10 }) +
    '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>';
}

const MARGEM_CELULA = '<w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar>';

function bordas(tipo) {
  const b = (n, cor = 'A6B4C8', sz = 4) => `<w:${n} w:val="single" w:sz="${sz}" w:space="0" w:color="${cor}"/>`;
  if (tipo === 'bottom') return `<w:tcBorders><w:top w:val="nil"/><w:left w:val="nil"/>${b('bottom', 'C9D3E0')}<w:right w:val="nil"/></w:tcBorders>`;
  // quadros: linhas horizontais finas, sem verticais internas, moldura azul em cima e embaixo
  if (tipo === 'quadro') return `<w:tcBorders>${b('top', 'C9D3E0')}<w:left w:val="nil"/>${b('bottom', 'C9D3E0')}<w:right w:val="nil"/></w:tcBorders>`;
  if (tipo === 'caixa') return `<w:tcBorders>${b('top', 'C49A3A', 18)}${b('left', AZUL, 6)}${b('bottom', AZUL, 6)}${b('right', AZUL, 6)}</w:tcBorders>`;
  if (tipo === 'nenhuma') return '<w:tcBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tcBorders>';
  return `<w:tcBorders>${b('top')}${b('left')}${b('bottom')}${b('right')}</w:tcBorders>`;
}
const ZEBRA = 'F3F6FA';

// Fonte da célula reduzida só o necessário para a palavra mais longa caber na coluna sem ser
// cortada no meio (ex.: "Enquadramen/to"); mínimo de 7 pt. Largura média do caractere ≈ 0,55 × tamanho (0,6 em negrito).
function tamQueCabe(texto, w, tam, b) {
  const util = Math.max(w - 230, 200) / 20; // pt úteis (margens da célula)
  const maior = Math.max(0, ...String(texto ?? '').replace(/\[\[|\]\]|\*\*/g, '').split(/[\s/]+/).map((x) => x.length));
  let t = tam;
  while (t > 7 && maior * t * (b ? 0.63 : 0.58) > util) t -= 0.5;
  return t;
}

function celula(texto, w, { b, color, tam = 10, fill, borda = 'all', align = 'both', keepNext = false, tit, np } = {}) {
  const shade = fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '';
  // fórmula (Office Math): a célula leva a equação editável do Word, centralizada
  if (texto && typeof texto === 'object' && texto.omml) {
    return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${bordas(borda)}${shade}<w:vAlign w:val="center"/></w:tcPr><w:p>${pPr({ align: 'center', after: 0, line: 276, keepNext })}<m:oMath>${texto.omml}</m:oMath></w:p></w:tc>`;
  }
  const linhas = String(texto ?? '').split(/\r?\n/);
  const t = tamQueCabe(texto, w, tam, b);
  const paras = linhas.map((l, i) => p([rich(l, { size: t, b, color, tit, np })], { align, after: i < linhas.length - 1 ? 60 : 0, line: 276, keepNext })).join('');
  return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${bordas(borda)}${shade}<w:vAlign w:val="center"/></w:tcPr>${paras}</w:tc>`;
}

// Alinhamento por coluna: datas, números e textos curtos centralizados; texto à esquerda (nunca justificado no quadro).
function alinhamentoColuna(linhas, ci, w, header) {
  const corpo = linhas.slice(header ? 1 : 0).map((l) => String(l[ci] ?? '').replace(/\[\[|\]\]|\*\*/g, ''));
  if (!corpo.length) return 'left';
  const curto = corpo.every((t) => t.length <= 24);
  if (curto) return 'center';
  // texto nos quadros sempre à esquerda: justificar abre espaços nas colunas e, com a última linha curta, parece
  // centralizado – um quadro saía justificado e o outro à esquerda (v2.108.1: padronizado)
  void w;
  return 'left';
}

// larguras pelo conteúdo (quadros do Claude): cada coluna cabe a sua palavra mais longa (datas, códigos) e o
// espaço que sobra vai para as colunas de texto longo – com colunas iguais, a coluna de datas quebrava "06/03/199 7"
// e a de texto virava uma tira estreita
export function largurasAuto(linhas, tam = 9) {
  const ncol = Math.max(...linhas.map((l) => l.length));
  if (ncol < 2) return undefined;
  const txt = (c) => String(typeof c === 'object' && c ? (c.t ?? '') : c ?? '').replace(/\*\*|\[\[|\]\]|\$/g, '');
  // largura aproximada de uma palavra em "em" (Lato): algarismos, barras e maiúsculas são mais largos
  const em = (w) => [...w].reduce((n, ch) => n + (/\d/.test(ch) ? 0.6 : ch === '/' ? 0.45 : /[.,;:()\-–¹]/.test(ch) ? 0.32 : /[A-ZÀ-Ý]/.test(ch) ? 0.7 : 0.56), 0);
  const tamCab = Math.min(tam, 8.5);
  const mins = [], pesos = [], fixas = [];
  for (let ci = 0; ci < ncol; ci++) {
    const col = linhas.map((l) => txt(l[ci]));
    const corpo = col.length > 1 ? col.slice(1) : col;
    // cabeçalho pode quebrar em "/"; no corpo, datas e códigos não podem quebrar
    const cab = Math.max(0, ...col[0].split(/[\s/]+/).map((w) => em(w) * tamCab * 20 * 1.12));
    const cor = Math.max(0, ...corpo.flatMap((t) => t.split(/\s+/)).map((w) => em(w) * tam * 20));
    mins.push(Math.min(Math.max(cab, cor) + 280, LARGURA * 0.4));
    // largura fixa só para coluna de datas ou códigos curtos (célula inteira curta); texto longo com uma data no meio encolhe
    fixas.push(corpo.every((t) => t.trim().length <= 24) && corpo.some((t) => /\d{2}\/\d{2}\/\d{4}|^\s*\d[\d.\-/]*\s*$/.test(t)));
    pesos.push(Math.sqrt(Math.max(1, corpo.reduce((n, t) => n + t.length, 0) / corpo.length)));
  }
  const soma = mins.reduce((a, b) => a + b, 0);
  let ws;
  if (soma <= LARGURA) {
    const sobra = LARGURA - soma, sp = pesos.reduce((a, b) => a + b, 0);
    ws = mins.map((m, i) => m + (sobra * pesos[i]) / sp);
  } else {
    // falta espaço: as colunas de datas e códigos mantêm a largura; as de texto encolhem
    const fixo = mins.reduce((n, m, i) => n + (fixas[i] ? m : 0), 0);
    const resto = soma - fixo;
    ws = fixo < LARGURA && resto > 0 ? mins.map((m, i) => (fixas[i] ? m : (m * (LARGURA - fixo)) / resto)) : mins.map((m) => (m * LARGURA) / soma);
    // nenhuma coluna abaixo de um piso legível (cerca de 10 caracteres): o piso sai das colunas mais largas
    const piso = Math.min(1000, LARGURA / ncol);
    for (let k = 0; k < 4; k++) {
      const falta = ws.reduce((n, w) => n + Math.max(0, piso - w), 0);
      if (falta <= 0) break;
      const largas = ws.reduce((n, w) => n + (w > piso ? w - piso : 0), 0);
      ws = ws.map((w) => (w < piso ? piso : w - (falta * (w - piso)) / largas));
    }
  }
  return ws.map((w) => w / LARGURA);
}

export function tabela(linhas, { larguras, header = true, tam = 10, alinhar = 'auto', juntar, semRevisao } = {}) {
  const ncol0 = Math.max(...linhas.map((l) => l.length));
  const ws0 = larguras ? larguras.map((f) => Math.round(f * LARGURA)) : Array(ncol0).fill(Math.round(LARGURA / ncol0));
  // quadros curtos ficam inteiros na mesma página, junto com a "Fonte"; os altos (mais de ~28 linhas de texto)
  // podem continuar na página seguinte – antes, o Word empurrava o quadro inteiro e deixava uma página só com o título
  if (juntar === undefined) {
    const linhasDe = (c, w) => String(typeof c === 'object' && c ? (c.t ?? '') : c ?? '').split(/\r?\n/)
      .reduce((n, l) => n + Math.max(1, Math.ceil((l.length * tam * 0.55) / Math.max((w - 230) / 20, 10))), 0);
    const altura = linhas.reduce((n, l) => n + Math.max(...l.map((c, ci) => linhasDe(c, ws0[ci] || ws0[0]))), 0);
    juntar = linhas.length <= 15 && altura <= 28;
  }
  tam = Math.max(tam, 8);
  const ncol = Math.max(...linhas.map((l) => l.length));
  const ws = larguras ? larguras.map((f) => Math.round(f * LARGURA)) : Array(ncol).fill(Math.round(LARGURA / ncol));
  // 'left' pedido no quadro: texto à esquerda (sem justificar, que abre espaços nas colunas estreitas); colunas curtas seguem centralizadas
  // quadro de duas colunas (campo / informação): as duas à esquerda, em todos os quadros; nos demais, colunas curtas
  // (datas, valores, códigos) centralizadas e as de texto à esquerda
  const al = ws.map((w, ci) => (alinhar === 'center' ? 'center' : ncol === 2 && header ? 'left' : alinhamentoColuna(linhas, ci, w, header)));
  const grid = `<w:tblGrid>${ws.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
  const rows = linhas.map((l, ri) => {
    const isH = header && ri === 0;
    // cabeçalho azul-marinho com texto branco; linhas alternadas em cinza-azulado claro
    const zebra = !isH && (ri - (header ? 1 : 0)) % 2 === 1;
    const cells = l.map((c, ci) => celula(c, ws[ci], {
      b: isH, tit: isH, np: semRevisao && !isH, color: isH ? 'FFFFFF' : undefined, tam: isH ? Math.min(tam, 8.5) : tam, fill: isH ? AZUL : zebra ? ZEBRA : undefined, align: isH ? 'center' : al[ci], borda: 'quadro', keepNext: juntar || ri === linhas.length - 1, // a última linha segue com a fonte
    })).join('');
    return `<w:tr><w:trPr><w:cantSplit/>${isH ? '<w:tblHeader/>' : ''}</w:trPr>${cells}</w:tr>`;
  }).join('');
  const moldura = `<w:tblBorders><w:top w:val="single" w:sz="12" w:space="0" w:color="${AZUL}"/><w:bottom w:val="single" w:sz="12" w:space="0" w:color="${AZUL}"/></w:tblBorders>`;
  return `<w:tbl><w:tblPr><w:tblW w:w="${ws.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:jc w:val="center"/>${moldura}<w:tblLayout w:type="fixed"/>` +
    `${MARGEM_CELULA}</w:tblPr>` +
    `${grid}${rows}</w:tbl>`;
}

const EMU_CM = 360000;
function imagemXml(rId, id, larguraCm, alturaCm) {
  const cx = Math.round(larguraCm * EMU_CM), cy = Math.round(alturaCm * EMU_CM);
  return `<w:p>${pPr({ align: 'center', after: 40, line: 240 })}<w:r><w:drawing>` +
    `<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Figura ${id}"/>` +
    '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
    '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
    `<pic:nvPicPr><pic:cNvPr id="${id}" name="img${id}.jpg"/><pic:cNvPicPr/></pic:nvPicPr>` +
    `<pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
    `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
    '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
}

// primeiro dia do mês por extenso como ordinal ("1º de março de 2026"), como na redação forense
export const ordinalDia1 = (t) => String(t).replace(/^1 de /, '1º de ');
// data de emissão fixa do laudo (c.dataEmissao): gerar de novo uma cópia não muda a data do documento
let dataFixa = '';
export function usarDataEmissao(iso) { dataFixa = /^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? String(iso).slice(0, 10) : ''; }
export function emissaoIso() { if (dataFixa) return dataFixa; const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
export async function comDataEmissao(iso, fn) { usarDataEmissao(iso); try { return await fn(); } finally { usarDataEmissao(''); } }
export function dataExtenso(d = dataFixa ? new Date(`${dataFixa}T12:00:00`) : new Date()) {
  return ordinalDia1(d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }));
}

// Monta o .docx a partir do modelo: substitui o corpo e acrescenta as imagens.
export async function montarDocx(modeloBytes, corpoXml, { imagens = [], tituloDoc = '', comCampos = false, fontes = [] } = {}) {
  const zip = await JSZip.loadAsync(modeloBytes);
  const docPath = 'word/document.xml';
  let xml = await zip.file(docPath).async('string');
  const ini = xml.indexOf('<w:body>') + '<w:body>'.length;
  const sect = xml.lastIndexOf('<w:sectPr');
  if (ini < 8 || sect < 0) throw new Error('Modelo timbrado inválido (corpo não encontrado).');
  // toda marca de parágrafo em pt-BR (o texto digitado depois no Word herda o idioma)
  const corpo = corpoXml.replace(/<w:pPr>((?:(?!<\/w:pPr>).)*?)<\/w:pPr>/gs, (m, dentro) => (/<w:rPr>|<w:sectPr/.test(dentro) ? m : `<w:pPr>${dentro}<w:rPr><w:lang w:val="pt-BR"/></w:rPr></w:pPr>`));
  xml = xml.slice(0, ini) + corpo + xml.slice(sect);
  // primeira página (capa ou 1ª folha da petição) sem número: usa o cabeçalho/rodapé "first" do timbrado,
  // que tem o mesmo timbre e não recebe o campo PAGE (ABNT NBR 14724: a capa não é numerada)
  const ultSect = xml.lastIndexOf('<w:sectPr');
  const fimSect = xml.indexOf('</w:sectPr>', ultSect);
  if (fimSect > 0 && !xml.slice(ultSect, fimSect).includes('<w:titlePg') && /w:type="first"/.test(xml.slice(ultSect, fimSect))) {
    const trecho = xml.slice(ultSect, fimSect);
    const pos = trecho.includes('<w:docGrid') ? trecho.indexOf('<w:docGrid') : trecho.length;
    xml = xml.slice(0, ultSect) + trecho.slice(0, pos) + '<w:titlePg/>' + trecho.slice(pos) + xml.slice(fimSect);
  }
  zip.file(docPath, xml);
  // sumário (ABNT NBR 6027): títulos com a mesma grafia do texto; seção primária em negrito
  const stPath = 'word/styles.xml';
  let st = await zip.file(stPath).async('string');
  if (!/w:val="toc 1"/i.test(st)) {
    const toc = (n, nome, ind, b) => `<w:style w:type="paragraph" w:styleId="${n}"><w:name w:val="${nome}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="39"/><w:unhideWhenUsed/>`
      + `<w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="8494"/></w:tabs><w:spacing w:before="${b ? 120 : 0}" w:after="60" w:line="276" w:lineRule="auto"/><w:ind w:left="${ind}"/></w:pPr>`
      + `<w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}"/>${b ? '<w:b/><w:bCs/>' : ''}<w:sz w:val="22"/></w:rPr></w:style>`;
    st = st.replace('</w:styles>', toc('Sumrio1', 'toc 1', 0, true) + toc('Sumrio2', 'toc 2', 220, false) + toc('Sumrio3', 'toc 3', 440, false) + '</w:styles>');
    zip.file(stPath, st);
  }

  // legenda de quadro/figura e lista de quadros/figuras ("Índice de ilustrações", igual ao sumário)
  st = await zip.file(stPath).async('string');
  if (!st.includes('w:styleId="Legenda"')) {
    st = st.replace('</w:styles>', `<w:style w:type="paragraph" w:styleId="Legenda"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="35"/><w:unhideWhenUsed/><w:qFormat/>`
      + `<w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100" w:line="276" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>`
      + `<w:rPr><w:rFonts w:ascii="${FONTE_TITULO}" w:hAnsi="${FONTE_TITULO}" w:cs="${FONTE_TITULO}" w:eastAsia="${FONTE_TITULO}"/><w:b/><w:bCs/><w:color w:val="${AZUL}"/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style>`
      + `<w:style w:type="paragraph" w:styleId="ndicedeilustraes"><w:name w:val="table of figures"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="99"/><w:unhideWhenUsed/>`
      + `<w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="8494"/></w:tabs><w:spacing w:before="0" w:after="60" w:line="276" w:lineRule="auto"/><w:ind w:left="0"/><w:jc w:val="left"/></w:pPr>`
      + `<w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}" w:cs="${FONTE}" w:eastAsia="${FONTE}"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:style></w:styles>`);
    zip.file(stPath, st);
  }
  // estilos-base no padrão do documento: o texto digitado depois no Word sai igual ao gerado
  st = await zip.file(stPath).async('string');
  const fonteR = `<w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}" w:cs="${FONTE}" w:eastAsia="${FONTE}"/>`;
  st = st.replace(/(<w:style w:type="paragraph" w:default="1" w:styleId="Normal">)([\s\S]*?)(<\/w:style>)/, (m, a, corpo, z) => (corpo.includes('<w:rPr>') ? m
    : `${a}${corpo}<w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr><w:rPr>${fonteR}<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>${z}`));
  for (const id of ['Ttulo1', 'Ttulo2', 'Ttulo3']) {
    st = st.replace(new RegExp(`(<w:style w:type="paragraph" w:styleId="${id}">[\\s\\S]*?)<w:rPr>[\\s\\S]*?<\\/w:rPr>(\\s*<\\/w:style>)`),
      `$1<w:rPr><w:rFonts w:ascii="${FONTE_TITULO}" w:hAnsi="${FONTE_TITULO}" w:cs="${FONTE_TITULO}" w:eastAsia="${FONTE_TITULO}"/><w:b/><w:bCs/><w:color w:val="${AZUL}"/><w:sz w:val="${id === 'Ttulo1' ? 24 : 22}"/><w:szCs w:val="${id === 'Ttulo1' ? 24 : 22}"/></w:rPr>$2`);
  }
  zip.file(stPath, st);
  // lista com marcador: parte numbering.xml (o timbrado não tem); acrescenta a definição se faltar
  const numPath = 'word/numbering.xml';
  const abs = `<w:abstractNum w:abstractNumId="${NUM_MARCADOR}"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="▪"/><w:lvlJc w:val="left"/>`
    + `<w:pPr><w:ind w:left="1069" w:hanging="360"/></w:pPr><w:rPr><w:rFonts w:ascii="${FONTE}" w:hAnsi="${FONTE}"/><w:color w:val="${AZUL}"/></w:rPr></w:lvl></w:abstractNum>`;
  const numDef = `<w:num w:numId="${NUM_MARCADOR}"><w:abstractNumId w:val="${NUM_MARCADOR}"/></w:num>`;
  const NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  if (zip.file(numPath)) {
    let nx = await zip.file(numPath).async('string');
    if (!nx.includes(`w:abstractNumId="${NUM_MARCADOR}"`)) {
      // abstractNum vem antes dos num (ordem exigida pelo esquema)
      nx = nx.replace(/(<w:num\s)/, `${abs}$1`);
      if (!nx.includes(abs)) nx = nx.replace('</w:numbering>', `${abs}</w:numbering>`);
      nx = nx.replace('</w:numbering>', `${numDef}</w:numbering>`);
      zip.file(numPath, nx);
    }
  } else {
    zip.file(numPath, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${NS_W}>${abs}${numDef}</w:numbering>`);
    const relPath = 'word/_rels/document.xml.rels';
    let rels = await zip.file(relPath).async('string');
    if (!rels.includes('numbering.xml')) {
      rels = rels.replace('</Relationships>', '<Relationship Id="rIdNumGrahl" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>');
      zip.file(relPath, rels);
    }
    let ct = await zip.file('[Content_Types].xml').async('string');
    if (!ct.includes('/word/numbering.xml')) {
      ct = ct.replace('</Types>', '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>');
      zip.file('[Content_Types].xml', ct);
    }
  }
  // fontes embutidas (Lato e Montserrat, SIL OFL): saem iguais em qualquer computador, sem instalar nada
  if (fontes.length) {
    const ftPath = 'word/fontTable.xml';
    let ft = zip.file(ftPath) ? await zip.file(ftPath).async('string')
      : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"></w:fonts>`;
    if (!/xmlns:r=/.test(ft.slice(0, 600))) ft = ft.replace(/<w:fonts\b/, '<w:fonts xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"');
    const relFt = 'word/_rels/fontTable.xml.rels';
    let rf = zip.file(relFt) ? await zip.file(relFt).async('string')
      : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    const porFamilia = {};
    fontes.forEach((f, i) => {
      const rid = `rIdFonte${i + 1}`;
      zip.file(`word/fonts/${f.arquivo}`, f.bytes);
      rf = rf.replace('</Relationships>', `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="fonts/${f.arquivo}"/></Relationships>`);
      (porFamilia[f.familia] = porFamilia[f.familia] || []).push(`<w:embed${f.estilo} r:id="${rid}" w:fontKey="${f.chave}"/>`);
    });
    for (const [fam, embeds] of Object.entries(porFamilia)) {
      ft = ft.replace(new RegExp(`<w:font w:name="${fam}">[\\s\\S]*?<\\/w:font>`), '');
      const alt = fam === FONTE_TITULO ? 'Arial' : 'Calibri';
      ft = ft.replace('</w:fonts>', `<w:font w:name="${fam}"><w:altName w:val="${alt}"/><w:charset w:val="00"/><w:family w:val="swiss"/><w:pitch w:val="variable"/>${embeds.join('')}</w:font></w:fonts>`);
    }
    zip.file(ftPath, ft);
    zip.file(relFt, rf);
    let ct = await zip.file('[Content_Types].xml').async('string');
    if (!/Extension="odttf"/.test(ct)) ct = ct.replace(/(<Types[^>]*>)/, '$1<Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/>');
    if (!ct.includes('/word/fontTable.xml')) ct = ct.replace('</Types>', '<Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/></Types>');
    zip.file('[Content_Types].xml', ct);
    let st2 = await zip.file('word/settings.xml').async('string');
    if (!st2.includes('w:embedTrueTypeFonts')) st2 = st2.replace(/(<w:settings[^>]*>)/, '$1<w:embedTrueTypeFonts/><w:saveSubsetFonts/>');
    zip.file('word/settings.xml', st2);
  }

  // número da página no rodapé (o timbrado não traz o campo PAGE)
  for (const f of ['word/footer1.xml', 'word/footer2.xml']) {
    if (!zip.file(f)) continue;
    let ft = await zip.file(f).async('string');
    if (/PAGE/.test(ft)) continue;
    const r = (t) => `<w:r>${rPr({ size: 9, color: CINZA })}${t}</w:r>`;
    const num = `<w:p><w:pPr><w:jc w:val="right"/><w:spacing w:before="0" w:after="0"/></w:pPr>${r('<w:fldChar w:fldCharType="begin"/>')}${r('<w:instrText xml:space="preserve"> PAGE </w:instrText>')}${r('<w:fldChar w:fldCharType="separate"/>')}${r('<w:t>1</w:t>')}${r('<w:fldChar w:fldCharType="end"/>')}</w:p>`;
    ft = ft.replace('</w:ftr>', `${num}</w:ftr>`);
    zip.file(f, ft);
  }

  if (imagens.length) {
    const relPath = 'word/_rels/document.xml.rels';
    let rels = await zip.file(relPath).async('string');
    rels = rels.replace('</Relationships>', imagens.map((im) =>
      `<Relationship Id="${im.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${im.nome}"/>`).join('') + '</Relationships>');
    zip.file(relPath, rels);
    for (const im of imagens) zip.file(`word/media/${im.nome}`, im.bytes);
    let ct = await zip.file('[Content_Types].xml').async('string');
    if (!/Extension="jpg"/i.test(ct)) ct = ct.replace(/(<Types[^>]*>)/, '$1<Default Extension="jpg" ContentType="image/jpeg"/>');
    zip.file('[Content_Types].xml', ct);
  }
  if (comCampos) {
    let s = await zip.file('word/settings.xml').async('string');
    if (!s.includes('w:updateFields')) s = s.replace(/(<w:settings[^>]*>)/, '$1<w:updateFields w:val="true"/>');
    zip.file('word/settings.xml', s);
  }
  const corePath = 'docProps/core.xml';
  if (zip.file(corePath)) {
    let core = await zip.file(corePath).async('string');
    if (tituloDoc) core = core.replace(/<dc:title>[^<]*<\/dc:title>/, '').replace('</cp:coreProperties>', `<dc:title>${esc(tituloDoc)}</dc:title></cp:coreProperties>`);
    // versão do app que gerou o arquivo (Arquivo → Informações → Propriedades → Comentários): mostra se o Word saiu da versão atual
    const versao = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '';
    if (versao) core = core.replace(/<dc:description>[^<]*<\/dc:description>|<dc:description\/>/, '').replace('</cp:coreProperties>', `<dc:description>Gerado pelo app Campo v${esc(versao)}</dc:description></cp:coreProperties>`);
    zip.file(corePath, core);
  }
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
