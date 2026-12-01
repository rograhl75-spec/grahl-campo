// Conferência cruzada dos documentos do segurado (CTPS × CNIS × PPP × LTCAT) por vínculo.
// Parte local (sem custo): linha do tempo e checagens dos vínculos cadastrados.
// Parte do Claude: lê os autos e aponta divergências com a localização (evento e página).

export const MARCOS = [
  ['1995-04-28', 'fim da categoria'], ['1997-03-05', 'Dec. 2.172/97'], ['1998-12-03', 'EPI'], ['2003-11-18', 'NEN'], ['2019-11-13', 'EC 103'],
];
const iso = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x || '')) ? x : '');
const dia = (x) => new Date(`${x}T12:00:00Z`).getTime();
const br = (x) => (x ? x.split('-').reverse().join('/') : '');
const hojeIso = (h = new Date()) => h.toISOString().slice(0, 10);

// afastamentos "13/11/2025 a 11/01/2026 – B31" → [{ini, fim}]
export function afastamentosDe(txt = '') {
  return String(txt).split('\n').map((l) => l.match(/(\d{2})\/(\d{2})\/(\d{4})\s*a\s*(\d{2})\/(\d{2})\/(\d{4})/)).filter(Boolean)
    .map((m) => ({ ini: `${m[3]}-${m[2]}-${m[1]}`, fim: `${m[6]}-${m[5]}-${m[4]}` }));
}

// vínculos ordenados (V1, V2…) e as checagens que não dependem dos documentos
export function conferenciaLocal(periodos = [], hoje = new Date()) {
  const vs = periodos.map((r) => r.data || r).filter((p) => iso(p.inicio))
    .sort((a, b) => a.inicio.localeCompare(b.inicio))
    .map((p, i) => ({ v: `V${i + 1}`, empresa: p.empresa || '?', inicio: p.inicio, fim: iso(p.fim) || hojeIso(hoje), aberto: !iso(p.fim), cargo: p.cargo || '', fonte: p.fonte || '', afastamentos: p.afastamentos || '' }));
  const avisos = [];
  for (const p of vs) {
    if (p.fim < p.inicio) avisos.push({ v: p.v, texto: `${p.v} (${p.empresa}): o fim (${br(p.fim)}) é anterior ao início (${br(p.inicio)}).` });
    if (!p.fonte.trim()) avisos.push({ v: p.v, texto: `${p.v} (${p.empresa}): sem a fonte das datas (CTPS, CNIS, PPP).` });
    else if (!/ctps|cnis|carteira|ficha de registro/i.test(p.fonte)) avisos.push({ v: p.v, texto: `${p.v} (${p.empresa}): as datas não vêm da CTPS nem do CNIS (fonte: ${p.fonte}). Confira com a CTPS, que prevalece.` });
    for (const a of afastamentosDe(p.afastamentos)) if (a.ini < p.inicio || a.fim > p.fim) avisos.push({ v: p.v, texto: `${p.v} (${p.empresa}): afastamento de ${br(a.ini)} a ${br(a.fim)} fora das datas do vínculo.` });
  }
  for (let i = 0; i < vs.length; i += 1) for (let j = i + 1; j < vs.length; j += 1) {
    const a = vs[i], b = vs[j];
    if (b.inicio <= a.fim && a.inicio <= b.fim) {
      const ini = a.inicio > b.inicio ? a.inicio : b.inicio, fim = a.fim < b.fim ? a.fim : b.fim;
      const dias = Math.round((dia(fim) - dia(ini)) / 86400000) + 1;
      if (dias > 31) avisos.push({ v: `${a.v}/${b.v}`, texto: `${a.v} e ${b.v} se sobrepõem por ${dias} dias (${br(ini)} a ${br(fim)}): vínculos concomitantes ou data errada? Confira na CTPS.` });
    }
  }
  return { vinculos: vs, avisos };
}

// posição (0–100 %) de cada vínculo e dos marcos na linha do tempo
export function linhaDoTempo(vinculos = []) {
  if (!vinculos.length) return null;
  const ini = vinculos.reduce((m, v) => (v.inicio < m ? v.inicio : m), vinculos[0].inicio);
  const fim = vinculos.reduce((m, v) => (v.fim > m ? v.fim : m), vinculos[0].fim);
  const a = dia(`${ini.slice(0, 4)}-01-01`), z = dia(`${Number(fim.slice(0, 4)) + 1}-01-01`);
  const pct = (x) => Math.max(0, Math.min(100, ((dia(x) - a) / (z - a)) * 100));
  return {
    anoIni: Number(ini.slice(0, 4)), anoFim: Number(fim.slice(0, 4)),
    barras: vinculos.map((v) => ({ ...v, esq: pct(v.inicio), larg: Math.max(0.6, pct(v.fim) - pct(v.inicio)) })),
    marcos: MARCOS.filter(([d]) => d > ini && d < fim).map(([d, r]) => ({ d, rotulo: r, esq: pct(d) })),
  };
}

export function promptConferencia(vinculos = [], { assistente = false, extrajudicial = false, parecer = assistente } = {}) {
  const onde = extrajudicial ? 'nos arquivos anexados' : 'nos autos anexados';
  const quem = assistente ? 'assistente técnico' : extrajudicial ? 'responsável técnico' : 'perito';
  const doc = parecer ? 'parecer' : 'laudo';
  const lista = vinculos.map((v) => `- ${v.v}: ${v.empresa} – ${br(v.inicio)} a ${v.aberto ? 'atual' : br(v.fim)} – ${v.cargo}${v.fonte ? ` (fonte no app: ${v.fonte})` : ''}`).join('\n');
  return `Sou o ${quem}. Faça a CONFERÊNCIA CRUZADA dos documentos do segurado ${onde} – CTPS (ou ficha de registro), CNIS, PPP e LTCAT/laudos da empresa –, vínculo por vínculo. Não redija laudo: só aponte o que bate e o que diverge.

VÍNCULOS CADASTRADOS NO APP
${lista || '(nenhum: monte a lista pelos documentos)'}

O QUE CONFERIR EM CADA VÍNCULO
1. Datas de admissão e saída: CTPS × CNIS × PPP (a CTPS prevalece sobre o CNIS).
2. Cargo e função: CTPS × PPP (campo 13) × LTCAT; mudança de função sem registro no PPP.
3. PPP: responsável pelos registros ambientais (campo 16) em cada período – período sem responsável técnico; data de emissão; assinatura do representante legal; código da Tabela 02 do eSocial (1 – não ensejador; 4 – FAE25) × agentes informados; EPI eficaz declarado para ruído.
4. LTCAT/laudo da empresa: ano de elaboração × período do vínculo (laudo posterior sem declaração de que as condições não mudaram; laudo anterior ao período); setor e função avaliados × os do segurado; agentes do LTCAT × agentes do PPP.
5. CNIS: só vínculos, datas e benefícios por incapacidade (B31/B91) dentro dos vínculos. Não comente recolhimentos, indicadores de pendência nem custeio.
6. CNPJ e razão social: os mesmos em todos os documentos (sucessão de empresas, filial).
${extrajudicial ? 'Use a localização de cada dado: o nome do arquivo e a página (ex.: "PPP_Empresa.pdf, p. 2"). Não invente: o que não está nos documentos é "não consta".' : 'Use a localização de cada dado nos autos (eproc: "ev. 1, OUT5, p. 3"; Projudi: "mov. 12.3, p. 4"; PJe: "ID 1234567, p. 2"). Não invente: o que não está nos autos é "não consta".'}

FORMATO DA RESPOSTA
Responda SOMENTE com um bloco JSON:
{"linhas": [{"vinculo": "V1", "empresa": "", "ctps": "datas e cargo (local)", "cnis": "datas (local)", "ppp": "período, função, responsável técnico por período, código (local) – ou não consta", "ltcat": "ano, setor e funções avaliadas (local) – ou não consta", "situacao": "Confere | Divergente | Falta documento"}],
 "divergencias": [{"vinculo": "V1", "tipo": "Datas | Função | Responsável técnico | LTCAT fora do período | Documento ausente | CNPJ | Agentes | EPI | Outro", "gravidade": "Alta | Média | Baixa", "descricao": "o que diverge, com os dois valores", "onde": "localização", "sugestao": "o que fazer: pedir o documento, quesito, ressalva no ${doc}"}],
 "beneficios": [{"especie": "B31 | B91 | outro", "inicio": "dd/mm/aaaa", "fim": "dd/mm/aaaa", "vinculo": "V1", "onde": ""}]}`;
}

export function lerConferencia(texto = '') {
  let t = String(texto).trim();
  const bloco = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (bloco) t = bloco[1];
  const i = t.indexOf('{'), f = t.lastIndexOf('}');
  if (i < 0 || f < i) throw new Error('Não encontrei o JSON da conferência na resposta.');
  const o = JSON.parse(t.slice(i, f + 1));
  const s = (v) => (v == null ? '' : String(v).trim());
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
  return {
    linhas: arr(o.linhas).map((x) => ({ vinculo: s(x.vinculo), empresa: s(x.empresa), ctps: s(x.ctps), cnis: s(x.cnis), ppp: s(x.ppp), ltcat: s(x.ltcat), situacao: s(x.situacao) })),
    divergencias: arr(o.divergencias).map((x) => ({ vinculo: s(x.vinculo), tipo: s(x.tipo), gravidade: s(x.gravidade) || 'Média', descricao: s(x.descricao), onde: s(x.onde), sugestao: s(x.sugestao) })).filter((x) => x.descricao),
    beneficios: arr(o.beneficios).map((x) => ({ especie: s(x.especie), inicio: s(x.inicio), fim: s(x.fim), vinculo: s(x.vinculo), onde: s(x.onde) })),
  };
}

// linhas para os pontos de atenção do caso (sem repetir as que já estão lá)
export function divergenciasParaPreliminares(divs = [], atual = '') {
  const ja = String(atual || '');
  const novas = divs.map((d) => `- ${d.vinculo ? `${d.vinculo}: ` : ''}${d.descricao}${d.onde ? ` (${d.onde})` : ''}${d.sugestao ? ` → ${d.sugestao}` : ''}`)
    .filter((l) => !ja.includes(l.slice(2, 80)));
  return { texto: [ja.trim(), ...novas].filter(Boolean).join('\n'), n: novas.length };
}
