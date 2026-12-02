import { BotaoClaudeDireto, ModoManual, anexosDosAutos } from './ClaudeDireto.jsx';
import { ehVinculoMotorista } from '../docx/penosidade.js';
import { CAMPOS_PERIODO } from '../schema.js';
import { horasDia } from '../calc.js';
import { useState, useEffect, useRef } from 'preact/hooks';
import { termoPresenca } from '../docx/modelos2.js';
import { baixarArquivo } from '../backup.js';
import { podeGravarChamada, motivoSemGravarChamada, iniciarGravacao, pararGravacao as pararGravador, ouvir as ouvirGravador, estado as estadoGravador } from '../gravador.js';
import { db, createRecord, softDelete, updateFields } from '../db.js';
import { avisarAlteracao } from '../sync.js';
import { CAMPOS_POSTO, AGENTES_MEDICAO, contextoLegal, camposDoPosto } from '../schema.js';
import { fontesEViasDosAgentes } from '../basesUsuario.js';
import { profissaoDoCaso } from '../data/profissoes.js';
import { CAMPOS_MEDICAO, CAMPOS_MEDICAO_COMUNS, calculados } from '../medicoes.js';
import { confrontoAnexo11 } from '../quimicos.js';
import { FormaPrev } from './Quimicos.jsx';
import { fmt } from '../calc.js';
import { lerGpsDetalhado, AJUDA_GPS } from '../photos.js';
import { promoverMedicao, paradigmasPermitidos } from '../paradigmas.js';
import { evidenciasDaDiligencia, aplicarEvidencias } from '../fotosLaudo.js';
import { TF, Campos, CamposCompactos, salvar } from './fields.jsx';
import { useLive } from './hooks.js';
import { EquipamentosCaso, VeiculoDoPeriodo, ParadigmasDosVinculos } from './Preparacao.jsx';
import { remota, ehAcidente, CAMPOS_ACIDENTE } from '../schema.js';
import { termoDiligencia, termoEntrevistado, nomeEtapa, ehParecerTecnico, chaveVistoria, qtdVistorias, vistoriasDoCaso, CAMPOS_VISTORIA, DESC_AUDIO, reuEhInss, ITENS_ACOMPANHAMENTO } from '../schema.js';
import { dataBR } from '../docx/reports.js';
import { guardarAnexo, guardarAnexoSemRepetir, LIMITE_NUVEM } from '../paradigmas.js';
import { obterAnexo } from '../sync.js';
import { DESC_APENDICE, DESC_ANEXO_DOC, LETRAS, tituloSugerido } from '../apendices.js';
import { lerAnotacao, promptAnotacoes, promptRelatoriosMedicao, certificadosSemIncerteza, salvarIncertezas } from '../notas.js';
import { montarPromptPergunta, marcasNoTexto } from '../gravacaoPergunta.js';
import { lerJsonIA, aplicarIA, faseAvanca, promptRevisaoCampo } from '../aiimport.js';
import { pendenciasDoCaso } from '../pendencias.js';
import { BotoesFoto, Miniaturas, Fotos } from './Fotos.jsx';
import { Icone } from './Icone.jsx';
import { FaltaColetar, lerRoteiro } from './FaltaColetar.jsx';
import { roteiroEmTexto } from '../roteiroCampo.js';
import { roteiroDaEntrevista, perguntasDaRevisao, promptPerguntasClaude, lerPerguntasClaude } from '../roteiroEntrevista.js';
import { similaresDoCaso, vincularSimilar, desvincularSimilar } from '../postosBase.js';
import { pedirRevisao, retomarRevisaoPendente, itensDaRevisao, marcarItemRevisao } from '../revisaoCampo.js';
import { temClaude, perguntarClaude } from '../claudeApi.js';
import { confirmar, avisar } from './dialogo.jsx';

function hojeIso() { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
function agoraHM() { return new Date().toTimeString().slice(0, 5); }

export function Campo({ rec }) {
  const postos = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'posto']).toArray())
    .filter((r) => !r.deleted).sort((a, b) => (a.data.ordem ?? a.createdAt) - (b.data.ordem ?? b.createdAt)), [rec.id], []);
  const [aberto, setAberto] = useState(null);
  const [gpsMsg, setGpsMsg] = useState('');
  // revisão do Claude que ficou pendente (sem conexão): roda ao abrir o Campo ou quando a conexão voltar
  useEffect(() => {
    const f = () => { retomarRevisaoPendente(rec.id); };
    f();
    window.addEventListener('online', f);
    return () => window.removeEventListener('online', f);
  }, [rec.id]);

  const iniciar = async (n = 1, { remoto = false } = {}) => {
    const mud = {};
    const k = (campo) => chaveVistoria(n, campo);
    if (!rec.data[k('Data')]) mud[k('Data')] = hojeIso();
    if (!rec.data[k('Inicio')]) mud[k('Inicio')] = agoraHM();
    // entrevista à distância: só data e hora (sem GPS, sem local da empresa e sem mudar a fase – muda ao concluir)
    if (remoto) { await updateFields(rec.id, mud); avisarAlteracao(); return; }
    // o INSS não é local de vistoria: no previdenciário, a empresa vem do vínculo (escolha na Diligência)
    if (n === 1 && !rec.data.vistoriaLocal && rec.data.reuNome && !reuEhInss(rec.data)) mud.vistoriaLocal = rec.data.reuNome;
    if (['A preparar', 'Diligência agendada', '', undefined].includes(rec.data.fase)) mud.fase = 'Diligência realizada';
    await updateFields(rec.id, mud);
    avisarAlteracao();
    pegarGps(n);
  };
  const pegarGps = async (n = 1) => {
    setGpsMsg('Obtendo localização… (até 35 s em local fechado)');
    const g = await lerGpsDetalhado();
    if (g.valor) { await salvar(rec.id, chaveVistoria(n, 'Gps'), g.valor); setGpsMsg(''); }
    else setGpsMsg(`Não foi possível obter a localização. ${AJUDA_GPS[g.erro] || AJUDA_GPS.indisponivel}`);
  };
  const novoPosto = async () => {
    const ordem = postos.reduce((m, r) => Math.max(m, r.data.ordem || 0), 0) + 1;
    const r = await createRecord('posto', rec.id, { nome: '', ordem });
    avisarAlteracao();
    setAberto(r.id);
  };
  const removerPosto = async (p) => {
    if (!await confirmar(`Mover o posto "${p.data.nome || 'sem nome'}" para a lixeira? Medições e fotos dele continuam no caso.`)) return;
    await softDelete(p.id); avisarAlteracao();
  };

  const papel = rec.data.papel || '';
  const at = /Assistente técnico/i.test(papel);
  const entrevista = ehEntrevistaMotorista(rec.data);
  // entrevista online (Meet / WhatsApp): modalidade remota ou ligada à mão no Campo
  const online = remota(rec.data) && !/^Documental/.test(String(rec.data.modalidade || '')) || rec.data.entrevistaOnline === 'sim';
  // motorista / operador: a entrevista por vínculo (veículo, carga, trajetos, jornada, penosidade) é colhida em campo
  const motorista = useLive(async () => RE_MOT_CAMPO.test(rec.data.funcoes || '') || (await db.records.where('[caseId+kind]').equals([rec.id, 'periodo']).toArray())
    .some((r) => !r.deleted && RE_MOT_CAMPO.test(`${r.data.cargo || ''} ${r.data.atividades || ''} ${r.data.veiculoTipo || ''}`)), [rec.id, rec.data.funcoes], false);
  // sem vistoria no local (entrevista online, entrevista presencial sem vistoria ou parecer documental): a tela
  // começa pela entrevista e esconde local, presentes, equipamentos e GPS
  const semVistoria = online || /^(Remota|Entrevista presencial|Documental)/.test(String(rec.data.modalidade || '')) || (ehParecerTecnico(rec.data) && !/^Presencial/.test(String(rec.data.modalidade || '')));
  // entrevista online: oferecida nos trabalhos extrajudiciais (no judicial, a perícia é presencial)
  const extra = rec.data.tipoAtuacao === 'Extrajudicial';
  // assistente técnico e parecer por entrevista: postos e medições ficam recolhidos (não são o centro do trabalho)
  const secundario = at || (entrevista && remota(rec.data)) || ehParecerTecnico(rec.data);
  const blocoPostos = (
    <>
      {!postos.length && <p class="vazio">Cadastre cada posto, setor ou função avaliada. Medições e fotos ficam vinculadas a ele.</p>}
      {postos.map((p) => (
        <div class={`item ${aberto === p.id ? 'aberto' : ''}`} key={p.id}>
          <div class="item-topo" onClick={() => setAberto(aberto === p.id ? null : p.id)}>
            <span class="item-titulo">{p.data.nome || <em>(posto sem nome – toque para preencher)</em>}</span>
            <span class="item-acoes" onClick={(e) => e.stopPropagation()}>
              <ContagemPosto caseId={rec.id} postoId={p.id} />
              <button type="button" class="mini perigo" onClick={() => removerPosto(p)}>✕</button>
            </span>
          </div>
          {aberto === p.id && (
            <div class="item-corpo">
              <CamposCompactos rec={p} campos={camposDoPosto(CAMPOS_POSTO, { motorista, ltcat: rec.data.tipoAtuacao === 'Extrajudicial', dados: p.data })} sempre={['nome', 'descricao', 'agentes']} />
              <PadraoMotorista p={p} />
              <FontesDaBase p={p} caso={rec} />
              <VinculosDoPosto rec={p} caseId={rec.id} motorista={motorista} />
              <Medicoes caseId={rec.id} postoId={p.id} ctx={contextoLegal(rec.data)} caso={rec} />
              <div class="campo">
                <span class="rotulo">Fotos deste posto</span>
                <BotoesFoto caseId={rec.id} postoId={p.id} />
                <Miniaturas caseId={rec.id} postoId={p.id} />
              </div>
            </div>
          )}
        </div>
      ))}
      <button type="button" class="adicionar" onClick={novoPosto}>＋ Adicionar posto / atividade</button>
    </>
  );

  return (
    <div class="grade campo-tela">
      <FaltaColetar rec={rec} extra={<BotaoOQueFalta rec={rec} />} />
      {semVistoria ? (
        <>
          <Diligencia rec={rec} iniciar={iniciar} pegarGps={pegarGps} gpsMsg={gpsMsg} soEntrevista />
          {online && <EntrevistaOnline rec={rec} iniciar={iniciar} />}
          {!online && extra && <BotaoModoOnline rec={rec} />}
          <EntrevistaVinculos rec={rec} />
          {!online && <section class="bloco largo"><RoteiroPerguntas rec={rec} /></section>}
          <EmpresaSimilar rec={rec} />
          {!online && <AnotacoesDiligencia rec={rec} />}
          <QuesitosNaMao rec={rec} />
          <details class="bloco largo recolhido">
            <summary><b>Postos, medições e fotos</b> <span class="contador">{postos.length}</span> <small class="dica">só se houver avaliação no local ou fotos fornecidas</small></summary>
            {blocoPostos}
            <MedicoesSemPosto rec={rec} />
            <section id="sec-fotos" class="secao-etapa"><Fotos rec={rec} /></section>
          </details>
        </>
      ) : (
        <>
          <Diligencia rec={rec} iniciar={iniciar} pegarGps={pegarGps} gpsMsg={gpsMsg} />
          {extra && <BotaoModoOnline rec={rec} />}
          {ehAcidente(rec.data) && (
            <section class="bloco largo">
              <h3>Acidente – reconstituição no local</h3>
              <p class="dica">Preencha no local, com o acidentado, a empresa e as testemunhas. A extração {rec.data.tipoAtuacao === 'Extrajudicial' ? 'dos documentos' : 'dos autos'} pode ter trazido parte destes dados.</p>
              <CamposCompactos rec={rec} campos={CAMPOS_ACIDENTE} sempre={['acidenteData', 'acidenteLocal', 'acidenteAtividade', 'acidenteMaquina', 'acidenteRelato', 'acidenteRelatoEmpresa']} />
            </section>
          )}
          {at && <AcompanhamentoPerito rec={rec} />}
          {(entrevista || motorista || extra) && <EntrevistaVinculos rec={rec} />}
          {secundario ? (
            <details class="bloco largo recolhido">
              <summary><b>Postos e medições próprias</b> <span class="contador">{postos.length}</span> <small class="dica">{at ? 'se a assistência também medir' : 'se houver avaliação no local'}</small></summary>
              {blocoPostos}
              <MedicoesSemPosto rec={rec} />
            </details>
          ) : (
            <section class="bloco largo">
              <h3>Postos / atividades avaliados <span class="contador">{postos.length}</span></h3>
              <p class="dica">Cada posto (setor, função ou veículo avaliado) reúne a descrição, as medições e as fotos dele.</p>
              {blocoPostos}
              <MedicoesSemPosto rec={rec} />
            </section>
          )}
          <section id="sec-fotos" class="largo secao-etapa"><Fotos rec={rec} /></section>
          <QuesitosNaMao rec={rec} />
          <EmpresaSimilar rec={rec} />
          <AnotacoesDiligencia rec={rec} />
        </>
      )}

      <section class="bloco largo">
        <TF rec={rec} k="vistoriaNotas" label={semVistoria ? 'Anotações gerais da entrevista' : `Anotações gerais da ${termoDiligencia(rec.data).toLowerCase()}`} area rows={3} />
      </section>

      <RevisaoDaColeta rec={rec} />

      {(postos.length > 0 || !semVistoria) && <p class="dica largo">Relatórios dos medidores (DoseMax, AxPro…) e anexos do documento (ART, CNIS…): no escritório, em <a href={`#/caso/${encodeURIComponent(rec.id)}/laudo`}>{nomeEtapa('laudo', rec.data)}</a>.</p>}
    </div>
  );
}

// Assistente técnico: o que verificar no trabalho do perito, por item, com a constatação e a observação
// para a manifestação. Sai preenchido no "Relatório de acompanhamento da diligência".

// Posto de motorista: fontes geradoras e via/periodicidade são sempre as mesmas – texto padrão com um toque
const RE_POSTO_MOTORISTA = /motorista|caminh|carreteir|carreta|bitrem|scania|volvo|mercedes|ônibus|onibus|cabine/i;
const PADRAO_MOTORISTA = {
  fontes: 'Motor, transmissão e rodagem do veículo (ruído no interior da cabine) e irregularidades da via transmitidas pelo assento e pelo piso da cabine (vibração de corpo inteiro) – posto do motorista, na cabine.',
  viaPeriodicidade: 'Ruído: via auditiva. Vibração: corpo inteiro, transmitida pelo assento. Exposição habitual e permanente durante a condução, em toda a jornada de direção.',
};
function PadraoMotorista({ p }) {
  const vazios = Object.keys(PADRAO_MOTORISTA).filter((k) => !String(p.data[k] || '').trim());
  if (!vazios.length || !RE_POSTO_MOTORISTA.test(`${p.data.nome || ''} ${p.data.descricao || ''}`)) return null;
  const preencher = async () => { await updateFields(p.id, Object.fromEntries(vazios.map((k) => [k, PADRAO_MOTORISTA[k]]))); avisarAlteracao(); };
  return <div class="linha-botoes"><button type="button" class="mini sec" onClick={preencher}>Preencher fontes geradoras e via/periodicidade (texto padrão de motorista)</button>
    <small class="dica">Os demais campos vazios (empresa/acompanhante, EPC, EPI) são opcionais: vazios, não saem no laudo nem viram pendência.</small></div>;
}

// Fontes geradoras e via/periodicidade a partir dos agentes do caso (carregados da profissão) ou da ficha da profissão
function FontesDaBase({ p, caso }) {
  const agentes = useLive(async () => (await db.records.where('[caseId+kind]').equals([caso.id, 'agenteAvaliado']).toArray()).filter((r) => !r.deleted), [caso.id], []);
  const periodos = useLive(async () => (await db.records.where('[caseId+kind]').equals([caso.id, 'periodo']).toArray()).filter((r) => !r.deleted), [caso.id], []);
  const vazios = ['fontes', 'viaPeriodicidade'].filter((k) => !String(p.data[k] || '').trim());
  if (!vazios.length || RE_POSTO_MOTORISTA.test(`${p.data.nome || ''} ${p.data.descricao || ''}`)) return null;
  const prof = profissaoDoCaso(caso.data, periodos);
  const origem = agentes.length ? agentes : prof?.agentes || [];
  const sug = fontesEViasDosAgentes(origem);
  if (!sug.fontes && !sug.viaPeriodicidade) return null;
  const preencher = async () => { await updateFields(p.id, Object.fromEntries(vazios.filter((k) => sug[k]).map((k) => [k, sug[k]]))); avisarAlteracao(); };
  return <div class="linha-botoes"><button type="button" class="mini sec" onClick={preencher}>Preencher fontes geradoras e via/periodicidade pela base</button>
    <small class="dica">{agentes.length ? `A partir dos ${agentes.length} agentes do caso` : `A partir da ficha "${prof.nome}" do banco de profissões`} (os que não caracterizam em nenhuma época ficam de fora). Só preenche os campos vazios; revise e ajuste ao que viu no local.</small></div>;
}

// Medições sem posto: só aparecem quando existem; senão, um botão abre o quadro
function MedicoesSemPosto({ rec }) {
  const n = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'medicao']).toArray()).filter((r) => !r.deleted && !r.data.postoId).length, [rec.id], 0);
  const [abrir, setAbrir] = useState(false);
  if (!n && !abrir) return <div class="linha-botoes mt"><button type="button" class="mini sec" onClick={() => setAbrir(true)}>＋ Medição sem posto vinculado</button></div>;
  return <><h4 class="mt">Medições sem posto vinculado <span class="contador">{n}</span></h4><Medicoes caseId={rec.id} postoId="" ctx={contextoLegal(rec.data)} caso={rec} /></>;
}

function AcompanhamentoPerito({ rec }) {
  const c = rec.data;
  const feitos = ITENS_ACOMPANHAMENTO.filter((_, i) => String(c[`acomp${i + 1}C`] || '').trim()).length;
  return (
    <section class="bloco largo acompanhamento">
      <h3>Acompanhamento da perícia <span class="contador">{feitos}/{ITENS_ACOMPANHAMENTO.length}</span></h3>
      <p class="dica">O que o perito fez, item a item. Vai preenchido para o relatório de acompanhamento e para a manifestação sobre o laudo.</p>
      <TF rec={rec} k="acompMedicoesPerito" label="Medições feitas pelo perito (agente, local, equipamento, o que o aparelho mostrou, tempo)" area rows={3} />
      {ITENS_ACOMPANHAMENTO.map((t, i) => (
        <details class="acomp-item" open={!!String(c[`acomp${i + 1}C`] || c[`acomp${i + 1}O`] || '').trim()}>
          <summary><span class={`acomp-marca ${String(c[`acomp${i + 1}C`] || '').trim() ? 'ok' : ''}`} aria-hidden="true" />{t}</summary>
          <div class="linha2">
            <TF rec={rec} k={`acomp${i + 1}C`} label="Constatação" area rows={2} />
            <TF rec={rec} k={`acomp${i + 1}O`} label="Observação para a manifestação" area rows={2} />
          </div>
        </details>
      ))}
      <TF rec={rec} k="acompDivergencias" label="Divergências e pontos a impugnar ou reforçar" area rows={3} />
    </section>
  );
}

// Quesitos à mão durante a diligência: texto e anotação de campo, sem sair da aba
function QuesitosNaMao({ rec }) {
  const qs = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'quesito']).toArray()).filter((r) => !r.deleted)
    .sort((a, b) => String(a.data.origem || '').localeCompare(String(b.data.origem || '')) || (Number(a.data.numero) || 0) - (Number(b.data.numero) || 0) || a.createdAt - b.createdAt), [rec.id], []);
  if (!qs.length) return null;
  const respondidos = qs.filter((q) => String(q.data.resposta || '').trim()).length;
  return (
    <details class="bloco largo recolhido">
      <summary><b>Quesitos à mão</b> <span class="contador">{respondidos}/{qs.length}</span> <small class="dica">ler e anotar sem sair do Campo</small></summary>
      {qs.map((q) => (
        <div class="quesito-mao" key={q.id}>
          <p><b>{q.data.origem || 'Quesito'} {q.data.numero ? `– ${q.data.numero}` : ''}</b> {q.data.texto}</p>
          <TF rec={q} k="resposta" label="Anotação de campo / resposta" area rows={2} />
        </div>
      ))}
    </details>
  );
}

// Vínculos (períodos) que o posto representa: liga as medições à conclusão por período
function VinculosDoPosto({ rec, caseId, motorista = false }) {
  const periodos = useLive(async () => (await db.records.where('[caseId+kind]').equals([caseId, 'periodo']).toArray()).filter((r) => !r.deleted)
    .sort((a, b) => String(a.data.inicio || '').localeCompare(String(b.data.inicio || ''))), [caseId], []);
  if (!periodos.length) return null;
  const atual = Array.isArray(rec.data.vinculos) ? rec.data.vinculos : [];
  const alterna = (id) => salvar(rec.id, 'vinculos', atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]);
  const rot = (r) => `${r.data.empresa || 'Vínculo'} (${(r.data.inicio || '?').split('-').reverse().join('/')} a ${r.data.fim ? r.data.fim.split('-').reverse().join('/') : 'atual'})`;
  return (
    <div class="campo">
      <span class="rotulo">Vínculos que este posto representa (liga as medições à conclusão por período)</span>
      <div class="chips">
        {periodos.map((r) => <button type="button" class={`chip ${atual.includes(r.id) ? 'on' : ''}`} onClick={() => alterna(r.id)}>{rot(r)}</button>)}
      </div>
      {!atual.length && <small class="dica">Sem marcação, o app liga pelo nome da empresa no nome do posto ou, havendo um só posto e um só vínculo, liga os dois.</small>}
      {/* troca de veículo (só penosidade a partir dela): só para motorista / cobrador / operador */}
      {atual.length > 0 && (motorista || periodos.some((r) => atual.includes(r.id) && r.data.soPenosidadeDesde)) && (
        <details class="opcoes-caso" open={periodos.some((r) => atual.includes(r.id) && r.data.soPenosidadeDesde)}>
          <summary>Em algum vínculo marcado o autor trocou para um veículo sem similar medido? (a partir da troca, só penosidade)</summary>
          <p class="dica">Informe a data da troca só no vínculo em que ela ocorreu: o posto representa o vínculo até a véspera; depois, o laudo não avalia ruído nem vibração e conclui só pela penosidade.</p>
          {periodos.filter((r) => atual.includes(r.id)).map((r) => (
            <div class="linha2" key={r.id}>
              <TF rec={r} k="soPenosidadeDesde" label={`${rot(r)} – troca a partir de`} type="date" />
              <TF rec={r} k="veiculoDepois" label="Veículo depois da troca" />
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

function ContagemPosto({ caseId, postoId }) {
  const c = useLive(async () => {
    const l = await db.records.where('caseId').equals(caseId).filter((r) => !r.deleted && r.data.postoId === postoId).toArray();
    return { m: l.filter((r) => r.kind === 'medicao').length, f: l.filter((r) => r.kind === 'foto').length };
  }, [caseId, postoId], { m: 0, f: 0 });
  return <span class="contagem">{c.m} med. · {c.f} fotos</span>;
}

function equipPadrao(equip, agente) {
  const alvo = agente === 'Ruído' ? /dosemax|dosí/i : agente.startsWith('Calor') ? /itemp|ibutg/i : agente.startsWith('Vibra') ? /axpro|vibra/i : null;
  if (!alvo) return '';
  const e = equip.find((x) => alvo.test(`${x.data.modelo} ${x.data.nome}`));
  return e ? e.id : '';
}

// Medição de agente químico: escolha do agente no banco e confronto com o Anexo 11 da NR-15
function QuimicoDoBanco({ m }) {
  const agentes = useLive(async () => (await db.records.where('kind').equals('quimico').toArray()).filter((r) => !r.deleted)
    .sort((a, b) => String(a.data.nome || '').localeCompare(String(b.data.nome || ''), 'pt-BR')), [], []);
  const ag = agentes.find((a) => a.id === m.data.agenteBanco);
  const cf = ag ? confrontoAnexo11(ag.data, m.data.valor, m.data.unidade, { maximo: m.data.maximo }) : null;
  const f = (x) => fmt(x, x < 10 ? 2 : 1);
  return (
    <div class="calculos">
      <label class="campo"><span class="rotulo">Agente do banco de químicos</span>
        <select value={m.data.agenteBanco || ''} onChange={(e) => {
          const a = agentes.find((x) => x.id === e.currentTarget.value);
          salvar(m.id, 'agenteBanco', e.currentTarget.value);
          if (a && !String(m.data.descricao || '').trim()) salvar(m.id, 'descricao', a.data.nome);
        }}>
          <option value="">—</option>
          {agentes.map((a) => <option value={a.id}>{a.data.nome}{a.data.cas ? ` (CAS ${a.data.cas})` : ''}</option>)}
        </select>
      </label>
      {!agentes.length && <small class="dica">O banco está vazio. Carregue a base em Bases técnicas → Agentes químicos.</small>}
      {ag && !ag.data.nr15Ppm && !ag.data.nr15Mgm3 && <div>Este agente não tem limite no Quadro 1 do Anexo 11 no banco. {ag.data.nr15Obs || 'Veja os Anexos 12, 13 e 13-A.'}</div>}
      {ag && ag.data.acgihTwa && <div><b>ACGIH{ag.data.acgihEdicao ? ` ${ag.data.acgihEdicao}` : ''}</b> (referência técnica, NR-9): TWA {ag.data.acgihTwa}{ag.data.acgihStel ? ` · ${ag.data.acgihStel}` : ''}{ag.data.acgihNotacoes ? ` · ${ag.data.acgihNotacoes}` : ''}</div>}
      {ag && ag.data.linach && <div><b>LINACH {ag.data.linach}</b>{ag.data.linach === 'Grupo 1' ? ' – previdenciário: avaliação qualitativa para períodos a partir de 08/10/2014, se o agente tiver CAS e constar do Anexo IV (IN 128/2022, art. 298); a partir de 01/07/2020 (Dec. 10.410/2020), medidas de controle que eliminem a nocividade descaracterizam a exposição.' : ''}</div>}
      {ag && <FormaPrev d={ag.data} />}
      {cf && <>
        <div><b>Anexo 11:</b> LT {f(cf.lt)} {cf.un}{cf.teto ? ' (valor teto)' : ''}{cf.grau ? ` – grau ${cf.grau}` : ''}{cf.pele ? ' – absorção também pela pele' : ''}</div>
        <div><b>Resultado:</b> {f(cf.c)} {cf.un} = {fmt(cf.pct, 0)}% do LT – {cf.supera ? 'ACIMA do limite' : 'dentro do limite'}</div>
        {!cf.teto && <div><b>Valor máximo</b> (LT × FD {String(cf.fd).replace('.', ',')}): {f(cf.vmax)} {cf.un}{cf.graveIminente ? ' – SUPERADO: risco grave e iminente (item 7)' : ''}</div>}
      </>}
      {ag && ag.data.situacao !== 'Conferido' && <small class="dica">Ficha do agente "A conferir": confira o limite no texto da NR-15 antes de usar no laudo.</small>}
    </div>
  );
}

function Medicoes({ caseId, postoId, ctx = {}, caso }) {
  const lista = useLive(async () => (await db.records.where('[caseId+kind]').equals([caseId, 'medicao']).toArray())
    .filter((r) => !r.deleted && (r.data.postoId || '') === postoId).sort((a, b) => a.createdAt - b.createdAt), [caseId, postoId], []);
  const equip = useLive(async () => (await db.records.where('kind').equals('equip').toArray()).filter((e) => !e.deleted), [], []);
  const [aberta, setAberta] = useState(null);

  const nova = async (agente) => {
    const d = new Date();
    const r = await createRecord('medicao', caseId, {
      agente, postoId, equipamentoId: equipPadrao(equip, agente),
      dataMedicao: new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10), horaInicio: d.toTimeString().slice(0, 5),
    });
    avisarAlteracao();
    setAberta(r.id);
  };
  const remover = async (m) => {
    if (!await confirmar('Mover esta medição para a lixeira?')) return;
    await softDelete(m.id); avisarAlteracao();
  };

  return (
    <div class="medicoes">
      {lista.map((m) => {
        const calc = calculados(m, ctx);
        const principal = m.data.lavg ? `Lavg ${m.data.lavg}` : m.data.aren ? `aren ${m.data.aren}` : m.data.tbn ? `tbn ${m.data.tbn} / tg ${m.data.tg || '?'}` : (m.data.valor || '');
        return (
          <div class={`item med ${aberta === m.id ? 'aberto' : ''}`} key={m.id}>
            <div class="item-topo" onClick={() => setAberta(aberta === m.id ? null : m.id)}>
              <span class="item-titulo"><Icone nome="regua" /> {m.data.agente} {principal && `· ${principal}`} {calc[0] && `· ${calc[0][0]} ${calc[0][1]}`}</span>
              <span class="item-acoes" onClick={(e) => e.stopPropagation()}>
                <button type="button" class="mini perigo" onClick={() => remover(m)}>✕</button>
              </span>
            </div>
            {aberta === m.id && (
              <div class="item-corpo">
                <label class="campo"><span class="rotulo">Equipamento</span>
                  <select value={m.data.equipamentoId || ''} onChange={(e) => salvar(m.id, 'equipamentoId', e.currentTarget.value)}>
                    <option value="">—</option>
                    {equip.map((e) => <option value={e.id}>{e.data.nome} – {e.data.modelo} {e.data.serie ? `(série ${e.data.serie})` : ''}</option>)}
                  </select>
                </label>
                <div class="linha2">
                  <Campos rec={m} campos={(CAMPOS_MEDICAO[m.data.agente] || CAMPOS_MEDICAO.Outro)} />
                  <Campos rec={m} campos={CAMPOS_MEDICAO_COMUNS.slice(0, 2)} />
                </div>
                {m.data.agente === 'Agente químico' && <QuimicoDoBanco m={m} />}
                {calc.length > 0 && (
                  <div class="calculos">
                    {calc.map(([r, v, f]) => <div><b>{r}:</b> {v} {f && <small>({f})</small>}</div>)}
                  </div>
                )}
                <Campos rec={m} campos={CAMPOS_MEDICAO_COMUNS.slice(2)} />
                {caso && (m.data.agente === 'Ruído' || /corpo inteiro/.test(m.data.agente || '')) && (
                  m.data.paradigmaId
                    ? <p class="ok-msg">✓ Incluída no banco de paradigmas. <a href="#/paradigmas/veiculos">Ver</a></p>
                    : <button type="button" class="mini" onClick={async () => {
                      const r = await promoverMedicao(caso, m, equip.find((e) => e.id === m.data.equipamentoId));
                      avisarAlteracao();
                      avisar(`Incluída no banco de paradigmas como ${r.data.codigo} (situação "Revisar"). Complete marca, modelo, família e características em Bases técnicas → Veículos.`);
                    }}><Icone nome="mais" /> Incluir no banco de paradigmas</button>
                )}
              </div>
            )}
          </div>
        );
      })}
      <div class="chips add-med">
        {AGENTES_MEDICAO.map((a) => <button type="button" class="chip" onClick={() => nova(a)}>＋ {a.replace(' de corpo inteiro', '').replace(' de mãos e braços', '')}</button>)}
      </div>
    </div>
  );
}

// Confere início, término e local da diligência pelos horários das medições e das fotos
// Diligência com uma aba por vistoria (1ª, 2ª…): a 2ª em diante tem os mesmos campos e o "o que foi feito nesta vistoria".
function Diligencia({ rec, iniciar, pegarGps, gpsMsg, soEntrevista = false }) {
  const c = rec.data;
  // caso de motorista / operador (veículo paradigma na diligência)
  const ehMotoristaCaso = c.penosidade === 'Sim' || (c.objeto || []).includes('Penosidade (motorista)') || /motorist|cobrador|caminh|[ôo]nibus|operador de m[áa]quin|tratorist/i.test(`${c.funcoes || ''}`);
  const qtd = qtdVistorias(c);
  const [sel, setSel] = useState(qtd);
  const n = Math.min(sel, qtd);
  const k = (campo) => chaveVistoria(n, campo);
  // judicial: diligência; extrajudicial: vistoria
  const termoV = termoDiligencia(c).toLowerCase();
  const titulo = soEntrevista ? 'Entrevista – data e horário' : ehEntrevistaMotorista(c) ? `Entrevista / ${termoV}` : termoDiligencia(c);
  const novaVistoria = async () => {
    const m = qtd + 1;
    const mud = { vistoriasQtd: String(m) };
    // local e endereço costumam ser os mesmos; ficam preenchidos para editar
    if (c.vistoriaLocal) mud[chaveVistoria(m, 'Local')] = c.vistoriaLocal;
    if (c.vistoriaEndereco) mud[chaveVistoria(m, 'Endereco')] = c.vistoriaEndereco;
    await updateFields(rec.id, mud);
    avisarAlteracao();
    setSel(m);
  };
  const excluirUltima = async () => {
    if (qtd < 2 || n !== qtd) return;
    if (!await confirmar(`Excluir a ${qtd}ª vistoria e apagar os dados dela (data, horários, presentes, condições)? Medições e fotos continuam no caso.`)) return;
    const mud = { vistoriasQtd: String(qtd - 1) };
    for (const campo of CAMPOS_VISTORIA) mud[chaveVistoria(qtd, campo)] = '';
    await updateFields(rec.id, mud);
    // os áudios dessa vistoria vão para a lixeira (não reaparecem numa próxima "nova vistoria")
    const aud = (await db.records.where('[caseId+kind]').equals([rec.id, 'anexo']).toArray()).filter((r) => !r.deleted && r.data.descricao === DESC_AUDIO && String(r.data.vistoria) === String(qtd));
    for (const a of aud) await softDelete(a.id);
    avisarAlteracao();
    setSel(qtd - 1);
  };
  // termo de presença da vistoria aberta (o gerador usa a vistoria mais recente com data)
  const termo = async () => {
    try { const r = await termoPresenca(rec.id); baixarArquivo(r.blob, r.nome); } catch (e) { avisar(`Não foi possível gerar o termo: ${e.message || e}`); }
  };
  const anterior = n > 1 ? String(c[chaveVistoria(n - 1, 'Presentes')] || '').trim() : '';
  const lista = vistoriasDoCaso(c);
  const resumo = (v) => [v.data && v.data.split('-').reverse().join('/'), v.inicio && `${v.inicio}${v.fim ? `–${v.fim}` : ''}`].filter(Boolean).join(' · ');
  return (
    <section class="bloco largo">
      <div class="linha-botoes entre">
        <h3>{titulo}</h3>
        {!c[k('Data')] && !soEntrevista && <button type="button" class="primario" onClick={() => iniciar(n)}>▶ Iniciar {qtd > 1 ? `a ${n}ª ${termoV}` : `a ${termoV}`} agora</button>}
      </div>
      <p class="dica">{soEntrevista ? 'Marque a data e o horário da entrevista; ao começar, registre o início, e ao terminar, o término.' : `Ao chegar ao local, toque em "Iniciar": o app grava a data, a hora e o GPS. Registre os presentes e as condições do dia; ao sair, encerre a ${termoV}.`}</p>
      <div class="abas-vistoria" role="tablist">
        {Array.from({ length: qtd }, (_, i) => i + 1).map((i) => {
          const v = lista.find((x) => x.n === i) || { data: c[chaveVistoria(i, 'Data')], inicio: c[chaveVistoria(i, 'Inicio')] };
          return (
            <button type="button" role="tab" aria-selected={i === n} class={`aba-vistoria ${i === n ? 'ativa' : ''}`} onClick={() => setSel(i)}>
              <b>{i}ª {soEntrevista ? 'entrevista' : termoV}</b><small>{resumo(v) || (i === 1 && c.dataDiligencia ? `agendada: ${c.dataDiligencia.split('-').reverse().join('/')}${c.horaDiligencia ? ` ${c.horaDiligencia}` : ''}` : 'sem data')}</small>
            </button>
          );
        })}
        <button type="button" class="aba-vistoria nova" onClick={novaVistoria}>＋ {soEntrevista ? 'Nova entrevista' : `Nova ${termoV}`}<small>{soEntrevista ? 'retorno com o segurado' : `2ª ${termoV.toLowerCase()}, continuação`}</small></button>
      </div>
      <div class="vistoria-corpo" key={`vistoria-${n}`}>
      {n > 1 && (
        <TF rec={rec} k={k('Objetivo')} label="O que foi feito nesta vistoria (continuação, pendências da anterior, novos postos ou medições)" area rows={3} />
      )}
      <div class="linha3">
        <div class="com-botao"><TF rec={rec} k={k('Data')} label="Data" type="date" />
          <button type="button" class="mini" onClick={() => salvar(rec.id, k('Data'), hojeIso())}>Hoje</button></div>
        <div class="com-botao"><TF rec={rec} k={k('Inicio')} label="Início" type="time" />
          <button type="button" class="mini" onClick={() => salvar(rec.id, k('Inicio'), agoraHM())}>Agora</button></div>
        <div class="com-botao"><TF rec={rec} k={k('Fim')} label="Término" type="time" />
          <button type="button" class="mini" onClick={() => salvar(rec.id, k('Fim'), agoraHM())}>Agora</button></div>
      </div>
      {c[k('Data')] === hojeIso() && !c[k('Fim')] && <EncerrarVistoria rec={rec} k={k} />}
      {!soEntrevista && <><div class="linha2">
        <TF rec={rec} k={k('Local')} label={n > 1 ? 'Local (empresa / unidade) – em branco = o da 1ª vistoria' : 'Local (empresa / unidade)'} />
        <TF rec={rec} k={k('Endereco')} label="Endereço" />
      </div>
      {/* veículo/equipamento paradigma da diligência: vai para a petição de agendamento e para o laudo (motorista,
          operador; ou quando a extração dos autos já o trouxe) */}
      {n === 1 && (String(c.vistoriaVeiculo || '').trim() || ehMotoristaCaso) && <TF rec={rec} k="vistoriaVeiculo" label="Veículo / equipamento paradigma da diligência (marca, modelo, ano, placa) – o efetivamente avaliado" />}
      <TF rec={rec} k={k('Presentes')} label="Pessoas presentes (nome – função – quem representa)" area rows={3} />
      {n > 1 && anterior && !String(c[k('Presentes')] || '').trim() && (
        <div class="linha-botoes"><button type="button" class="mini" onClick={async () => { await salvar(rec.id, k('Presentes'), anterior); avisarAlteracao(); }}>
          Copiar os presentes da {n - 1}ª vistoria</button><small class="dica">depois, ajuste quem não veio ou quem chegou</small></div>
      )}
      {n === 1 && c.papel === 'Perito do Juízo' && <TF rec={rec} k="vistoriaIntimacao" label='Comunicação da data às partes (art. 474 do CPC) – ex.: "intimação do evento 52, de 10/10/2026"' />}
      {n === 1 && <EquipamentosCaso rec={rec} titulo="Equipamentos utilizados" />}
      </>}
      {n > 1 && <p class="dica">Os equipamentos ficam na 1ª vistoria e valem para o caso todo. Medições e fotos ficam nos postos, com a data de cada uma.</p>}
      <details class="opcoes-caso" open={!!String(c[k('Gps')] || c[k('Condicoes')] || '').trim()}>
        <summary>{soEntrevista ? 'Áudio e transcrição da entrevista' : `GPS, condições do dia e áudio da ${termoV}`}{String(c[k('Gps')] || '').trim() ? ` · GPS ${c[k('Gps')]}` : ''}</summary>
        {!soEntrevista && <><div class="com-botao"><TF rec={rec} k={k('Gps')} label="Coordenadas GPS" />
          <button type="button" class="mini" onClick={() => pegarGps(n)}><Icone nome="pin" /> GPS</button></div>
        {n === 1 && <HorariosPelasEvidencias rec={rec} />}
        <TF rec={rec} k={k('Condicoes')} label="Condições do dia (produção normal?, clima, paradas)" area rows={2} /></>}
        <AudioVistoria rec={rec} n={n} key={`audio-${n}`} />
        <p class="dica">Para ditar, use o microfone do teclado do tablet. Tudo é gravado automaticamente enquanto você digita.</p>
      </details>
      {gpsMsg && <small class={/^Não/.test(gpsMsg) ? "erro-msg" : "dica"} role="status">{gpsMsg}</small>}
      <div class="linha-botoes">
        {!/Assistente técnico/i.test(c.papel || '') && !soEntrevista && <button type="button" class="mini" onClick={termo}><Icone nome="doc" /> Termo de presença da {n}ª {termoV}</button>}
        {n > 1 && n === qtd && <button type="button" class="mini perigo" onClick={excluirUltima}>Excluir a {n}ª vistoria</button>}
      </div>
      </div>
    </section>
  );
}

// ---------- Áudio da vistoria: gravação (arquivo) e ditado com transcrição (texto) ----------
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
// áudio do caso: do aparelho ou da nuvem; erro com a explicação de onde ele está
const MSG_AUDIO_NUVEM = (a) => (a.data.nuvem === 'recusado'
  ? 'Este áudio não subiu para a nuvem: as regras do Firebase Storage recusaram o arquivo de áudio. Publique as regras novas (firebase/storage.rules) e, no aparelho em que ele foi gravado, toque em "Sincronizar agora". Até lá, ele só abre nesse aparelho.'
  : 'Este áudio ainda não chegou à nuvem: está no aparelho em que foi gravado, aguardando envio. Abra o app nesse aparelho com internet (Configurações → Nuvem → "Sincronizar agora") e tente de novo.');
async function blobDoAudio(a) {
  try { return await obterAnexo(a.id); } catch (err) {
    if (/object-not-found/.test(String(err.code || err.message))) throw new Error(MSG_AUDIO_NUVEM(a));
    throw err;
  }
}
async function baixarAudio(a, setMsg) {
  try { baixarArquivo(await blobDoAudio(a), a.data.nome || 'gravacao.webm'); } catch (err) { setMsg(err.message || String(err)); }
}
// transcreve com o Gemini (converte em MP3 antes) e guarda a transcrição na própria gravação
async function transcreverGravacao(a, setMsg) {
  try {
    const { temGemini, transcreverAudio } = await import('../gemini.js');
    if (!temGemini()) { setMsg('Configure a chave do Gemini em Configurações → Gemini (transcrição).'); return; }
    const original = await blobDoAudio(a);
    // formatos que o Gemini aceita direto (MP3, OGG/Opus do WhatsApp, WAV, FLAC, AAC): vão sem conversão
    const tipo = String(original.type || a.data.tipo || '').toLowerCase();
    let audio = original, nome = a.data.nome || 'gravacao';
    if (!/mpeg|mp3|ogg|opus|wav|flac|aac/.test(tipo) && !/\.(mp3|ogg|opus|wav|flac|aac)$/i.test(nome)) {
      setMsg('Convertendo para MP3… 0 %');
      const { paraMp3 } = await import('../mp3.js');
      audio = await paraMp3(original, { onProgresso: (f) => setMsg(`Convertendo para MP3… ${Math.round(f * 100)} %`) });
      nome = String(nome).replace(/\.[^.]+$/, '') + '.mp3';
    } else if (!tipo) audio = new Blob([original], { type: /\.opus$|\.ogg$/i.test(nome) ? 'audio/ogg' : /\.wav$/i.test(nome) ? 'audio/wav' : /\.flac$/i.test(nome) ? 'audio/flac' : /\.aac$/i.test(nome) ? 'audio/aac' : 'audio/mpeg' });
    const caso = await db.records.get(a.caseId);
    const perfil = ((await db.records.get('perfil')) || {}).data || {};
    const r = await transcreverAudio(audio, { nome, onEtapa: setMsg, perito: perfil.nome || '', segurado: caso?.data?.autorNome || '' });
    await updateFields(a.id, { transcricao: r.texto, transcritoEm: new Date().toISOString(), transcritoPor: r.modelo });
    avisarAlteracao();
    setMsg(`✓ Transcrição pronta (${r.modelo})${r.cortado ? ' – ATENÇÃO: a resposta foi cortada no limite de tamanho; confira o fim' : ''}. Ela já entra nas anotações enviadas ao Claude.`);
  } catch (err) { setMsg(`Não foi possível transcrever: ${err.message || err}`); }
}
// converte para MP3 no aparelho e baixa (para transcrever no Gemini ou em outro programa)
async function baixarMp3(a, setMsg) {
  try {
    setMsg('Convertendo para MP3… 0 %');
    const { paraMp3 } = await import('../mp3.js');
    const mp3 = await paraMp3(await blobDoAudio(a), { onProgresso: (f) => setMsg(`Convertendo para MP3… ${Math.round(f * 100)} %`) });
    baixarArquivo(mp3, String(a.data.nome || 'gravacao').replace(/\.[^.]+$/, '') + '.mp3');
    setMsg(`✓ MP3 baixado (${String((mp3.size / 1048576).toFixed(1)).replace('.', ',')} MB).`);
  } catch (err) { setMsg(`Não foi possível converter: ${err.message || err}`); }
}

// gravações do caso (entrevista online e vistorias), com ouvir e baixar (para transcrever fora do app)
function GravacoesDoCaso({ rec }) {
  const audios = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'anexo']).toArray())
    .filter((r) => !r.deleted && r.data.descricao === DESC_AUDIO).sort((a, b) => b.createdAt - a.createdAt), [rec.id], []);
  const [urls, setUrls] = useState({});
  const [msg, setMsg] = useState('');
  useEffect(() => () => Object.values(urls).forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const ouvir = async (a) => { try { const u = URL.createObjectURL(await blobDoAudio(a)); setUrls((x) => ({ ...x, [a.id]: u })); } catch (err) { setMsg(err.message || String(err)); } };
  // áudios de fora do app: respostas por WhatsApp (.opus/.ogg), gravação do celular (.m4a), gravação do Meet (.mp4)
  const importar = async (e) => {
    const arqs = [...e.currentTarget.files]; e.currentTarget.value = '';
    for (const f of arqs) {
      const id = await guardarAnexo(f, DESC_AUDIO, rec.id);
      await updateFields(id, { vistoria: '1', origem: 'importado', tipo: f.type || '' });
    }
    avisarAlteracao();
    setMsg(arqs.length ? `✓ ${arqs.length} áudio(s) importado(s). Toque em "📝 Transcrever com o Gemini" em cada um.` : '');
  };
  return (
    <div class="campo gravacoes-caso">
      <span class="rotulo">Gravações deste caso <span class="contador">{audios.length}</span></span>
      <label class="botao-arquivo mini">＋ Importar áudio (WhatsApp, celular, Meet)<input type="file" multiple hidden accept="audio/*,video/mp4,.opus,.ogg,.m4a,.mp3,.wav,.aac,.flac" onChange={importar} /></label>
      {audios.map((a) => (
        <div class="audio-item" key={a.id}>
          <span><b>{a.data.nome || 'gravação'}</b><br /><small>{a.data.duracaoSeg ? `${mmss(a.data.duracaoSeg)} · ` : ''}{String((Number(a.data.tamanho || 0) / 1048576).toFixed(1)).replace('.', ',')} MB{a.data.soLocal ? ' · só no aparelho em que foi gravada' : ''}</small></span>
          {urls[a.id] ? <audio id={`aud-${a.id}`} controls src={urls[a.id]} preload="metadata" /> : <button type="button" class="mini" onClick={() => ouvir(a)}>▶ Ouvir</button>}
          <button type="button" class="mini" onClick={() => transcreverGravacao(a, setMsg)}>📝 {a.data.transcricao ? 'Transcrever de novo' : 'Transcrever com o Gemini'}</button>
          <button type="button" class="mini sec" onClick={() => baixarMp3(a, setMsg)}>⬇ MP3</button>
          <button type="button" class="mini sec" onClick={() => baixarAudio(a, setMsg)}>⬇ Original</button>
          {a.data.transcricao && <details class="transcricao-gravacao"><summary>Transcrição ({new Date(a.data.transcritoEm).toLocaleString('pt-BR')}{a.data.transcritoPor ? ` · ${a.data.transcritoPor}` : ''})</summary><pre class="transcricao-viva">{a.data.transcricao}</pre>
            <button type="button" class="mini sec" onClick={async () => { try { await navigator.clipboard.writeText(a.data.transcricao); setMsg('✓ Transcrição copiada.'); } catch { setMsg('Não foi possível copiar.'); } }}>Copiar</button></details>}
        </div>
      ))}
      <PerguntaGravacoes audios={audios} urls={urls} ouvir={ouvir} />
      <small class="dica">Toque em "📝 Transcrever com o Gemini" (chave em Configurações → Gemini): a transcrição fica guardada na gravação e entra sozinha nas anotações enviadas ao Claude, no quadro "Depois". Sem a chave: baixe o MP3 e envie ao Gemini pelo site.</small>
      {msg && <small class={msg.startsWith('✓') || msg.startsWith('Convertendo') ? 'dica' : 'aviso-txt'}>{msg}</small>}
    </div>
  );
}

function AudioVistoria({ rec, n }) {
  const c = rec.data;
  const kT = chaveVistoria(n, 'Transcricao');
  const audios = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'anexo']).toArray())
    .filter((r) => !r.deleted && r.data.descricao === DESC_AUDIO && String(r.data.vistoria || '1') === String(n))
    .sort((a, b) => a.createdAt - b.createdAt), [rec.id, n], []);
  const [grav, setGrav] = useState(estadoGravador());
  const [seg, setSeg] = useState(0);
  const [dit, setDit] = useState(null); // reconhecedor de fala ativo
  const [parcial, setParcial] = useState('');
  const [msg, setMsg] = useState('');
  const [urls, setUrls] = useState({});
  // a gravação vive fora da tela (src/gravador.js): continua se trocar de aba; aqui só se acompanha
  useEffect(() => ouvirGravador(setGrav), []);
  const gravandoAqui = grav.gravando && grav.caseId === rec.id && grav.n === n;
  useEffect(() => {
    if (!gravandoAqui) return undefined;
    const t = setInterval(() => setSeg((Date.now() - grav.inicio) / 1000), 500);
    const sair = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', sair);
    return () => { clearInterval(t); window.removeEventListener('beforeunload', sair); };
  }, [gravandoAqui, grav.inicio]);
  // ao sair da tela, só o ditado é encerrado (a gravação continua)
  const vivo = useRef({});
  vivo.current = { dit };
  useEffect(() => () => { try { vivo.current.dit?.parar(); } catch { /* já parado */ } }, []);
  useEffect(() => () => Object.values(urls).forEach((u) => URL.revokeObjectURL(u)), [urls]);

  const gravar = async () => {
    setMsg('');
    if (grav.gravando) { setMsg('Já há uma gravação em andamento (veja a barra no topo).'); return; }
    if (!await confirmar('Antes de gravar, avise os presentes de que a diligência será gravada (e registre isso nas condições do dia). Começar a gravação?')) return;
    try { await iniciarGravacao(rec.id, n); setSeg(0); } catch (err) { setMsg(`Não foi possível gravar: ${err.message || err}`); }
  };
  const pararGravacao = async () => {
    let r;
    try { r = await pararGravador(); } catch (e) { setMsg(e.message); return; }
    avisarAlteracao();
    setMsg(r ? `✓ Áudio salvo (${mmss(r.seg)}, ${String(r.mb.toFixed(1)).replace('.', ',')} MB).` : 'A gravação ficou vazia.');
  };

  const ditar = () => {
    setMsg('');
    if (!SR) { setMsg('A transcrição ao vivo não está disponível neste navegador (use o Chrome no tablet ou no PC).'); return; }
    const r = new SR();
    r.lang = 'pt-BR'; r.continuous = true; r.interimResults = true;
    let ativo = true;
    r.onresult = async (e) => {
      let fim = '', meio = '';
      for (let i = e.resultIndex; i < e.results.length; i++) (e.results[i].isFinal ? (fim += e.results[i][0].transcript) : (meio += e.results[i][0].transcript));
      setParcial(meio);
      if (fim.trim()) {
        const atual = String((await db.records.get(rec.id))?.data?.[kT] || '');
        const linha = `[${new Date().toTimeString().slice(0, 5)}] ${fim.trim()}`;
        await salvar(rec.id, kT, atual ? `${atual}\n${linha}` : linha);
      }
    };
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      setMsg(e.error === 'audio-capture' ? 'O microfone está em uso (por exemplo, pela gravação). Pare a gravação para ditar, ou grave e transcreva depois.'
        : e.error === 'not-allowed' ? 'Permissão do microfone negada.' : e.error === 'network' ? 'A transcrição precisa de internet.' : `Transcrição: ${e.error}`);
      ativo = false;
    };
    // o reconhecedor para sozinho após silêncio: reinicia enquanto o ditado estiver ligado
    r.onend = () => { if (ativo) { try { r.start(); } catch { /* reinício */ } } else { setDit(null); setParcial(''); avisarAlteracao(); } };
    r.parar = () => { ativo = false; r.stop(); };
    try { r.start(); setDit(r); } catch (err) { setMsg(String(err.message || err)); }
  };
  const pararDitado = () => { dit?.parar(); setDit(null); setParcial(''); avisarAlteracao(); };

  const ouvir = async (a) => {
    try { const u = URL.createObjectURL(await blobDoAudio(a)); setUrls((x) => ({ ...x, [a.id]: u })); setMsg(''); } catch (err) { setMsg(err.message || String(err)); }
  };
  const remover = async (a) => {
    if (!await confirmar(`Mover o áudio "${a.data.nome}" para a lixeira?`)) return;
    await softDelete(a.id); avisarAlteracao();
  };

  return (
    <div class="campo audio-vistoria">
      <span class="rotulo">Áudio e transcrição da {n}ª vistoria</span>
      <div class="linha-botoes">
        {!gravandoAqui ? <button type="button" class="sec" onClick={gravar}>● Gravar áudio</button>
          : <button type="button" class="perigo" onClick={pararGravacao}>■ Parar e salvar ({mmss(seg)})</button>}
        {!dit ? <button type="button" class="sec" onClick={ditar}>🎙 Ditar / transcrever ao vivo</button>
          : <button type="button" class="perigo" onClick={pararDitado}>■ Parar o ditado</button>}
      </div>
      {gravandoAqui && <small class="gravando">● Gravando… pode trocar de aba; não feche o app.</small>}
      {dit && <small class="gravando">🎙 Ouvindo… {parcial && <em>{parcial}</em>}</small>}
      {msg && <small class="dica">{msg}</small>}
      {audios.map((a) => (
        <div class="audio-item" key={a.id}>
          <span>{a.data.inicioGravacao ? `${a.data.inicioGravacao} · ` : ''}{a.data.duracaoSeg ? mmss(a.data.duracaoSeg) : ''} · {String((Number(a.data.tamanho || 0) / 1048576).toFixed(1)).replace('.', ',')} MB{a.data.soLocal ? ' · só no aparelho em que foi gravado' : a.data.nuvem === 'recusado' ? ' · não subiu (regras do Storage)' : ''}</span>
          {urls[a.id] ? <audio controls src={urls[a.id]} preload="metadata" /> : <button type="button" class="mini" onClick={() => ouvir(a)}>▶ Ouvir</button>}
          <button type="button" class="mini" onClick={() => transcreverGravacao(a, setMsg)}>📝 {a.data.transcricao ? 'Transcrever de novo' : 'Transcrever (Gemini)'}</button>
          <button type="button" class="mini sec" onClick={() => baixarMp3(a, setMsg)}>⬇ MP3</button>
          <button type="button" class="mini sec" onClick={() => baixarAudio(a, setMsg)}>⬇ Original</button>
          <button type="button" class="mini perigo" onClick={() => remover(a)}>✕</button>
          {a.data.transcricao && <details class="transcricao-gravacao"><summary>Transcrição do Gemini ({new Date(a.data.transcritoEm).toLocaleString('pt-BR')})</summary><pre class="transcricao-viva">{a.data.transcricao}</pre></details>}
        </div>
      ))}
      {dit ? (
        <div class="campo"><span class="rotulo">Transcrição / ditado (para editar, pare o ditado)</span><pre class="transcricao-viva">{c[kT] || '…'}</pre></div>
      ) : <TF rec={rec} k={kT} label="Transcrição / ditado (cada trecho com o horário; revise antes de usar)" area rows={4} />}
    </div>
  );
}

function HorariosPelasEvidencias({ rec }) {
  const ev = useLive(() => evidenciasDaDiligencia(rec.id, rec.data.vistoriaData || ''),
    [rec.id, rec.data.vistoriaData, rec.updatedAt], null);
  const [msg, setMsg] = useState('');
  if (!ev || (!ev.fotos && !ev.medicoes)) return null;
  const c = rec.data;
  const datasVist = vistoriasDoCaso(c).map((v) => v.data);
  const outras = ev.outrasDatas.filter((d) => !datasVist.includes(d));
  const difere = (ev.inicio && c.vistoriaInicio && ev.inicio < c.vistoriaInicio) || (ev.fim && c.vistoriaFim && ev.fim > c.vistoriaFim);
  const falta = (ev.inicio && !c.vistoriaInicio) || (ev.fim && !c.vistoriaFim) || (ev.gps && !c.vistoriaGps) || (ev.data && !c.vistoriaData);
  const usar = async (substituir) => {
    const m = await aplicarEvidencias(rec, ev, { substituir });
    avisarAlteracao();
    setMsg(Object.keys(m).length ? '✓ Diligência ajustada.' : 'Nada a ajustar.');
  };
  return (
    <div class={`evidencias ${difere ? 'alerta' : ''}`}>
      <b>Horários registrados {ev.data ? `em ${ev.data.split('-').reverse().join('/')}` : ''}</b>
      <div>{ev.medicoes ? `Medições: ${ev.medDe || '?'} às ${ev.medAte || '?'} (${ev.medicoes})` : ''}
        {ev.fotos ? `${ev.medicoes ? ' · ' : ''}Fotos com data: ${ev.fotosDe} às ${ev.fotosAte} (${ev.fotos})` : ''}
        {ev.gps ? ` · GPS das fotos: ${ev.gps}` : ''}</div>
      {difere && <small class="alerta-txt">⚠ Há medição ou foto fora do horário informado da diligência ({c.vistoriaInicio || '?'} às {c.vistoriaFim || '?'}). Confira.</small>}
      {outras.length > 0 && <small class="alerta-txt">⚠ Também há fotos ou medições em outra(s) data(s): {outras.map((d) => d.split('-').reverse().join('/')).join(', ')}.</small>}
      <div class="linha-botoes">
        {falta && <button type="button" class="mini" onClick={() => usar(false)}>Preencher o que falta</button>}
        {difere && <button type="button" class="mini" onClick={() => usar(true)}>Usar {ev.inicio} às {ev.fim}</button>}
        {msg && <small>{msg}</small>}
      </div>
    </div>
  );
}

// Relatórios das medições (dosimetria, vibração, IBUTG, certificados): saem como apêndices do laudo
export function RelatoriosMedicao({ rec, desc = DESC_APENDICE, rotulo = 'Apêndice', titulo = 'Relatórios das medições (apêndices do laudo)', botao = '＋ Anexar relatório (PDF ou imagem)',
  dica = 'Anexe os relatórios exportados dos medidores (ruído, vibração, IBUTG) e os certificados de calibração, em PDF ou imagem. Cada arquivo sai no fim do laudo, do parecer ou do LTCAT como Apêndice A, B, C…, com todas as páginas.' }) {
  const lista = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'anexo']).toArray())
    .filter((r) => !r.deleted && r.data.descricao === desc)
    .sort((a, b) => (Number(a.data.ordem) || 0) - (Number(b.data.ordem) || 0) || a.createdAt - b.createdAt), [rec.id], []);
  const [msg, setMsg] = useState('');
  const anexar = async (e) => {
    const arqs = [...e.currentTarget.files];
    e.currentTarget.value = '';
    let ordem = lista.length; let repetidos = 0;
    for (const f of arqs) {
      const { id, situacao } = await guardarAnexoSemRepetir(f, desc, rec.id);
      if (situacao !== 'novo') { repetidos += 1; continue; }
      ordem += 1;
      await updateFields(id, { titulo: desc === DESC_APENDICE ? tituloSugerido(f.name) : f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim(), ordem });
    }
    avisarAlteracao();
    setMsg(`${arqs.some((f) => f.size > LIMITE_NUVEM) ? 'Arquivo com mais de 39 MB: fica só neste aparelho.' : `${arqs.length - repetidos} arquivo(s) anexado(s). Ajuste o título de cada ${rotulo.toLowerCase()}.`}${repetidos ? ` ${repetidos} já estava(m) no caso e não foi(ram) repetido(s).` : ''}`);
  };
  const abrir = async (r) => { try { window.open(URL.createObjectURL(await obterAnexo(r.id)), '_blank'); } catch (err) { setMsg(err.message); } };
  const remover = async (r) => { if (await confirmar(`Remover "${r.data.nome}"?`)) { await softDelete(r.id); avisarAlteracao(); } };
  const mover = async (i, dir) => {
    const nova = [...lista]; const j = i + dir;
    if (j < 0 || j >= nova.length) return;
    [nova[i], nova[j]] = [nova[j], nova[i]];
    for (let k = 0; k < nova.length; k++) await updateFields(nova[k].id, { ordem: k + 1 });
    avisarAlteracao();
  };
  return (
    <section class={titulo ? 'bloco largo' : 'largo'}>
      {titulo && <h3>{titulo}</h3>}
      {titulo && <p class="dica">{dica}</p>}
      {lista.map((r, i) => (
        <div class="linha-arquivo quebra">
          <b>{rotulo} {LETRAS[i]}</b>
          <input type="text" class="cresce" value={r.data.titulo || r.data.nome}
            onChange={async (e) => { await updateFields(r.id, { titulo: e.currentTarget.value }); avisarAlteracao(); }} />
          <small>{r.data.nome}{r.data.soLocal ? ' · só neste aparelho' : ''}</small>
          <span>
            <button type="button" class="mini" onClick={() => mover(i, -1)} disabled={i === 0}>▲</button>{' '}
            <button type="button" class="mini" onClick={() => mover(i, 1)} disabled={i === lista.length - 1}>▼</button>{' '}
            <button type="button" class="mini" onClick={() => abrir(r)}>Abrir</button>{' '}
            <button type="button" class="mini perigo" onClick={() => remover(r)}>✕</button>
          </span>
        </div>
      ))}
      <label class="botao-arquivo">{botao}<input type="file" accept="application/pdf,.pdf,image/*" multiple hidden onChange={anexar} /></label>
      {msg && <p class="alerta-txt">{msg}</p>}
      {desc === DESC_APENDICE && lista.length > 0 && <LerMedicoesDosRelatorios rec={rec} lista={lista} />}
    </section>
  );
}

// Os apêndices só juntam as páginas ao laudo: os números (Lavg, NEN, aren, VDVR) vêm das medições cadastradas.
// Este botão manda os relatórios ao Claude e cadastra as medições nos postos (sem duplicar as já cadastradas).
function LerMedicoesDosRelatorios({ rec, lista }) {
  const alertas = String(rec.data.alertasRelatorios || '').split('\n').filter(Boolean);
  const nMed = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'medicao']).toArray()).filter((r) => !r.deleted).length, [rec.id], 0);
  return (
    <div class="ler-relatorios">
      {!nMed && <p class="alerta-txt">Os relatórios anexados só entram no fim do laudo como apêndices: os valores de ruído e vibração do laudo vêm das medições cadastradas nos postos, e ainda não há nenhuma. Use o botão abaixo para o Claude ler os relatórios e cadastrar as medições.</p>}
      {alertas.length > 0 && (
        <div class="evidencias alerta" role="status">
          <b>Avisos da leitura dos relatórios (discrepâncias com a vistoria: corrija o relatório ou o cadastro e leia de novo; tom do calibrador: já tirado do cálculo):</b>
          {alertas.map((a) => <span>{a}</span>)}
          <span class="linha-botoes"><button type="button" class="mini sec" onClick={async () => { await updateFields(rec.id, { alertasRelatorios: '' }); avisarAlteracao(); }}>Corrigido – limpar os alertas</button></span>
        </div>
      )}
      <BotaoClaudeDireto rotulo={`Ler as medições destes ${lista.length} relatório(s) com o Claude`} sec={nMed > 0}
        instrucao={() => promptRelatoriosMedicao(rec)}
        anexos={async () => [
          ...(await Promise.all(lista.map(async (r) => ({ blob: await obterAnexo(r.id), nome: r.data.titulo || r.data.nome, mime: r.data.mime || 'application/pdf' })))),
          // certificados sem a incerteza no cadastro: o Claude lê a incerteza expandida junto (se o PDF não abrir, segue sem ele)
          ...(await Promise.all((await certificadosSemIncerteza()).map(async (e) => {
            try { return { blob: await obterAnexo(e.anexo.id), nome: e.nomeArquivo, mime: e.anexo.data.mime || 'application/pdf' }; } catch { return null; }
          }))).filter(Boolean),
        ]}
        onResposta={async (t) => {
          const dadosIA = lerJsonIA(t);
          const r = await aplicarIA(rec.id, dadosIA, { substituir: false, criarPeriodos: false, atualizarMedicoes: true });
          // discrepâncias entre os relatórios e a vistoria: ficam no caso até você marcar como corrigidas
          let alertas = [];
          try { const b = t.match(/```(?:json)?\s*([\s\S]*?)```/i); const j = b ? b[1] : t; alertas = (JSON.parse(j.slice(j.indexOf('{'), j.lastIndexOf('}') + 1)).alertas || []).map(String).filter(Boolean); } catch { alertas = []; }
          alertas = [...alertas, ...(dadosIA.alertasCalibracao || [])];
          await updateFields(rec.id, { alertasRelatorios: alertas.join('\n') });
          const nInc = await salvarIncertezas(t);
          avisarAlteracao();
          return `${nInc ? `Incerteza do certificado gravada em ${nInc} equipamento(s) (Configurações → Equipamentos). ` : ''}${alertas.length ? `ATENÇÃO – ${alertas.length} discrepância(s) entre os relatórios e a vistoria (abaixo). ` : ''}${r.medicoes} medição(ões) nova(s)${r.medicoesAtualizadas ? ` e ${r.medicoesAtualizadas} atualizada(s) pela nova leitura` : ''}${r.postos ? ` em ${r.postos} posto(s)` : ''}. Confira em 2. Campo → Postos / atividades e marque, em cada posto, os vínculos que ele representa.`;
        }} />
    </div>
  );
}

// Perícia já feita e laudo por escrever: anotações do Google Keep, Word ou PDF -> instrução para o Claude -> JSON -> caso
// Revisão da coleta pelo Claude, ainda em campo: o que falta coletar, perguntas, requisitos das medições,
// inconsistências, quesitos sem elementos e fotos que faltam. A última revisão fica guardada no caso.
// "Encerrar vistoria": anota o término e pede ao Claude a revisão do que falta, antes de sair do local
function EncerrarVistoria({ rec, k }) {
  const [msg, setMsg] = useState('');
  const encerrar = async () => {
    // a revisão automática só no 1º encerramento (o término ainda vazio); depois, pelo botão "Revisar a coleta"
    const primeira = !String(rec.data[k('Fim')] || '').trim();
    if (primeira) await salvar(rec.id, k('Fim'), agoraHM());
    avisarAlteracao();
    if (!primeira) { setMsg('Término já anotado. Para uma nova revisão, use "Revisar a coleta com o Claude", no fim desta tela (só é enviada se algo mudou).'); return; }
    const r = await pedirRevisao(rec.id, 'encerramento da vistoria');
    setMsg(r === 'iniciada' ? 'Término anotado. O Claude está revisando a coleta; o resultado aparece em "Revisar a coleta com o Claude", no fim desta tela. Aguarde antes de sair do local.'
      : r === 'pendente' ? 'Término anotado. Sem conexão: a revisão do Claude roda quando a internet voltar (com o caso aberto no Campo). Confira a faixa "Falta coletar", no topo.'
        : 'Término anotado. Para a revisão do Claude, configure a chave em Configurações → Claude (API); confira a faixa "Falta coletar", no topo.');
  };
  return (
    <div class="linha-botoes">
      <button type="button" class="primario" onClick={encerrar}>■ Encerrar vistoria e revisar o que falta</button>
      {msg && <p class="ok-msg">{msg}</p>}
    </div>
  );
}

// botão da faixa "Falta coletar": pede a revisão do Claude a qualquer momento
function BotaoOQueFalta({ rec }) {
  const rod = rec.data.revisaoCampoRodando;
  const pend = rec.data.revisaoPendente;
  const [msg, setMsg] = useState('');
  if (!temClaude()) return null;
  const pedir = async () => {
    const r = await pedirRevisao(rec.id, 'pedido do perito');
    setMsg(r === 'pendente' ? 'Sem conexão: roda quando a internet voltar.' : '');
  };
  return (
    <div class="falta-claude">
      {rod?.em && Date.now() - new Date(rod.em) < 15 * 60000
        ? <small>⏳ O Claude está revisando a coleta ({rod.motivo})…</small>
        : <button type="button" class="mini" onClick={pedir}>🔎 O que falta? (Claude)</button>}
      {pend?.motivo && !rod?.em && <small class="aviso-txt"> Revisão pendente ({pend.motivo}){pend.erro ? ` – ${pend.erro}` : ' – roda quando houver conexão'}.</small>}
      {msg && <small class="aviso-txt"> {msg}</small>}
      {rec.data.revisaoCampo?.em && <small> · última revisão: <a href="#revisao-campo">{new Date(rec.data.revisaoCampo.em).toLocaleString('pt-BR')}</a></small>}
    </div>
  );
}

function RevisaoDaColeta({ rec }) {
  const [copiado, setCopiado] = useState('');
  const instrucao = async () => { const ro = await lerRoteiro(rec.id); return promptRevisaoCampo(rec.id, await pendenciasDoCaso(rec.id).catch(() => []), ro ? roteiroEmTexto(ro) : ''); };
  const copiar = async () => {
    try { await navigator.clipboard.writeText(await instrucao()); setCopiado('✓ Instrução copiada com os dados do caso. Cole no Claude (anexe os autos e os relatórios dos medidores, se quiser).'); }
    catch { setCopiado('Não foi possível copiar.'); }
  };
  const r = rec.data.revisaoCampo;
  const rod = rec.data.revisaoCampoRodando;
  const itens = r?.texto ? itensDaRevisao(r.texto) : [];
  const nItens = itens.filter((x) => x.tipo === 'item').length;
  const feitos = itens.filter((x) => x.tipo === 'item' && r.feitos?.[x.i]).length;
  return (
    <section class="bloco largo destaque" id="revisao-campo">
      <h3>Revisar a coleta com o Claude {nItens > 0 && <span class="contador">{feitos}/{nItens}</span>}</h3>
      <p class="dica">O Claude confere o que foi registrado (cadastro, entrevista, postos, medições, fotos, o roteiro "Falta coletar" e as pendências do app) contra {rec.data.tipoAtuacao === 'Extrajudicial' ? 'os documentos' : 'os autos'} e os quesitos, e diz o que ainda falta coletar, perguntar ou conferir. Roda sozinho ao importar as anotações e ao encerrar a vistoria; sem internet, roda quando a conexão voltar. Não redige o laudo nem conclui o enquadramento.</p>
      <div class="linha-botoes">
        {rod?.em && Date.now() - new Date(rod.em) < 15 * 60000
          ? <span class="dica">⏳ Revisando ({rod.motivo})…</span>
          : <button type="button" onClick={() => pedirRevisao(rec.id, 'pedido do perito')} disabled={!temClaude()}>🔎 Revisar a coleta agora</button>}
        {r?.semMudanca && new Date(r.semMudanca) > new Date(r.em) && !(rod?.em && Date.now() - new Date(rod.em) < 15 * 60000) && <span class="aviso-txt">Nada mudou desde a revisão de {new Date(r.em).toLocaleString('pt-BR')}: não foi enviada de novo (cada revisão é cobrada). <button type="button" class="mini sec" onClick={() => pedirRevisao(rec.id, 'pedido do perito', { forcar: true })}>Revisar mesmo assim</button></span>}
        {rec.data.revisaoErro?.erro && (!r?.em || new Date(rec.data.revisaoErro.em) > new Date(r.em)) && <span class="erro-msg">A última revisão não foi feita: {rec.data.revisaoErro.erro}</span>}
        {!temClaude() && <span class="aviso-txt">Configure a chave em <a href="#/config/claude">Configurações → Claude (API)</a>.</span>}
      </div>
      <ModoManual><div class="linha-botoes"><button type="button" class="sec" onClick={copiar}>Copiar instrução</button></div></ModoManual>
      {copiado && <p class="ok-msg">{copiado}</p>}
      {r?.texto && (
        <details open>
          <summary><b>Última revisão</b> <small class="dica">{new Date(r.em).toLocaleString('pt-BR')}{r.motivo ? ` · ${r.motivo}` : ''}</small>{r.cortada && <small class="aviso-txt"> · a resposta foi cortada no limite de tamanho: pode faltar o fim da lista</small>}</summary>
          <div class="linha-botoes"><button type="button" class="mini sec" onClick={async () => { const t = itensDaRevisao(r.texto).map((x) => (x.tipo === 'item' ? `${r.feitos?.[x.i] ? '[x]' : '[ ]'} ${x.t}` : x.tipo === 'titulo' ? `\n${x.t}` : x.t)).join('\n'); try { await navigator.clipboard.writeText(t); setCopiado('✓ Revisão copiada: cole no chat ou num documento.'); } catch { baixarArquivo(new Blob([t], { type: 'text/plain;charset=utf-8' }), 'Revisao_da_coleta.txt'); } }}>📋 Copiar a revisão</button></div>
          <div class="revisao-itens">
            {itens.map((x) => (x.tipo === 'item'
              ? <label class={`falta-item ${r.feitos?.[x.i] ? 'feito' : ''}`} key={x.i}><input type="checkbox" checked={!!r.feitos?.[x.i]} onChange={(e) => marcarItemRevisao(rec.id, x.i, e.currentTarget.checked)} /><span>{x.t}</span></label>
              : x.tipo === 'titulo' ? <p class="falta-grupo-tit" key={x.i}><b>{x.t}</b></p> : <p key={x.i}>{x.t}</p>))}
          </div>
        </details>
      )}
    </section>
  );
}

// Empresa similar (base técnica): posto medido de outro laudo usado como paradigma de um vínculo (empresa fechada)
function EmpresaSimilar({ rec }) {
  const pers = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'periodo']).toArray()).filter((r) => !r.deleted)
    .sort((a, b) => String(a.data.inicio || '').localeCompare(String(b.data.inicio || ''))), [rec.id], []);
  const base = useLive(async () => (await db.records.where('kind').equals('postoMedido').toArray()).filter((r) => !r.deleted && r.data.situacao !== 'NÃO USAR'), [], []);
  const [busca, setBusca] = useState('');
  const [vinc, setVinc] = useState('');
  const naoMot = pers.filter((r) => !ehVinculoMotorista(r));
  const ligados = similaresDoCaso(rec.data);
  const fechada = naoMot.some((r) => /fechad|extint|baixad|encerrad|n[ãa]o existe mais|inativ|fal[êe]ncia|falid/i.test(`${r.data.notas || ''} ${r.data.fonte || ''} ${r.data.empresa || ''}`));
  if (!naoMot.length || (!ligados.length && !fechada && !remota(rec.data))) return null;
  const porId = new Map(base.map((r) => [r.id, r]));
  const br = (iso) => String(iso || '').split('-').reverse().join('/');
  const nomeV = (id) => { const r = pers.find((p) => p.id === id); return r ? `${r.data.empresa || 'vínculo'} (${br(r.data.inicio)} a ${br(r.data.fim) || 'atual'})` : 'todo o caso'; };
  const termos = busca.toLowerCase().split(/\s+/).filter(Boolean);
  const achados = termos.length ? base.filter((r) => { const t = `${r.data.funcao} ${r.data.ramo} ${r.data.local} ${r.data.descricao}`.toLowerCase(); return termos.every((x) => t.includes(x)); }).slice(0, 12) : [];
  const ligar = async (id) => { await vincularSimilar(rec, id, vinc || naoMot[0].id); avisarAlteracao(); setBusca(''); };
  return (
    <details class="bloco largo recolhido" open={ligados.length > 0}>
      <summary><b>Empresa similar (base técnica)</b> <span class="contador">{ligados.length}</span> <small class="dica">empresa fechada: posto medido de outro laudo como paradigma</small></summary>
      {ligados.map((x) => { const r = porId.get(x.id); return (
        <div class="linha-arquivo" key={`${x.id}-${x.vinculo}`}>
          <span><b>{r ? r.data.funcao : '(posto removido da base)'}</b>{r?.data.local ? ` – ${r.data.local}` : ''}<br /><small>paradigma de: {nomeV(x.vinculo)}{r?.data.ruido ? ` · ruído: ${r.data.ruido.slice(0, 80)}` : ''}</small></span>
          <button type="button" class="mini perigo" onClick={async () => { await desvincularSimilar(rec, x.id, x.vinculo); avisarAlteracao(); }}>✕</button>
        </div>
      ); })}
      <div class="linha2">
        <label class="campo"><span class="rotulo">Vínculo</span>
          <select value={vinc || naoMot[0].id} onChange={(e) => setVinc(e.currentTarget.value)}>{naoMot.map((r) => <option value={r.id}>{nomeV(r.id)}</option>)}</select></label>
        <label class="campo"><span class="rotulo">Buscar na base (função, ramo, empresa)</span>
          <input value={busca} onInput={(e) => setBusca(e.currentTarget.value)} placeholder={base.length ? 'ex.: pneu, reciclagem, prensa' : 'base vazia: inclua laudos em Bases técnicas → Postos de trabalho'} /></label>
      </div>
      {achados.map((r) => (
        <div class="linha-arquivo" key={r.id}>
          <span><b>{r.data.funcao}</b> – {r.data.local}{r.data.dataMedicao ? ` (${r.data.dataMedicao})` : ''}<br /><small>{[r.data.ruido, r.data.outros].filter(Boolean).join(' · ').slice(0, 140)}</small></span>
          <button type="button" class="mini" onClick={() => ligar(r.id)}>＋ Usar</button>
        </div>
      ))}
      {termos.length > 0 && !achados.length && <small class="dica">Nenhum posto encontrado.</small>}
      <small class="dica">Os postos escolhidos vão para a instrução do Claude como paradigma do vínculo (similaridade), com o processo, as fontes e os resultados.</small>
    </details>
  );
}

// ---------- Entrevista online (Google Meet com o Gemini, ou WhatsApp) ----------
function BotaoModoOnline({ rec }) {
  return (
    <div class="linha-botoes"><button type="button" class="sec mini" onClick={async () => { await updateFields(rec.id, { entrevistaOnline: 'sim' }); avisarAlteracao(); }}>📞 Fazer a entrevista online (Meet ou WhatsApp)</button></div>
  );
}

function EntrevistaOnline({ rec, iniciar }) {
  const c = rec.data;
  const [grav, setGrav] = useState(estadoGravador());
  const [msg, setMsg] = useState('');
  const [seg, setSeg] = useState(0);
  useEffect(() => ouvirGravador(setGrav), []);
  const gravando = grav.gravando && grav.caseId === rec.id;
  useEffect(() => {
    if (!gravando) return undefined;
    const t = setInterval(() => setSeg((Date.now() - grav.inicio) / 1000), 1000);
    return () => clearInterval(t);
  }, [gravando, grav.inicio]);
  const link = String(c.entrevistaLink || '').trim();
  const abrir = () => { const u = /^https?:/i.test(link) ? link : /^\+?[\d\s()-]{8,}$/.test(link) ? `https://wa.me/${link.replace(/\D/g, '')}` : `https://${link}`; window.open(u, '_blank', 'noopener'); };
  const comecar = async () => { if (!c.vistoriaData) await iniciar(1, { remoto: true }); };
  const gravarChamada = async () => {
    setMsg('');
    if (!await confirmar('Avise o segurado de que a entrevista será gravada. Na janela que abrir, escolha a ABA da chamada (Meet ou WhatsApp Web) e marque "Compartilhar áudio da guia". Começar?')) return;
    try {
      await comecar(); const g = await iniciarGravacao(rec.id, 1, { chamada: true }); setSeg(0);
      if (g?.semMic) setMsg('Atenção: o microfone não foi liberado – só a voz do segurado está sendo gravada. Libere o microfone no navegador e grave de novo, se quiser as perguntas na gravação.');
    } catch (e) { setMsg(`Não foi possível gravar a chamada: ${e.message || e}`); }
  };
  const parar = async () => {
    let r;
    try { r = await pararGravador(); } catch (e) { setMsg(e.message); return; }
    avisarAlteracao();
    setMsg(r ? `✓ Gravação da chamada salva no caso (${mmss(r.seg)}).` : 'A gravação ficou vazia.');
  };
  const sair = async () => { await updateFields(rec.id, { entrevistaOnline: '' }); avisarAlteracao(); };
  // antes da chamada: a lista de documentos para o segurado mandar (WhatsApp com o número do campo acima, ou copiada)
  const pedirDocs = async () => {
    const txt = `Olá${c.autorNome ? `, ${String(c.autorNome).split(' ')[0]}` : ''}! Para a avaliação, por favor me envie por aqui:\n- Extrato do CNIS (app Meu INSS → "Extrato de contribuição (CNIS)", em PDF);\n- Fotos de todas as páginas da Carteira de Trabalho com registros e anotações (e a CTPS digital, se houver vínculo recente);\n- PPP e laudos que a empresa tiver entregado;\n- Se foi motorista: fotos ou documentos dos veículos de cada época (CRLV, placa, modelo).\nObrigado!`;
    const num = link.replace(/\D/g, '');
    if (num.length >= 10 && !/^https?:/i.test(link)) { window.open(`https://wa.me/${num.length <= 11 ? `55${num}` : num}?text=${encodeURIComponent(txt)}`, '_blank', 'noopener'); return; }
    try { await navigator.clipboard.writeText(txt); setMsg('✓ Mensagem com a lista de documentos copiada: cole no WhatsApp do segurado.'); } catch { setMsg(txt); }
  };
  return (
    <section class="bloco largo destaque entrevista-online">
      <div class="linha-botoes entre">
        <h3>📞 Entrevista online</h3>
        {c.entrevistaOnline === 'sim' && <button type="button" class="sec mini" onClick={sair}>Sair do modo online</button>}
      </div>
      <ol class="passos-online">
        <li><b>Antes:</b> {c.vistoriaData ? `iniciada em ${c.vistoriaData.split('-').reverse().join('/')}${c.vistoriaInicio ? ` às ${c.vistoriaInicio}` : ''}.` : <button type="button" class="mini" onClick={comecar}>▶ Registrar data e hora de início</button>}
          <div class="com-botao"><TF rec={rec} k="entrevistaLink" label="Link do Meet ou número do WhatsApp" />
            <button type="button" class="mini" disabled={!link} onClick={abrir}>Abrir</button></div>
          <small class="dica">No Meet: Atividades → ligue "Tomar notas com o Gemini" e a Transcrição. Avise o segurado de que a conversa será transcrita.</small>
          <div class="linha-botoes"><button type="button" class="mini sec" onClick={pedirDocs}>📄 Pedir documentos ao segurado (WhatsApp)</button></div>
        </li>
        <li><b>Durante:</b> faça as perguntas do roteiro abaixo, vínculo por vínculo, e marque o que for respondido.{temClaude() ? ' Antes de desligar, toque em "🔎 O que falta? (Claude)", na faixa do topo.' : ''}
          {!podeGravarChamada() && <small class="dica"> {motivoSemGravarChamada()}</small>}
          {podeGravarChamada() && (
            <div class="linha-botoes">
              {!gravando ? <button type="button" class="sec" onClick={gravarChamada}>⏺ Gravar a chamada (áudio da aba + microfone)</button>
                : <button type="button" class="perigo" onClick={parar}>■ Parar e salvar a gravação ({mmss(seg)})</button>}
            </div>
          )}
          {msg && <p class={msg.startsWith('✓') ? 'ok-msg' : 'erro-msg'}>{msg}</p>}
          <GravacoesDoCaso rec={rec} />
        </li>
      </ol>
      <RoteiroPerguntas rec={rec} />
      <p><b>Depois:</b> traga as anotações do Gemini para o app.</p>
      <AnotacoesDiligencia rec={rec} meet />
    </section>
  );
}

// Roteiro de perguntas da entrevista: por vínculo (atividade e época), da profissão e as abertas da última revisão
export function RoteiroPerguntas({ rec, janela = false }) {
  const c = rec.data;
  const ps = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'periodo']).toArray()).filter((r) => !r.deleted), [rec.id], []);
  const roteiro = useLive(() => lerRoteiro(rec.id), [rec.id], null);
  const marcas = c.roteiroCampo && typeof c.roteiroCampo === 'object' ? c.roteiroCampo : {};
  const marcar = async (id, val) => {
    const novo = { ...marcas }; if (val) novo[id] = true; else delete novo[id];
    await updateFields(rec.id, { roteiroCampo: novo }); avisarAlteracao();
  };
  const grupos = roteiroDaEntrevista(c, ps);
  const daRevisao = perguntasDaRevisao(c.revisaoCampo, itensDaRevisao);
  const daProfissao = (roteiro?.itens || []).filter((x) => /^Roteiro – /.test(x.grupo) && !/^Roteiro – (V\d|Motorista)/.test(x.grupo));
  const perguntasCl = (c.perguntasClaude && Array.isArray(c.perguntasClaude.itens)) ? c.perguntasClaude.itens : [];
  const total = grupos.reduce((n, g) => n + g.itens.length, 0) + daProfissao.length + perguntasCl.length;
  const feitos = grupos.reduce((n, g) => n + g.itens.filter((x) => marcas[x.id]).length, 0) + daProfissao.filter((x) => x.feito).length + perguntasCl.filter((x) => marcas[x.id]).length;
  const preparar = async () => {
    const { textoDoCaso, criteriosPara } = await import('../aiimport.js');
    const { c: cc, texto } = await textoDoCaso(rec.id);
    const perfil = ((await db.records.get('perfil')) || {}).data || {};
    return promptPerguntasClaude({ c: cc, periodos: ps, texto, criterios: criteriosPara(cc, '', perfil) });
  };
  const guardar = async (t) => {
    const { extrairJson } = await import('../basesUsuario.js');
    const r = lerPerguntasClaude(extrairJson(t));
    await updateFields(rec.id, { perguntasClaude: r }); avisarAlteracao();
    return `${r.itens.length} pergunta(s) específica(s) do caso acrescentada(s) ao roteiro (marcadas com ✨).`;
  };
  if (!grupos.length && !daRevisao.length) return <p class="dica">Cadastre os vínculos (empresa e datas, da CTPS/CNIS) para o app montar o roteiro de perguntas.</p>;
  const item = (id, texto, feito, onChange) => (
    <label class={`falta-item ${feito ? 'feito' : ''}`} key={id}>
      <input type="checkbox" checked={feito} onChange={(e) => onChange(e.currentTarget.checked)} /><span>{texto}</span>
    </label>);
  return (
    <div class="perguntas-online">
      <div class="linha-botoes entre"><p class="falta-grupo-tit"><b>Roteiro de perguntas</b> <span class="contador">{feitos}/{total}</span></p>
        {!janela && <button type="button" class="mini sec" title="Abre só o roteiro numa janela estreita, para deixar ao lado do Meet ou do WhatsApp Web"
          onClick={() => window.open(`${location.pathname}#/roteiro/${encodeURIComponent(rec.id)}`, 'roteiro-entrevista', 'popup,width=480,height=900')}>🗗 Abrir em janela separada</button>}</div>
      {!janela && <details class="preparar-claude" open={!perguntasCl.length}>
        <summary><small><b>✨ Preparar perguntas específicas com o Claude</b>{c.perguntasClaude?.em ? ` · preparadas em ${new Date(c.perguntasClaude.em).toLocaleDateString('pt-BR')}` : ''}</small></summary>
        <small class="dica">O Claude lê os documentos do caso e sugere perguntas que só este caso pede (lacunas, divergências entre CTPS, CNIS, PPP e relato, agentes alegados), sem repetir o roteiro fixo. Faça antes da entrevista; custa alguns centavos (mais se {rec.data.tipoAtuacao === 'Extrajudicial' ? 'os documentos forem grandes' : 'os autos forem grandes'} – o app avisa antes).</small>
        <BotaoClaudeDireto rotulo={perguntasCl.length ? 'Preparar de novo (substitui as ✨)' : 'Preparar perguntas com o Claude'} sec instrucao={preparar} anexos={() => anexosDosAutos(rec.id)} maxTokens={8000} onResposta={guardar} />
      </details>}
      <small class="dica">Montado pelos vínculos, pela atividade e pela época de cada um (sem custo). Marque o que for respondido; as respostas vão nas anotações ou na transcrição.</small>
      {daRevisao.length > 0 && <details class="grupo-perguntas" open>
        <summary><b>Pendentes da última revisão do Claude</b> <span class="contador">{daRevisao.length}</span></summary>
        {daRevisao.map((x) => item(`rev-${x.i}`, x.texto.replace(/^Ao segurado:\s*/i, ''), false, (val) => marcarItemRevisao(rec.id, x.i, val)))}
      </details>}
      {(perguntasCl.filter((x) => !x.v).length > 0) && <details class="grupo-perguntas" open>
        <summary><b>✨ Perguntas do Claude – gerais do caso</b> <span class="contador">{perguntasCl.filter((x) => !x.v && marcas[x.id]).length}/{perguntasCl.filter((x) => !x.v).length}</span></summary>
        {perguntasCl.filter((x) => !x.v).map((x) => item(x.id, <>{x.texto}{x.motivo ? <small class="dica"> – {x.motivo}</small> : null}</>, !!marcas[x.id], (val) => marcar(x.id, val)))}
      </details>}
      {grupos.map((g, gi) => {
        const doCl = perguntasCl.filter((x) => x.v === `V${gi + 1}`);
        g = { ...g, itens: [...doCl.map((x) => ({ id: x.id, texto: <>✨ {x.texto}{x.motivo ? <small class="dica"> – {x.motivo}</small> : null}</> })), ...g.itens] };
        const ok = g.itens.filter((x) => marcas[x.id]).length;
        return (
          <details class="grupo-perguntas" open={ok < g.itens.length && gi === grupos.findIndex((h) => h.itens.some((x) => !marcas[x.id]))} key={g.grupo}>
            <summary><b>{g.grupo}</b> <span class="contador">{ok}/{g.itens.length}</span>{g.tipos.length ? <small class="dica"> · {g.tipos.join(', ')}</small> : null}</summary>
            {g.itens.map((x) => item(x.id, x.texto, !!marcas[x.id], (val) => marcar(x.id, val)))}
          </details>
        );
      })}
      {daProfissao.length > 0 && <details class="grupo-perguntas">
        <summary><b>{daProfissao[0].grupo.replace(/^Roteiro – /, 'Profissão: ')}</b> <span class="contador">{daProfissao.filter((x) => x.feito).length}/{daProfissao.length}</span></summary>
        {daProfissao.map((x) => item(x.id, x.texto, x.feito, (val) => marcar(x.id, val)))}
      </details>}
    </div>
  );
}

function AnotacoesDiligencia({ rec, meet = false }) {
  // entrevista sem vistoria no local: a instrução do Claude é a de entrevista (vínculos), sem postos nem medições
  const entrevista = meet || /^(Remota|Entrevista presencial|Documental)/.test(String(rec.data.modalidade || '')) || (ehParecerTecnico(rec.data) && !/^Presencial/.test(String(rec.data.modalidade || '')));
  const [corrigir, setCorrigir] = useState(false);
  const [criarNovos, setCriarNovos] = useState(false);
  const [etapas, setEtapas] = useState([]); // passos do "Concluir entrevista"
  const [trabalhando, setTrabalhando] = useState(''); // impede o toque duplo (envio e transcrição cobrados duas vezes)
  const [aberto, setAberto] = useState(meet);
  const [textos, setTextos] = useState([]); // {nome, texto, aviso}
  const [colado, setColado] = useState('');
  const [json, setJson] = useState('');
  const [previa, setPrevia] = useState(null);
  const [msg, setMsg] = useState('');
  const [erro, setErro] = useState('');
  const [lendo, setLendo] = useState(false);
  const guardadas = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'anexo']).toArray())
    .filter((r) => !r.deleted && r.data.descricao === 'notas'), [rec.id], []);

  const anexar = async (e) => {
    const arqs = [...e.currentTarget.files];
    e.currentTarget.value = '';
    setLendo(true); setErro('');
    const novos = [];
    for (const f of arqs) {
      try { novos.push(await lerAnotacao(f)); } catch (err) { novos.push({ nome: f.name, texto: '', aviso: `não foi possível ler (${err.message}); anexe ao Claude.` }); }
      await guardarAnexoSemRepetir(f, 'notas', rec.id);
    }
    avisarAlteracao();
    setTextos((t) => [...t, ...novos]);
    setLendo(false);
  };
  // transcrições das gravações do caso (Gemini) entram junto com as anotações
  const transcricoes = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'anexo']).toArray())
    .filter((r) => !r.deleted && r.data.descricao === DESC_AUDIO && String(r.data.transcricao || '').trim()), [rec.id], []);
  // o que vai ao Claude: transcrições das gravações, a transcrição/ditado de cada vistoria, os arquivos anexados agora
  // (ou, se nada foi anexado agora, os arquivos de anotações já guardados no caso) e o texto colado
  const todos = async () => {
    const vist = vistoriasDoCaso(rec.data).filter((x) => String(x.transcricao || '').trim()).map((x) => ({ nome: `Transcrição / ditado da ${x.rotulo}`, texto: x.transcricao }));
    let arquivos = textos;
    if (!arquivos.length && guardadas.length) {
      arquivos = [];
      for (const g of guardadas) {
        try { const b = await obterAnexo(g.id); arquivos.push(await lerAnotacao(new File([b], g.data.nome || 'anotacoes', { type: b.type }))); } catch { /* arquivo indisponível neste aparelho */ }
      }
    }
    const trs = (await db.records.where('[caseId+kind]').equals([rec.id, 'anexo']).toArray()).filter((r) => !r.deleted && r.data.descricao === DESC_AUDIO && String(r.data.transcricao || '').trim());
    return [...trs.map((a) => ({ nome: `Transcrição (Gemini) da gravação ${a.data.nome || ''}${a.data.origem === 'importado' ? ' (áudio importado – resposta complementar)' : ''}`, texto: a.data.transcricao })), ...vist, ...arquivos, ...(colado.trim() ? [{ nome: meet ? 'Anotações do Gemini / transcrição do Google Meet da entrevista online do segurado' : 'Texto colado (Google Keep / outro)', texto: colado.trim() }] : [])];
  };
  const copiar = async () => {
    const lista = await todos();
    if (!lista.length) { setErro('Anexe um arquivo ou cole o texto das anotações.'); return; }
    const p = await promptAnotacoes(rec, lista, { entrevista, corrigir });
    try { await navigator.clipboard.writeText(p); setMsg('Instrução copiada com as anotações. Cole numa conversa nova no Claude (anexe também os relatórios dos medidores e as imagens, se houver) e traga a resposta para o campo abaixo.'); }
    catch (err) { setErro('Não foi possível copiar automaticamente.'); }
  };
  const ler = () => { setErro(''); try { setPrevia(lerJsonIA(json)); } catch (err) { setPrevia(null); setErro(err.message); } };
  // "Concluir entrevista": para a gravação, anota o término, transcreve o que falta, envia tudo ao Claude e mostra a prévia
  const concluir = async () => {
    if (trabalhando) return;
    setTrabalhando('concluir');
    try { await concluirAgora(); } finally { setTrabalhando(''); }
  };
  const concluirAgora = async () => {
    setErro(''); setMsg('');
    const passos = [];
    const marca = (t, st = '⏳') => { const i = passos.findIndex((p) => p.t === t); if (i >= 0) passos[i].st = st; else passos.push({ t, st }); setEtapas([...passos]); };
    try {
      marca('1. Parar a gravação e anotar o término');
      const g = estadoGravador();
      if (g.gravando && g.caseId === rec.id) await pararGravador();
      if (!String(rec.data.vistoriaFim || '').trim()) await updateFields(rec.id, { vistoriaFim: agoraHM() });
      avisarAlteracao(); marca('1. Parar a gravação e anotar o término', '✓');
      const audios = (await db.records.where('[caseId+kind]').equals([rec.id, 'anexo']).toArray()).filter((r) => !r.deleted && r.data.descricao === DESC_AUDIO && !String(r.data.transcricao || '').trim());
      const { temGemini } = await import('../gemini.js');
      if (audios.length && temGemini()) {
        for (const a of audios) {
          marca(`2. Transcrever ${a.data.nome || 'gravação'}`);
          let falhou = '';
          await transcreverGravacao(a, (m) => { if (/^Não foi possível/.test(m)) falhou = m; });
          marca(`2. Transcrever ${a.data.nome || 'gravação'}`, falhou ? `⚠ ${falhou}` : '✓');
        }
      } else if (audios.length) marca('2. Transcrever as gravações', '⚠ sem a chave do Gemini (Configurações → Gemini): transcreva fora do app e cole o texto abaixo');
      if (!temClaude()) { marca('3. Enviar ao Claude', '⚠ sem a chave do Claude: use "Copiar instrução (claude.ai)" e cole a resposta abaixo'); return; }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { marca('3. Enviar ao Claude', '⚠ sem internet: toque de novo em "Concluir entrevista" quando a conexão voltar'); return; }
      const lista = await todos();
      if (!lista.length) { marca('3. Enviar ao Claude', '⚠ nada para enviar: grave, importe um áudio, anexe as anotações do Gemini ou cole o texto'); return; }
      marca('3. Enviar ao Claude (1 a 3 min)');
      const r = await perguntarClaude({ instrucao: await promptAnotacoes(rec, lista, { entrevista: true }), maxTokens: 32000, confirmarCusto: (m) => confirmar(m, { ok: "Enviar", cancelar: "Cancelar" }) });
      const t = typeof r === 'string' ? r : String(r?.texto || '');
      setJson(t); setPrevia(lerJsonIA(t));
      marca('3. Enviar ao Claude (1 a 3 min)', '✓');
      marca('4. Conferir a prévia abaixo e tocar em "Aplicar e revisar"', '→');
    } catch (err) { setErro(`Não foi possível concluir: ${err.message || err}`); }
  };
  const aplicar = async () => {
    if (trabalhando) return;
    setTrabalhando('aplicar');
    try { await aplicarAgora(); } finally { setTrabalhando(''); }
  };
  const aplicarAgora = async () => {
    const r = await aplicarIA(rec.id, previa, { substituir: corrigir, criarPeriodos: criarNovos });
    if (previa.caso.fase && faseAvanca(rec.data.fase, previa.caso.fase)) await updateFields(rec.id, { fase: previa.caso.fase });
    avisarAlteracao();
    // não revisa sozinho (cada revisão é cobrada): o perito pede a revisão quando terminar os ajustes
    const rev = 'manual';
    setMsg((rev === 'manual' ? 'Aplicado ao caso, sem revisão automática (cada revisão é cobrada). Quando terminar todos os ajustes, toque em "Revisar a coleta". ' : rev === 'iniciada' ? 'O Claude está revisando a coleta (resultado em "Revisar a coleta", abaixo). ' : rev === 'pendente' ? 'Sem conexão: a revisão do Claude roda quando a internet voltar. ' : '') + `${r.periodosAtualizados ? `${r.periodosAtualizados} vínculo(s) atualizado(s). ` : ''}${r.naoReconhecidos?.length ? `ATENÇÃO: não reconhecidos no cadastro (nada gravado): ${r.naoReconhecidos.join('; ')} – marque "Criar os vínculos citados" e aplique de novo, se forem vínculos novos. ` : ''}Aplicado: ${r.campos} campo(s) da diligência, ${r.postos} posto(s), ${r.medicoes} medição(ões), ${r.respostas} resposta(s). ${corrigir ? 'Os campos citados nas anotações foram corrigidos pelo texto novo.' : 'Os vínculos foram só completados (nada que você já tinha escrito foi trocado).'} Confira os postos e as medições abaixo.`);
    setPrevia(null); setJson(''); setCorrigir(false);
  };

  if (!aberto) {
    return (
      <section class="bloco largo destaque">
        <div class="linha-botoes entre">
          <div><b>{termoDiligencia(rec.data)} já feita? Importe as anotações com o Claude</b><br /><small>Google Keep, Word, PDF, texto, relatórios dos medidores e fotos de anotações: o Claude organiza {termoDiligencia(rec.data).toLowerCase()}, postos, medições e entrevista.</small></div>
          <button type="button" onClick={() => setAberto(true)}>Abrir</button>
        </div>
        {!meet && <PerguntaGravacoes audios={transcricoes} />}
      </section>
    );
  }
  return (
    <section class="bloco largo destaque">
      {!meet && <h3>Importar anotações da diligência</h3>}
      {meet && (
        <div class="concluir-entrevista">
          <button type="button" class="primario" disabled={!!trabalhando} onClick={concluir}>{trabalhando === 'concluir' ? 'Concluindo…' : '✔ Concluir entrevista'}</button>
          <small class="dica"> Para a gravação, transcreve, envia tudo ao Claude e mostra a prévia para aplicar.</small>
          {etapas.length > 0 && <ul class="etapas-concluir">{etapas.map((p) => <li key={p.t}><span>{p.st}</span> {p.t}</li>)}</ul>}
        </div>
      )}
      {meet ? <p class="dica">Depois da chamada: abra o documento "Anotações do Gemini" (o link chega por e-mail e fica no Google Drive, pasta Meet Recordings) e baixe em Arquivo → Fazer download → Microsoft Word (.docx), ou copie todo o texto e cole abaixo. Se houver também a transcrição, anexe as duas. O Claude preenche os vínculos e, em seguida, revisa o que falta.</p> : <p class="dica">Anexe as anotações (Word, PDF, texto ou a exportação do Google Keep) ou cole o texto da nota; junte, se tiver, fotos de anotações em papel. O Claude organiza diligência, postos, entrevista e anotações dos quesitos; você confere a prévia e aplica. Os relatórios dos medidores entram depois, no escritório, em 3. Laudo.</p>}
      <label class="botao-arquivo">{lendo ? 'Lendo…' : '＋ Anexar anotações (Word, PDF, texto, Keep)'}<input type="file" multiple hidden accept=".docx,.doc,.pdf,.txt,.html,.htm,.json,.md,image/*,application/pdf" onChange={anexar} /></label>
      {textos.map((t, i) => (
        <div class="linha-arquivo"><span><Icone nome="nota" /> {t.nome} <small>({t.texto ? `${t.texto.length.toLocaleString('pt-BR')} caracteres` : 'sem texto'}{t.aviso ? ` · ${t.aviso}` : ''})</small></span>
          <button type="button" class="mini perigo" onClick={() => setTextos(textos.filter((_, k) => k !== i))}>✕</button></div>
      ))}
      {guardadas.length > 0 && <small class="dica">{guardadas.length} arquivo(s) de anotações guardado(s) no caso.</small>}
      {(transcricoes.length > 0 || guardadas.length > 0 || vistoriasDoCaso(rec.data).some((x) => String(x.transcricao || '').trim())) && <small class="dica">✓ Entram junto no envio ao Claude: {[transcricoes.length && `${transcricoes.length} transcrição(ões) do Gemini`, vistoriasDoCaso(rec.data).some((x) => String(x.transcricao || '').trim()) && 'a transcrição/ditado da vistoria', !textos.length && guardadas.length && `${guardadas.length} arquivo(s) de anotações já guardado(s)`].filter(Boolean).join(', ')}.</small>}
      {!meet && <PerguntaGravacoes audios={transcricoes} />}
      <label class="campo campo-area"><span class="rotulo">{meet ? 'Texto das anotações do Gemini ou da transcrição do Meet' : 'Texto da nota do Google Keep (ou outro texto)'}</span>
        <textarea rows={5} value={colado} onInput={(e) => setColado(e.currentTarget.value)} placeholder={meet ? 'No Google Docs: Ctrl+A, Ctrl+C e cole aqui.' : 'No Keep: abra a nota, selecione todo o texto, copie e cole aqui.'} />
      </label>
      {!entrevista && <label class="check"><input type="checkbox" checked={corrigir} onChange={(e) => setCorrigir(e.currentTarget.checked)} /> Estas anotações são correções de dados já lançados (apagar pendências resolvidas, trocar dados, refazer legendas): o Claude devolve o texto integral corrigido e o app substitui os campos citados</label>}
      <BotaoClaudeDireto rotulo="Enviar as anotações direto ao Claude" permitirArquivos rotuloArquivos="Anexar fotos de anotações em papel (opcional)"
        instrucao={async () => { const lista = await todos(); if (!lista.length) throw new Error('Anexe um arquivo ou cole o texto das anotações.'); return promptAnotacoes(rec, lista, { entrevista, corrigir }); }}
        onResposta={(t) => { setJson(t); try { setPrevia(lerJsonIA(t)); setErro(''); return 'Confira a prévia abaixo e toque em "Aplicar ao caso".'; } catch (err) { setPrevia(null); setErro(err.message); return ''; } }} />
      <ModoManual rotulo="Alternativa sem a chave de API (ou para colar uma resposta do claude.ai)">
        <p class="dica">Copie a instrução (já leva o texto das anotações, os vínculos, os postos e os quesitos), cole numa conversa nova no Claude com os relatórios e fotos anexados e traga a resposta (o bloco que começa com <code>{'{'}</code>) para o campo abaixo.</p>
        <div class="linha-botoes"><button type="button" class="sec" onClick={copiar} disabled={lendo}>Copiar instrução (claude.ai)</button></div>
        <label class="campo campo-area"><span class="rotulo">Resposta do Claude (JSON)</span>
          <textarea rows={5} value={json} onInput={(e) => setJson(e.currentTarget.value)} placeholder='{"diligencia": {...}, "postos": [...]}' />
        </label>
        <div class="linha-botoes"><button type="button" onClick={ler} disabled={!json.trim()}>Ler e mostrar prévia</button></div>
      </ModoManual>
      {!meet && <div class="linha-botoes"><button type="button" class="sec mini" onClick={() => setAberto(false)}>Fechar</button></div>}
      {previa && (
        <div class="previa">
          <p><b>Prévia:</b> {Object.keys(previa.caso).length} campo(s) da diligência, {previa.postos.length} posto(s) com {previa.postos.reduce((n, p) => n + p.medicoes.length, 0)} medição(ões), {previa.periodos.length} vínculo(s) com informações da entrevista, {previa.quesitos.filter((q) => q.resposta).length} resposta(s) a quesitos.</p>
          <ul>{previa.postos.map((p) => <li><b>{p.nome || 'posto sem nome'}</b>: {p.medicoes.map((m) => m.agente).join(', ') || 'sem medições'}</li>)}</ul>
          <p class="dica">{corrigir ? 'Os campos que vierem preenchidos nesta prévia substituem o que já está no caso (correção). Os demais ficam como estão.' : `Nada do que já está preenchido será trocado; o app só completa campos vazios${entrevista ? '' : ' e acrescenta postos e medições novos'}.`} Vínculo da mesma empresa com o início até 60 dias diferente é reconhecido como o mesmo.</p>
          <label class="check"><input type="checkbox" checked={criarNovos} onChange={(e) => setCriarNovos(e.currentTarget.checked)} /> Criar os vínculos citados que ainda não estão no caso</label>
          <div class="linha-botoes"><button type="button" class="primario" disabled={!!trabalhando} onClick={aplicar}>Aplicar ao caso</button></div>
        </div>
      )}
      {erro && <p class="erro-msg">{erro}</p>}
      {msg && <p class="ok-msg">{msg}</p>}
    </section>
  );
}

// Parecer de motorista: o "campo" é a entrevista do segurado, vínculo a vínculo
const ehEntrevistaMotorista = (c) => ehParecerTecnico(c) || (c.objeto || []).includes('Penosidade (motorista)');
const RE_MOT_CAMPO = /motorista|caminh|carreteir|cobrador|ônibus|onibus|carreta|bitrem|rodotrem|operador de (trator|escavadeira|retroescavadeira|p[áa] carregadeira|motoniveladora|empilhadeira|guindaste|rolo compactador|colheitadeira|m[áa]quinas? pesadas?)|tratorista/i;

function EntrevistaVinculos({ rec }) {
  const ps = useLive(async () => (await db.records.where('[caseId+kind]').equals([rec.id, 'periodo']).toArray())
    .filter((r) => !r.deleted).sort((a, b) => String(a.data.inicio).localeCompare(String(b.data.inicio))), [rec.id], []);
  const [aberto, setAberto] = useState(null);
  const resumo = (x) => [
    [x.veiculoMarca, x.veiculoModelo, x.veiculoAno].filter(Boolean).join(' ') || x.grupoVeiculo,
    x.tipoCarga && `carga: ${x.tipoCarga}`, x.vias && `trajetos: ${x.vias}`, x.jornadaSemanal && `jornada: ${x.jornadaSemanal}`,
    x.noturnoPernoite && `pernoite: ${x.noturnoPernoite}`,
    x.penosidadeResultado && `penosidade: ${String(x.penosidadeResultado).split(' –')[0]}`,
  ].filter(Boolean).join(' · ');
  // vínculo que não é de motorista (indústria, serraria…): entrevista das atividades, dos agentes e da jornada
  const resumoComum = (x) => [x.cargo, x.atividades && `atividades: ${String(x.atividades).slice(0, 90)}${String(x.atividades).length > 90 ? '…' : ''}`, x.agentes && `agentes: ${String(x.agentes).slice(0, 70)}`].filter(Boolean).join(' · ');
  const faltandoComum = (x) => [!String(x.atividades || x.profissiografia || '').trim() && 'atividades', !String(x.agentes || '').trim() && 'agentes'].filter(Boolean);
  const CAMPOS_ENTREVISTA_COMUM = [...CAMPOS_PERIODO.filter(([k]) => ['cargo', 'funcao', 'setor', 'atividades', 'agentes', 'local', 'profissiografia'].includes(k)),
    ['jornadaSemanal', 'Jornada (horas por dia, dias por semana, tempo na tarefa com exposição)', 'text'], ...CAMPOS_PERIODO.filter(([k]) => k === 'notas')];
  // grupo do veículo: só orienta a busca do paradigma; com paradigma escolhido (ou o tipo do veículo descrito), não é cobrado
  const faltando = (x) => [!x.grupoVeiculo && !x.paradigmaRuido && !x.paradigmaVibracao && !String(x.veiculoTipo || '').trim() && 'grupo do veículo', !x.tipoCarga && 'carga', !x.vias && 'trajetos', !x.jornadaSemanal && !x.conducaoH && 'jornada', !isFinite(horasDia(x.conducaoH)) && !(rec.data.foraDirecaoH && x.jornadaSemanal) && 'horas de condução por dia', paradigmasPermitidos(rec.data) && (x.paradigmaRuido || x.paradigmaVibracao) && !x.paradigmaVibracao && x.semVibracao !== 'Sim' && 'paradigma de vibração',
    !x.noturnoPernoite && 'pernoite', paradigmasPermitidos(rec.data) && !x.paradigmaRuido && !(x.fim && x.fim <= '1995-04-28') && 'paradigma'].filter(Boolean);
  return (
    <section class="bloco largo destaque">
      <div class="linha-botoes entre"><h3>Entrevista do {termoEntrevistado(rec.data)} – vínculos <span class="contador">{ps.length}</span></h3>
      </div>
      <p class="dica">Toque no vínculo para registrar ou corrigir a entrevista. Vínculo de motorista: veículo da época (e a troca de veículo, se houve), carga, trajetos, jornada, pernoite, horas de condução e os fatores de penosidade. Outros vínculos (indústria, serraria…): atividades, agentes e jornada. As respostas vão direto para o laudo ou o parecer. Os vínculos (empresa e datas) vêm da CTPS/CNIS, na etapa {nomeEtapa('autos', rec.data)}.</p>
      {ps.some((r) => ehVinculoMotorista(r)) && <div class="regra-caso">
        <TF rec={rec} k="foraDirecaoH" label="Regra do caso: horas por dia fora da direção (carga e descarga, paradas, esperas em terminal) – ex.: 5" inputMode="decimal" />
        <small class="dica">Com a regra, o tempo de condução de cada vínculo sem horas digitadas = jornada da entrevista − estas horas (sai no parecer com a explicação).</small>
      </div>}
      {!ps.length && <p class="vazio">Nenhum vínculo cadastrado. Importe a CTPS/CNIS e a entrevista na etapa {nomeEtapa('autos', rec.data)}, ou gere o "Roteiro de entrevista do motorista" em 4. Petições → Outros documentos do caso.</p>}
      {ps.map((r) => {
        const x = r.data; const mot = ehVinculoMotorista(r); const f = mot ? faltando(x) : faltandoComum(x);
        return (
          <div class={`item ${aberto === r.id ? 'aberto' : ''}`} key={r.id}>
            <div class="item-topo" onClick={() => setAberto(aberto === r.id ? null : r.id)}>
              <span class="item-titulo"><b>{x.empresa || '(empresa)'}</b> <small class="suave">{dataBR(x.inicio)} a {x.fim ? dataBR(x.fim) : 'atual'}{x.cargo ? ` · ${x.cargo}` : ''}</small>
                <br /><small class="suave">{(mot ? resumo(x) : resumoComum(x)) || 'entrevista não registrada'}{mot ? '' : ' · não é vínculo de motorista'}</small>
                {f.length > 0 && <><br /><small class="alerta-txt">Falta: {f.join(', ')}</small></>}</span>
            </div>
            {aberto === r.id && <div class="item-corpo">{mot ? <VeiculoDoPeriodo r={r} abertoInicial />
              : <CamposCompactos rec={r} campos={CAMPOS_ENTREVISTA_COMUM} sempre={['atividades', 'agentes', 'jornadaSemanal']} />}</div>}
          </div>
        );
      })}
      {ps.some((r) => ehVinculoMotorista(r)) && <ParadigmasDosVinculos rec={rec} />}
    </section>
  );
}


// pergunta livre sobre as gravações transcritas: a resposta cita a fala e o minuto ([G1 12:40]), e o minuto toca o trecho
function PerguntaGravacoes({ audios, urls = {}, ouvir }) {
  const comTexto = [...audios].filter((a) => String(a.data.transcricao || '').trim()).sort((a, b) => a.createdAt - b.createdAt);
  const [pergunta, setPergunta] = useState('');
  const [resp, setResp] = useState('');
  const [proprio, setProprio] = useState(null); // tocador próprio, quando a lista de gravações não está na tela
  const [aviso, setAviso] = useState('');
  useEffect(() => () => { if (proprio) URL.revokeObjectURL(proprio.url); }, [proprio]);
  if (!comTexto.length) return null;
  const tocar = async ({ g, seg }) => {
    const a = comTexto[g - 1];
    if (!a) return;
    setAviso('');
    try {
      if (ouvir) {
        if (!urls[a.id]) await ouvir(a);
        for (let i = 0; i < 20; i += 1) {
          const el = document.getElementById(`aud-${a.id}`);
          if (el) { el.currentTime = Math.max(0, seg - 2); el.play().catch(() => {}); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
          await new Promise((r) => setTimeout(r, 150));
        }
      }
      const url = proprio?.id === a.id ? proprio.url : URL.createObjectURL(await blobDoAudio(a));
      setProprio({ id: a.id, url, seg, nome: a.data.nome, n: Date.now() });
    } catch (err) { setAviso(err.message || String(err)); }
  };
  const partes = [];
  let pos = 0;
  for (const m of marcasNoTexto(resp)) {
    partes.push(resp.slice(pos, m.inicio));
    partes.push(<button type="button" class="mini sec marca-tempo" title={`ouvir ${comTexto[m.g - 1]?.data.nome || ''}`} onClick={() => tocar(m)}>▶ {m.rotulo.slice(1, -1)}</button>);
    pos = m.fim;
  }
  partes.push(resp.slice(pos));
  return (
    <div class="pergunta-gravacao">
      <span class="rotulo">Perguntar sobre as gravações</span>
      <small class="dica">Ex.: "o que ele disse sobre o protetor auricular?", "qual a jornada informada em cada empresa?". A resposta traz a fala e o minuto; toque no minuto para ouvir o trecho. {comTexto.length > 1 ? `G1 a G${comTexto.length} = gravações transcritas, da mais antiga para a mais nova.` : ''}</small>
      <textarea rows={2} value={pergunta} onInput={(e) => setPergunta(e.currentTarget.value)} placeholder="Sua pergunta" />
      {pergunta.trim() && <BotaoClaudeDireto rotulo="Perguntar" sec simples
        instrucao={() => montarPromptPergunta(comTexto.map((a) => ({ nome: a.data.nome, texto: a.data.transcricao })), pergunta)}
        onResposta={(t) => { setResp(t.trim()); return ''; }} />}
      {resp && <div class="resposta-gravacao">{partes}</div>}
      {proprio && <div><small class="dica">{proprio.nome}</small><audio key={proprio.n} controls autoplay src={proprio.url} onLoadedMetadata={(e) => { e.currentTarget.currentTime = Math.max(0, proprio.seg - 2); }} /></div>}
      {aviso && <small class="aviso-txt">{aviso}</small>}
    </div>
  );
}
