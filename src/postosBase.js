// ======================================================================
// Postos de trabalho da base técnica (não motorista) a partir de laudos antigos: o Claude lê o laudo
// (indústria, reciclagem, comércio, rural…) e devolve os postos avaliados com os resultados; o app
// inclui no banco (situação "Revisar") com o PDF guardado. No caso, um posto da base pode ser vinculado
// como EMPRESA SIMILAR de um vínculo (empresa fechada): vai para a instrução do Claude com os resultados.
// ======================================================================
import { db, createRecord, updateFields } from './db.js';
import { CAMPOS_POSTO_MEDIDO, extrairJson } from './basesUsuario.js';

const v = (x) => (x === undefined || x === null ? '' : String(x).trim());
const CHAVES = CAMPOS_POSTO_MEDIDO.map(([k]) => k);

export const PROMPT_LAUDO_POSTOS = `Sou perito em segurança do trabalho. Anexei um laudo pericial (ou LTCAT, PPRA/PGR, laudo técnico) de uma empresa que NÃO é de transporte (indústria, reciclagem, comércio, serviços, rural). Extraia TODOS os postos de trabalho / funções avaliados, para o meu banco de postos medidos, que uso como referência e como empresa similar em casos de empresas fechadas.

REGRAS
- Não invente: só o que está no laudo. Campo sem informação fica "".
- Um item por posto/função avaliado. Se o mesmo posto tem medições em datas diferentes, um item por data.
- Transcreva os resultados com as unidades e o critério (ex.: "Lavg 92,3 dB(A), q = 5, NEN 91,8 dB(A), jornada 8 h, dose 189 %"; "IBUTG médio ponderado 27,4 °C, taxa metabólica 300 W"); cite a página do laudo.
- "descricao": o processo da empresa e o ciclo de trabalho do posto (máquinas, matérias-primas, produtos), útil para comparar com o relato de um segurado.
- "outros": agentes químicos, poeiras, vibração, biológicos, com o resultado ou a conclusão qualitativa do laudo.
- "observacoes": a conclusão do laudo sobre insalubridade/atividade especial do posto e as ressalvas (EPI, tempo de exposição), com a página.

RESPONDA SÓ COM ESTE JSON:
{"empresa": "nome da empresa avaliada", "processo": "número do processo ou referência do laudo", "postos": [{"funcao": "", "ramo": "ramo de atividade / CNAE", "local": "empresa e cidade", "descricao": "", "fontes": "", "ruido": "", "calor": "", "outros": "", "condicoes": "data, horário, produção", "instrumentos": "", "fonteTipo": "Judicial | Judicial trabalhista | Extrajudicial | Literatura", "processo": "", "dataMedicao": "dd/mm/aaaa", "citacao": "como citar o laudo", "observacoes": ""}]}`;

export function lerJsonPostos(texto) {
  const o = extrairJson(texto);
  const postos = (Array.isArray(o.postos) ? o.postos : []).map((p) => {
    const d = Object.fromEntries(CHAVES.filter((k) => k !== 'situacao').map((k) => [k, v(p[k])]));
    if (!d.local && v(o.empresa)) d.local = v(o.empresa);
    if (!d.processo && v(o.processo)) d.processo = v(o.processo);
    return d;
  }).filter((p) => p.funcao || p.descricao);
  if (!postos.length) throw new Error('A resposta não trouxe nenhum posto ("postos" vazio).');
  return { empresa: v(o.empresa), processo: v(o.processo), postos };
}

const chave = (d) => [d.funcao, d.local, d.dataMedicao].map((x) => v(x).toLowerCase()).join('|');
// inclui no banco (sem duplicar posto + local + data); o PDF fica ligado a cada posto
export async function incluirPostosDoLaudo(previa, { anexoId = '', nomeAnexo = '' } = {}) {
  const existentes = (await db.records.where('kind').equals('postoMedido').toArray()).filter((r) => !r.deleted);
  const vistos = new Set(existentes.map((r) => chave(r.data)));
  let novos = 0, repetidos = 0;
  for (const p of previa.postos) {
    if (vistos.has(chave(p))) { repetidos++; continue; }
    vistos.add(chave(p));
    await createRecord('postoMedido', null, { ...p, situacao: 'Revisar', ...(anexoId ? { anexoId, anexoNome: nomeAnexo } : {}) });
    novos++;
  }
  return { novos, repetidos };
}

// ---------- no caso: empresa similar ----------
// c.postosSimilares: [{ id, vinculo }] (vinculo = id do período, ou '' para o caso todo)
export const similaresDoCaso = (c = {}) => (Array.isArray(c.postosSimilares) ? c.postosSimilares : []);
export async function vincularSimilar(caso, postoId, vinculo = '') {
  const lista = similaresDoCaso(caso.data).filter((x) => !(x.id === postoId && x.vinculo === vinculo));
  await updateFields(caso.id, { postosSimilares: [...lista, { id: postoId, vinculo }] });
}
export async function desvincularSimilar(caso, postoId, vinculo = '') {
  await updateFields(caso.id, { postosSimilares: similaresDoCaso(caso.data).filter((x) => !(x.id === postoId && x.vinculo === vinculo)) });
}
// texto para a instrução do Claude
export async function textoSimilares(c, periodos = []) {
  const lista = similaresDoCaso(c);
  if (!lista.length) return '';
  const L = ['\n## Empresa similar – postos medidos da base técnica do signatário (avaliação por similaridade)'];
  for (const x of lista) {
    const r = await db.records.get(x.id);
    if (!r || r.deleted) continue;
    const per = periodos.find((p) => p.id === x.vinculo);
    const d = r.data;
    L.push(`### ${d.funcao || 'posto'} – ${d.local || ''}${per ? ` (paradigma do vínculo ${per.data.empresa || ''}, ${per.data.inicio || ''} a ${per.data.fim || ''})` : ''}`);
    for (const [k, rot] of CAMPOS_POSTO_MEDIDO) if (v(d[k]) && k !== 'situacao') L.push(`- **${rot}:** ${v(d[k]).replace(/\n/g, '\n  ')}`);
  }
  L.push('Use estes postos como paradigma por similaridade só se o ramo, o processo, as máquinas e a função forem compatíveis com o relato do segurado; diga em que são semelhantes e em que diferem.');
  return L.join('\n');
}
