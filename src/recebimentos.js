// ======================================================================
// Integração com o app de recebimentos (planilha "Recebimentos – Sistema", aba Trabalhos), por um projeto do
// Apps Script separado (IntegracaoCampo.gs) que só lê e grava essa aba e exige uma chave.
// - Só os casos EXTRAJUDICIAIS vão para Trabalhos (perícia judicial fica no relatório de honorários);
// - trabalhos do escritório Betazza não vão (já entram pela aba Betazza do app de recebimentos);
// - sem duplicar: o caso guarda o TRB-xxxx; caso novo com trabalho já lançado do mesmo cliente fica para você ligar;
// - valores, parcelas e notas ficam no app de recebimentos.
// ======================================================================
import { db, getMeta, setMeta, updateFields } from './db.js';

export const normNome = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

export async function configRecebimentos() { return (await getMeta('recebimentosCfg')) || { url: '', chave: '', desde: '' }; }
export async function salvarConfigRecebimentos(cfg) {
  const atual = await configRecebimentos();
  // a partir de quando os casos novos vão sozinhos (os anteriores só pela prévia, para não duplicar)
  const desde = atual.desde || new Date().toISOString().slice(0, 10);
  await setMeta('recebimentosCfg', { ...atual, ...cfg, desde });
}

export async function chamarRecebimentos(acao, dados, cfg0) {
  const cfg = cfg0 || await configRecebimentos();
  if (!cfg.url || !cfg.chave) throw new Error('Configure o endereço e a chave em Configurações → Recebimentos.');
  let r;
  try {
    r = await fetch(cfg.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ chave: cfg.chave, acao, dados }) });
  } catch (e) {
    // "Failed to fetch": sem internet, ou o Apps Script devolveu página sem permissão de acesso (implantação apagada ou
    // trocada, acesso diferente de "Qualquer pessoa", erro interno do script ou cota diária do Google esgotada)
    throw Object.assign(new Error(typeof navigator !== 'undefined' && navigator.onLine === false
      ? 'sem internet neste momento.'
      : 'não foi possível falar com a planilha. Confira em Configurações → Recebimentos → "Salvar e testar". Se o teste falhar: no Apps Script da "Integração Campo", veja em Execuções se houve erro e confirme que a implantação ativa tem acesso "Qualquer pessoa" e o mesmo endereço /exec salvo aqui.'), { rede: true });
  }
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Resposta inválida do app de recebimentos (confira o endereço da implantação).'); }
  if (!j.ok) throw new Error(j.erro || 'O app de recebimentos recusou o pedido.');
  return j;
}

// escritório Betazza: pelo contratante/advogado ou pela menção nas anotações do caso (ex.: "Pedido do escritório (Dr. Betazza)")
const ehBetazza = (d) => /betazza/i.test(['contratante', 'advogado', 'origemCaso', 'observacoes', 'vistoriaNotas', 'pedidos', 'preliminares', 'agentesAlegados', 'atividadesAlegadas'].map((k) => d[k] || '').join(' '));
export const elegivelRecebimentos = (c) => !c.deleted && c.data.tipoAtuacao === 'Extrajudicial' && !ehBetazza(c.data) && !c.data.recebIgnorar;

export function servicoDoCaso(d) {
  const o = [].concat(d.objeto || []);
  if (o.includes('LTCAT') || o.includes('PPP') || o.includes('Aposentadoria especial')) return /parecer/i.test(`${d.tipoTrabalho || ''} ${d.papel || ''}`) ? 'Parecer' : (o.includes('LTCAT') && o.includes('PPP')) || o.includes('Aposentadoria especial') ? 'LTCAT + PPP' : o.includes('PPP') ? 'PPP' : 'LTCAT';
  if (o.includes('Insalubridade') && o.includes('Periculosidade')) return 'Laudo de insalubridade e periculosidade';
  if (o.includes('Insalubridade')) return 'Laudo de insalubridade';
  if (o.includes('Periculosidade')) return 'Laudo de periculosidade';
  if (o.includes('Acidente / doença ocupacional')) return 'Laudo de acidente do trabalho';
  if (o.includes('Penosidade (motorista)')) return 'Parecer';
  return 'Laudo';
}
const ETAPA_DA_FASE = {
  'A preparar': 'A fazer', 'Aguardando depósito dos honorários': 'A fazer', 'Diligência agendada': 'Perícia / vistoria agendada',
  'Diligência realizada': 'Em elaboração', 'Laudo / parecer em elaboração': 'Em elaboração',
  'Aguardando manifestação / esclarecimentos': 'Aguardando quesitos / manifestação', 'Respondendo quesitos suplementares': 'Em revisão',
  Concluído: 'Entregue', Arquivado: 'Concluído',
};
export function dadosTrabalho(c) {
  const d = c.data;
  const cliente = String(d.contratante || d.autorNome || '').trim();
  const autor = String(d.autorNome || '').trim();
  return {
    cliente, servico: servicoDoCaso(d), referencia: autor && normNome(autor) !== normNome(cliente) ? autor : '',
    processo: String(d.numero || '').trim(), etapa: ETAPA_DA_FASE[d.fase || 'A preparar'] || 'A fazer',
    prazo: d.prazoLaudo || '', pericia: d.dataDiligencia || d.vistoriaData || '',
    entregue: d.fase === 'Concluído' || d.fase === 'Arquivado' ? (d.laudoData || d.recebEntregueEm || new Date().toISOString().slice(0, 10)) : '',
  };
}
const hashTrab = (x) => JSON.stringify([x.etapa, x.prazo, x.pericia, x.entregue, x.processo, x.servico]);

// trabalhos já lançados que podem ser deste caso: mesmo nome, ou um nome contido no outro (ex.: "Carlos Frederico")
export function candidatos(c, trabalhos) {
  const n = normNome(dadosTrabalho(c).cliente);
  if (!n) return [];
  const p = n.split(' ').slice(0, 2).join(' ');
  return trabalhos.filter((t) => { const m = normNome(t.cliente); return m === n || (m.length >= 6 && (n.startsWith(m) || m.startsWith(n) || m.startsWith(p))); });
}

// Prévia: o que fazer com cada caso extrajudicial ainda sem trabalho ligado
export async function previaRecebimentos() {
  const { trabalhos } = await chamarRecebimentos('listar');
  const ligados = new Set();
  const casos = (await db.records.where('kind').equals('caso').toArray()).filter(elegivelRecebimentos);
  casos.forEach((c) => c.data.recebTrbId && ligados.add(c.data.recebTrbId));
  const livres = trabalhos.filter((t) => !ligados.has(t.id));
  return {
    trabalhos,
    itens: casos.filter((c) => !c.data.recebTrbId).map((c) => ({ c, dados: dadosTrabalho(c), cand: candidatos(c, livres) })),
    ligados: casos.filter((c) => c.data.recebTrbId).length,
  };
}

// liga o caso a um trabalho existente (sem criar) ou cria um novo; grava o TRB no caso
export async function ligarOuCriar(c, trbId) {
  const dados = dadosTrabalho(c);
  const r = await chamarRecebimentos('salvar', { ...dados, id: trbId || '', forcar: !trbId, nota: trbId ? 'Ligado ao caso do app de perícias' : '' });
  await updateFields(c.id, { recebTrbId: r.id, recebHash: hashTrab(dados) });
  return r.id;
}

// Rodada automática (abertura do app): atualiza os ligados que mudaram e cria os casos novos sem trabalho parecido.
// Devolve quantos ficaram para você decidir (há trabalho do mesmo cliente já lançado).
export async function sincronizarRecebimentos() {
  const cfg = await configRecebimentos();
  if (!cfg.url || !cfg.chave) return null;
  const casos = (await db.records.where('kind').equals('caso').toArray()).filter(elegivelRecebimentos);
  let atualizados = 0, criados = 0, pendentes = 0, trabalhos = null;
  const falhas = [];
  let conectou = false;
  const chamar = async (...x) => {
    try { const r = await chamarRecebimentos(...x); conectou = true; return r; } catch (e) { if (!e.rede) conectou = true; throw e; }
  };
  // "Failed to fetch" no primeiro caso: a listagem diz se a conexão está boa (então o erro é do script com este caso)
  const conexaoBoa = async () => { try { await chamarRecebimentos('listar', null, cfg); return (conectou = true); } catch { return false; } };
  for (const c of casos) {
   try {
    const dados = dadosTrabalho(c);
    if (c.data.recebTrbId) {
      if (c.data.recebHash === hashTrab(dados)) continue;
      await chamar('salvar', { ...dados, id: c.data.recebTrbId }, cfg);
      await updateFields(c.id, { recebHash: hashTrab(dados) });
      atualizados++;
      continue;
    }
    // caso anterior à integração: só pela prévia (pode já estar lançado à mão)
    const criadoEm = new Date(c.createdAt || 0).toISOString().slice(0, 10);
    if (!cfg.desde || criadoEm < cfg.desde || !dados.cliente) { pendentes++; continue; }
    if (!trabalhos) trabalhos = (await chamar('listar', null, cfg)).trabalhos;
    if (candidatos(c, trabalhos).length) { pendentes++; continue; }
    const r = await chamar('salvar', { ...dados, id: '' }, cfg);
    if (r.duplicado) { pendentes++; continue; }
    await updateFields(c.id, { recebTrbId: r.id, recebHash: hashTrab(dados) });
    trabalhos.push({ id: r.id, cliente: dados.cliente });
    criados++;
   } catch (e) {
     // sem conexão com a planilha: para na primeira falha (os demais casos dariam o mesmo erro); se outro caso já
     // passou nesta rodada, a conexão está boa e o "Failed to fetch" é erro do script ao gravar este caso
     if (e.rede && !conectou && !(await conexaoBoa())) throw e;
     falhas.push(`${c.data.autorNome || c.data.contratante || 'caso sem nome'}: ${e.rede ? 'erro do Apps Script ao gravar este caso (veja Execuções no Apps Script)' : e.message}`);
   }
  }
  return { atualizados, criados, pendentes, falhas };
}
