import { enquanto } from './ocupado.js';
// ======================================================================
// Transcrição de áudio com o Gemini (Google), direto do aparelho, com a chave de API do usuário
// (Google AI Studio), guardada só neste aparelho (localStorage). A conta de API é separada da assinatura
// do Gemini usada no Meet e cobra por uso.
// - o áudio vai convertido em MP3 mono (voz): até ~14 MB dentro da própria pergunta; acima disso, pela
//   Files API do Gemini (envio retomável), aguardando o arquivo ficar pronto;
// - o modelo é escolhido sozinho na lista da conta (o "flash" estável mais novo), ou o digitado em Configurações.
// ======================================================================
const BASE = 'https://generativelanguage.googleapis.com';
const CHAVE_LS = 'grahl.gemini.api';
const PADRAO = { chave: '', modelo: '' };

export function configGemini() {
  try { return { ...PADRAO, ...JSON.parse(localStorage.getItem(CHAVE_LS) || '{}') }; } catch { return { ...PADRAO }; }
}
export function salvarConfigGemini(cfg) {
  try { localStorage.setItem(CHAVE_LS, JSON.stringify({ ...configGemini(), ...cfg })); } catch { /* sem armazenamento local */ }
}
export const temGemini = () => !!configGemini().chave;

async function pedir(url, opts = {}, chave = configGemini().chave) {
  const r = await fetch(url, { ...opts, headers: { 'x-goog-api-key': chave, ...(opts.headers || {}) } });
  if (!r.ok) {
    let m = `${r.status}`;
    try { const j = await r.json(); m = j.error?.message || m; } catch { /* sem corpo */ }
    if (r.status === 400 && /API key/i.test(m)) m = 'chave de API inválida';
    if (r.status === 403) m = `acesso negado (${m}). Confira a chave e se a API Gemini está ativada no projeto`;
    if (r.status === 429) m = `limite de uso atingido (${m}). Tente de novo em alguns minutos ou ative o faturamento no Google AI Studio`;
    throw new Error(`Gemini: ${m}`);
  }
  return r;
}

// o "flash" estável mais novo que a conta pode usar (sem lite, preview, tts, imagem, áudio ao vivo)
export function escolherModelo(modelos = []) {
  const ok = modelos.filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m) => String(m.name || '').replace(/^models\//, ''))
    .filter((n) => /^gemini-\d+(\.\d+)?-flash$/.test(n));
  const ver = (n) => parseFloat(n.match(/^gemini-(\d+(?:\.\d+)?)/)[1]);
  ok.sort((a, b) => ver(b) - ver(a));
  return ok[0] || '';
}
export async function listarModelos(chave = configGemini().chave) {
  const r = await pedir(`${BASE}/v1beta/models?pageSize=200`, {}, chave);
  return (await r.json()).models || [];
}
// testa a chave e guarda o modelo escolhido
export async function testarGemini(chave) {
  const modelos = await listarModelos(chave);
  const modelo = configGemini().modelo || escolherModelo(modelos);
  if (!modelo) throw new Error('Gemini: nenhum modelo "flash" disponível nesta conta.');
  return modelo;
}

const b64 = async (blob) => {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
};

// envio retomável pela Files API; devolve { uri, mimeType }
async function enviarArquivo(blob, nome, onEtapa) {
  const mime = blob.type || 'audio/mpeg';
  const ini = await pedir(`${BASE}/upload/v1beta/files`, {
    method: 'POST',
    headers: { 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start', 'X-Goog-Upload-Header-Content-Length': String(blob.size), 'X-Goog-Upload-Header-Content-Type': mime, 'Content-Type': 'application/json' },
    body: JSON.stringify({ file: { display_name: nome } }),
  });
  const url = ini.headers.get('x-goog-upload-url');
  if (!url) throw new Error('Gemini: o envio do arquivo não foi aceito (sem endereço de envio).');
  onEtapa?.('Enviando o áudio ao Gemini…');
  const up = await pedir(url, { method: 'POST', headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' }, body: blob });
  let f = (await up.json()).file;
  for (let i = 0; f.state === 'PROCESSING' && i < 120; i++) {
    onEtapa?.('O Gemini está preparando o áudio…');
    await new Promise((r) => setTimeout(r, 3000));
    f = await (await pedir(`${BASE}/v1beta/${f.name}`)).json();
  }
  if (f.state === 'FAILED') throw new Error('Gemini: não conseguiu processar o arquivo de áudio.');
  return { uri: f.uri, mimeType: f.mimeType || mime };
}

export const INSTRUCAO_TRANSCRICAO = `Transcreva na íntegra esta gravação de uma entrevista técnica em português (perito de segurança do trabalho e segurado, às vezes com advogado ou familiar), feita para um laudo/parecer de aposentadoria especial.

REGRAS
- Transcrição literal e completa, sem resumir; corrija só a pontuação.
- Identifique quem fala no início de cada fala: "Perito:", "Segurado:", "Outro:" (sem negrito).
- Marque o tempo aproximado a cada troca de assunto, no formato [mm:ss].
- Nomes de empresas, cidades, máquinas, veículos, produtos e datas: escreva como foram ditos; se ficar em dúvida, marque [?].
- Trecho inaudível: [inaudível].
- Ao final, sob o título "PONTOS-CHAVE", liste em itens curtos as informações técnicas ditas (empresas e períodos, funções, atividades, máquinas, veículos, agentes, EPI, jornada, testemunhas), sem interpretar.`;

// transcreve um áudio (Blob); devolve o texto
export function transcreverAudio(blob, opts = {}) { return enquanto(() => transcreverAgora(blob, opts)); }
async function transcreverAgora(blob, { nome = 'gravacao.mp3', onEtapa, perito = '', segurado = '' } = {}) {
  const cfg = configGemini();
  if (!cfg.chave) throw new Error('Configure a chave do Gemini em Configurações → Gemini (transcrição).');
  let modelo = cfg.modelo;
  if (!modelo) { modelo = escolherModelo(await listarModelos()); if (modelo) salvarConfigGemini({ modelo }); }
  if (!modelo) throw new Error('Gemini: nenhum modelo "flash" disponível nesta conta.');
  const parte = blob.size <= 14 * 1048576
    ? { inline_data: { mime_type: blob.type || 'audio/mpeg', data: await b64(blob) } }
    : await enviarArquivo(blob, nome, onEtapa).then((f) => ({ file_data: { mime_type: f.mimeType, file_uri: f.uri } }));
  onEtapa?.(`Transcrevendo com o ${modelo}… (uma entrevista de 20 min leva 1 a 3 min)`);
  const r = await pedir(`${BASE}/v1beta/models/${modelo}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [parte, { text: INSTRUCAO_TRANSCRICAO + `\n\nQUEM FALA: o perito${perito ? ` (${perito})` : ''} conduz a entrevista e faz as perguntas; o segurado${segurado ? ` (${segurado})` : ''} responde sobre o próprio trabalho. Identifique cada fala pelo conteúdo: pergunta ou orientação = Perito; relato do trabalho = Segurado. Não rotule todas as falas com o mesmo nome. Se for só um áudio do segurado (ex.: mensagem de WhatsApp), todas as falas são do Segurado.` }] }], generationConfig: { temperature: 0, maxOutputTokens: 65536 } }),
  });
  const j = await r.json();
  const texto = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
  if (!texto) throw new Error(`Gemini: resposta vazia (${j.candidates?.[0]?.finishReason || j.promptFeedback?.blockReason || 'sem motivo informado'}).`);
  return { texto, modelo, cortado: j.candidates?.[0]?.finishReason === 'MAX_TOKENS' };
}
