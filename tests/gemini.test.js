import { describe, it, expect, vi, beforeEach } from 'vitest';
import { escolherModelo, transcreverAudio, salvarConfigGemini } from '../src/gemini.js';

const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };

describe('Gemini – transcrição', () => {
  beforeEach(() => { for (const k of Object.keys(mem)) delete mem[k]; });
  it('escolhe o flash estável mais novo', () => {
    const g = (name) => ({ name: `models/${name}`, supportedGenerationMethods: ['generateContent'] });
    expect(escolherModelo([g('gemini-2.0-flash'), g('gemini-2.5-flash'), g('gemini-2.5-flash-lite'), g('gemini-3-flash-preview'), g('gemini-2.5-pro')])).toBe('gemini-2.5-flash');
    expect(escolherModelo([])).toBe('');
  });
  it('envia o áudio na pergunta e devolve o texto', async () => {
    salvarConfigGemini({ chave: 'AIzaTESTE', modelo: 'gemini-2.5-flash' });
    const fetch = vi.fn(async (url, opts) => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Perito: bom dia.' }] }, finishReason: 'STOP' }] }) }));
    globalThis.fetch = fetch;
    const r = await transcreverAudio(new Blob([new Uint8Array(1000)], { type: 'audio/mpeg' }));
    expect(r.texto).toBe('Perito: bom dia.');
    expect(fetch.mock.calls[0][0]).toMatch(/gemini-2\.5-flash:generateContent$/);
    expect(fetch.mock.calls[0][1].headers['x-goog-api-key']).toBe('AIzaTESTE');
    const corpo = JSON.parse(fetch.mock.calls[0][1].body);
    expect(corpo.contents[0].parts[0].inline_data.mime_type).toBe('audio/mpeg');
  });
  it('sem chave: erro com o caminho da configuração', async () => {
    await expect(transcreverAudio(new Blob(['x']))).rejects.toThrow(/Configurações → Gemini/);
  });
});
