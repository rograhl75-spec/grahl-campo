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

const rodando = new Set();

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
export async function pedirRevisao(caseId, motivo) {
  if (!temClaude()) return 'sem-chave';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await updateFields(caseId, { revisaoPendente: { motivo, em: new Date().toISOString() } });
    avisarAlteracao();
    return 'pendente';
  }
  revisarColeta(caseId, motivo);
  return 'iniciada';
}

export async function revisarColeta(caseId, motivo = 'pedido do perito') {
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
    const instrucao = await promptRevisaoCampo(caseId, await pendenciasDoCaso(caseId).catch(() => []), roteiro ? roteiroEmTexto(roteiro) : '', anterior);
    const r = await perguntarClaude({ instrucao, anexos: await anexosDosAutos(caseId), maxTokens: 16000 });
    const texto = typeof r === 'string' ? r : String(r?.texto || '');
    if (!texto.trim()) throw new Error('o Claude não devolveu texto');
    await updateFields(caseId, { revisaoCampo: { texto, em: new Date().toISOString(), motivo, feitos: {} }, revisaoCampoRodando: '' });
  } catch (e) {
    // falhou (rede, limite): fica pendente para a próxima conexão
    await updateFields(caseId, { revisaoCampoRodando: '', revisaoPendente: { motivo, em: new Date().toISOString(), erro: String(e.message || e).slice(0, 200) } });
  } finally {
    rodando.delete(caseId);
    avisarAlteracao();
  }
}

// revisão pendente (ficou sem conexão): roda quando houver conexão e chave
export async function retomarRevisaoPendente(caseId) {
  const caso = await db.records.get(caseId);
  const p = caso?.data?.revisaoPendente;
  if (!p || !p.motivo || !temClaude() || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
  revisarColeta(caseId, p.motivo);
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
