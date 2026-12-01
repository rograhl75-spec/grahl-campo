import { useState, useEffect } from 'preact/hooks';
import { useLive } from './hooks.js';
import { relatorioHonorariosDados, relatorioHonorariosWord, reais, promptInvestigarHonorarios, aplicarInvestigacaoHonorarios } from '../honorarios.js';
import { BotaoClaudeDireto, anexosDosAutos } from './ClaudeDireto.jsx';
import { perguntarClaude, temClaude } from '../claudeApi.js';
import { db } from '../db.js';
import { baixarArquivo } from '../backup.js';
import { dataBR } from '../docx/reports.js';
import { updateFields } from '../db.js';
import { avisarAlteracao } from '../sync.js';
import { confirmar } from './dialogo.jsx';

const SISTEMAS = [['eproc', 'eproc', 's-eproc'], ['Projudi', 'Projudi', 's-projudi'], ['PJe', 'PJe', 's-pje'], ['Outro', 'Outros sistemas', 's-outro']];
const CLS_SIT = { 'A receber': 'h-receber', 'Adiantamento recebido': 'h-parcial', 'Alvará / requisição expedido': 'h-alvara', Quitado: 'h-ok', 'Sem honorários / dispensado': 'h-sem' };

// Relatório dos honorários das perícias judiciais: o que falta receber, por sistema do tribunal, para conferir no eproc,
// no Projudi e no PJe (o app de recebimentos fica só com os trabalhos extrajudiciais)
export function Honorarios() {
  const [quitados, setQuitados] = useState(false);
  const [desde, setDesde] = useState('');
  const [msg, setMsg] = useState('');
  const [investigar, setInvestigar] = useState(null);
  const dados = useLive(() => relatorioHonorariosDados({ incluirQuitados: quitados, desde }), [quitados, desde], null);
  if (!dados) return <p class="vazio">Carregando…</p>;
  const { linhas, totais } = dados;
  const word = async () => {
    try { const r = await relatorioHonorariosWord({ incluirQuitados: quitados, desde }); baixarArquivo(r.blob, r.nome); setMsg(`✓ ${r.nome}`); } catch (e) { setMsg(`Erro: ${e.message}`); }
  };
  return (
    <div class="pagina honorarios">
      <section class="painel hon-cabeca">
        <div class="hon-titulo">
          <img src={`${import.meta.env.BASE_URL}logo-sm.png`} alt="GRAHL" />
          <div>
            <h2>Honorários periciais – perícias judiciais</h2>
            <p class="suave">Conferência no eproc, no Projudi e no PJe · {dataBR(new Date().toISOString().slice(0, 10))}</p>
          </div>
        </div>
        <div class="hon-kpis">
          <div class="kpi"><small>Processos</small><b>{totais.n}</b></div>
          <div class="kpi"><small>Fixado</small><b>{reais(totais.fixado)}</b></div>
          <div class="kpi"><small>Recebido</small><b>{reais(totais.recebido)}</b></div>
          <div class="kpi destaque"><small>A receber</small><b>{reais(totais.saldo)}</b></div>
        </div>
        {totais.semValor > 0 && <InvestigarTodos linhas={linhas.filter((x) => x.fixadoOrigem !== 'despacho')} setMsg={setMsg} />}
        {totais.semValor > 0 && <p class="aviso-txt">{totais.semValor} processo(s) sem valor fixado no caso: toque em "🔎 investigar nos autos" (o Claude lê os autos do caso e grava o valor fixado e os pagamentos encontrados) ou digite o valor.</p>}
        <div class="linha-botoes hon-filtros">
          <label class="check"><input type="checkbox" checked={quitados} onChange={(e) => setQuitados(e.currentTarget.checked)} /> incluir os quitados</label>
          <label class="campo inline"><span class="rotulo">desde</span><input type="date" value={desde} onInput={(e) => setDesde(e.currentTarget.value)} /></label>
          <button type="button" class="primario" onClick={word}>Baixar o relatório (Word, com o timbrado)</button>
        </div>
        {msg && <p class="ok-msg">{msg}</p>}
      </section>
      {linhas.some((x) => x.alerta) && (
        <section class="painel aviso-prazos">
          <h2>💰 O que pedir ou conferir</h2>
          {linhas.filter((x) => x.alerta).sort((a, b) => (a.acao === 'pedir' ? 0 : 1) - (b.acao === 'pedir' ? 0 : 1)).map((x) => (
            <a class={`agenda-item ${x.acao === 'pedir' ? 'vencido' : 'urgente'}`} href={`#/caso/${encodeURIComponent(x.id)}/peticoes`} key={x.id}>
              <div class="agenda-data"><b>{x.acao === 'pedir' ? 'Pedir' : 'Conferir'}</b><small>{reais(x.saldo)}</small></div>
              <div class="agenda-info"><div><b>{x.alerta}</b></div><div class="agenda-nome">{x.partes} · {x.numero}</div></div>
            </a>
          ))}
          <p class="dica">"Pedir" abre as petições do caso: use "Pagamento dos honorários". Registre as datas (sentença, trânsito, requisição) no caso, em Honorários e despacho → Recebimento, ou toque em "🔎 investigar nos autos".</p>
        </section>
      )}

      {!linhas.length && <p class="vazio grande">Nenhuma perícia judicial com honorários a receber.</p>}
      {SISTEMAS.map(([k, rot, cls]) => {
        const l = linhas.filter((x) => x.sistema === k);
        if (!l.length) return null;
        const sub = l.reduce((s, x) => s + (isFinite(x.saldo) ? x.saldo : 0), 0);
        return (
          <section class="bloco hon-grupo" key={k}>
            <h3><span class={`sistema ${cls}`}>{rot}</span> {l.length} processo(s) <span class="suave">· a receber {reais(sub)}</span></h3>
            <div class="tabela-rolagem">
              <table class="tabela-simples hon-tabela hon-cartoes">
                <thead><tr><th>Processo</th><th>Partes / juízo</th><th>Laudo</th><th class="num">Fixado</th><th class="num">Recebido</th><th class="num">A receber</th><th>Situação</th><th class="num">Dias</th><th>Conferido</th></tr></thead>
                <tbody>{l.map((x) => (<>
                  <tr key={x.id}>
                    <td data-l="Processo"><a href={`#/caso/${encodeURIComponent(x.id)}/cadastro`} class="mono">{x.numero}</a>{x.tribunal && <small class="suave"> {x.tribunal}</small>}</td>
                    <td data-l="Partes / juízo">{x.partes}{x.juizo && <><br /><small class="suave">{x.juizo}</small></>}</td>
                    <td data-l="Laudo">{x.entrega ? dataBR(x.entrega) : <span class="suave">—</span>}</td>
                    <td data-l="Fixado" class="num">{x.fixadoOrigem === 'despacho' ? reais(x.fixado) : (
                      <span class="hon-informar">
                        {temClaude() && <button type="button" class="mini primario" onClick={() => setInvestigar(investigar && investigar.id === x.id ? null : x)}>🔎 {investigar && investigar.id === x.id ? 'fechar' : 'investigar nos autos'}</button>}
                        <input inputMode="decimal" placeholder="ou digite" title="Valor fixado no despacho – grava no caso"
                          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                          onBlur={async (e) => { const v = e.currentTarget.value.trim(); if (!v) return; await updateFields(x.id, { honorariosFixados: v }); avisarAlteracao(); setMsg(`✓ Valor fixado gravado no caso ${x.numero}.`); }} />
                      </span>)}
                      {x.adiantamento ? <><br /><small class="suave">adiant. {reais(x.adiantamento)}</small></> : null}</td>
                    <td data-l="Recebido" class="num">{reais(x.recebido)}</td>
                    <td data-l="A receber" class="num"><b>{reais(x.saldo)}</b></td>
                    <td data-l="Situação"><span class={`hon-sit ${CLS_SIT[x.situacao] || ''}`}>{x.situacao}</span>{x.etapa && <><br /><small class={x.alerta ? 'alerta-txt' : 'suave'}>{x.alerta ? '⚠ ' : ''}{x.etapa}</small></>}</td>
                    <td data-l="Dias" class={`num ${x.dias > 180 ? 'alerta-txt' : x.dias > 90 ? 'aviso-txt' : ''}`}>{x.dias ?? (x.futuraDiligencia ? <small class="suave">diligência {dataBR(x.futuraDiligencia)}</small> : '—')}</td>
                    <td data-l="Conferido">{x.conferidoEm ? dataBR(x.conferidoEm) : <span class="suave">—</span>}</td>
                  </tr>
                  {investigar && investigar.id === x.id && (
                    <tr key={`${x.id}-inv`}><td colSpan={9}><InvestigarAutos x={x} fechar={() => setInvestigar(null)} setMsg={setMsg} /></td></tr>
                  )}
                </>))}</tbody>
              </table>
            </div>
          </section>
        );
      })}
      <p class="dica">Registre o andamento (sentença, trânsito, requisição) e o que o tribunal pagou em cada caso: 1. Autos → Honorários e despacho → "Recebimento". "Dias" = desde a entrega do laudo (ou a diligência, sem laudo entregue).</p>
    </div>
  );
}

// Lê os autos guardados no caso (1. Autos → A) com o Claude e grava o valor fixado, a forma e os pagamentos achados
function InvestigarAutos({ x, fechar, setMsg }) {
  const [n, setN] = useState(null);
  const [res, setRes] = useState(null);
  useEffect(() => { db.records.where('[caseId+kind]').equals([x.id, 'anexo']).toArray().then((l) => setN(l.filter((r) => !r.deleted && r.data.descricao === 'autos').length)); }, [x.id]);
  return (
    <section class="bloco hon-investigar" ref={(el) => { if (el && !el.dataset.visto) { el.dataset.visto = '1'; el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } }}>
      <div class="linha-botoes entre"><h3>🔎 Investigar os honorários nos autos – {x.numero}</h3><button type="button" class="mini sec" onClick={fechar}>fechar</button></div>
      <p class="dica">{x.partes}. O Claude lê {n === null ? 'os autos' : n ? `os ${n} PDF(s) dos autos guardados no caso` : 'os arquivos que você anexar abaixo (o caso não tem os autos guardados)'} e procura a decisão que fixou os honorários, a forma de pagamento e os pagamentos já feitos (alvará, RPV, depósito), com evento e folha. Não usa valor de tabela. O que você já preencheu no caso não é sobrescrito. Para ver pagamentos recentes, anexe a cópia atualizada dos autos ou o extrato do eproc/Projudi.</p>
      <BotaoClaudeDireto rotulo="Ler os autos e buscar os honorários" permitirArquivos rotuloArquivos="Anexar autos atualizados ou extrato de pagamentos (PDF)"
        instrucao={async () => promptInvestigarHonorarios(await db.records.get(x.id))}
        anexos={() => anexosDosAutos(x.id)}
        onResposta={async (t) => {
          const r = await aplicarInvestigacaoHonorarios(x.id, t);
          setRes(r);
          const m = r.fixado ? `✓ ${x.numero}: valor fixado ${r.fixado}${r.gravados.length ? ` (${r.gravados.length} campo(s) gravado(s) no caso)` : ''}.` : `${x.numero}: o valor fixado não foi encontrado nos autos. ${r.observacao}`;
          setMsg(m);
          return m;
        }} />
      {res && <p class="dica">{res.observacao}</p>}
    </section>
  );
}

// Investiga em sequência todos os processos sem valor fixado que têm os autos guardados no caso
function InvestigarTodos({ linhas, setMsg }) {
  const [rodando, setRodando] = useState(false);
  const [log, setLog] = useState([]);
  const [parar, setParar] = useState(false);
  if (!temClaude()) return <p class="aviso-txt">Para investigar nos autos (um processo ou todos de uma vez), configure a chave do Claude neste aparelho: <a href="#/config/claude">Configurações → Claude (API)</a>. A chave fica só no aparelho em que foi cadastrada.</p>;
  const rodar = async () => {
    setRodando(true); setLog([]); setParar(false);
    // separa pela contagem dos registros (sem baixar os PDFs) e confirma o lote uma vez, antes de começar
    const comAutos = [], semAutos = [];
    for (const x of linhas) ((await db.records.where('[caseId+kind]').equals([x.id, 'anexo']).toArray()).some((r) => !r.deleted && r.data.descricao === 'autos') ? comAutos : semAutos).push(x);
    const add = (t) => setLog((l) => [...l, t]);
    if (comAutos.length && !(await confirmar(`Vou enviar ao Claude os autos de ${comAutos.length} processo(s), um por vez. Cada envio costuma custar entre US$ 0,30 e 2, conforme o tamanho dos autos (sem cache, pois cada processo é lido uma vez só). Continuar?`, { ok: 'Investigar', cancelar: 'Cancelar' }))) { setRodando(false); return; }
    if (semAutos.length) add(`Sem os autos guardados no caso (anexe em 1. Autos → A ou use o botão do processo): ${semAutos.map((x) => x.numero).join(', ')}.`);
    let ok = 0;
    for (const [i, x] of comAutos.entries()) {
      if (window.__pararHon) { add('Interrompido.'); break; }
      add(`(${i + 1}/${comAutos.length}) ${x.numero} – lendo os autos…`);
      try {
        const r = await perguntarClaude({ instrucao: promptInvestigarHonorarios(await db.records.get(x.id)), anexos: await anexosDosAutos(x.id), maxTokens: 16000, cache: 'nao' });
        const a = await aplicarInvestigacaoHonorarios(x.id, r.texto);
        if (a.fixado) ok++;
        add(a.fixado ? `✓ ${x.numero}: valor fixado ${a.fixado}.` : `• ${x.numero}: não encontrado nos autos. ${a.observacao}`);
      } catch (e) { add(`✗ ${x.numero}: ${e.message}`); }
    }
    window.__pararHon = false;
    setMsg(`Investigação concluída: valor fixado encontrado em ${ok} de ${comAutos.length} processo(s) com autos guardados.`);
    setRodando(false);
  };
  return (
    <div class="hon-lote">
      <div class="linha-botoes">
        <button type="button" class="primario" disabled={rodando} onClick={rodar}>🔎 Investigar nos autos os {linhas.length} sem valor fixado</button>
        {rodando && <button type="button" class="sec" onClick={() => { window.__pararHon = true; setParar(true); }} disabled={parar}>Parar depois deste</button>}
      </div>
      <small class="dica">Um processo por vez, com os autos guardados em cada caso (cada leitura usa a sua chave do Claude). O que já está preenchido não é sobrescrito.</small>
      {log.length > 0 && <ul class="hon-log">{log.map((t) => <li>{t}</li>)}</ul>}
    </div>
  );
}
