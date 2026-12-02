// Memória de cálculo em Excel (.xlsx): as mesmas grandezas e normalizações dos laudos do app, com as fórmulas
// nas células, para anexar ao laudo e para a parte conferir. Ruído (NEN, dose, Lavg pela dose), vibração
// (aren(T) e VDVR(T) dos paradigmas; medições do caso) e calor (IBUTG).
import { gerarXlsx, col } from './xlsx.js';
import { carregar, subperiodosRuido, subperiodosVibracao, usaParadigmas, dataBR, hojeLocal } from './docx/base.js';
import { tempoConducao } from './docx/penosidade.js';
import { num, minutos, fatorQ, nen as nenCalc, lavgDaDose, doseJornada, ibutg, doseJaProjetada } from './calc.js';
import { vibracaoDoParadigma } from './paradigmas.js';
import { contextoLegal, CONDICAO_CALOR } from './schema.js';
import { empresaLimpa } from './nomes.js';

const LIM = { isoAren: 0.86, isoVdv: 17, nrAren: 1.1, nrVdv: 21, vmb: 5 };
const fin = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
const arred = (x, c) => Math.round(x * 10 ** c) / 10 ** c;
// tempo de amostragem: "00:13:30" (relatório do dosímetro), "6h10", "370" (min)
export function minutosAmostra(t) {
  const s = String(t ?? '').trim();
  const hms = s.match(/^(\d+):(\d{1,2}):(\d{1,2})$/);
  if (hms) return Number(hms[1]) * 60 + Number(hms[2]) + Number(hms[3]) / 60;
  return /^\d+([.,]\d+)?$/.test(s) ? num(s) : minutos(s);
}

// monta uma aba com cabeçalho na linha `ini` e uma linha por item; colunas: [chave, título, (item, L) => célula, largura]
// L(chave) devolve a referência da coluna na mesma linha (ex.: "H7")
function aba(nome, titulo, notas, colunas, itens, extra = []) {
  const ini = 3 + notas.length; // título, notas, linha em branco, cabeçalho
  const letra = Object.fromEntries(colunas.map(([k], i) => [k, col(i)]));
  const linhas = [[{ t: titulo, e: 'tit' }], ...notas.map((n) => [{ t: n, e: 'nota' }]), [], colunas.map(([, t]) => ({ t, e: 'cab' }))];
  const ult = col(colunas.length - 1);
  const larg = colunas.reduce((s, c) => s + (c[3] || 12), 0);
  const mesclas = notas.map((_, i) => `A${i + 2}:${ult}${i + 2}`);
  const alturas = Object.fromEntries(notas.map((t, i) => [i + 2, 14 * Math.max(1, Math.ceil(t.length / (larg * 1.1)))]));
  alturas[ini] = 58;
  itens.forEach((it, j) => {
    const r = ini + 1 + j;
    const L = (k) => `${letra[k]}${r}`;
    linhas.push(colunas.map(([, , fn]) => fn(it, L)));
  });
  linhas.push([], ...extra.map((t) => [{ t }]));
  return { nome, linhas, larguras: colunas.map((c) => c[3] || 12), congelar: ini, mesclas, alturas };
}
const n = (v, e = 'n2') => (fin(v) === null ? null : { v, e });
const fx = (f, v, e = 'n2') => ({ f, v: typeof v === 'number' ? (isFinite(v) ? v : undefined) : v, e });

export async function memoriaDeCalculo(caseId) {
  const dados = await carregar(caseId);
  const c = dados.c;
  const prev = contextoLegal(c).prev;
  const nomePosto = new Map(dados.postos.map((p) => [p.id, p.data.nome || 'posto']));
  const posto = (m) => nomePosto.get(m.data.postoId) || '—';
  const quando = (m) => [m.data.dataMedicao ? dataBR(m.data.dataMedicao) : '', m.data.horaInicio && `${m.data.horaInicio}${m.data.horaFim ? `–${m.data.horaFim}` : ''}`].filter(Boolean).join(' ');
  const abas = [];

  // ---------- Ruído: medições do caso ----------
  const ruido = dados.medicoes.filter((m) => m.data.agente === 'Ruído');
  if (ruido.length) {
    const it = ruido.map((m) => {
      const d = m.data; const q = fatorQ(d);
      const T = minutosAmostra(d.tempoAmostragem), TE = minutos(d.jornada);
      return { m, q, T, TE, dose: num(d.dose), lavg: num(d.lavg), nenRel: num(d.nen), k: q === 3 ? 10 : 16.61, proj: doseJaProjetada(d.dose, d.tempoAmostragem, d.jornada, d.lavg, q) ? 1 : 0 };
    });
    const cols = [
      ['posto', 'Posto / atividade', (x) => posto(x.m), 26],
      ['quando', 'Data e horário', (x) => quando(x.m), 16],
      ['T', 'Tempo de amostragem T (min)', (x) => n(x.T, 'n1'), 12],
      ['TE', 'Jornada TE (min)', (x) => n(x.TE, 'n0'), 10],
      ['q', 'q (fator de duplicação)', (x) => ({ v: x.q, e: 'n0' }), 10],
      ['k', 'k = q / log10(2)', (x, L) => fx(`IF(${L('q')}=3,10,16.61)`, x.k), 9],
      ['dose', 'Dose do relatório D (%)', (x) => n(x.dose, 'n1'), 10],
      ['proj', 'D já projetada para a jornada pelo aparelho? (1 = sim)', (x) => ({ v: x.proj, e: 'n0' }), 11],
      ['lavg', `${'Lavg / Leq'} do relatório (dB(A))`, (x) => n(x.lavg, 'n1'), 12],
    ];
    if (prev !== false) {
      cols.push(['nenRel', 'NEN do relatório (dB(A))', (x) => n(x.nenRel, 'n1'), 11]);
      cols.push(['nenCalc', 'NEN calculado = L + k·log10(TE/480)', (x, L) => fx(`IF(OR(${L('lavg')}="",${L('TE')}=""),"",${L('lavg')}+${L('k')}*LOG10(${L('TE')}/480))`, fin(nenCalc(x.lavg, x.TE, x.q)) ?? '', 'n1'), 14]);
      cols.push(['nen', 'NEN adotado (relatório; sem ele, o calculado)', (x, L) => fx(`IF(${L('nenRel')}<>"",${L('nenRel')},${L('nenCalc')})`, fin(x.nenRel) ?? fin(nenCalc(x.lavg, x.TE, x.q)) ?? '', 'n1'), 13]);
      cols.push(['sitPrev', 'Previdenciário: NEN > 85 dB(A)? (a partir de 19/11/2003)', (x, L) => {
        const v = fin(x.nenRel) ?? fin(nenCalc(x.lavg, x.TE, x.q));
        return fx(`IF(${L('nen')}="","",IF(${L('q')}=3,"q = 3: refazer com q = 5",IF(ROUND(${L('nen')},1)>85,"Acima de 85 dB(A)","Até 85 dB(A)")))`, v === null ? '' : x.q === 3 ? 'q = 3: refazer com q = 5' : arred(v, 1) > 85 ? 'Acima de 85 dB(A)' : 'Até 85 dB(A)', 'res');
      }, 18]);
    }
    cols.push(['lavgDose', 'L pela dose = 85 + k·log10(D/(100·T/480)) (conferência)', (x, L) => fx(`IF(OR(${L('dose')}="",${L('T')}=""),"",85+${L('k')}*LOG10(${L('dose')}/(100*IF(${L('proj')}=1,${L('TE')},${L('T')})/480)))`, fin(lavgDaDose(x.dose, x.proj ? x.TE : x.T, x.q)) ?? '', 'n1'), 15]);
    if (prev !== true) {
      cols.push(['doseJ', 'Dose projetada para a jornada = D·TE/T (%)', (x, L) => fx(`IF(${L('dose')}="","",IF(OR(${L('proj')}=1,${L('T')}="",${L('TE')}=""),${L('dose')},${L('dose')}*${L('TE')}/${L('T')}))`, fin(!x.proj && isFinite(x.T) && isFinite(x.TE) ? x.dose * x.TE / x.T : x.dose) ?? '', 'n1'), 13]);
      cols.push(['sitTrab', 'Trabalhista (NR-15, Anexo 1): dose > 100%?', (x, L) => {
        const dj = !x.proj && isFinite(x.T) && isFinite(x.TE) ? x.dose * x.TE / x.T : x.dose;
        return fx(`IF(${L('doseJ')}="","",IF(${L('q')}=3,"q = 3: refazer com q = 5",IF(ROUND(${L('doseJ')},1)>100,"Acima do limite (dose > 100%)","Dentro do limite")))`, !isFinite(dj) ? '' : x.q === 3 ? 'q = 3: refazer com q = 5' : arred(dj, 1) > 100 ? 'Acima do limite (dose > 100%)' : 'Dentro do limite', 'res');
      }, 20]);
    }
    void doseJornada;
    abas.push(aba('Ruído – medições', 'Memória de cálculo – ruído (medições do caso)', [
      prev !== false ? 'NEN = Lavg + 16,61 · log10(TE / 480) (q = 5, NR-15, Anexo 1). Critério do signatário: q = 5 em todo o período; medição com q = 3 é refeita (a coluna k só mostra o fator do dosímetro).' : 'NR-15, Anexo 1: limite de 85 dB(A) para 8 h, q = 5; caracteriza com dose diária acima de 100%.',
      'Valores com uma casa decimal na comparação com o limite (arredondamento conforme a NHO-01). Altere um valor medido e o Excel recalcula a linha.',
    ], cols, it));
  }

  // ---------- Ruído e vibração dos paradigmas (vínculos avaliados por similaridade) ----------
  if (usaParadigmas(dados)) {
    const P = dados.paradigmas;
    const itR = [];
    dados.periodos.forEach((r, i) => {
      if (!r.data.paradigmaRuido) return;
      const p = P.get(r.data.paradigmaRuido);
      const T = tempoConducao(r, dados).T;
      for (const sp of subperiodosRuido([r])) itR.push({ v: `V${i + 1} – ${empresaLimpa(r.data.empresa) || ''}`, sub: `${dataBR(sp.ini)} a ${!r.data.fim && sp.fim === hojeLocal() ? 'atual' : dataBR(sp.fim)}`, p, lavg: p ? num(p.data.lavg) : NaN, T, crit: sp.janela.crit, lim: sp.janela.lim, cod: r.data.paradigmaRuido });
    }
    );
    if (itR.length) {
      abas.push(aba('Ruído – paradigmas', 'Memória de cálculo – ruído dos paradigmas (q = 5)', [
        'NEN(T) = Lavg + 16,61 · log10(T / 8), com T = tempo diário de condução do vínculo (h). Até 18/11/2003 compara-se o Lavg; a partir de 19/11/2003, o NEN.',
        'Limites: Lavg > 80 dB(A) até 05/03/1997; Lavg > 90 dB(A) de 06/03/1997 a 18/11/2003; NEN > 85 dB(A) a partir de 19/11/2003.',
      ], [
        ['v', 'Vínculo', (x) => x.v, 24],
        ['sub', 'Subperíodo', (x) => x.sub, 25],
        ['p', 'Paradigma', (x) => (x.p ? `${x.cod} – ${[x.p.data.marca, x.p.data.modelo].filter(Boolean).join(' ')}` : `${x.cod} (não encontrado)`), 24],
        ['lavg', 'Lavg do paradigma (dB(A))', (x) => n(x.lavg, 'n1'), 11],
        ['T', 'T – condução (h/dia)', (x) => n(x.T, 'n1'), 10],
        ['nen', 'NEN(T) (dB(A))', (x, L) => fx(`IF(OR(${L('lavg')}="",${L('T')}=""),"",${L('lavg')}+16.61*LOG10(${L('T')}/8))`, fin(x.lavg + 16.61 * Math.log10(x.T / 8)) ?? '', 'n1'), 11],
        ['crit', 'Critério da época', (x) => x.crit, 9],
        ['lim', 'Limite (dB(A))', (x) => ({ v: x.lim, e: 'n0' }), 9],
        ['val', 'Valor comparado', (x, L) => fx(`IF(${L('crit')}="NEN",${L('nen')},${L('lavg')})`, fin(x.crit === 'NEN' ? x.lavg + 16.61 * Math.log10(x.T / 8) : x.lavg) ?? '', 'n1'), 11],
        ['res', 'Supera o limite?', (x, L) => {
          const val = x.crit === 'NEN' ? x.lavg + 16.61 * Math.log10(x.T / 8) : x.lavg;
          return fx(`IF(${L('val')}="","",IF(ROUND(${L('val')},1)>${L('lim')},"SIM","NÃO"))`, isFinite(val) ? (arred(val, 1) > x.lim ? 'SIM' : 'NÃO') : '', 'res');
        }, 10],
      ], itR));
    }
    const itV = [];
    dados.periodos.forEach((r, i) => {
      if (!r.data.paradigmaVibracao) return;
      const p = P.get(r.data.paradigmaVibracao);
      const T = tempoConducao(r, dados).T;
      const vb = p ? vibracaoDoParadigma(p, T) : { base: NaN, temArep: true, tLaudo: 8 };
      for (const sp of subperiodosVibracao(r)) itV.push({ v: `V${i + 1} – ${empresaLimpa(r.data.empresa) || ''}`, sub: `${dataBR(sp.ini)} a ${!r.data.fim && sp.fim === hojeLocal() ? 'atual' : dataBR(sp.fim)}`, p, cod: r.data.paradigmaVibracao, T, vb, vdvL: p ? num(p.data.vdvrLaudo) : NaN, crit: sp.crit });
    });
    if (itV.length) {
      const aren = (x) => (x.vb.temArep ? x.vb.base * Math.sqrt(x.T / 8) : x.vb.base * Math.sqrt(x.T / x.vb.tLaudo));
      const vdv = (x) => x.vdvL * (x.T / x.vb.tLaudo) ** 0.25;
      const lims = (x) => (x.crit === 'iso' ? [LIM.isoAren, LIM.isoVdv] : x.crit === 'nr15' ? [LIM.nrAren, LIM.nrVdv] : [null, null]);
      abas.push(aba('Vibração – paradigmas', 'Memória de cálculo – vibração de corpo inteiro dos paradigmas', [
        'aren(T) = arep · √(T / 8); sem arep, aren(T) = aren do laudo · √(T / T laudo). VDVR(T) = VDVR do laudo · (T / T laudo)^0,25 (Manual de Aposentadoria Especial do INSS; NHO-09).',
        'Até 05/03/1997: cód. 1.1.5 do Dec. 53.831/64 (perfuratrizes e marteletes – avaliar). De 06/03/1997 a 13/08/2014: ISO 2631-1, fronteira superior da zona de cautela (aren 0,86 m/s² para 8 h – Nota Técnica ASPEJUDI nº 001/2013 – ou VDV 17). A partir de 14/08/2014: NR-15, Anexo 8 (aren 1,1 m/s² ou VDVR 21,0 m/s^1,75).',
      ], [
        ['v', 'Vínculo', (x) => x.v, 24],
        ['sub', 'Subperíodo', (x) => x.sub, 25],
        ['p', 'Paradigma', (x) => (x.p ? `${x.cod} – ${[x.p.data.marca, x.p.data.modelo].filter(Boolean).join(' ')}` : `${x.cod} (não encontrado)`), 24],
        ['tipo', 'Base', (x) => (x.vb.temArep ? 'arep' : 'aren do laudo'), 10],
        ['base', 'Aceleração de base (m/s²)', (x) => n(x.vb.base), 11],
        ['T', 'T – condução (h/dia)', (x) => n(x.T, 'n1'), 10],
        ['TL', 'T laudo (h)', (x) => n(x.vb.tLaudo, 'n1'), 9],
        ['aren', 'aren(T) (m/s²)', (x, L) => fx(`IF(OR(${L('base')}="",${L('T')}=""),"",IF(${L('tipo')}="arep",${L('base')}*SQRT(${L('T')}/8),${L('base')}*SQRT(${L('T')}/${L('TL')})))`, fin(aren(x)) ?? ''), 11],
        ['vdvL', 'VDVR do laudo (m/s^1,75)', (x) => n(x.vdvL), 11],
        ['vdv', 'VDVR(T) (m/s^1,75)', (x, L) => fx(`IF(OR(${L('vdvL')}="",${L('T')}=""),"",${L('vdvL')}*(${L('T')}/${L('TL')})^0.25)`, fin(vdv(x)) ?? ''), 11],
        ['crit', 'Critério da época', (x) => (x.crit === 'iso' ? 'ISO 2631-1' : x.crit === 'nr15' ? 'NR-15, Anexo 8' : 'Cód. 1.1.5'), 14],
        ['la', 'Limite aren', (x) => n(lims(x)[0]), 9],
        ['lv', 'Limite VDV', (x) => n(lims(x)[1], 'n1'), 9],
        ['res', 'Resultado', (x, L) => {
          const [la, lv] = lims(x); const a = aren(x), vv = vdv(x);
          const acima = (isFinite(a) && arred(a, 2) > la) || (isFinite(vv) && arred(vv, 2) > lv);
          const val = x.crit === 'cod115' ? 'avaliar: perfuratrizes e marteletes' : !isFinite(a) ? '' : acima ? (x.crit === 'iso' ? 'Acima da fronteira superior' : 'Acima do LE') : (x.crit === 'iso' ? 'Até a fronteira superior' : 'Abaixo do LE');
          return fx(`IF(${L('la')}="","avaliar: perfuratrizes e marteletes",IF(${L('aren')}="","",IF(OR(ROUND(${L('aren')},2)>${L('la')},AND(${L('vdv')}<>"",ROUND(N(${L('vdv')}),2)>${L('lv')})),"${x.crit === 'iso' ? 'Acima da fronteira superior' : 'Acima do LE'}","${x.crit === 'iso' ? 'Até a fronteira superior' : 'Abaixo do LE'}")))`, val, 'res');
        }, 22],
      ], itV));
    }
  }

  // ---------- Vibração: medições do caso ----------
  const vib = dados.medicoes.filter((m) => /Vibração/.test(m.data.agente || ''));
  if (vib.length) {
    abas.push(aba('Vibração – medições', 'Vibração – medições do caso', [
      'NR-15, Anexo 8: VCI – aren 1,1 m/s² ou VDVR 21,0 m/s^1,75 (basta um dos dois); VMB – aren 5 m/s². Valores do relatório do medidor, já normalizados para a jornada.',
    ], [
      ['posto', 'Posto / veículo', (m) => `${posto(m)}${m.data.veiculo ? ` – ${m.data.veiculo}` : m.data.ferramenta ? ` – ${m.data.ferramenta}` : ''}`, 30],
      ['quando', 'Data e horário', (m) => quando(m), 16],
      ['ag', 'Agente', (m) => (/corpo/.test(m.data.agente) ? 'VCI' : 'VMB'), 7],
      ['te', 'Tempo de exposição', (m) => m.data.tempoExposicao || '', 12],
      ['aren', 'aren (m/s²)', (m) => n(num(m.data.aren)), 10],
      ['vdv', 'VDVR (m/s^1,75)', (m) => n(num(m.data.vdv)), 10],
      ['la', 'Limite aren', (m) => ({ v: /corpo/.test(m.data.agente) ? LIM.nrAren : LIM.vmb, e: 'n2' }), 9],
      ['lv', 'Limite VDVR', (m) => (/corpo/.test(m.data.agente) ? { v: LIM.nrVdv, e: 'n1' } : null), 9],
      ['res', 'Supera o limite?', (m, L) => {
        const a = num(m.data.aren), vv = num(m.data.vdv), vci = /corpo/.test(m.data.agente);
        const acima = (isFinite(a) && arred(a, 2) > (vci ? LIM.nrAren : LIM.vmb)) || (vci && isFinite(vv) && arred(vv, 2) > LIM.nrVdv);
        return fx(`IF(AND(${L('aren')}="",${L('vdv')}=""),"",IF(OR(AND(${L('aren')}<>"",ROUND(N(${L('aren')}),2)>${L('la')}),AND(${L('lv')}<>"",${L('vdv')}<>"",ROUND(N(${L('vdv')}),2)>N(${L('lv')}))),"SIM","NÃO"))`, !isFinite(a) && !isFinite(vv) ? '' : acima ? 'SIM' : 'NÃO', 'res');
      }, 10],
    ], vib));
  }

  // ---------- Calor ----------
  const calor = dados.medicoes.filter((m) => m.data.agente === 'Calor (IBUTG)');
  if (calor.length) {
    abas.push(aba('Calor', 'Calor – IBUTG', [
      'Sem carga solar: IBUTG = 0,7 tbn + 0,3 tg. Com carga solar: IBUTG = 0,7 tbn + 0,2 tg + 0,1 tbs. O limite depende da taxa metabólica e do regime (NR-15, Anexo 3, na redação do período).',
    ], [
      ['posto', 'Posto / atividade', (m) => posto(m), 26],
      ['quando', 'Data e horário', (m) => quando(m), 16],
      ['cond', 'Com carga solar? (1 = sim)', (m) => ({ v: m.data.condicao === CONDICAO_CALOR[1] ? 1 : 0, e: 'n0' }), 10],
      ['tbn', 'tbn (°C)', (m) => n(num(m.data.tbn), 'n1'), 8],
      ['tg', 'tg (°C)', (m) => n(num(m.data.tg), 'n1'), 8],
      ['tbs', 'tbs (°C)', (m) => n(num(m.data.tbs), 'n1'), 8],
      ['ib', 'IBUTG calculado (°C)', (m, L) => fx(`IF(OR(${L('tbn')}="",${L('tg')}=""),"",IF(${L('cond')}=1,0.7*${L('tbn')}+0.2*${L('tg')}+0.1*N(${L('tbs')}),0.7*${L('tbn')}+0.3*${L('tg')}))`, fin(ibutg(m.data.tbn, m.data.tg, m.data.tbs, m.data.condicao === CONDICAO_CALOR[1])) ?? '', 'n1'), 11],
      ['lido', 'IBUTG lido no aparelho (°C)', (m) => n(num(m.data.ibutgLido), 'n1'), 11],
      ['ativ', 'Atividade / regime', (m) => [m.data.atividade, m.data.regime].filter(Boolean).join(' – '), 30],
    ], calor));
  }

  if (!abas.length) throw new Error('Este caso ainda não tem medições de ruído, vibração ou calor nem paradigmas vinculados aos vínculos.');
  const ident = [c.numero && `Processo ${c.numero}`, c.autorNome && `Segurado/trabalhador: ${c.autorNome}`].filter(Boolean).join(' – ');
  abas.unshift({ nome: 'Identificação', larguras: [110], linhas: [
    [{ t: 'Memória de cálculo', e: 'tit' }], [ident], [`Elaborada pelo app em ${new Date().toLocaleDateString('pt-BR')}. As fórmulas estão nas células: altere um valor medido e o Excel recalcula.`], [],
    ...abas.map((a) => [`• ${a.nome}`]),
  ] });
  const blob = await gerarXlsx(abas);
  const base = String(c.numero || c.autorNome || 'caso').replace(/[^\w.-]+/g, '_').slice(0, 50);
  return { blob, nome: `Memoria_de_calculo_${base}.xlsx`, abas: abas.map((a) => a.nome) };
}
