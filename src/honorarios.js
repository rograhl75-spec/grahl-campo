// ======================================================================
// Honorários das perícias judiciais (perito do juízo): não vão para o app de recebimentos (o pagamento depende
// do tribunal e demora); o relatório lista cada processo com o sistema onde conferir (eproc, Projudi, PJe),
// o valor fixado, o recebido e o saldo, para a conferência periódica.
// ======================================================================
import { db } from './db.js';
import { dataBR, hojeLocal } from './docx/base.js';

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

// adiantamento previsto: o informado ou a regra do despacho (50%; Justiça Federal/AJG: 30%)
function adiantamentoPrevisto(d, fixado) {
  if (!/Adiantamento/i.test(d.honorariosForma || '')) return 0;
  const inf = valorReais(d.honorariosAdiantamento);
  if (isFinite(inf)) return inf;
  return isFinite(fixado) ? fixado * (/Federal/i.test(d.justica || '') ? 0.3 : 0.5) : NaN;
}

export function linhaHonorarios(c) {
  const d = c.data;
  // valor fixado no despacho; sem ele, o máximo da tabela informado no caso (a confirmar no despacho)
  const fixadoInf = valorReais(d.honorariosFixados);
  const tabela = valorReais(d.honorariosTabela);
  const fixado = isFinite(fixadoInf) ? fixadoInf : tabela;
  const fixadoOrigem = isFinite(fixadoInf) ? 'despacho' : isFinite(tabela) ? 'tabela' : '';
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
  return {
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
        ...l.map((x) => [`${x.numero}${x.tribunal ? ` (${x.tribunal})` : ''}`, x.partes, x.juizo || '—', x.entrega ? dataBR(x.entrega) : '—', `${reais(x.fixado)}${x.fixadoOrigem === 'tabela' ? ' (tabela)' : ''}`,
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
