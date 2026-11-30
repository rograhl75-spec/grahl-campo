// ======================================================================
// Pendências antes de gerar o documento: o que hoje sairia em amarelo, em forma de perguntas
// respondidas na própria lista (a resposta grava no campo do caso ou do vínculo).
// 1) perguntas com campo: regra de horas fora da direção, tempo de condução, paradigmas,
//    sugestões do app (confirmar ou recusar) e conclusão da penosidade (adotar a proposta ou redigir);
// 2) o que ainda restar marcado no documento ([[...]]), agrupado, para conferir.
// ======================================================================
import { suspeitaTomCalibracao } from './medicoes.js';
import JSZip from 'jszip';
import { carregar } from './docx/base.js';
import { vinculosMotorista, tempoConducao, jornadaDia, matrizIAC } from './docx/penosidade.js';
import { sugerirParaVinculo, paradigmasPermitidos } from './paradigmas.js';
import { periodosDoPosto } from './docx/base.js';
import { contradizResultado, soSimNao } from './docx/penosidade.js';
export { contradizResultado, soSimNao };
import { fmtHoras, horasDia, horasForaTexto } from './calc.js';
import { vistoriasDoCaso, contextoLegal, ehParecerTecnico, EMITENTE_PPP, CATEGORIAS_SEGURADO, RESULTADO_AGENTE, MODALIDADE_AVALIACAO, AUTORIA_FOTOS } from './schema.js';
import { categoriaDoVinculo } from './enquadramento.js';
import { agentesDoArt68, bancoDoAgente, viasPadrao, efeitosDaFds } from './docx/agentesQuadros.js';
import { carregarCbo, sugerirCbo, codigoCbo } from './cbo.js';
import { coerenciaDoLaudo, notasNoTexto } from './coerencia.js';
import { propostasDasRegras } from './regras.js';
import { caseChildren } from './db.js';
import { efeitosDoBanco } from './docx/efeitosQuimicos.js';
import { profissaoDoCaso } from './data/profissoes.js';
import { candidatosIntegridade, INTEGRIDADE } from './integridade.js';

const br = (iso) => String(iso || '').replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3/$2/$1');
const nomeVinculo = (r, i) => `V${i + 1} – ${String(r.data.empresa || 'vínculo').split(/\s*\(|,/)[0].trim().slice(0, 45)} (${br(r.data.inicio) || '?'} a ${r.data.fim ? br(r.data.fim) : 'atual'})`;

export async function pendenciasDoCaso(caseId) {
  const dados = await carregar(caseId);
  const { c } = dados;
  // só os vínculos de motorista/operador têm condução, paradigma e penosidade
  const vincs = vinculosMotorista(dados);
  const itens = [];
  const idx = new Map(dados.periodos.map((r, i) => [r.id, i]));

  // regra do caso: horas fora da direção (carga, descarga, paradas)
  const semTdigitado = vincs.filter((r) => !isFinite(horasDia(r.data.conducaoH)));
  if (semTdigitado.length || String(c.foraDirecaoH || '').trim()) {
    itens.push({
      id: 'foraDirecaoH', grupo: 'Regra do caso', rec: caseId, campo: 'foraDirecaoH', tipo: 'numero', valor: c.foraDirecaoH || '',
      titulo: 'Horas por dia fora da direção (carga, descarga e paradas)',
      explicacao: semTdigitado.length ? `Vale para os ${semTdigitado.length} vínculo(s) sem tempo de condução digitado: condução = jornada da entrevista − estas horas. Ex.: 5.`
        : 'Todos os vínculos já têm o tempo de condução; a regra vale para os que vierem sem ele. Abaixo, a condução que vai para o documento.',
      respondido: isFinite(horasForaTexto(c.foraDirecaoH || '')),
      // o tempo que vai para o documento em cada vínculo, e de onde veio
      previa: vincs.map((r) => {
        const J = jornadaDia(r, dados);
        const tc = tempoConducao(r, dados);
        const de = !isFinite(tc.T) ? 'sem tempo de condução' : tc.regra ? `condução ${fmtHoras(tc.T)} (${isFinite(J) ? `jornada ${fmtHoras(J)} − regra` : 'condução padrão'})` : `condução ${fmtHoras(tc.T)} (digitada no vínculo)`;
        return `${nomeVinculo(r, idx.get(r.id))}: ${de}`;
      }),
    });
  }

  // condução padrão para os vínculos sem jornada na entrevista (a regra acima não alcança)
  const semJornada = vincs.filter((r) => !isFinite(tempoConducao(r, dados).T) && !isFinite(jornadaDia(r, dados)));
  if (semJornada.length) {
    itens.push({
      id: 'conducaoPadraoH', grupo: 'Regra do caso', respondido: false, rec: caseId, campo: 'conducaoPadraoH', tipo: 'numero', valor: c.conducaoPadraoH || '',
      titulo: 'Condução padrão (h/dia) para os vínculos sem jornada na entrevista',
      explicacao: `${semJornada.length} vínculo(s) sem jornada identificada: ${semJornada.map((r) => nomeVinculo(r, idx.get(r.id))).join('; ')}.`,
    });
  }

  const conclusoes = [];
  for (const r of vincs) {
    const i = idx.get(r.id);
    const grupo = nomeVinculo(r, i);
    const tc = tempoConducao(r, dados);
    if (!isFinite(tc.T) && !semJornada.includes(r)) {
      itens.push({ id: `T-${r.id}`, grupo, rec: r.id, campo: 'conducaoH', tipo: 'numero', valor: r.data.conducaoH || '',
        titulo: 'Tempo diário de condução (h)', explicacao: isFinite(tc.J) ? `Jornada identificada: ${fmtHoras(tc.J)}. Informe as horas de direção ou preencha a regra do caso acima.` : 'A jornada deste vínculo não foi identificada na entrevista: informe as horas de direção por dia.' });
    }
    const pos1995 = !r.data.fim || r.data.fim > '1995-04-28';
    // paradigma só para o agente sem medição neste processo: o posto que representa o vínculo, com a medição do agente,
    // dispensa o paradigma (vale também o trecho "só penosidade" depois da troca de veículo, que não usa medição)
    const medidoAqui = (re) => dados.postos.filter((ps) => periodosDoPosto(ps, dados).some((x) => x.id === r.id)).some((ps) => dados.medicoes.some((m) => m.data.postoId === ps.id && re.test(m.data.agente || '')));
    const falta = { paradigmaRuido: !r.data.paradigmaRuido && !medidoAqui(/^Ru[íi]do/i), paradigmaVibracao: !r.data.paradigmaVibracao && String(r.data.semVibracao || '') !== 'Sim' && !medidoAqui(/corpo inteiro|VCI/i) };
    if (pos1995 && paradigmasPermitidos(c) && (falta.paradigmaRuido || falta.paradigmaVibracao)) {
      let s = null;
      try { s = await sugerirParaVinculo(r); } catch { s = null; }
      for (const [campo, rot, cand] of [['paradigmaRuido', 'ruído', s?.ruido], ['paradigmaVibracao', 'vibração', s?.vibracao]]) {
        if (!falta[campo]) continue;
        const opcoes = (s?.ranking?.[campo === 'paradigmaRuido' ? 'ruido' : 'vibracao'] || []).slice(0, 3)
          .map((x) => ({ valor: x.p.data.codigo, rotulo: `${x.p.data.codigo} – ${x.p.data.marca || ''} ${x.p.data.modelo || ''} ${x.p.data.ano || ''} (${x.pontos} pts: ${x.motivos.slice(0, 3).join(', ')})`.replace(/\s+/g, ' ') }));
        itens.push({ id: `${campo}-${r.id}`, grupo, rec: r.id, campo, tipo: 'escolha', valor: '', opcoes,
          titulo: `Paradigma de ${rot}`, explicacao: cand ? `Sugestão do banco: ${cand.p.data.codigo}.` : 'O banco não tem paradigma parecido: pesquise nos seus laudos (ficha de pesquisa no vínculo) ou deixe para depois.' });
      }
    }
    const m = matrizIAC(r, dados);
    if (m.pressaoSug) {
      itens.push({ id: `pressao-${r.id}`, grupo, rec: r.id, campo: 'pressao', tipo: 'confirmar', sugestao: m.pressaoSugTexto, recusa: { campo: 'sugPressao', valor: 'recusada' },
        titulo: 'Prazos e metas de entrega (sugestão do app pela jornada)', explicacao: 'Confirme se a entrevista sustenta o fator; se não, recuse e ele sai do parecer.' });
    }
    if (m.pausasSug) {
      itens.push({ id: `pausas-${r.id}`, grupo, rec: r.id, campo: 'pausas', tipo: 'confirmar', sugestao: m.pausasSugTexto, recusa: { campo: 'sugPausas', valor: 'recusada' },
        titulo: 'Direção contínua e pausas (sugestão do app pela jornada)', explicacao: 'Confirme ou recuse.' });
    }
    // conclusão: escolha Sim / Não (texto padrão igual em todos os vínculos); também quando o texto gravado é
    // uma proposta antiga do app adotada como estava
    const propostaAntiga = /^(Pela convergência cumulativa dos fatores de desgaste apurados \(|Os fatores apurados \()/.test(String(r.data.penosidadeConclusao || ''));
    const contradiz = contradizResultado(r.data.penosidadeResultado, r.data.penosidadeConclusao) || soSimNao(r.data.penosidadeConclusao);
    if (contradiz) {
      itens.push({ id: `conc-${r.id}`, grupo, rec: r.id, campo: 'penosidadeResultado', tipo: 'simnao', limpar: 'penosidadeConclusao',
        titulo: soSimNao(r.data.penosidadeConclusao) ? `Conclusão da penosidade: o texto próprio é só "${String(r.data.penosidadeConclusao).trim()}"` : 'Conclusão da penosidade: o texto próprio contradiz o resultado escolhido',
        explicacao: soSimNao(r.data.penosidadeConclusao) ? 'O campo de texto próprio serve para uma conclusão redigida. Escolha Sim ou Não aqui: o campo é apagado e vale o texto padrão.' : `O resultado é "${r.data.penosidadeResultado || '(não escolhido)'}", mas o texto próprio da conclusão diz o contrário ("${String(r.data.penosidadeConclusao).replace(/\s+/g, ' ').slice(0, 140)}…"). Escolha Sim ou Não aqui: o texto próprio é apagado e vale o texto padrão.` });
    } else if (!String(r.data.penosidadeResultado || '').trim() && (m.sugerida || propostaAntiga)) {
      conclusoes.push(r);
      itens.push({ id: `conc-${r.id}`, grupo, rec: r.id, campo: 'penosidadeResultado', tipo: 'simnao', limpar: 'penosidadeConclusao',
        titulo: 'Conclusão da penosidade',
        explicacao: `A contagem de fatores indica ${m.indicacao ? 'SIM' : 'NÃO'} (${m.nAdv} de 4 critérios com fatores de desgaste: veículo, trajetos, cargas, jornadas). Escolha o texto padrão; para um texto próprio, use o campo do vínculo.` });
    }
  }
  // diligência: dados que saem no registro e no laudo
  const perito = /Perito do Juízo/i.test(c.papel || '');
  if (perito && c.vistoriaData && !String(c.vistoriaIntimacao || '').trim()) {
    itens.push({ id: 'intimacao', grupo: 'Diligência', rec: caseId, campo: 'vistoriaIntimacao', tipo: 'texto', valor: '',
      titulo: 'Comunicação da data às partes e aos assistentes (art. 474 do CPC)', explicacao: 'Ex.: intimação do evento 52, de 10/10/2026.' });
  }
  if (c.vistoriaData && !String(c.vistoriaPresentes || '').trim()) {
    itens.push({ id: 'presentes', grupo: 'Diligência', rec: caseId, campo: 'vistoriaPresentes', tipo: 'texto', valor: '',
      titulo: 'Pessoas presentes na vistoria', explicacao: 'Uma por linha: nome – função – quem representa.' });
  }
  // ART escolhida (Configurações → ARTs) e outro arquivo "ART…" nos anexos do caso: sai duas vezes
  if (c.artId) {
    const outrasArt = (await (await import('./db.js')).db.records.where('[caseId+kind]').equals([caseId, 'anexo']).toArray())
      .filter((r) => !r.deleted && r.data.descricao === 'anexoDoc' && /^\s*ART\b/i.test(r.data.titulo || r.data.nome || ''));
    for (const r of outrasArt) {
      itens.push({ id: `art-dup-${r.id}`, grupo: 'Documento', tipo: 'aviso', rec: r.id, respondido: false, excluir: 'Excluir este anexo',
        titulo: `ART escolhida no caso e outro anexo "${r.data.titulo || r.data.nome}"`,
        explicacao: 'A ART escolhida em "ART deste documento" já sai como anexo. Se este arquivo for a mesma ART (ou não for deste trabalho), exclua-o para não sair duas vezes.' });
    }
  }
  // relatórios dos medidores anexados (apêndices) e nenhuma medição cadastrada: o laudo sai sem os valores
  const { db: dbAp } = await import('./db.js');
  const apendices = (await dbAp.records.where('[caseId+kind]').equals([caseId, 'anexo']).toArray()).filter((r) => !r.deleted && r.data.descricao === 'apendice');
  if (apendices.length && !dados.medicoes.length) {
    itens.push({ id: 'relatorios-sem-medicao', grupo: 'Diligência', tipo: 'aviso',
      titulo: `${apendices.length} relatório(s) de medição anexado(s), mas nenhuma medição cadastrada`,
      explicacao: 'Os relatórios só entram no fim do laudo como apêndices; os valores de ruído e vibração vêm das medições dos postos. No passo "Relatórios dos medidores", acima, toque em "Ler as medições destes relatórios com o Claude".' });
  }
  // veículo avaliado identificado só pela placa: consulta pública (Sinesp Cidadão) para marca, modelo e ano
  for (const ps of dados.postos) {
    const placa = String(ps.data.placa || '').trim();
    if (!placa || String(ps.data.veiculoAvaliado || '').trim()) continue;
    itens.push({ id: `placa-${ps.id}`, grupo: 'Diligência', rec: ps.id, campo: 'veiculoAvaliado', tipo: 'texto', valor: '',
      titulo: `Veículo avaliado (placa ${placa}): marca, modelo, ano e fonte`,
      explicacao: `Sem o CRLV, consulte a placa ${placa} no aplicativo Sinesp Cidadão (Consulta de veículos) e escreva aqui, com a data. Ex.: "Scania R 124 GA 4x2 NZ 360, 2008 – consulta da placa no Sinesp Cidadão em 25/11/2026". Os sites de consulta de placa bloqueiam a busca automática.` });
  }
  // medição × vistoria: data fora das vistorias e jornada do relatório diferente do tempo de condução dos vínculos
  const datasVist = new Set(vistoriasDoCaso(c).map((x) => x.data).filter(Boolean));
  for (const m of dados.medicoes) {
    const x = m.data;
    const rot = `${x.agente || 'Medição'}${x.horaInicio ? ` das ${String(x.horaInicio).slice(0, 5)}` : ''}`;
    if (x.dataMedicao && datasVist.size && !datasVist.has(x.dataMedicao)) {
      itens.push({ id: `med-data-${m.id}`, grupo: 'Diligência', tipo: 'aviso', titulo: `${rot}: data ${x.dataMedicao.split('-').reverse().join('/')} fora das datas da vistoria`,
        explicacao: 'Confira o relógio do aparelho e o relatório; corrija a data da medição em 2. Campo → posto → medição.' });
    }
    // ruído com Lmax igual ao nível do calibrador: o tom da aferição pode ter ficado dentro da medição
    if (suspeitaTomCalibracao(x)) {
      itens.push({ id: `med-calib-${m.id}`, grupo: 'Diligência', tipo: 'aviso', titulo: `${rot}: Lmax ${String(x.lmax).replace('.', ',')} dB igual ao nível do calibrador`,
        explicacao: 'O tom da aferição de campo pode ter ficado gravado no 1º ou no último intervalo e elevar o Lavg e o NEN. Leia de novo o relatório do dosímetro em 3. Laudo → Relatórios dos medidores: o app identifica o intervalo pela tabela do relatório e o tira do cálculo. Se o tom não entrou, ignore.' });
    }
    // vibração: vale o "Tempo de exposição diária" (o campo da tela); ruído: a "Jornada" do dosímetro
    const jRel = horasDia(/Vibra/i.test(x.agente || '') ? (x.tempoExposicao || x.jornada) : (x.jornada || x.tempoExposicao));
    const ps = dados.postos.find((p) => p.id === x.postoId);
    if (!isFinite(jRel) || !ps) continue;
    const Ts = [...new Set(dados.periodos.filter((r) => (ps.data.vinculos || []).includes(r.id)).map((r) => tempoConducao(r, dados).T).filter((T) => isFinite(T)))];
    if (Ts.length && Ts.every((T) => Math.abs(T - jRel) > 0.25) && (isFinite(Number(String(x.nen || '').replace(',', '.'))) || String(x.aren || x.vdv || '').trim())) {
      itens.push({ id: `med-jornada-${m.id}`, grupo: 'Diligência', tipo: 'aviso', titulo: `${rot}: relatório normalizado para ${fmtHoras(jRel)}, mas o tempo de condução dos vínculos é ${Ts.map(fmtHoras).join(' / ')}`,
        explicacao: 'O NEN, o AREN e o VDVR do relatório valem para a jornada configurada no aparelho: refaça o relatório com o tempo correto e leia de novo (passo "Relatórios dos medidores").' });
    }
  }
  // LTCAT + PPP: quem emite, categoria do segurado por vínculo e resultado dos agentes avaliados
  const ltcat = c.tipoAtuacao === 'Extrajudicial' && contextoLegal(c).prev && !ehParecerTecnico(c);
  if (ltcat && dados.periodos.length) {
    const g = 'LTCAT + PPP';
    if (!String(c.pppEmitente || '').trim()) {
      itens.push({ id: 'pppEmitente', grupo: g, rec: caseId, campo: 'pppEmitente', tipo: 'escolha', valor: '', opcoes: EMITENTE_PPP.map((x) => ({ valor: x, rotulo: x })),
        titulo: 'Quem emite o PPP', explicacao: 'Cooperativa: o PPP sai só com os vínculos de cooperado. Próprio segurado: contribuinte individual sem empresa.' });
    }
    const txt = (id, rec, campo, titulo, explicacao) => itens.push({ id, grupo: g, rec, campo, tipo: 'texto', valor: '', titulo, explicacao });
    // vínculo contido em outro (ex.: vínculos sequenciais já unidos num só pela importação): sai duplicado no laudo
    dados.periodos.forEach((r, i) => {
      const dentro = dados.periodos.findIndex((o, j) => j !== i && o.data.inicio && r.data.inicio && o.data.inicio <= r.data.inicio
        && (!o.data.fim || (r.data.fim && r.data.fim <= o.data.fim)) && !(o.data.inicio === r.data.inicio && o.data.fim === r.data.fim && j > i));
      if (dentro < 0) return;
      itens.push({ id: `sobrepoe-${r.id}`, grupo: g, tipo: 'aviso', rec: r.id, respondido: false, excluir: `Excluir ${nomeVinculo(r, i).split(' (')[0]}`,
        titulo: `${nomeVinculo(r, i)} está dentro do período de ${nomeVinculo(dados.periodos[dentro], dentro)}`,
        explicacao: 'Se for o mesmo trabalho (vínculos sequenciais unidos num só), exclua este vínculo; senão, ele sai duplicado no laudo e no PPP.' });
    });
    if (!String(c.art || '').trim() && !c.artId) txt('art', caseId, 'art', 'Nº da ART', 'Sai na capa, no item 1.4 e na assinatura do LTCAT. Ou escolha uma ART cadastrada em Configurações → ARTs (Laudo → Redigir e gerar).');
    if (!String(c.pppNit || '').trim()) txt('pppNit', caseId, 'pppNit', 'NIT do segurado', 'Campo 6 do PPP.');
    if (!String(c.pppSexo || '').trim()) {
      itens.push({ id: 'pppSexo', grupo: g, rec: caseId, campo: 'pppSexo', tipo: 'escolha', valor: '', opcoes: [{ valor: 'Masculino', rotulo: 'Masculino' }, { valor: 'Feminino', rotulo: 'Feminino' }],
        titulo: 'Sexo do segurado', explicacao: 'Campo 8 do PPP.' });
    }
    // CBO: sugestões da tabela CBO 2002 pelo cargo, função, setor e atividades; o signatário escolhe ou digita
    const tabCbo = dados.periodos.some((r) => !codigoCbo(r.data.cbo)) ? await carregarCbo() : null;
    dados.periodos.forEach((r, i) => {
      if (codigoCbo(r.data.cbo)) return;
      const sug = sugerirCbo(r, tabCbo || []);
      itens.push({ id: `cbo-${r.id}`, grupo: g, rec: r.id, campo: 'cbo', tipo: 'escolha', livre: true, valor: '', rotuloLivre: 'Outro código (9999-99)',
        opcoes: sug.map((x) => ({ valor: `${x.codigo} – ${x.titulo}`, rotulo: `${x.codigo} – ${x.titulo}` })),
        titulo: `CBO – ${nomeVinculo(r, i)}`,
        explicacao: sug.length ? 'Campo 13 do PPP. Sugestões da CBO 2002 pelo cargo, função, setor e atividades do vínculo: escolha a que descreve o que o segurado faz de fato (o título do cargo nem sempre corresponde à atividade).' : 'Campo 13 do PPP: digite o código da CBO 2002 (ex.: 2232-08).' });
    });
    if (!String(c.modalidade || '').trim()) {
      itens.push({ id: 'modalidade', grupo: g, rec: caseId, campo: 'modalidade', tipo: 'escolha', valor: '', opcoes: MODALIDADE_AVALIACAO.map((x) => ({ valor: x, rotulo: x })),
        titulo: 'Modalidade da avaliação', explicacao: 'Ajusta os itens 2.1 (natureza), 2.2 (diligência) e 4 do LTCAT: sem vistoria no local, o laudo não fala em "condições observadas na vistoria".' });
    }
    const fotos = dados.fotos.filter((f) => !f.deleted);
    if (fotos.length && !String(c.fotosAutoria || '').trim() && fotos.some((f) => f.data.tiradaEmFonte !== 'foto' || f.data.nomeArquivo)) {
      itens.push({ id: 'fotosAutoria', grupo: g, rec: caseId, campo: 'fotosAutoria', tipo: 'escolha', valor: '', opcoes: AUTORIA_FOTOS.map((x) => ({ valor: x, rotulo: x })),
        titulo: 'Autoria das fotos', explicacao: 'Vai na fonte das figuras ("Fonte: fotos fornecidas pelo segurado"). Fotos importadas de arquivo não saem com a data e o GPS da importação.' });
    }
    // eSocial SST: o PPP em papel do empregado ou do cooperado vai só até a véspera da entrada do emitente no eSocial
    const comS2240 = dados.periodos.some((r) => /Empregado|Avulso|cooperad/i.test(categoriaDoVinculo(r)) && (!r.data.fim || r.data.fim > '2021-10-13'));
    if (comS2240 && !String(c.esocialSst || '').trim() && !/Pr[oó]prio/.test(c.pppEmitente || '')) {
      itens.push({ id: 'esocialSst', grupo: g, rec: caseId, campo: 'esocialSst', tipo: 'texto', valor: '',
        titulo: 'Início do eSocial SST do emitente (dd/mm/aaaa)', explicacao: 'O PPP em papel vai até a véspera; depois, o PPP é o eletrônico (evento S-2240), de responsabilidade do emitente. Grupo 1: 13/10/2021; grupos 2 e 3: 10/01/2022; grupo 4: 11/01/2023. Contribuinte individual não tem S-2240.' });
    }
    dados.periodos.forEach((r, i) => {
      if (String(r.data.categoriaSegurado || '').trim()) return;
      itens.push({ id: `cat-${r.id}`, grupo: g, rec: r.id, campo: 'categoriaSegurado', tipo: 'escolha', valor: '', opcoes: CATEGORIAS_SEGURADO.map((x) => ({ valor: x, rotulo: x })),
        titulo: `Categoria do segurado – ${nomeVinculo(r, i)}`, explicacao: categoriaDoVinculo(r) ? `Pelo texto do vínculo, o app adota "${categoriaDoVinculo(r)}".` : 'Sem a categoria, o item 3.2 do LTCAT fica para completar.' });
    });
    // elementos da avaliação qualitativa (art. 68, § 2º, do Decreto 3.048/1999): só dos agentes do quadro (os que
    // caracterizam ou estão a confirmar); a explicação diz o que escrever, com um exemplo
    const EXPL = {
      circunstancias: 'Em que atividade e situação o segurado fica exposto ao agente durante a jornada. Ex.: "Atendimento clínico de todos os pacientes, com procedimentos invasivos e alta rotação."',
      fonte: 'De onde o agente vem e como se libera no ambiente. Ex.: "Sangue, saliva e aerossóis da alta rotação; instrumental perfurocortante contaminado."',
      vias: 'Como o agente chega ao trabalhador (pele, mucosas, inalação, via percutânea). Ex.: "Contato com a pele e as mucosas; inalação de aerossóis."',
      frequencia: 'Quantas vezes e por quanto tempo, e se é habitual e permanente. Ex.: "Habitual e permanente, em todos os atendimentos da jornada."',
    };
    // agente repetido (o mesmo agente com outro detalhe no nome): sai duas vezes no laudo e no PPP
    // nome principal: antes do parêntese ou do travessão ("MDI" × "MDI – diisocianato de difenilmetano")
    const principal = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+[(–-].*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const chaveAg = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s*\(.*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
    dados.agentes.forEach((a, i) => {
      const k = chaveAg(a.data.nome);
      const outro = dados.agentes.find((b, j) => j !== i && (() => { const kb = chaveAg(b.data.nome); return kb === k ? j < i : (k.length >= 6 && kb.startsWith(k) && kb !== k) || (k.length >= 3 && principal(a.data.nome) === principal(b.data.nome) && k.length < kb.length); })());
      if (!outro) return;
      itens.push({ id: `agdup-${a.id}`, grupo: g, tipo: 'aviso', rec: a.id, respondido: false, excluir: `Excluir "${a.data.nome}"`,
        titulo: `Agente repetido: "${a.data.nome}" e "${outro.data.nome}"`,
        explicacao: 'O mesmo agente cadastrado duas vezes sai duas vezes no laudo e no PPP. Abra os dois na etapa 1. Autos e exclua o que tem menos informação (o de nome curto costuma ter vindo de uma importação).' });
    });
    // descrição do art. 68 só para o agente que caracteriza: sem resultado, a pendência é o resultado (abaixo);
    // não enquadrável, não avaliado ou não se aplica não vão ao quadro do art. 68
    // época sem vínculo no caso (ex.: "até 1997" num período que começa em 2004) não conta
    const temAte97Desc = dados.periodos.some((r) => (r.data.inicio || '9999') <= '1997-03-05');
    const caracteriza = (a) => (temAte97Desc && a.data.resAte97 === 'Caracteriza') || a.data.resDesde97 === 'Caracteriza' || a.data.resDesde2014 === 'Caracteriza';
    const semDescricao = agentesDoArt68(dados.agentes).filter(caracteriza).filter((a) => ['circunstancias', 'fonte', 'vias', 'frequencia'].some((k) => !String(a.data[k] || '').trim() && !(k === 'vias' && viasPadrao(a))));
    if (semDescricao.length && profissaoDoCaso(c, dados.periodos)) {
      itens.push({ id: 'art68-banco', grupo: g, tipo: 'aviso', rec: caseId, respondido: false, link: `#/caso/${encodeURIComponent(caseId)}/preparacao`, rotuloLink: 'Ir para o banco de profissões',
        titulo: `${semDescricao.length} agente(s) sem a descrição do art. 68 – o banco de profissões completa`,
        explicacao: 'Na etapa 1. Autos, toque em "Carregar agentes e profissiografia": ele completa os campos vazios dos agentes que já estão no caso (circunstâncias, fontes, vias, frequência, efeitos, CAS e códigos), sem mudar o que você já escreveu. O que sobrar aparece aqui.' });
    } else {
      for (const a of semDescricao) {
        for (const [campo, rot] of [['circunstancias', 'circunstâncias da exposição'], ['fonte', 'fontes e possibilidades de liberação'], ['vias', 'meios de contato e vias de absorção'], ['frequencia', 'intensidade, frequência e duração']]) {
          if (String(a.data[campo] || '').trim()) continue;
          // agente físico: o app escreve o meio de exposição (não há via de absorção)
          if (campo === 'vias' && viasPadrao(a)) continue;
          txt(`${campo}-${a.id}`, a.id, campo, `${a.data.nome} – ${rot}`, EXPL[campo]);
        }
      }
    }
    for (const a of dados.agentes) {
      // EPC e EPI eficazes: só com fichas de EPI no caso (sem elas, o PPP sai com "Não" – art. 291 da IN 128/2022)
      if (dados.epis.length && [a.data.resAte97, a.data.resDesde97].some((x) => x === 'Caracteriza' || x === 'Não caracteriza')) {
        for (const [campo, rot] of [['epcEficaz', 'EPC eficaz'], ['epiEficaz', 'EPI eficaz']]) {
          if (String(a.data[campo] || '').trim()) continue;
          itens.push({ id: `${campo}-${a.id}`, grupo: g, rec: a.id, campo, tipo: 'escolha', valor: '', opcoes: ['Sim', 'Não', 'Não se aplica'].map((x) => ({ valor: x, rotulo: x })),
            titulo: `${a.data.nome} – ${rot}`, explicacao: 'Campo 15 do PPP: "Sim" só se as fichas comprovarem CA, troca, treinamento e higienização (art. 291 da IN 128/2022).' });
        }
      }
      if (a.data.tipo === 'Químico' && !String(a.data.efeitos || '').trim() && !efeitosDoBanco(bancoDoAgente(a, dados.quimicos)) && !efeitosDaFds(a, dados) && !profissaoDoCaso(c, dados.periodos)) {
        txt(`efeitos-${a.id}`, a.id, 'efeitos', `${a.data.nome} – efeitos à saúde`, 'Vai para o quadro de características dos químicos. Ex.: "Corrosivo: queimaduras de pele, olhos e mucosas; irritação das vias respiratórias."');
      }
    }
    // FDS incompleta: sem as seções 2 (perigos), 3 (composição) ou 8 (controle e EPI), a ficha do produto e o quadro de
    // características ficam sem base; avisa até que as seções sejam preenchidas ou o signatário confirme que segue assim
    for (const pr of dados.produtos || []) {
      const x = pr.data;
      if (x.fdsIncompletaCiente === 'Sim') continue;
      const falta = [[2, x.s2Classificacao || x.s2FrasesH || x.s2Advertencia], [3, x.s3Componentes], [8, x.s8Limites || x.s8Epi || x.s8Engenharia]].filter(([, val]) => !String(val || '').trim()).map(([n]) => n);
      if (!falta.length) continue;
      itens.push({ id: `fds-incompleta-${pr.id}`, grupo: g, tipo: 'aviso', rec: pr.id, respondido: false,
        acoes: [{ rotulo: 'Ciente – segue assim, com observação na ficha', campo: 'fdsIncompletaCiente', valor: 'Sim' }],
        titulo: `FDS de ${x.nome} sem ${falta.length > 1 ? 'as seções' : 'a seção'} ${falta.join(', ').replace(/, (\d)$/, ' e $1')}`,
        explicacao: `Seção 2: perigos e frases H; 3: composição com CAS; 8: limites, controles e EPI. Peça a FDS completa ao fornecedor (ABNT NBR 14725) ou pesquise a do fabricante e importe pela etapa 2. Campo. Sem ela, o quadro de características e as recomendações usam só o banco de químicos.` });
    }
    // risco à integridade física fora do Anexo IV: eletricidade, inflamáveis e explosivos depois de 05/03/1997 (sugestão automática)
    const EXPL_INT = { eletricidade: 'Eletricidade acima de 250 V não consta do Anexo IV a partir de 06/03/1997 (NR-16, Anexo 4, e NR-10).', inflamáveis: 'Inflamável (pelo nome, pelo ponto de fulgor do banco ou pela FDS): NR-16, Anexo 2 – operação ou permanência em área de risco.', explosivos: 'NR-16, Anexo 1 – área de risco de explosivos.' };
    for (const { a, risco } of candidatosIntegridade(dados)) {
      itens.push({ id: `integridade-${a.id}`, grupo: g, rec: a.id, campo: 'integridadeFisica', tipo: 'escolha', valor: '',
        opcoes: [{ valor: INTEGRIDADE[0], rotulo: 'Sim – habitual e permanente (registrar no LTCAT)' }, { valor: INTEGRIDADE[1], rotulo: 'Não – eventual ou sem área de risco' }, { valor: INTEGRIDADE[2], rotulo: 'Não se aplica' }],
        titulo: `${a.data.nome} – risco à integridade física a partir de 06/03/1997?`,
        explicacao: `${EXPL_INT[risco]} Se "Sim", o LTCAT registra a condição em item próprio (fato técnico, sem alterar o enquadramento) e o PPP remete ao LTCAT nas observações.` });
    }
    // risco à integridade física registrado: precisa das circunstâncias e da frequência (vão ao quadro do item 5)
    for (const a of dados.agentes) {
      if (a.data.integridadeFisica !== 'Caracterizada tecnicamente') continue;
      for (const [campo, rot] of [['circunstancias', 'circunstâncias da exposição (risco à integridade física)'], ['frequencia', 'frequência e duração (risco à integridade física)']]) {
        if (!String(a.data[campo] || '').trim()) txt(`int-${campo}-${a.id}`, a.id, campo, `${a.data.nome} – ${rot}`, 'Ex.: "Acesso às cabines primárias energizadas (13,8 kV) para leitura e conferência, várias vezes por semana, indissociável da instalação dos controladores."');
      }
    }
    const temAte97 = dados.periodos.some((r) => (r.data.inicio || '9999') <= '1997-03-05');
    // os agentes que as regras de cada período resolvem ficam no item único "Enquadramento pelas regras"
    const pelasRegras = new Set(propostasDasRegras(dados).map(({ a }) => a.id));
    for (const a of dados.agentes) {
      if (pelasRegras.has(a.id)) continue;
      for (const [campo, rot, vale] of [['resAte97', 'até 05/03/1997', temAte97], ['resDesde97', 'a partir de 06/03/1997', true]]) {
        const val = String(a.data[campo] || '').trim();
        if (!vale || (val && val !== 'A confirmar')) continue;
        itens.push({ id: `${campo}-${a.id}`, grupo: g, rec: a.id, campo, tipo: 'escolha', valor: '', opcoes: RESULTADO_AGENTE.filter((x) => x !== 'A confirmar').map((x) => ({ valor: x, rotulo: x })),
          titulo: `${a.data.nome} – resultado ${rot}`, explicacao: val ? 'Marcado "a confirmar": confirme com o segurado e escolha o resultado.' : 'Sem o resultado, o agente fica pendente na síntese e fora do PPP.' });
      }
    }
  }
  // conferência de coerência do laudo (resultado × fundamentação, frequência, fases da atividade, citações)
  if (ltcat || contextoLegal(c).prev) {
    itens.push(...coerenciaDoLaudo(dados));
    // notas de trabalho entre colchetes no texto dos vínculos e dos agentes (no registro original, antes da limpeza)
    const [pers, ags] = await Promise.all([caseChildren(caseId, 'periodo'), caseChildren(caseId, 'agenteAvaliado')]);
    const idxP = new Map(dados.periodos.map((r, i) => [r.id, i]));
    itens.push(...notasNoTexto(pers.filter((r) => !r.deleted && idxP.has(r.id)), 'Notas no texto', (r) => `V${idxP.get(r.id) + 1}`),
      ...notasNoTexto(ags.filter((a) => !a.deleted), 'Notas no texto', (a) => String(a.data.nome || 'Agente').replace(/\s+\(.*$/, '')));
  }
  // quesitos sem resposta: responder aqui mesmo (o texto do quesito aparece acima do campo)
  const ordemOrigem = (o) => ['Juízo', 'Autor / Reclamante', 'Réu / Reclamada', 'INSS', 'Complementares'].indexOf(o);
  for (const q of [...dados.quesitos].sort((a, b) => ordemOrigem(a.data.origem) - ordemOrigem(b.data.origem) || (Number(a.data.numero) || 0) - (Number(b.data.numero) || 0))) {
    if (String(q.data.resposta || '').trim()) continue;
    itens.push({ id: `q-${q.id}`, grupo: 'Quesitos sem resposta', rec: q.id, campo: 'resposta', tipo: 'texto', valor: '',
      titulo: `${q.data.origem || 'Quesito'}${q.data.numero ? ` – ${q.data.numero}` : ''}`, explicacao: String(q.data.texto || '').slice(0, 600) });
  }

  // a mesma conclusão para todos os vínculos de uma vez
  if (conclusoes.length > 1) {
    itens.splice(itens.findIndex((it) => it.grupo !== 'Regra do caso') === -1 ? itens.length : itens.findIndex((it) => it.grupo !== 'Regra do caso'), 0, {
      id: 'conc-todos', grupo: 'Regra do caso', tipo: 'simnao', campo: 'penosidadeResultado', limpar: 'penosidadeConclusao', alvos: conclusoes.map((r) => r.id),
      titulo: `Conclusão da penosidade – aplicar a todos os ${conclusoes.length} vínculos`, explicacao: 'Usa o mesmo texto padrão em todos; depois, se algum vínculo for diferente, mude só ele.',
    });
  }
  // relatórios de medição dos paradigmas usados: sem arquivo ligado, o apêndice do paradigma não sai
  const { paradigmasUsados } = await import('./docx/base.js');
  const { db } = await import('./db.js');
  const { rotuloParadigma } = await import('./paradigmas.js');
  for (const p of paradigmasUsados(dados)) {
    const id = p.data.relatoriosAnexoId || p.data.anexoId;
    const reg = id ? await db.records.get(id) : null;
    const base = { id: `rel-${p.id}`, grupo: 'Relatórios de medição dos paradigmas', tipo: 'aviso', rec: p.id };
    if (!id || !reg || reg.deleted) {
      itens.push({ ...base, respondido: false, link: '#/paradigmas/importar',
        titulo: `${rotuloParadigma(p)}: sem laudo de origem nem relatórios ligados`,
        explicacao: 'O apêndice com os relatórios deste paradigma não vai sair. Ligue o arquivo em Paradigmas → Importar / exportar → Anexar laudos de origem em lote (nome com o código, ex.: "M28 - …pdf") ou dentro do próprio paradigma.' });
    } else if (!(await db.blobs.get(id))) {
      itens.push({ ...base, respondido: false, link: '#/paradigmas/veiculos',
        titulo: `${rotuloParadigma(p)}: arquivo dos relatórios ainda não está neste aparelho`,
        explicacao: `O arquivo "${reg.data.nome || 'laudo'}" foi ligado em outro aparelho. Com a nuvem conectada, o app o baixa ao gerar; se o outro aparelho ainda não terminou de enviar, o apêndice não sai. Abra o paradigma e toque em "Abrir" para conferir.` });
    }
  }
  return itens;
}

// Marcações que ainda sairiam no documento ([[...]]), agrupadas pelo texto, com quantas vezes aparecem
export async function marcacoesNoDocumento(gerar) {
  const r = await gerar();
  const zip = await JSZip.loadAsync(await r.blob.arrayBuffer());
  const xml = await zip.file('word/document.xml').async('string');
  const des = (t) => t.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const textoDe = (frag) => des([...frag.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((t) => t[1]).join(''));
  const cont = new Map();
  let onde = ''; let quesito = '';
  // percorre os parágrafos: título (estilo Título) ou legenda "Quadro N – …" / "Figura N – …" marca o lugar
  for (const m of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
    const p = m[0];
    const t = textoDe(p).trim();
    if (/w:pStyle w:val="Ttulo[123]"/.test(p) || /^(Quadro|Figura)\s*(SEQ[^–]*)?\d*\s*–/.test(t.replace(/SEQ \w+ \\\* ARABIC /, ''))) { onde = t.replace(/SEQ \w+ \\\* ARABIC /, '').slice(0, 90); quesito = ''; }
    // quesito em que está a marca (nas seções de quesitos): "Quesito 4.1", "a)", "1."
    const titulo = /w:pStyle w:val="Ttulo[123]"/.test(p);
    if (/QUESITO/i.test(onde) && !titulo) { const mq = t.match(/^(Quesito\s*[\w.]+|[a-z]\)|\d+(\.\d+)*[.)])/i); if (mq) quesito = mq[1].replace(/[.:]$/, ''); }
    // trechos em amarelo vizinhos (vários runs com formatação diferente) formam uma marca só
    let atual = '';
    const solta = () => {
      const texto = atual.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim(); atual = '';
      if (!texto || /^[\s/–-]*$/.test(texto)) return;
      const k = `${onde}|${texto}`;
      const e = cont.get(k) || { texto, n: 0, secao: onde, quesitos: new Set() };
      e.n += 1; if (/QUESITO/i.test(onde) && quesito) e.quesitos.add(quesito);
      cont.set(k, e);
    };
    for (const run of p.matchAll(/<w:r[ >][\s\S]*?<\/w:r>/g)) {
      const texto = textoDe(run[0]);
      if (/<w:highlight /.test(run[0])) atual += texto;
      else if (texto.trim()) solta();
    }
    solta();
  }
  return [...cont.values()].map((e) => ({ texto: e.texto, n: e.n, secao: e.secao, onde: e.secao, quesitos: [...e.quesitos] })).sort((a, b) => b.n - a.n);
}

// trechos [[...]] de uma resposta (o que ainda falta), um por item
export const trechosPendentes = (txt) => [...String(txt || '').matchAll(/\[\[([\s\S]*?)\]\]/g)].map((m) => m[1].replace(/\s+/g, ' ').trim()).filter(Boolean);
