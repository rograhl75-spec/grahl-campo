// ======================================================================
// Roteiro de campo: o que coletar na diligência, montado pelo tipo do caso (perícia judicial, assistente
// técnico, LTCAT extrajudicial, parecer por entrevista) e pela profissão dos vínculos (banco de profissões,
// motorista / operador, indústria com medições, periculosidade).
// Cada item é conferido sozinho pelo que já está registrado (campos, fotos, medições) quando dá; os demais
// são marcados à mão. "Dispensar" um item automático vale como "não se aplica" (fica em c.roteiroCampo).
// Os alertas apontam o que não fecha (datas sobrepostas, calibração, medição sem posto).
// Função pura: recebe os registros já lidos do banco (testável sem o app).
// ======================================================================
import { profissaoDoCaso } from './data/profissoes.js';
import { ehVinculoMotorista } from './docx/penosidade.js';
import { ehParecerTecnico, remota, chaveVistoria, qtdVistorias, ehAcidente, termoDiligencia } from './schema.js';
import { suspeitaTomCalibracao } from './medicoes.js';

const v = (x) => (x === undefined || x === null ? '' : String(x).trim());
const br = (iso) => v(iso).replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3/$2/$1');
const curto = (t, n = 40) => { const s = v(t); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const RE_PERIC = /inflam|explos|combust[íi]ve|eletric|energia el[ée]tr|alta tens|vigilan|seguran[çc]a patrimonial|frentista|posto de combust|radia[çc][õo]es ionizantes/i;
const RE_QUIM = /qu[íi]mic|solvente|tinta|thinner|graxa|[óo]leo|hidrocarbon|benzeno|tolueno|xileno|poeira|s[íi]lica|fumos|[áa]cido|[áa]lcali|soda|cloro|hipoclorito|formol|formalde|merc[úu]rio|chumbo|agrot[óo]x|defensivo|pesticida/i;

// tipo do caso para o roteiro
export function tipoDoRoteiro(c = {}) {
  if (ehAcidente(c)) return 'acidente';
  if (/Assistente técnico/i.test(v(c.papel))) return 'assistente';
  if (ehParecerTecnico(c)) return 'parecer';
  if (v(c.tipoAtuacao) === 'Extrajudicial') return 'ltcat';
  return 'pericia';
}

// lista de itens { id, grupo, texto, feito, auto, dica } e de alertas { id, texto }
export function roteiroDoCaso({ c = {}, periodos = [], postos = [], medicoes = [], fotos = [], quesitos = [], agentes = [], fds = [], anexos = [], equipamentos = [] } = {}) {
  const marcas = c.roteiroCampo && typeof c.roteiroCampo === 'object' ? c.roteiroCampo : {};
  const itens = [];
  const alertas = [];
  const tipo = tipoDoRoteiro(c);
  const semVistoria = remota(c) || tipo === 'parecer';
  const add = (grupo, id, texto, feito, { auto = true, dica = '' } = {}) => {
    const dispensado = !!marcas[id];
    itens.push({ id, grupo, texto, feito: !!feito || dispensado, dispensado: dispensado && !feito, auto, dica });
  };
  const pers = [...periodos].filter((r) => !r.deleted).sort((a, b) => v(a.data.inicio).localeCompare(v(b.data.inicio)));
  const psts = postos.filter((r) => !r.deleted);
  const meds = medicoes.filter((r) => !r.deleted);
  const fts = fotos.filter((r) => !r.deleted);

  // ---------- 1. vistoria / entrevista ----------
  const n = qtdVistorias(c);
  const g = (campo) => v(c[chaveVistoria(n, campo)]);
  // diligência (judicial) ou vistoria (extrajudicial): o mesmo termo das telas do Campo
  const termo = termoDiligencia(c);
  const da = `da ${termo.toLowerCase()}`;
  const G = semVistoria ? 'Entrevista' : termo;
  add(G, 'vist-data', `Data e hora de início ${semVistoria ? 'da entrevista' : da}`, g('Data') && g('Inicio'));
  if (!semVistoria) {
    add(G, 'vist-gps', 'Localização (GPS) do local avaliado', g('Gps'), { dica: 'Toque em "Iniciar" ou no botão do GPS.' });
    add(G, 'vist-presentes', `Presentes na ${termo.toLowerCase()} (nome e função)`, g('Presentes'));
    add(G, 'vist-condicoes', 'Condições do dia (produção, clima, máquinas em operação)', g('Condicoes'));
    add(G, 'vist-fotos', 'Fotos gerais do local (fachada, ambiente, layout)', fts.length >= 3, { dica: fts.length ? `${fts.length} foto(s) até agora.` : '' });
  }
  add(G, 'vist-fim', `Horário de término ${semVistoria ? 'da entrevista' : da}`, g('Fim'));

  // ---------- 2. vínculos ----------
  const motoristas = pers.filter((r) => ehVinculoMotorista(r));
  // transporte de passageiros (ônibus, cobrador): não há carga e descarga; a rotina é de linha, terminal e cobrança
  const semAc = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const RE_PASSAGEIROS = /onibus|coletiv|cobrador|passageir|micro-?onibus|transporte urbano/i;
  const ehPassageiros = (r) => RE_PASSAGEIROS.test(semAc(`${r.data.cargo || ''} ${r.data.funcao || ''} ${r.data.atividades || ''} ${r.data.tipoTransporte || ''} ${r.data.veiculoTipo || ''} ${r.data.empresa || ''}`));
  pers.forEach((r, i) => {
    const d = r.data;
    const nome = `V${i + 1} – ${curto(d.empresa || 'vínculo', 32)} (${br(d.inicio) || '?'} a ${d.fim ? br(d.fim) : 'atual'})`;
    const falta = [];
    if (!v(d.atividades) && !v(d.profissiografia)) falta.push('atividades');
    if (!v(d.local) && (tipo === 'ltcat' || tipo === 'parecer')) falta.push('local / endereço');
    if (ehVinculoMotorista(r)) {
      if (!v(d.veiculoTipo) && !v(d.veiculoModelo)) falta.push('veículo');
      if (!v(d.jornadaSemanal) && !v(d.conducaoH)) falta.push('jornada / horas de condução');
      if (!ehPassageiros(r) && !v(d.cargaDescarga) && !v(d.carregaDescarrega)) falta.push('carga e descarga');
    }
    add('Vínculos', `per-${r.id}`, falta.length ? `${nome}: falta ${falta.join(', ')}` : nome, !falta.length);
  });
  // vínculos com datas sobrepostas e locais diferentes: conferir a data da mudança
  for (let i = 0; i < pers.length; i++) for (let j = i + 1; j < pers.length; j++) {
    const a = pers[i].data, b = pers[j].data;
    if (!a.inicio || !b.inicio) continue;
    const fimA = a.fim || '9999-12-31';
    if (b.inicio <= fimA && v(a.local) && v(b.local) && v(a.local) !== v(b.local) && v(a.empresa) === v(b.empresa)) {
      alertas.push({ id: `sobrep-${pers[i].id}-${pers[j].id}`, texto: `Vínculos sobrepostos com locais diferentes (${curto(a.local, 30)} até ${br(a.fim) || 'atual'} × ${curto(b.local, 30)} desde ${br(b.inicio)}): confirme a data da mudança com o segurado e por documento.` });
    }
  }

  // ---------- 3. postos e medições ----------
  if (!semVistoria || psts.length) {
    if (!psts.length && !semVistoria) add('Postos', 'posto-algum', 'Cadastrar ao menos um posto / atividade avaliada', false);
    for (const p of psts) {
      const d = p.data;
      const falta = [];
      if (!v(d.descricao)) falta.push('descrição da atividade');
      if (!v(d.agentes)) falta.push('agentes');
      if (tipo === 'ltcat' && !v(d.fontes)) falta.push('fontes geradoras');
      if (!v(d.epi)) falta.push('EPI (tipo, CA, uso)');
      if (!fts.some((f) => f.data.postoId === p.id)) falta.push('foto');
      const nome = curto(d.nome || 'posto sem nome', 40);
      add('Postos', `posto-${p.id}`, falta.length ? `${nome}: falta ${falta.join(', ')}` : nome, !falta.length);
    }
  }
  for (const m of meds) {
    const d = m.data;
    const posto = psts.find((p) => p.id === d.postoId);
    const rot = `${v(d.agente) || 'Medição'}${posto ? ` – ${curto(posto.data.nome, 30)}` : ''}`;
    if (/^Ru[íi]do/i.test(v(d.agente)) && (d.lavg || d.dose || d.nen)) {
      add('Medições', `cal-${m.id}`, `${rot}: calibração inicial e final do dosímetro`, v(d.calibInicial) && v(d.calibFinal));
      if (suspeitaTomCalibracao(d)) alertas.push({ id: `tom-${m.id}`, texto: `${rot}: o Lmax é igual ao nível do calibrador; confira no relatório se o tom de calibração ficou dentro da medição.` });
    }
    if (!d.postoId && Object.keys(d).some((k) => ['lavg', 'dose', 'aren', 'tbn', 'valor'].includes(k) && v(d[k]))) alertas.push({ id: `semposto-${m.id}`, texto: `${rot}: medição sem posto; vincule-a ao posto avaliado.` });
  }

  // ---------- 4. tipo do caso ----------
  if (tipo === 'pericia' || tipo === 'assistente') {
    const qs = quesitos.filter((q) => !q.deleted);
    if (qs.length) {
      const sem = qs.filter((q) => !v(q.data.resposta)).length;
      add('Quesitos', 'quesitos', sem ? `Anotar os quesitos em campo: ${sem} de ${qs.length} sem anotação` : `Quesitos anotados (${qs.length})`, !sem, { dica: 'Veja "Quesitos à mão", abaixo.' });
    }
  }
  if (tipo === 'ltcat' && !ehAcidente(c)) {
    add('Documentos do cliente', 'doc-endereco', 'Comprovante do endereço de cada local por época (alvará, licença, IPTU, contrato)', anexos.some((a) => a.data.descricao === 'anexoDoc'), { dica: 'Fotografe ou anexe; vira anexo do laudo.' });
  }

  // ---------- acidente do trabalho: reconstituição no local ----------
  if (tipo === 'acidente') {
    const G2 = 'Acidente – reconstituição';
    add(G2, 'ac-data', 'Data, horário e local / setor do acidente', v(c.acidenteData) && v(c.acidenteLocal));
    add(G2, 'ac-atividade', 'Atividade em execução no momento do acidente', v(c.acidenteAtividade));
    add(G2, 'ac-maquina', 'Máquina, equipamento ou estrutura envolvida (marca, modelo, ano) e as proteções existentes', v(c.acidenteMaquina));
    add(G2, 'ac-relato', 'Dinâmica pela versão do acidentado', v(c.acidenteRelato));
    add(G2, 'ac-empresa', 'Dinâmica pela versão da empresa e das testemunhas', v(c.acidenteRelatoEmpresa));
    add(G2, 'ac-cat', 'CAT, boletim de ocorrência e análise do acidente pela empresa', v(c.acidenteCat));
    add(G2, 'ac-alteracoes', 'Alterações no local ou na máquina depois do acidente', v(c.acidenteAlteracoes));
    add(G2, 'ac-treino', 'Treinamentos, procedimentos, sinalização e EPI da atividade (documentos e fotos)', false, { auto: false });
    add(G2, 'ac-fotos', 'Fotos da máquina, das proteções e do local', fts.length >= 3);
  }

  // ---------- 5. profissão ----------
  const prof = profissaoDoCaso(c, pers);
  if (prof) {
    (prof.roteiro || []).forEach((t, i) => add(`Roteiro – ${prof.nome}`, `prof-${prof.id}-r${i}`, t, false, { auto: false }));
    if ((prof.documentos || []).length) add(`Roteiro – ${prof.nome}`, `prof-${prof.id}-docs`, `Documentos a pedir: ${prof.documentos.join('; ')}`, false, { auto: false });
  }
  if (motoristas.length && !prof) {
    add('Roteiro – Motorista / operador', 'mot-veiculo', 'Veículo avaliado: placa, marca, modelo, ano (CRLV ou consulta da placa) e fotos da cabine e do assento', psts.some((p) => v(p.data.placa) || v(p.data.veiculoAvaliado)) || semVistoria);
    if (motoristas.every(ehPassageiros)) {
      // ônibus urbano (motorista e cobrador): o que ficou "não informado" nos laudos anteriores, perguntado em campo
      const G3 = 'Roteiro – Ônibus (motorista / cobrador)';
      add(G3, 'oni-veiculos', 'Veículos da época, por vínculo: marca, modelo, ano, motor dianteiro ou traseiro, câmbio, direção; a empresa ainda tem algum? Micro-ônibus: marca e modelo', false, { auto: false });
      add(G3, 'oni-jornada', 'Jornada: turno, dobras, horas extras, tempo total e tempo ao volante (ou a bordo, cobrador); pausas nos terminais e acesso a sanitário', false, { auto: false });
      add(G3, 'oni-lotacao', 'Lotação habitual e horários de pico; fiscais embarcados (com ou sem aviso)', false, { auto: false });
      add(G3, 'oni-cobranca', 'Cobrança e troco: desde quando o motorista acumulou (mês e ano); diferença de caixa: quem pagava', false, { auto: false });
      add(G3, 'oni-ocorrencias', 'Assaltos e agressões (boletim de ocorrência), acidentes de trânsito e afastamentos', false, { auto: false });
      add(G3, 'oni-cobrador', 'Cobrador: posição da roleta e do assento (início, meio ou fim do veículo) em relação ao motor', false, { auto: false });
    } else {
      add('Roteiro – Motorista / operador', 'mot-rotina', 'Rotina por vínculo: trajetos, pernoite, carga e descarga, pausas, acesso a sanitários', false, { auto: false });
    }
  }
  // vínculos fora da saúde e fora de motorista (indústria, comércio, rural): roteiro geral do posto, por vínculo;
  // empresa fechada: testemunhas e empresa similar (sem vistoria possível)
  const RE_EXTINTA = /fechad|extint|baixad|encerrad|n[ãa]o existe mais|inativ|fal[êe]ncia|falid/i;
  pers.forEach((r, i) => {
    if (ehVinculoMotorista(r) || (prof && prof.re.test(`${r.data.cargo || ''} ${r.data.atividades || ''}`))) return;
    const d = r.data;
    const nome = `V${i + 1} – ${curto(d.empresa || 'vínculo', 32)} (${br(d.inicio) || '?'} a ${d.fim ? br(d.fim) : 'atual'})`;
    const G2 = `Roteiro – ${nome}`;
    add(G2, `ger-${r.id}-proc`, 'Ramo e produto da empresa, setor, função e um dia de trabalho passo a passo', v(d.setor) && (v(d.atividades) || v(d.profissiografia)));
    add(G2, `ger-${r.id}-ag`, 'Agentes: máquinas próximas (distância e tempo), ruído ("conversava sem gritar?"), calor, poeira, produtos químicos (nome, contato, frequência)', v(d.agentes));
    add(G2, `ger-${r.id}-epi`, 'EPI: quais, desde quando, ficha de entrega e troca, fiscalização do uso', false, { auto: false });
    add(G2, `ger-${r.id}-jorn`, 'Jornada, turnos e horas extras', v(d.jornadaSemanal));
    if (RE_EXTINTA.test(`${d.notas || ''} ${d.fonte || ''} ${d.empresa || ''} ${d.atividades || ''}`)) {
      add(G2, `ger-${r.id}-test`, 'Empresa fechada: empresa similar e documentos do período (PPP, LTCAT, fotos)', false, { auto: false });
      add(G2, `ger-${r.id}-sim`, 'Empresa fechada: empresa similar em atividade (mesmo ramo, processo e porte) para avaliação por similaridade; endereço e porte da empresa extinta', false, { auto: false });
    }
  });
  const textoAg = [...psts.map((p) => `${p.data.agentes || ''} ${p.data.descricao || ''}`), ...agentes.filter((a) => !a.deleted).map((a) => a.data.nome || ''), ...pers.map((r) => `${r.data.agentes || ''} ${r.data.cargo || ''} ${r.data.atividades || ''}`)].join(' ');
  if (RE_QUIM.test(textoAg) || agentes.some((a) => !a.deleted && /Qu[íi]mico/i.test(v(a.data.tipo)))) {
    add('Agentes químicos', 'quim-rotulos', 'Fotos dos rótulos e das fichas de segurança (FDS) dos produtos usados', fds.some((r) => !r.deleted), { dica: 'Cada FDS cadastrada conta como feita.' });
    add('Agentes químicos', 'quim-uso', 'Forma de uso de cada produto: quantidade, frequência, contato com a pele, ventilação', false, { auto: false });
  }
  if (!semVistoria && RE_PERIC.test(textoAg)) {
    add('Periculosidade', 'peric-area', 'Área de risco: delimitação, distâncias da fonte e fotos', false, { auto: false });
    add('Periculosidade', 'peric-tempo', 'Tempo e frequência de permanência na área de risco', false, { auto: false });
  }
  if (meds.length || psts.some((p) => /ru[íi]do|calor|vibra/i.test(v(p.data.agentes)))) {
    // conferência automática: cada medição com equipamento escolhido, que tem número de série e calibração
    // até 24 meses antes da data da medição (validade adotada pelo signatário)
    const eqs = new Map(equipamentos.map((e) => [e.id, e.data || {}]));
    const okEq = (m) => {
      const e = eqs.get(m.data.equipamentoId); if (!e || !v(e.serie) || !/^\d{4}-\d{2}-\d{2}/.test(e.dataCalibracao || '')) return false;
      const dm = /^\d{4}-\d{2}-\d{2}/.test(m.data.dataMedicao || '') ? m.data.dataMedicao : (c.vistoriaData || '');
      if (!dm) return true;
      const lim = new Date(`${e.dataCalibracao.slice(0, 10)}T12:00:00`); lim.setMonth(lim.getMonth() + 24);
      return e.dataCalibracao.slice(0, 10) <= dm && new Date(`${dm.slice(0, 10)}T12:00:00`) <= lim;
    };
    if (!semVistoria) {
      // anotações da medição que a auditoria do laudo costuma pedir depois (picos, fator de crista, quem conduziu)
      add('Medições', 'med-quem', 'Quem conduziu ou operou durante a medição e quem portou o medidor (nome e função); por que este veículo ou máquina foi o avaliado (ou o motivo da troca)', false, { auto: false });
      add('Medições', 'med-eventos', 'Eventos durante a medição, com o horário (buraco, lombada, freada, porta, parada, máquina desligada): explicam picos e fator de crista', false, { auto: false });
      add('Medições', 'med-condicoes', 'Condições da medição: lotação ou carga, trajeto ou ciclo, velocidade, horário em relação ao turno habitual', false, { auto: false });
    }
    const semEq = meds.filter((m) => !okEq(m));
    add('Medições', 'med-equip', 'Equipamentos usados com número de série e certificado de calibração válido', meds.length > 0 && !semEq.length,
      { dica: semEq.length && meds.length ? `${semEq.length} medição(ões) sem o equipamento escolhido ou com calibração fora de 24 meses.` : '' });
  }

  const pendentes = itens.filter((x) => !x.feito);
  return { tipo, profissao: prof ? prof.nome : '', itens, alertas, pendentes: pendentes.length, total: itens.length };
}

// o roteiro em texto, para a revisão do Claude
export function roteiroEmTexto(r) {
  const L = [];
  if (r.alertas.length) { L.push('Alertas do app:'); for (const a of r.alertas) L.push(`- ${a.texto}`); }
  const grupos = [...new Set(r.itens.map((x) => x.grupo))];
  for (const gr of grupos) {
    L.push(`${gr}:`);
    for (const x of r.itens.filter((i) => i.grupo === gr)) L.push(`- [${x.feito ? (x.dispensado ? 'não se aplica' : 'ok') : 'falta'}] ${x.texto}`);
  }
  return L.join('\n');
}

