// Pergunta sobre as gravações do caso: o Claude responde com o trecho e o minuto da fala ([G1 12:40]),
// que vira um botão para ouvir o trecho no app
export function montarPromptPergunta(gravacoes = [], pergunta = '') {
  const blocos = gravacoes.map((g, i) => `### G${i + 1} – ${g.nome || 'gravação'}\n${String(g.texto || '').slice(0, 80000)}`).join('\n\n');
  return `Sou o perito. Abaixo estão as transcrições das gravações deste caso (entrevista, vistoria, áudios de WhatsApp), com a minutagem [mm:ss] ou [hh:mm:ss] marcada pela transcrição.

PERGUNTA: ${pergunta.trim()}

COMO RESPONDER
- Responda só com o que foi dito nas gravações. Se a resposta não estiver nelas, diga "Não consta das gravações." e, se houver, o trecho mais próximo.
- Para cada fato, cite a fala entre aspas, curta e literal, seguida da marca da gravação e do minuto no formato [G1 12:40] (G = número da gravação abaixo; minuto do início da fala, como na transcrição).
- Aponte divergências entre falas ou gravações (ex.: duas jornadas diferentes), cada uma com a sua marca.
- Texto corrido e curto, em português, sem títulos e sem JSON.

TRANSCRIÇÕES
${blocos}`;
}

// "[G1 12:40]" / "[G2 1:02:15]" → { g: 1, seg: 760 }
export function marcasNoTexto(texto = '') {
  const out = [];
  const re = /\[G(\d+)\s+(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g;
  let m;
  while ((m = re.exec(texto))) out.push({ inicio: m.index, fim: m.index + m[0].length, rotulo: m[0], g: Number(m[1]), seg: Number(m[2] || 0) * 3600 + Number(m[3]) * 60 + Number(m[4]) });
  return out;
}
