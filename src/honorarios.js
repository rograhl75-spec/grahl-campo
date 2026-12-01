// ======================================================================
// Honorários das perícias judiciais (perito do juízo): não vão para o app de recebimentos (o pagamento depende
// do tribunal e demora); o relatório lista cada processo com o sistema onde conferir (eproc, Projudi, PJe),
// o valor fixado, o recebido e o saldo, para a conferência periódica.
// ======================================================================
import { db } from './db.js';
import { dataBR, hojeLocal } from './docx/base.js';
import { semAdiantamentoPrev } from './schema.js';

const v = (x) => String(x ?? '').trim();
// "R$ 1.234,56" → 1234.56
export function valorReais(x) {
  const s = v(x).replace(/[^\d,.-]/g, '');
  if (!s) return NaN;
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return isFinite(n) ? n : NaN;
}
export const reais = (n) => (isFinite(n) ? n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—');

// sistema do tribunal pelo número CNJ (NNNNNNN-DD.AAAA.J.TR.OOOO)
export function sistemaDoProcesso(numero, c = {}) {
  const m = v(numero).match(/\d{7}-?\d{2}\.?\d{4}\.?(\d)\.?(\d{2})\.?\d{4}/);
  if (!m) return { sistema: /trabalho/i.test(c.justica || '') ? 'PJe' : 'Outro', tribunal: '' };
  const [, j, tr] = m;
  if (j === '4') return { sistema: 'eproc', tribunal: `TRF${Number(tr)}`, url: tr === '04' ? 'https://eproc.jfpr.jus.br/' : '' };
  if (j === '5') return { sistema: 'PJe', tribunal: `TRT${Number(tr)}`, url: tr === '09' ? 'https://pje.trt9.jus.br/' : '' };
  if (j === '8' && tr === '16') return { sistema: 'Projudi', tribunal: 'TJPR', url: 'https://projudi.tjpr.jus.br/' };
  if (j === '8' && ['21', '24'].includes(tr)) return { sistema: 'eproc', tribunal: tr === '21' ? 'TJRS' : 'TJSC' };
  if (j === '8') return { sistema: 'Outro', tribunal: `TJ (${tr})` };
  return { sistema: 'Outro', tribunal: '' };
}

export const ehPericiaJudicial = (c) => c.data.tipoAtuacao !== 'Extrajudicial' && /Perito do Ju[íi]zo/i.test(c.data.papel || '');

// adiantamento previsto: o informado ou a regra do despacho (50%); previdenciário na Justiça Federal ou na
// competência delegada: sem adiantamento (salvo valor digitado no caso)
function adiantamentoPrevisto(d, fixado) {
  const inf = valorReais(d.honorariosAdiantamento);
  if (semAdiantamentoPrev(d)) return isFinite(inf) ? inf : 0;
  if (!/Adiantamento/i.test(d.honorariosForma || '')) return 0;
  if (isFinite(inf)) return inf;
  return isFinite(fixado) ? fixado * 0.5 : NaN;
}

// Etapa do honorário até o pagamento e o alerta do que falta pedir.
// Previdenciário na Justiça Federal / competência delegada (AJG, Res. CJF 305/2014): a requisição é pedida depois do
// laudo e dos esclarecimentos (prazo de manifestação das partes), sem esperar a sentença. Demais casos: ao final,
// depois do trânsito em julgado (pela parte sucumbente ou alvará do depósito).
const diasDesde = (iso, hoje) => (iso ? Math.round((new Date(`${hoje}T12:00:00`) - new Date(`${String(iso).slice(0, 10)}T12:00:00`)) / 86400000) : null);
export function etapaHonorario(d, { fixado = NaN, recebido = 0, situacao = '' } = {}, hoje = hojeLocal()) {
  const br = (iso) => (iso ? dataBR(iso) : '');
  const quitado = situacao === 'Quitado' || (isFinite(fixado) && recebido >= fixado - 1);
  if (situacao === 'Sem honorários / dispensado') return { etapa: 'Sem honorários', alerta: '', acao: '' };
  if (quitado) return { etapa: 'Recebido', alerta: '', acao: '' };
  const laudo = v(d.laudoData), sent = v(d.honSentencaEm), trans = v(d.honTransitoEm), req = v(d.honRequisicaoEm);
  const ajg = semAdiantamentoPrev(d);
  if (req) {
    const n = diasDesde(req, hoje);
    return { etapa: `Requisição / alvará expedido em ${br(req)}`, alerta: n > 90 ? `Requisição há ${n} dias sem pagamento registrado: confira no sistema do tribunal.` : '', acao: n > 90 ? 'conferir' : '' };
  }
  if (ajg && laudo) {
    const n = diasDesde(laudo, hoje);
    return { etapa: `Laudo entregue em ${br(laudo)}`, alerta: n > 30 ? `Honorário devido sem requisição: laudo entregue há ${n} dias (AJG – Res. CJF 305/2014). Peça a requisição do pagamento.` : '', acao: n > 30 ? 'pedir' : '' };
  }
  if (trans) {
    const n = diasDesde(trans, hoje);
    return { etapa: `Trânsito em julgado em ${br(trans)}`, alerta: n > 15 ? `Honorário devido sem requisição/alvará: trânsito em julgado há ${n} dias. Peça o pagamento.` : '', acao: n > 15 ? 'pedir' : '' };
  }
  if (sent) return { etapa: `Sentença em ${br(sent)}`, alerta: '', acao: '' };
  if (laudo) {
    const n = diasDesde(laudo, hoje);
    return { etapa: `Laudo entregue em ${br(laudo)}`, alerta: n > 180 ? `Laudo entregue há ${n} dias sem sentença registrada: confira o andamento.` : '', acao: n > 180 ? 'conferir' : '' };
  }
  return { etapa: 'Antes do laudo', alerta: '', acao: '' };
}

export function linhaHonorarios(c) {
  const d = c.data;
  // só o valor fixado no despacho (sem ele, investigar nos autos – nunca supor pela tabela)
  const fixado = valorReais(d.honorariosFixados);
  const fixadoOrigem = isFinite(fixado) ? 'despacho' : '';
  const recAd = valorReais(d.honAdiantRecebidoValor);
  const recSaldo = valorReais(d.honRecebidoValor);
  const recebido = (isFinite(recAd) ? recAd : 0) + (isFinite(recSaldo) ? recSaldo : 0);
  const saldo = isFinite(fixado) ? Math.max(0, fixado - recebido) : NaN;
  let situacao = v(d.honSituacao);
  if (!situacao) situacao = isFinite(fixado) && recebido >= fixado - 1 ? 'Quitado' : recebido > 0 ? 'Adiantamento recebido' : 'A receber';
  const sis = sistemaDoProcesso(d.numero, d);
  const entrega = d.laudoData || '';
  const base = entrega || d.dataDiligencia || '';
  // dias parado: só depois da entrega do laudo ou da diligência já realizada (data futura não conta)
  const dias0 = base && situacao !== 'Quitado' ? Math.round((new Date(`${hojeLocal()}T12:00:00`) - new Date(`${base}T12:00:00`)) / 86400000) : null;
  const dias = dias0 !== null && dias0 >= 0 ? dias0 : null;
  const e = etapaHonorario(d, { fixado, recebido, situacao });
  return {
    etapa: e.etapa, alerta: e.alerta, acao: e.acao,
    id: c.id, numero: v(d.numero) || 'sem número', ...sis,
    partes: [d.autorNome, d.reuNome].filter(Boolean).join(' × ') || 'Caso sem nome',
    juizo: [d.juizo, d.comarca].filter(Boolean).join(' – '), fase: d.fase || 'A preparar',
    forma: d.honorariosForma || '', fixado, fixadoOrigem, futuraDiligencia: dias0 !== null && dias0 < 0 ? base : '', adiantamento: adiantamentoPrevisto(d, fixado), recebido, saldo, situacao,
    entrega, adiantRecebidoEm: d.honAdiantRecebidoEm || '', recebidoEm: d.honRecebidoEm || '', conferidoEm: d.honConferidoEm || '',
    dias, obs: v(d.honObs),
  };
}

// pendentes primeiro (os parados há mais tempo no topo), depois os quitados
export async function relatorioHonorariosDados({ incluirQuitados = false, desde = '' } = {}) {
  const casos = (await db.records.where('kind').equals('caso').toArray()).filter((c) => !c.deleted && ehPericiaJudicial(c));
  let linhas = casos.filter((c) => !desde || (c.data.laudoData || c.data.dataDiligencia || new Date(c.createdAt || 0).toISOString().slice(0, 10)) >= desde).map(linhaHonorarios)
    .filter((l) => l.situacao !== 'Sem honorários / dispensado' || incluirQuitados);
  if (!incluirQuitados) linhas = linhas.filter((l) => l.situacao !== 'Quitado');
  linhas.sort((a, b) => (a.situacao === 'Quitado') - (b.situacao === 'Quitado') || (b.dias ?? -1) - (a.dias ?? -1) || a.numero.localeCompare(b.numero));
  const soma = (k) => linhas.reduce((s, l) => s + (isFinite(l[k]) ? l[k] : 0), 0);
  return { linhas, totais: { n: linhas.length, fixado: soma('fixado'), recebido: soma('recebido'), saldo: soma('saldo'), semValor: linhas.filter((l) => !isFinite(l.fixado)).length } };
}

// Word em paisagem, no timbrado (com a logo), um quadro por sistema
export async function relatorioHonorariosWord(opcoes = {}) {
  const { Doc, fontesEmbutidas, modelo } = await import('./docx/base.js');
  const { p, run, montarDocx } = await import('./docx/ooxml.js');
  const { linhas, totais } = await relatorioHonorariosDados(opcoes);
  const d = new Doc();
  d.h1NovaPagina = false;
  d.add(p([run('RELATÓRIO DE HONORÁRIOS PERICIAIS', { b: true, size: 16, color: '1B365D', tit: true })], { align: 'center', after: 40 }));
  d.add(p([run(`Perícias judiciais – conferência no eproc, no Projudi e no PJe · ${dataBR(hojeLocal())}`, { size: 11, color: '475569' })], { align: 'center', after: 240 }));
  d.identificacao([
    ['Processos', `${totais.n}${opcoes.incluirQuitados ? ' (inclui os quitados)' : ' com honorários a receber'}${opcoes.desde ? `, desde ${dataBR(opcoes.desde)}` : ''}`],
    ['Honorários fixados', reais(totais.fixado) + (totais.semValor ? ` (${totais.semValor} processo(s) sem valor fixado informado)` : '')],
    ['Recebido', reais(totais.recebido)],
    ['A receber', reais(totais.saldo)],
  ]);
  const ordem = ['eproc', 'Projudi', 'PJe', 'Outro'];
  for (const sis of ordem) {
    const l = linhas.filter((x) => x.sistema === sis);
    if (!l.length) continue;
    const sub = l.reduce((s, x) => s + (isFinite(x.saldo) ? x.saldo : 0), 0);
    d.quadro(`${sis === 'Outro' ? 'Outros sistemas' : sis} – ${l.length} processo(s), a receber ${reais(sub)}`,
      [['Processo', 'Partes', 'Juízo', 'Laudo entregue', 'Fixado', 'Adiantamento', 'Recebido', 'A receber', 'Situação', 'Dias', 'Conferido em'],
        ...l.map((x) => [`${x.numero}${x.tribunal ? ` (${x.tribunal})` : ''}`, x.partes, x.juizo || '—', x.entrega ? dataBR(x.entrega) : '—', isFinite(x.fixado) ? reais(x.fixado) : 'a investigar',
          x.adiantamento ? `${reais(x.adiantamento)}${x.adiantRecebidoEm ? ` – recebido ${dataBR(x.adiantRecebidoEm)}` : ''}` : '—',
          `${reais(x.recebido)}${x.recebidoEm ? ` (${dataBR(x.recebidoEm)})` : ''}`, reais(x.saldo), x.situacao, x.dias ?? '—', x.conferidoEm ? dataBR(x.conferidoEm) : '—'])],
      { fonte: 'Dados dos casos do app; "Dias" = desde a entrega do laudo (ou a diligência, sem laudo entregue).', tam: 8, semNumero: true, alinhar: 'left',
        // A4 em paisagem: 14.004 twips úteis (as frações são da largura do retrato, 8.504)
        larguras: [2000, 2000, 1530, 1100, 1150, 1300, 1150, 1150, 1100, 560, 960].map((w) => w / 8504) });
  }
  if (!linhas.length) d.texto('Nenhum processo com honorários a receber.');
  const blob = await montarDocx(await modelo('timbrado-paisagem.docx'), d.xml(), { imagens: d.imagens, tituloDoc: 'Relatório de honorários periciais', comCampos: false, fontes: await fontesEmbutidas() });
  return { blob, nome: `Relatorio_honorarios_pericias_judiciais_${hojeLocal()}.docx` };
}

// ---------- Investigar os honorários nos autos (Claude) ----------
export function promptInvestigarHonorarios(c) {
  const d = c.data;
  return `Sou o PERITO DO JUÍZO no processo ${d.numero || ''} (${[d.autorNome, d.reuNome].filter(Boolean).join(' × ')}; ${d.juizo || ''}). Leia os autos anexados com atenção e localize TUDO sobre os MEUS honorários periciais:
- a decisão que nomeou o perito e fixou os honorários (valor exato em R$, item do despacho, evento/movimento e folha, data); se houve majoração, complementação ou nova fixação depois, vale a ÚLTIMA, e informe também as anteriores na observação;
- a forma de pagamento (adiantamento e saldo, só ao final, pela parte sucumbente, pela Justiça Federal/AJG – Res. CJF 305/2014), o valor do adiantamento e quem deposita (no previdenciário na Justiça Federal e na competência delegada não há adiantamento: só informe adiantamento se os autos mostrarem um);
- pagamentos já feitos ao perito: depósito, alvará, RPV/requisição de pagamento (AJG), transferência – com data, valor e evento;
- o andamento que destrava o pagamento: data da sentença, data do trânsito em julgado e data/número da requisição de pagamento, RPV ou alvará expedido em favor do perito (só o que constar dos autos).
NÃO estime nem use valor de tabela: se o valor não estiver nos autos, deixe "honorariosFixados" vazio e diga em "observacao" o que falta (ex.: "despacho de nomeação não está nos autos anexados").
Cite sempre o evento/movimento e a folha de onde tirou cada valor.

Responda SOMENTE com um JSON:
{"honorariosFixados": "1.086,00", "honorariosItem": "", "despachoRef": "evento 23, despacho de 10/03/2025", "honorariosForma": "Adiantamento no início e saldo ao final | Integral após a entrega do laudo (sem adiantamento) | Ao final, pela parte sucumbente (Justiça do Trabalho)", "honorariosAdiantamento": "", "honorariosDepositante": "",
 "pagamentos": [{"tipo": "adiantamento | saldo | integral", "data": "dd/mm/aaaa", "valor": "", "evento": "", "meio": "alvará | RPV/requisição | depósito | transferência"}],
 "sentencaData": "dd/mm/aaaa ou vazio", "transitoData": "dd/mm/aaaa ou vazio", "requisicaoData": "dd/mm/aaaa ou vazio", "requisicaoRef": "nº da requisição/RPV/alvará e o evento, ou vazio",
 "situacao": "A receber | Adiantamento recebido | Alvará / requisição expedido | Quitado | Sem honorários / dispensado", "observacao": "de onde saiu cada valor e o que falta conferir"}`;
}

const isoDeBR = (t) => { const m = String(t || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };

// grava no caso o que os autos mostram; o que você já preencheu à mão não é sobrescrito
export async function aplicarInvestigacaoHonorarios(caseId, texto) {
  const { extrairJson } = await import('./basesUsuario.js');
  const { updateFields } = await import('./db.js');
  const o = extrairJson(texto);
  const c = await db.records.get(caseId);
  const d = c.data, nov = {};
  const vazio = (k) => !String(d[k] ?? '').trim();
  for (const k of ['honorariosFixados', 'honorariosItem', 'despachoRef', 'honorariosForma', 'honorariosAdiantamento', 'honorariosDepositante']) {
    if (String(o[k] ?? '').trim() && vazio(k)) nov[k] = String(o[k]).trim();
  }
  const pg = Array.isArray(o.pagamentos) ? o.pagamentos.filter((p) => isFinite(valorReais(p.valor))) : [];
  const ad = pg.find((p) => /adiant/i.test(p.tipo || ''));
  const sal = pg.filter((p) => !/adiant/i.test(p.tipo || ''));
  if (ad && vazio('honAdiantRecebidoValor')) { nov.honAdiantRecebidoValor = String(ad.valor); const iso = isoDeBR(ad.data); if (iso) nov.honAdiantRecebidoEm = iso; }
  if (sal.length && vazio('honRecebidoValor')) {
    nov.honRecebidoValor = sal.reduce((s, p) => s + valorReais(p.valor), 0).toFixed(2).replace('.', ',');
    const iso = isoDeBR(sal[sal.length - 1].data); if (iso) nov.honRecebidoEm = iso;
  }
  for (const [k, campo] of [['sentencaData', 'honSentencaEm'], ['transitoData', 'honTransitoEm'], ['requisicaoData', 'honRequisicaoEm']]) { const iso = isoDeBR(o[k]); if (iso && vazio(campo)) nov[campo] = iso; }
  if (String(o.requisicaoRef || '').trim() && vazio('honRequisicaoRef')) nov.honRequisicaoRef = String(o.requisicaoRef).trim();
  const SIT = ['A receber', 'Adiantamento recebido', 'Alvará / requisição expedido', 'Quitado', 'Sem honorários / dispensado'];
  if (SIT.includes(o.situacao) && vazio('honSituacao') && o.situacao !== 'A receber') nov.honSituacao = o.situacao;
  const obs = [String(o.observacao || '').trim(), ...pg.map((p) => `${p.tipo || 'pagamento'} ${p.valor} em ${p.data || '?'} (${p.meio || ''}${p.evento ? `, ${p.evento}` : ''})`)].filter(Boolean).join('\n');
  if (obs) nov.honObs = [String(d.honObs || '').trim(), `Autos lidos em ${dataBR(hojeLocal())}: ${obs}`].filter(Boolean).join('\n');
  if (Object.keys(nov).length) await updateFields(caseId, nov);
  return { gravados: Object.keys(nov).filter((k) => k !== 'honObs'), fixado: nov.honorariosFixados || d.honorariosFixados || '', observacao: String(o.observacao || '') };
}


// ---------- honorários: AJG (tabela) × estimativa de horas e despesas ----------
// AJG: paga pela tabela (Res. CJF 305/2014 ou a do tribunal); sem AJG: valor pela estimativa de horas técnicas e despesas
export const ehAjg = (c = {}) => (c.honorariosAjg ? c.honorariosAjg === 'Sim' : /Federal|delegada/i.test(c.justica || ''));
const nBR = (x) => { const t = String(x ?? '').trim(); if (!t) return NaN; const k = Number(t.replace(/[R$\s]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(k) ? k : NaN; };
export function estimativaHonorarios(c = {}) {
  const etapas = [['Análise dos autos e planejamento', nBR(c.honHorasAnalise)], ['Deslocamento (ida e volta)', nBR(c.honHorasDeslocamento)],
    ['Diligência, vistoria e avaliações ambientais', nBR(c.honHorasDiligencia)], ['Elaboração do laudo e respostas aos quesitos', nBR(c.honHorasLaudo)]];
  const horas = etapas.reduce((s, [, h]) => s + (isFinite(h) ? h : 0), 0);
  const valorHora = nBR(c.honValorHora);
  const km = nBR(c.honKm), valorKm = nBR(c.honValorKm), outras = nBR(c.honOutrasDespesas);
  const deslocamento = isFinite(km) && isFinite(valorKm) ? km * valorKm : NaN;
  const tecnicos = horas > 0 && isFinite(valorHora) ? horas * valorHora : NaN;
  const despesas = (isFinite(deslocamento) ? deslocamento : 0) + (isFinite(outras) ? outras : 0);
  const total = isFinite(tecnicos) ? Math.round((tecnicos + despesas) * 100) / 100 : NaN;
  return { etapas, horas, valorHora, km, valorKm, deslocamento, outras, despesas, tecnicos, total, completa: isFinite(total) };
}
