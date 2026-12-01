// ======================================================================
// Conferência automática do texto redigido pelo Claude (laudo, parecer, LTCAT, petição) antes de gerar o Word:
// citações que o signatário não usa e lembretes esquecidos no meio do texto. Cada trecho achado fica marcado em
// amarelo no Word (pendência "[[...]]") e listado na mensagem, para corrigir antes de protocolar ou entregar.
// O que já está dentro de [[...]] (pendência proposital) não é conferido.
// ======================================================================
export const PROIBIDOS = [
  { re: /\bart\.?\s*285\b(?!\s*(?:do|da)\s*(?:CPC|C[óo]digo|CLT))/gi, motivo: 'art. 285 da IN 128/2022 revogado pela IN 170/2024 – use o art. 281, § 4º-A' },
  { re: /\bart\.?\s*287,?\s*§\s*4º?/gi, motivo: 'use a nota explicativa do Anexo IV, não o art. 287, § 4º' },
  { re: /\bTema\s*(?:n[º°]\s*)?174\b/gi, motivo: 'Tema 174 da TNU: não citar' },
  { re: /\bposi[çc][ãa]o\s+t[ée]cnica\b/gi, motivo: 'use "conclusão técnica"' },
  { re: /\b11\/10\/2001\b/g, motivo: 'data do texto antigo do art. 292 – a redação da IN 170/2024 não a usa' },
  { re: /\bcertificado\s+vigente\b/gi, motivo: 'cite só o instrumento (modelo e série) quando o certificado não estiver no cadastro' },
  { re: /\bc[óo]digo\s+GFIP\s+0[04]\b|\bGFIP\s+00\/04\b/gi, motivo: 'use o código da Tabela 02 do eSocial (1 – não ensejador; 4 – FAE25)' },
  { re: /\bvalor\s+(?:m[áa]ximo\s+)?d[ae]\s+tabela\b(?=[^.\n]{0,60}\bhonor)/gi, motivo: 'honorários: nunca pelo valor de tabela' },
];
// lembretes que o Claude às vezes deixa no corpo em vez de marcar como pendência
export const LEMBRETES = [
  /(?:^|[\s(–-])((?:conferir|confirmar|verificar|completar|preencher)\s*:[^.\n;)]*)/gim,
  /\b(TODO|XXX)\b[^.\n]*/g,
];

// partes do texto fora das pendências [[...]]
function foraDasPendencias(md, fn) {
  return String(md).split(/(\[\[[\s\S]*?\]\])/).map((parte) => (parte.startsWith('[[') ? parte : fn(parte))).join('');
}

// devolve { md, achados: [{ trecho, motivo }] } – md com os trechos marcados em amarelo
export function conferirTexto(md) {
  const achados = [];
  let out = foraDasPendencias(md, (t) => {
    let s = t;
    for (const { re, motivo } of PROIBIDOS) {
      s = s.replace(re, (m) => { achados.push({ trecho: m, motivo }); return `${m} [[conferir: ${motivo}]]`; });
    }
    return s;
  });
  out = foraDasPendencias(out, (t) => {
    let s = t;
    s = s.replace(LEMBRETES[0], (m, g) => { achados.push({ trecho: g.trim(), motivo: 'lembrete esquecido no texto' }); return m.replace(g, `[[${g.trim()}]]`); });
    s = s.replace(LEMBRETES[1], (m) => { achados.push({ trecho: m.trim(), motivo: 'lembrete esquecido no texto' }); return `[[${m.trim()}]]`; });
    return s;
  });
  return { md: out, achados };
}

// frase para a mensagem do app
export function avisoConferencia(achados = []) {
  if (!achados.length) return '';
  const lista = achados.slice(0, 6).map((a) => `"${a.trecho.slice(0, 50)}" (${a.motivo})`).join('; ');
  return ` ⚠ Conferência automática: ${achados.length} trecho(s) marcado(s) em amarelo para corrigir – ${lista}${achados.length > 6 ? '; …' : ''}.`;
}
