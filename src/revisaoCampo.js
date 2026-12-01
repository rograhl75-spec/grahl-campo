// ======================================================================
// Revisão da coleta pelo Claude durante a diligência: roda sozinha ao importar as anotações, ao encerrar
// a vistoria e no botão "O que falta?". Sem internet (ou sem a chave), fica pendente e roda quando a
// conexão voltar com o caso aberto no Campo. O resultado fica no caso (c.revisaoCampo), em itens marcáveis.
// ======================================================================
import { db, updateFields } from './db.js';
import { avisarAlteracao } from './sync.js';
import { perguntarClaude, temClaude } from './claudeApi.js';
import { promptRevisaoCampo } from './aiimport.js';
import { pendenciasDoCaso } from './pendencias.js';
import { roteiroEmTexto } from './roteiroCampo.js';
import { lerRoteiro } from './ui/FaltaColetar.jsx';
import { anexosDosAutos } from './ui/ClaudeDireto.jsx';
import { confirmar } from './ui/dialogo.jsx';

const rodando = new Set();
const MIN15 = 15 * 60 * 1000;
// revisão em andamento (neste ou em outro aparelho) há menos de 15 min: não começa outra
const emAndamento = (c) => { const em = Date.parse(c?.revisaoCampoRodando?.em || ''); return isFinite(em) && Date.now() - em < MIN15; };
// erro que não se resolve sozinho: não fica pendente para repetir
const ERRO_DEFINITIVO = /limite|cr[ée]dito|saldo|grande demais|too large|recusou|cancelad|chave|401|403/i;
// impressão digital do envio (sem a data de hoje), para não repetir a mesma revisão com os mesmos dados
export function impressao(texto = '') {
  const t = String(texto).replace(/hoje é [^;.\n]*/gi, '');
  let h = 5381; for (let i = 0; i < t.length; i += 1) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return `${t.length}-${h.toString(36)}`;
}

// linhas da resposta: títulos das seções e itens marcáveis ("- …")
export function itensDaRevisao(texto = '') {
  // revisão guardada por engano como objeto (versão anterior): usa o texto dele
  if (texto && typeof texto === 'object') texto = texto.texto || '';
  return String(texto).split('\n').map((l) => l.trim()).filter(Boolean).map((l, i) => {
    const m = l.match(/^(?:[-•*]|\[ ?\])\s+(.*)$/);
    if (m) return { i, tipo: 'item', t: m[1].replace(/\*\*/g, '') };
    if (/^#{1,4}\s|^\d+[.)]\s/.test(l)) return { i, tipo: 'titulo', t: l.replace(/^#{1,4}\s*/, '').replace(/\*\*/g, '') };
    return { i, tipo: 'texto', t: l.replace(/\*\*/g, '') };
  });
}

// pede a revisão: roda agora (em segundo plano) ou deixa pendente para quando houver conexão
export async function pedirRevisao(caseId, motivo, { forcar = false } = {}) {
  if (!temClaude()) return 'sem-chave';
  if (emAndamento((await db.records.get(caseId))?.data)) return 'rodando';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await updateFields(caseId, { revisaoPendente: { motivo, em: new Date().toISOString() } });
    avisarAlteracao();
    return 'pendente';
  }
  revisarColeta(caseId, motivo, { forcar });
  return 'iniciada';
}

// forcar: o perito pediu de novo mesmo sem mudança nos dados
export async function revisarColeta(caseId, motivo = 'pedido do perito', { forcar = false, tentativa = 1 } = {}) {
  if (rodando.has(caseId)) return;
  rodando.add(caseId);
  await updateFields(caseId, { revisaoCampoRodando: { motivo, em: new Date().toISOString() }, revisaoPendente: '' });
  avisarAlteracao();
  try {
    const roteiro = await lerRoteiro(caseId);
    // revisão anterior: o que o perito marcou como feito ou dispensado não volta; o resto só volta se ainda valer
    const ant = (await db.records.get(caseId))?.data?.revisaoCampo;
    let anterior = '';
    if (ant && typeof ant === 'object' && ant.texto) {
      const its = itensDaRevisao(ant.texto).filter((x) => x.tipo === 'item');
      const feitos = its.filter((x) => (ant.feitos || {})[x.i]).map((x) => `- ${x.t}`);
      const abertos = its.filter((x) => !(ant.feitos || {})[x.i]).map((x) => `- ${x.t}`);
      anterior = `${feitos.length ? `MARCADOS PELO PERITO COMO FEITOS OU DISPENSADOS (não repita nenhum, nem reformulado):\n${feitos.join('\n')}\n` : ''}${abertos.length ? `AINDA ABERTOS NA REVISÃO ANTERIOR (repita só se os dados atuais mostrarem que continuam valendo; o que já foi corrigido no app sai da lista):\n${abertos.join('\n')}` : ''}`;
    }
    const { instrucao, contexto } = await promptRevisaoCampo(caseId, await pendenciasDoCaso(caseId).catch(() => []), roteiro ? roteiroEmTexto(roteiro) : '', anterior, { separar: true });
    const anexos = await anexosDosAutos(caseId);
    const hash = impressao(`${contexto}|${instrucao}|${anexos.map((a) => a.chave || a.nome).join(',')}`);
    // nada mudou desde a última revisão: não envia (cada revisão é cobrada)
    if (!forcar && ant && ant.hash === hash) {
      await updateFields(caseId, { revisaoCampoRodando: '', revisaoCampo: { ...ant, semMudanca: new Date().toISOString() } });
      return;
    }
    const r = await perguntarClaude({ instrucao, contexto, anexos, maxTokens: 32000, confirmarCusto: (m) => confirmar(m, { ok: 'Revisar', cancelar: 'Agora não' }) });
    const texto = typeof r === 'string' ? r : String(r?.texto || '');
    if (!texto.trim()) throw new Error('o Claude não devolveu texto');
    await updateFields(caseId, { revisaoCampo: { texto, em: new Date().toISOString(), motivo, feitos: {}, hash, ...(r?.cortada ? { cortada: true } : {}) }, revisaoCampoRodando: '' });
  } catch (e) {
    // falhou por rede: fica pendente para a próxima conexão (até 2 tentativas); erro definitivo não se repete sozinho
    const erro = String(e.message || e).slice(0, 200);
    const repetir = tentativa < 2 && !ERRO_DEFINITIVO.test(erro);
    await updateFields(caseId, { revisaoCampoRodando: '', revisaoPendente: repetir ? { motivo, em: new Date().toISOString(), erro, tentativas: tentativa } : '', ...(repetir ? {} : { revisaoErro: { erro, em: new Date().toISOString() } }) });
  } finally {
    rodando.delete(caseId);
    avisarAlteracao();
  }
}

// revisão pendente (ficou sem conexão): roda quando houver conexão e chave
export async function retomarRevisaoPendente(caseId) {
  const caso = await db.records.get(caseId);
  const p = caso?.data?.revisaoPendente;
  if (!p || !p.motivo || !temClaude() || (typeof navigator !== 'undefined' && navigator.onLine === false) || emAndamento(caso.data)) return false;
  revisarColeta(caseId, p.motivo, { tentativa: (Number(p.tentativas) || 0) + 1 });
  return true;
}

export async function marcarItemRevisao(caseId, i, val) {
  const caso = await db.records.get(caseId);
  const r = caso?.data?.revisaoCampo;
  if (!r) return;
  const feitos = { ...(r.feitos || {}) };
  if (val) feitos[i] = true; else delete feitos[i];
  await updateFields(caseId, { revisaoCampo: { ...r, feitos } });
  avisarAlteracao();
}
