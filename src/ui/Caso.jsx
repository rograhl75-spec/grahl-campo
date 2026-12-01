import { useEffect, useState } from 'preact/hooks';
import { prazosDoCaso, venceEm, diasUteisAte } from '../prazos.js';
import { ehAjg, estimativaHonorarios } from '../honorarios.js';
import { prazoNoTexto, publicacaoDe } from '../djen.js';
import { dataBR } from '../docx/reports.js';
import { Component } from 'preact';
import { db, softDelete, updateFields } from '../db.js';
import { avisarAlteracao } from '../sync.js';
import { MODELOS_TRABALHO, etapaDaFase, MODALIDADE_AVALIACAO } from '../schema.js';
import {
  TIPO_ATUACAO, JUSTICA, MATERIA, PAPEL, OBJETO, FASE, CONTRATADO_POR, CAMPOS_ACIDENTE, ehAcidente, CAMPOS_PROCESSO, CAMPOS_PARTES, CAMPOS_PRAZOS, CAMPOS_HONORARIOS, CAMPOS_RECEBIMENTO_HON, CAMPOS_PPP, tituloCaso, contextoLegal, ehParecerTecnico, FINALIDADE_PARECER, faseComVistoriaMarcada, ehAssistenteTecnico, rotuloEtapa, nomeEtapa } from '../schema.js';
import { useLive, ir } from './hooks.js';
import { PROFISSOES } from '../data/profissoes.js';
import { siglaTipo, FASE_COR } from './Casos.jsx';
import { Campos, CamposCompactos, Chips, Opcoes, Sel, TF } from './fields.jsx';
import { Preparacao } from './Preparacao.jsx';
import { Quesitos } from './Quesitos.jsx';
import { Campo } from './Campo.jsx';
import { Documentos } from './Documentos.jsx';
import { Icone } from './Icone.jsx';
import { confirmar } from './dialogo.jsx';

// Etapas do caso, na ordem do trabalho
// 1 Autos (dados do caso, PDF do processo, vínculos, agentes e quesitos) → 2 Campo (diligência, anotações,
// medições e fotos) → 3 Laudo (o documento principal) → 4 Petições (honorários, agendamento, suplementares…)
export const ETAPAS = [
  { k: 'autos', n: 1, rot: 'Autos', o: 'anexe o PDF do processo e extraia tudo com o Claude (dados do caso, vínculos e quesitos)', rotExtra: 'Documentos', oExtra: 'anexe os documentos do segurado ou da empresa (CTPS, CNIS, PPP, laudos) e extraia tudo com o Claude' },
  { k: 'campo', n: 2, rot: 'Campo', o: 'registre ou importe as anotações da diligência, as medições e as fotos' },
  { k: 'laudo', n: 3, rot: 'Laudo', o: 'responda os quesitos e redija o laudo com o Claude' },
  { k: 'peticoes', n: 4, rot: 'Petições', o: 'honorários, aceite, agendamento, suplementares, pagamento' },
];
// endereços antigos (6 etapas) → etapa nova e a seção dentro dela
const ALIAS = { resumo: 'autos', cadastro: 'autos', preparacao: 'autos', quesitos: 'autos', fotos: 'campo', documentos: 'laudo' };
const SECAO = { resumo: 'sec-cadastro', cadastro: 'sec-cadastro', quesitos: 'sec-quesitos', fotos: 'sec-fotos' };

export function etapasFeitas(c, cont) {
  const cadastro = !!(c.tipoAtuacao && c.papel && (c.numero || c.autorNome));
  const autos = !!((cont.autos || 0) > 0 || (cont.periodo || 0) > 0 || (c.funcoes || '').trim());
  return {
    // extrajudicial: os documentos do segurado ou da empresa anexados (não basta um vínculo digitado)
    autos: cadastro && autos && (c.tipoAtuacao === 'Extrajudicial' ? (cont.autos || 0) + (cont.documento || 0) > 0 : (cont.quesito || 0) > 0 || !!c.semQuesitos),
    campo: !!c.vistoriaData || (cont.foto || 0) > 0,
    laudo: ['Aguardando manifestação / esclarecimentos', 'Respondendo quesitos suplementares', 'Concluído', 'Arquivado'].includes(c.fase),
  };
}

export function Caso({ id, aba }) {
  const rec = useLive(() => db.records.get(id), [id], null);
  const contagem = useLive(async () => {
    const filhos = await db.records.where('caseId').equals(id).toArray();
    const c = {};
    for (const f of filhos) {
      if (f.deleted) continue;
      c[f.kind] = (c[f.kind] || 0) + 1;
      if (f.kind === 'anexo' && f.data.descricao === 'autos') c.autos = (c.autos || 0) + 1;
    }
    return c;
  }, [id], {});
  // data da vistoria preenchida (petição de agendamento, prazos ou leitura dos autos): a fase avança sozinha
  const novaFase = rec ? faseComVistoriaMarcada(rec.data) : null;
  useEffect(() => { if (novaFase) { updateFields(rec.id, { fase: novaFase }); avisarAlteracao(); } }, [rec?.id, novaFase]);
  if (rec === null) return <p class="vazio">Carregando…</p>;
  if (!rec) return <div class="pagina"><p class="vazio grande">Caso não encontrado neste aparelho. <a href="#/">Voltar</a></p></div>;
  if (rec.deleted) return <div class="pagina"><p class="vazio grande">Este caso está na lixeira. Restaure em <a href="#/config/lixeira">Configurações → Lixeira</a>.</p></div>;

  const secao = SECAO[aba];
  aba = ALIAS[aba] || aba || 'autos';
  const feitas = etapasFeitas(rec.data, contagem);
  const extraJ = rec.data.tipoAtuacao === 'Extrajudicial';
  // próximo passo: pela fase do caso (aceite e agendamento → Petições; diligência marcada → Campo; depois → Laudo…)
  const kFase = etapaDaFase(rec.data);
  // 1º os autos/documentos; depois a etapa da fase. Assistente técnico no início: indicação e quesitos (Petições);
  // etapa da fase já concluída: a próxima que falta (campo → laudo)
  const at = ehAssistenteTecnico(rec.data);
  const inicio = ['A preparar', 'Aguardando depósito dos honorários', ''].includes(rec.data.fase || '');
  let kProx = !feitas.autos ? 'autos' : at && inicio ? 'peticoes' : kFase;
  if (kProx && kProx !== 'peticoes' && feitas[kProx]) kProx = ['campo', 'laudo'].find((k) => !feitas[k]) || kProx;
  if (kProx === 'autos' && feitas.autos) kProx = ['campo', 'laudo'].find((k) => !feitas[k]) || '';
  const proxima = !rec.data.tipoAtuacao || !kProx ? null : ETAPAS.find((e) => e.k === kProx);
  const textoEtapa = (e) => (extraJ && e.oExtra && e.k === 'autos' ? e.oExtra : at && inicio && e.k === 'peticoes' ? 'indicação de assistente técnico e quesitos' : e.k === 'laudo' && (at || ehParecerTecnico(rec.data)) ? 'redija o parecer com o Claude e gere o Word' : e.k === 'laudo' && !contagem.quesito ? 'redija o laudo com o Claude e gere o Word' : extraJ && e.k === 'peticoes' ? 'proposta de serviços e outros documentos' : extraJ && e.k === 'campo' ? 'registre a vistoria ou a entrevista, as medições e as fotos' : e.k === 'peticoes' && kFase === 'peticoes' && ['A preparar', 'Aguardando depósito dos honorários'].includes(rec.data.fase || 'A preparar') ? 'aceite, honorários e data da perícia' : e.o);
  const n = { autos: contagem.quesito, campo: (contagem.foto || 0) + (contagem.medicao || 0) || undefined };
  return (
    <div class="pagina caso">
      <div class="caso-topo">
        <a class="voltar" href="#/">‹ Casos</a>
        <div class="caso-id">
          <div class="cartao-topo">
            <span class={`sigla ${siglaTipo(rec.data)[1]}`}>{siglaTipo(rec.data)[0]}</span>
            <span class="cartao-papel">{rec.data.papel}</span>
            <span class={`fase ${FASE_COR[rec.data.fase] || 'f-prep'}`}>{rec.data.fase || 'A preparar'}</span>
          </div>
          <h1>{rec.data.autorNome || rec.data.contratante || 'Caso sem nome'}</h1>
          {rec.data.reuNome && <div class="caso-reu">× {rec.data.reuNome}</div>}
          <div class="caso-sub">{extraJ ? (rec.data.objeto || []).join(' · ') : rec.data.numero || 'sem número'}{rec.data.juizo ? ` · ${rec.data.juizo}` : ''}</div>
        </div>
      </div>
      <nav class="abas etapas">
        {ETAPAS.map((e) => (
          <a href={`#/caso/${id}/${e.k}`} class={`${aba === e.k ? 'ativo' : ''} ${feitas[e.k] ? 'feita' : ''}`} title={feitas[e.k] ? `Etapa ${e.n} – concluída` : `Etapa ${e.n}`}>
            <span class="num">{e.n}</span>{rotuloEtapa(e.k, rec.data)}{feitas[e.k] ? <span class="feita-ok" aria-label="concluída">✓</span> : null}{n[e.k] ? <span class="contador">{n[e.k]}</span> : null}
          </a>
        ))}
        {rec.data.legado && <a href={`#/caso/${id}/antigo`} class={`extra ${aba === 'antigo' ? 'ativo' : ''}`}><Icone nome="pasta" /> App antigo</a>}
      </nav>
      <AlertaPrazos rec={rec} id={id} />
      {proxima && proxima.k !== aba && (
        <a class="proximo-passo" href={`#/caso/${id}/${proxima.k}`}>➜ Próximo passo: <b>{nomeEtapa(proxima.k, rec.data)}</b> – {textoEtapa(proxima)}</a>
      )}
      {secao && <IrParaSecao id={secao} />}
      {!rec.data.tipoAtuacao && <EscolherTrabalho rec={rec} />}
      {rec.data.tipoAtuacao && aba === 'autos' && <ProtegeTela chave={`${rec.id}-autos`}><>
        <Preparacao rec={rec} dadosDoCaso={
          <details id="sec-cadastro" class="secao-etapa largo" open={!rec.data.tipoAtuacao || !rec.data.papel || secao === 'sec-cadastro'}>
            <summary><b>Dados do caso</b> <small class="dica">{resumoCaso(rec.data)}</small></summary>
            <Resumo rec={rec} />
          </details>} />
        {(!extraJ || (contagem.quesito || 0) > 0) && <section id="sec-quesitos" class="secao-etapa"><h2 class="titulo-secao">Quesitos</h2><Quesitos rec={rec} /></section>}
      </></ProtegeTela>}
      {rec.data.tipoAtuacao && aba === 'campo' && <ProtegeTela chave={`${rec.id}-campo`}><Campo rec={rec} /></ProtegeTela>}
      {rec.data.tipoAtuacao && aba === 'laudo' && <ProtegeTela chave={`${rec.id}-laudo`}><Documentos rec={rec} modo="laudo" /></ProtegeTela>}
      {rec.data.tipoAtuacao && aba === 'peticoes' && <ProtegeTela chave={`${rec.id}-peticoes`}><Documentos rec={rec} modo="peticoes" /></ProtegeTela>}
      {aba === 'antigo' && <Antigo rec={rec} />}
    </div>
  );
}

// uma linha com o essencial do caso (no título recolhido de "Dados do caso") e o que falta
function resumoCaso(c) {
  const br = (d) => String(d || '').replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3/$2/$1');
  const judicial = c.tipoAtuacao !== 'Extrajudicial';
  const partes = [
    c.classe,
    c.dataDiligencia && `diligência ${br(c.dataDiligencia)}${c.horaDiligencia ? ` ${c.horaDiligencia}` : ''}`,
    c.prazoLaudo && `prazo do laudo ${br(c.prazoLaudo)}`,
    c.honorariosFixados && `honorários ${String(c.honorariosFixados).replace(/\s*\(.*$/, '')}`,
  ].filter(Boolean);
  const faltam = [judicial && !c.numero && 'nº do processo', judicial && !c.juizo && 'juízo', !c.autorNome && 'autor', judicial && !c.reuNome && 'réu'].filter(Boolean);
  return `${partes.join(' · ') || (judicial ? 'tipo, atuação, processo, partes, prazos e honorários' : 'tipo de trabalho, contratante, modalidade, datas e PPP')}${faltam.length ? ` – falta: ${faltam.join(', ')}` : ''}`;
}

// rola até a seção pedida pelo endereço antigo (ex.: #/caso/x/quesitos → Autos, seção Quesitos)
function IrParaSecao({ id }) {
  useEffect(() => { const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150); return () => clearTimeout(t); }, [id]);
  return null;
}

function Resumo({ rec }) {
  const excluir = async () => {
    if (!await confirmar('Mover este caso para a lixeira? Ele pode ser restaurado em Configurações → Lixeira.')) return;
    await softDelete(rec.id);
    avisarAlteracao();
    ir('/');
  };
  const c = rec.data;
  const assistente = /assistente/i.test(c.papel || '');
  const extra = c.tipoAtuacao === 'Extrajudicial';
  const cheio = (k) => String(c[k] ?? '').trim() !== '';
  // só os campos que se aplicam a este tipo de trabalho (o que já estiver preenchido sempre aparece)
  const processo = CAMPOS_PROCESSO.filter(([k]) => cheio(k)
    || (k === 'juizoDeprecante' ? /precat/i.test(c.classe || '') : ['peritoJuizo', 'refLaudo'].includes(k) ? assistente : !extra));
  const partes = CAMPOS_PARTES.filter(([k]) => !['autorAdv', 'reuAdv'].includes(k) && (cheio(k) || k !== 'contratante' || extra || assistente));
  const posLaudo = ['Aguardando manifestação / esclarecimentos', 'Respondendo quesitos suplementares', 'Concluído', 'Arquivado'].includes(c.fase);
  const prazos = CAMPOS_PRAZOS.filter(([k]) => cheio(k) || k !== 'prazoEsclarecimentos' || posLaudo);
  // AJG: majoração em múltiplos da tabela; sem AJG: estimativa de horas técnicas e despesas (proposta e majoração)
  const ajg = ehAjg(c);
  const EST = ['honHorasAnalise', 'honHorasDeslocamento', 'honHorasDiligencia', 'honHorasLaudo', 'honValorHora', 'honKm', 'honValorKm', 'honOutrasDespesas', 'honDespesasDescricao'];
  const HON_PRINCIPAIS = ['honorariosFixados', 'honorariosItem', 'honorariosForma', 'honorariosAjg', 'similaridade', 'empresaOriginal', 'foraDomicilio', 'honorariosTabela', 'honorariosMultiplicador', 'complexidadeExtra', ...EST];
  const honPrincipais = CAMPOS_HONORARIOS.filter(([k]) => HON_PRINCIPAIS.includes(k) && (k !== 'empresaOriginal' || c.similaridade === 'Sim' || cheio(k))
    && (ajg ? !EST.includes(k) : !['honorariosTabela', 'honorariosMultiplicador'].includes(k) || cheio(k)));
  const honItens = CAMPOS_HONORARIOS.filter(([k]) => !HON_PRINCIPAIS.includes(k));
  const nItens = honItens.filter(([k]) => cheio(k)).length;
  return (
    <div class="grade dados-caso">
      <p class="dica largo">A extração {extra ? 'dos documentos' : 'dos autos'} preenche estes dados; aqui você só confere e corrige o que veio errado. Aparecem os campos que se aplicam a este tipo de trabalho; os vazios ficam em "＋ campos vazios".</p>
      <section class="bloco">
        <h3>Classificação</h3>
        <Sel rec={rec} k="fase" label="Fase" opcoes={FASE} vazio={false} />
        <Sel rec={rec} k="modalidade" label="Modalidade da avaliação (monta a tela do Campo)" opcoes={MODALIDADE_AVALIACAO} />
        <details class="opcoes-caso" open={!c.tipoAtuacao || !c.papel}>
          <summary>{[c.tipoAtuacao, c.papel, c.justica, c.materia, (c.objeto || []).join(', ')].filter(Boolean).join(' · ') || 'Tipo e atuação'} – alterar</summary>
          <Opcoes rec={rec} k="tipoAtuacao" label="Tipo" opcoes={TIPO_ATUACAO} />
          <Opcoes rec={rec} k="papel" label="Minha atuação" opcoes={PAPEL} />
          <div class="linha2">
            <Sel rec={rec} k="justica" label="Justiça / órgão" opcoes={JUSTICA} />
            <Sel rec={rec} k="materia" label="Matéria" opcoes={MATERIA} />
          </div>
          <Chips rec={rec} k="objeto" label="Objeto da perícia (toque para marcar ou desmarcar)" opcoes={OBJETO} />
        </details>
        {extra && <>
          <Sel rec={rec} k="contratadoPor" label="Quem contratou" opcoes={CONTRATADO_POR} />
          <TF rec={rec} k="art" label="Nº da ART" />
          {(ehParecerTecnico(c) || (c.objeto || []).includes('Penosidade (motorista)')) && <Sel rec={rec} k="finalidade" label="Finalidade do parecer" opcoes={FINALIDADE_PARECER} />}
          <p class="dica">Extrajudicial: o objeto define o documento. Aposentadoria especial, LTCAT ou PPP → LTCAT e parecer previdenciário; Insalubridade ou Periculosidade → laudo de insalubridade e periculosidade; Acidente → laudo de acidente. "Parecer técnico extrajudicial" com motorista ou o objeto "Penosidade (motorista)" → parecer técnico de condições de trabalho e penosidade.</p>
        </>}
        <details class="opcoes-caso">
          <summary>Opções do caso (jurisprudência{contextoLegal(c).prev ? ', profissão, penosidade' : ''})</summary>
          <Sel rec={rec} k="jurisprudencia" label="Súmulas e jurisprudência nos documentos deste caso" opcoes={['Padrão (Meus dados)', 'Incluir', 'Não incluir']} vazio={false} />
          {contextoLegal(c).prev && <Sel rec={rec} k="profissao" label="Profissão (banco de profissões: agentes e critérios já estudados)" opcoes={PROFISSOES.map((p) => p.nome)} />}
          {contextoLegal(c).prev && <Sel rec={rec} k="penosidade" label="Avaliação de penosidade (motorista / cobrador)" opcoes={['Automático', 'Sim', 'Não']} vazio={false} />}
          {c.faseLegado && <p class="dica">Fase no app antigo: {c.faseLegado}</p>}
        </details>
      </section>
      {ehAcidente(c) && (
        <section class="bloco">
          <h3>Acidente do trabalho</h3>
          <p class="dica">Usado no laudo de acidente. Pode vir preenchido pela extração dos autos com o Claude.</p>
          <CamposCompactos rec={rec} campos={CAMPOS_ACIDENTE} sempre={['acidenteData', 'acidenteLocal']} />
        </section>
      )}
      <section class="bloco">
        <h3>{extra ? 'Identificação' : 'Processo'}</h3>
        <CamposCompactos rec={rec} campos={processo} sempre={extra ? [] : ['numero', 'juizo', 'despachoRef']} />
      </section>
      <section class="bloco">
        <h3>Partes</h3>
        <CamposCompactos rec={rec} campos={partes} sempre={['autorNome', 'reuNome']} />
        {(!extra || cheio('autorAdv') || cheio('reuAdv')) && <details class="opcoes-caso"><summary>Advogados (uso interno, não saem nos documentos)</summary>
          <Campos rec={rec} campos={CAMPOS_PARTES.filter(([k]) => ['autorAdv', 'reuAdv'].includes(k))} />
        </details>}
      </section>
      <section class="bloco">
        <h3>Datas e prazos</h3>
        <CamposCompactos rec={rec} campos={prazos} sempre={['dataDiligencia', 'horaDiligencia', 'prazoLaudo']} />
        <ListaPrazos rec={rec} />
      </section>
      {extra && contextoLegal(c).prev && !ehParecerTecnico(c) && (
        <section class="bloco">
          <h3>PPP (LTCAT + PPP)</h3>
          <p class="dica">Quem emite o PPP e os dados administrativos do formulário. Cooperativa: o PPP sai só com os vínculos de cooperado; os demais ficam no LTCAT. Próprio segurado: contribuinte individual sem empresa.</p>
          <CamposCompactos rec={rec} campos={CAMPOS_PPP} sempre={['pppEmitente', 'pppEmitenteNome']} />
        </section>
      )}
      {c.papel === 'Perito do Juízo' && (
        <section class="bloco">
          <h3>Honorários e despacho</h3>
          <CamposCompactos rec={rec} campos={honPrincipais} sempre={['honorariosFixados', 'similaridade', 'honorariosAjg', ...(ajg ? [] : ['honHorasAnalise', 'honHorasDeslocamento', 'honHorasDiligencia', 'honHorasLaudo', 'honValorHora'])]} />
          {(() => {
            if (ajg) return <p class="dica">Com justiça gratuita (AJG), a majoração é pedida em múltiplos do valor máximo da tabela.</p>;
            const e = estimativaHonorarios(c);
            const r = (x) => x.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
            return <p class="dica">Sem AJG, a proposta e a majoração saem pela estimativa: {e.completa ? <b>{`${String(e.horas).replace('.', ',')} h × ${r(e.valorHora)} = ${r(e.tecnicos)}${e.despesas ? ` + despesas ${r(e.despesas)}` : ''} = ${r(e.total)}`}</b> : 'preencha as horas e o valor da hora (as despesas de viagem são opcionais).'}</p>;
          })()}
          <details class="opcoes-caso">
            <summary>Itens do despacho usados nas petições ({nItens} de {honItens.length} preenchidos)</summary>
            <p class="dica">Números dos itens do despacho (depósito, aceite, alvará, data da perícia, ofício, prazo do laudo): a extração dos autos preenche.</p>
            <Campos rec={rec} campos={honItens} />
          </details>
          {!extra && (
            <details class="opcoes-caso" open={!!(c.honAdiantRecebidoEm || c.honRecebidoEm || c.honSituacao)}>
              <summary>Recebimento – conferido no eproc / Projudi / PJe{c.honSituacao ? ` (${c.honSituacao})` : ''}</summary>
              <p class="dica">Perícia judicial não vai para o app de recebimentos: registre aqui o que o tribunal pagou. Tudo aparece no <a href="#/honorarios">Relatório de honorários</a>.</p>
              <Campos rec={rec} campos={CAMPOS_RECEBIMENTO_HON} />
            </details>
          )}
        </section>
      )}
      <div class="largo linha-botoes"><button type="button" class="mini perigo" onClick={excluir}>Mover caso para a lixeira</button></div>
    </div>
  );
}

function Antigo({ rec }) {
  let obj = {};
  try { obj = JSON.parse(rec.data.legado); } catch (e) { /* texto bruto */ }
  const linhas = Object.entries(obj).filter(([, v]) => v !== '' && v !== null && !(Array.isArray(v) && !v.length));
  return (
    <section class="bloco">
      <h3>Dados originais do app antigo (somente leitura)</h3>
      <p class="dica">Cópia integral do que estava no app antigo ({rec.data.origemLegado}). Os campos já foram distribuídos nas abas; consulte aqui se algo parecer faltar.</p>
      <table class="legado">
        <tbody>
          {linhas.map(([k, v]) => (
            <tr><th>{k}</th><td><pre>{typeof v === 'object' ? JSON.stringify(v, null, 1) : String(v)}</pre></td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// erro numa tela não deixa a página em branco: mostra o aviso com o detalhe (para mandar no print) e o resto do app segue
class ProtegeTela extends Component {
  constructor() { super(); this.state = { erro: null }; }
  componentDidCatch(erro) { console.error(erro); this.setState({ erro }); }
  componentDidUpdate(ant) { if (ant.chave !== this.props.chave && this.state.erro) this.setState({ erro: null }); }
  render() {
    if (this.state.erro) {
      return (
        <section class="bloco largo erro-tela">
          <h3>Esta tela teve um erro e não abriu</h3>
          <p>Os dados do caso estão salvos. Mande um print desta mensagem para a correção.</p>
          <pre class="prompt">{`v${__APP_VERSION__} – ${String(this.state.erro?.message || this.state.erro)}`}</pre>
          <button type="button" onClick={() => this.setState({ erro: null })}>Tentar de novo</button>
        </section>
      );
    }
    return this.props.children;
  }
}

// caso novo: escolher o tipo de trabalho (grava tipo, atuação, justiça, matéria, objeto e modalidade de uma vez)
function EscolherTrabalho({ rec }) {
  const escolher = async (m) => { await updateFields(rec.id, m.d); avisarAlteracao(); };
  return (
    <section class="bloco largo escolher-trabalho">
      <h2>Que trabalho é este?</h2>
      <p class="dica">Escolha uma vez; o app monta as etapas, os roteiros e os documentos para esse tipo de trabalho. Dá para ajustar depois em Dados do caso.</p>
      <div class="grade-trabalhos">
        {MODELOS_TRABALHO.map((m) => (
          <button type="button" class="trabalho" onClick={() => escolher(m)}><b>{m.rot}</b><small>{m.sub}</small></button>
        ))}
      </div>
    </section>
  );
}


// ---------- Prazos com contagem (leitura da intimação + dias, úteis ou corridos) ----------
const novoId = () => `pz-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
function rotuloDias(n) { return n === 0 ? 'vence hoje' : n > 0 ? `faltam ${n} dia${n === 1 ? '' : 's'} úte${n === 1 ? 'il' : 'is'}` : `vencido há ${-n} dia${n === -1 ? '' : 's'} úte${n === -1 ? 'il' : 'is'}`; }

export function ListaPrazos({ rec }) {
  const lista = Array.isArray(rec.data.prazos) ? rec.data.prazos : [];
  const calc = prazosDoCaso(rec.data);
  const [verFeitos, setVerFeitos] = useState(false);
  const gravar = async (nova) => { await updateFields(rec.id, { prazos: nova }); avisarAlteracao(); };
  // alt: horário da alteração de cada prazo, para a mescla entre aparelhos (merge.js) ficar com a versão mais nova de cada um
  const mudar = (id, k, v) => gravar(lista.map((p) => (p.id === id ? { ...p, [k]: v, alt: Date.now() } : p)));
  const mostrar = calc.filter((p) => verFeitos || !p.feito);
  return (
    <div class="prazos-lista">
      <p class="falta-grupo-tit"><b>Prazos com contagem</b> <small class="dica">{rec.data.tipoAtuacao === 'Extrajudicial' ? 'prazos combinados com o contratante: data de início + dias (úteis ou corridos)' : 'intimações e determinações: data da leitura + dias (úteis pelo CPC, com feriados nacionais e o recesso de 20/12 a 20/01)'}</small></p>
      {mostrar.map((p) => {
        const n = p.vence ? diasUteisAte(p.vence) : null;
        return (
          <div class={`prazo-item ${p.feito ? 'feito' : n !== null && n < 0 ? 'vencido' : n !== null && n <= 2 ? 'urgente' : ''}`} key={p.id}>
            <input class="cresce" type="text" placeholder="O que fazer (ex.: manifestar-se sobre os quesitos do autor)" value={p.oque || ''} onChange={(e) => mudar(p.id, 'oque', e.currentTarget.value)} />
            <div class="prazo-linha">
              <label>Mov./evento <input type="text" size="6" value={p.ref || ''} onChange={(e) => mudar(p.id, 'ref', e.currentTarget.value)} /></label>
              <label>Leitura / intimação <input type="date" value={p.inicio || ''} onChange={(e) => mudar(p.id, 'inicio', e.currentTarget.value)} /></label>
              <label>Dias <input type="number" min="1" style="width:4.5em" value={p.dias || ''} onChange={(e) => mudar(p.id, 'dias', e.currentTarget.value)} /></label>
              <label><input type="checkbox" checked={p.uteis !== false} onChange={(e) => mudar(p.id, 'uteis', e.currentTarget.checked)} /> úteis</label>
              <label><input type="checkbox" checked={!!p.feito} onChange={(e) => mudar(p.id, 'feito', e.currentTarget.checked)} /> cumprido</label>
              <button type="button" class="mini perigo" title="Excluir" onClick={async () => { if (await confirmar('Excluir este prazo?')) gravar(lista.map((x) => (x.id === p.id ? { ...x, excluido: true, alt: Date.now() } : x))); }}>✕</button>
            </div>
            <small class="dica">{p.vence ? <>Vence em <b>{dataBR(p.vence)}</b>{!p.feito && n !== null ? ` – ${rotuloDias(n)}` : ''}{p.venceManual ? ' (data digitada)' : ''}</> : 'Informe a data da leitura e os dias para o app calcular o vencimento.'}
              {' '}<label class="suave">· vencimento fixo <input type="date" value={p.venceManual || ''} onChange={(e) => mudar(p.id, 'venceManual', e.currentTarget.value)} /></label></small>
          </div>
        );
      })}
      <div class="linha-botoes">
        <button type="button" class="mini" onClick={() => gravar([...lista, { id: novoId(), oque: '', ref: '', inicio: '', dias: '', uteis: true }])}>＋ Prazo</button>
        <ColarIntimacao onPrazo={(p) => gravar([...lista, { id: novoId(), ...p }])} />
        {calc.some((p) => p.feito) && <button type="button" class="mini sec" onClick={() => setVerFeitos(!verFeitos)}>{verFeitos ? 'Esconder cumpridos' : `Ver cumpridos (${calc.filter((p) => p.feito).length})`}</button>}
      </div>
    </div>
  );
}

// faixa no topo do caso: prazo aberto vencido ou a 2 dias úteis
function AlertaPrazos({ rec, id }) {
  const abertos = prazosDoCaso(rec.data).filter((p) => !p.feito && p.vence).map((p) => ({ ...p, n: diasUteisAte(p.vence) })).filter((p) => p.n <= 2).sort((a, b) => a.n - b.n);
  if (!abertos.length) return null;
  return (
    <a class={`alerta-prazo ${abertos[0].n < 0 ? 'vencido' : ''}`} href={`#/caso/${id}/autos`}>
      ⏰ {abertos.map((p) => `${p.oque || 'Prazo'}${p.ref ? ` (${p.ref})` : ''}: ${dataBR(p.vence)} – ${rotuloDias(p.n)}`).join(' · ')}
    </a>
  );
}


// texto da intimação (DJEN, eproc, Projudi): o app acha o prazo e a data da publicação e cria o prazo
function ColarIntimacao({ onPrazo }) {
  const [aberto, setAberto] = useState(false);
  const [txt, setTxt] = useState('');
  const [disp, setDisp] = useState('');
  const [leitura, setLeitura] = useState('');
  if (!aberto) return <button type="button" class="mini sec" onClick={() => setAberto(true)}>Colar intimação</button>;
  const p = prazoNoTexto(txt);
  const inicio = leitura || (disp ? publicacaoDe(disp) : '');
  return (
    <div class="prazo-item">
      <textarea rows={4} placeholder="Cole aqui o texto da intimação ou do despacho" value={txt} onInput={(e) => setTxt(e.currentTarget.value)} />
      <div class="prazo-linha">
        <label>Disponibilizada no DJEN em <input type="date" value={disp} onInput={(e) => setDisp(e.currentTarget.value)} /></label>
        <label>ou leitura no sistema em <input type="date" value={leitura} onInput={(e) => setLeitura(e.currentTarget.value)} /></label>
      </div>
      <small class="dica">{p.dias ? `Prazo achado: ${p.dias} dia(s) ${p.uteis ? 'úteis' : 'corridos'}` : 'Não achei o prazo em dias no texto: informe-o depois no prazo criado.'}{inicio ? ` · início da contagem: ${inicio.split('-').reverse().join('/')}` : ''}{disp && !leitura ? ' (publicação = 1º dia útil depois da disponibilização)' : ''}</small>
      <div class="linha-botoes">
        <button type="button" class="mini" disabled={!txt.trim() || !inicio} onClick={() => { onPrazo({ oque: p.oque || 'Intimação', ref: disp ? `DJEN ${disp.split('-').reverse().join('/')}` : 'intimação', inicio, dias: String(p.dias || ''), uteis: p.uteis, origem: 'colado' }); setTxt(''); setDisp(''); setLeitura(''); setAberto(false); }}>Criar o prazo</button>
        <button type="button" class="mini sec" onClick={() => setAberto(false)}>Cancelar</button>
      </div>
    </div>
  );
}
