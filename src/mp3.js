import { enquanto } from './ocupado.js';
// Conversão de áudio (webm/opus, m4a) para MP3 no próprio aparelho: decodifica com o navegador,
// mistura em mono a 44,1 kHz e codifica com o lamejs (carregado só quando usado). Voz: 64 kbps.
export function paraMp3(blob, opts = {}) { return enquanto(() => paraMp3Agora(blob, opts)); }
async function paraMp3Agora(blob, { kbps = 64, onProgresso } = {}) {
  const taxa = 44100;
  const dados = await blob.arrayBuffer();
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Ctx) throw new Error('Este navegador não converte áudio.');
  let buf;
  try { buf = await new Ctx(1, 1, taxa).decodeAudioData(dados); } catch { throw new Error('O navegador não conseguiu ler este áudio (use o Chrome no computador).'); }
  // mono: média dos canais, em PCM de 16 bits
  const n = buf.length;
  const canais = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const c of canais) s += c[i];
    s /= canais.length;
    pcm[i] = s < -1 ? -32768 : s > 1 ? 32767 : Math.round(s * 32767);
  }
  canais.length = 0;
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const enc = new Mp3Encoder(1, buf.sampleRate, kbps);
  const partes = [];
  const bloco = 1152 * 200;
  for (let i = 0; i < n; i += bloco) {
    const out = enc.encodeBuffer(pcm.subarray(i, i + bloco));
    if (out.length) partes.push(new Uint8Array(out));
    onProgresso?.(Math.min(1, (i + bloco) / n));
    await new Promise((r) => setTimeout(r, 0)); // deixa a tela responder
  }
  const fim = enc.flush();
  if (fim.length) partes.push(new Uint8Array(fim));
  return new Blob(partes, { type: 'audio/mpeg' });
}
