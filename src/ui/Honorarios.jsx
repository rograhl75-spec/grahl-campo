import { useState } from 'preact/hooks';
import { useLive } from './hooks.js';
import { relatorioHonorariosDados, relatorioHonorariosWord, reais } from '../honorarios.js';
import { baixarArquivo } from '../backup.js';
import { dataBR } from '../docx/reports.js';
import { updateFields } from '../db.js';
import { avisarAlteracao } from '../sync.js';

const SISTEMAS = [['eproc', 'eproc', 's-eproc'], ['Projudi', 'Projudi', 's-projudi'], ['PJe', 'PJe', 's-pje'], ['Outro', 'Outros sistemas', 's-outro']];
const CLS_SIT = { 'A receber': 'h-receber', 'Adiantamento recebido': 'h-parcial', 'Alvará / requisição expedido': 'h-alvara', Quitado: 'h-ok', 'Sem honorários / dispensado': 'h-sem' };

// Relatório dos honorários das perícias judiciais: o que falta receber, por sistema do tribunal, para conferir no eproc,
// no Projudi e no PJe (o app de recebimentos fica só com os trabalhos extrajudiciais)
export function Honorarios() {
  const [quitados, setQuitados] = useState(false);
  const [desde, setDesde] = useState('');
  const [msg, setMsg] = useState('');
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
        {totais.semValor > 0 && <p class="aviso-txt">{totais.semValor} processo(s) sem valor fixado: digite o valor do despacho direto na coluna "Fixado" (grava no caso).</p>}
        <div class="linha-botoes hon-filtros">
          <label class="check"><input type="checkbox" checked={quitados} onChange={(e) => setQuitados(e.currentTarget.checked)} /> incluir os quitados</label>
          <label class="campo inline"><span class="rotulo">desde</span><input type="date" value={desde} onInput={(e) => setDesde(e.currentTarget.value)} /></label>
          <button type="button" class="primario" onClick={word}>Baixar o relatório (Word, com o timbrado)</button>
        </div>
        {msg && <p class="ok-msg">{msg}</p>}
      </section>

      {!linhas.length && <p class="vazio grande">Nenhuma perícia judicial com honorários a receber.</p>}
      {SISTEMAS.map(([k, rot, cls]) => {
        const l = linhas.filter((x) => x.sistema === k);
        if (!l.length) return null;
        const sub = l.reduce((s, x) => s + (isFinite(x.saldo) ? x.saldo : 0), 0);
        return (
          <section class="bloco hon-grupo" key={k}>
            <h3><span class={`sistema ${cls}`}>{rot}</span> {l.length} processo(s) <span class="suave">· a receber {reais(sub)}</span></h3>
            <div class="tabela-rolagem">
              <table class="tabela-simples hon-tabela">
                <thead><tr><th>Processo</th><th>Partes / juízo</th><th>Laudo</th><th class="num">Fixado</th><th class="num">Recebido</th><th class="num">A receber</th><th>Situação</th><th class="num">Dias</th><th>Conferido</th></tr></thead>
                <tbody>{l.map((x) => (
                  <tr>
                    <td><a href={`#/caso/${encodeURIComponent(x.id)}/cadastro`} class="mono">{x.numero}</a>{x.tribunal && <small class="suave"> {x.tribunal}</small>}</td>
                    <td>{x.partes}{x.juizo && <><br /><small class="suave">{x.juizo}</small></>}</td>
                    <td>{x.entrega ? dataBR(x.entrega) : <span class="suave">—</span>}</td>
                    <td class="num">{x.fixadoOrigem === 'despacho' ? reais(x.fixado) : (
                      <span class="hon-informar">
                        <input inputMode="decimal" placeholder={x.fixadoOrigem === 'tabela' ? reais(x.fixado) : 'informar'} title="Valor fixado no despacho – grava no caso"
                          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                          onBlur={async (e) => { const v = e.currentTarget.value.trim(); if (!v) return; await updateFields(x.id, { honorariosFixados: v }); avisarAlteracao(); setMsg(`✓ Valor fixado gravado no caso ${x.numero}.`); }} />
                        {x.fixadoOrigem === 'tabela' && <small class="suave">pela tabela – confirme</small>}
                      </span>)}
                      {x.adiantamento ? <><br /><small class="suave">adiant. {reais(x.adiantamento)}</small></> : null}</td>
                    <td class="num">{reais(x.recebido)}</td>
                    <td class="num"><b>{reais(x.saldo)}</b></td>
                    <td><span class={`hon-sit ${CLS_SIT[x.situacao] || ''}`}>{x.situacao}</span></td>
                    <td class={`num ${x.dias > 180 ? 'alerta-txt' : x.dias > 90 ? 'aviso-txt' : ''}`}>{x.dias ?? (x.futuraDiligencia ? <small class="suave">diligência {dataBR(x.futuraDiligencia)}</small> : '—')}</td>
                    <td>{x.conferidoEm ? dataBR(x.conferidoEm) : <span class="suave">—</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        );
      })}
      <p class="dica">Registre o que o tribunal pagou em cada caso: 1. Autos → Honorários e despacho → "Recebimento". "Dias" = desde a entrega do laudo (ou a diligência, sem laudo entregue).</p>
    </div>
  );
}
