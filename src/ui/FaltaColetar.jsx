// Faixa "Falta coletar" no topo do Campo: o roteiro do caso (tipo + profissão), conferido pelo que já está
// registrado, com os alertas do que não fecha. Funciona sem internet.
import { useState } from 'preact/hooks';
import { db, caseChildren, updateFields } from '../db.js';
import { avisarAlteracao } from '../sync.js';
import { useLive } from './hooks.js';
import { roteiroDoCaso } from '../roteiroCampo.js';

const TIPO = { acidente: 'Acidente do trabalho', pericia: 'Perícia judicial', assistente: 'Assistente técnico', ltcat: 'LTCAT extrajudicial', parecer: 'Parecer por entrevista' };

export async function lerRoteiro(caseId) {
  const caso = await db.records.get(caseId);
  if (!caso) return null;
  const [periodos, postos, medicoes, fotos, quesitos, agentes, fds, anexos] = await Promise.all(
    ['periodo', 'posto', 'medicao', 'foto', 'quesito', 'agenteAvaliado', 'fds', 'anexo'].map((k) => caseChildren(caseId, k)));
  const equipamentos = (await db.records.where('kind').equals('equip').toArray()).filter((e) => !e.deleted);
  return roteiroDoCaso({ c: caso.data, periodos, postos, medicoes, fotos, quesitos, agentes, fds, anexos, equipamentos });
}

export function FaltaColetar({ rec, extra = null }) {
  const [aberto, setAberto] = useState(false);
  const r = useLive(() => lerRoteiro(rec.id), [rec.id], null);
  if (!r) return null;
  const marcar = async (id, val) => {
    const atual = rec.data.roteiroCampo && typeof rec.data.roteiroCampo === 'object' ? rec.data.roteiroCampo : {};
    const novo = { ...atual };
    if (val) novo[id] = true; else delete novo[id];
    await updateFields(rec.id, { roteiroCampo: novo });
    avisarAlteracao();
  };
  const grupos = [...new Set(r.itens.map((x) => x.grupo))];
  const ok = !r.pendentes && !r.alertas.length;
  return (
    <section class={`bloco largo falta-coletar ${ok ? 'tudo-ok' : ''}`}>
      <button type="button" class="falta-topo" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>
        <span><b>{ok ? '✓ Coleta completa' : `Falta coletar: ${r.pendentes} de ${r.total}`}</b>
          {r.alertas.length > 0 && <span class="falta-alerta-n"> · ⚠ {r.alertas.length} alerta(s)</span>}
          <br /><small>{TIPO[r.tipo]}{r.profissao ? ` · ${r.profissao}` : ''}</small></span>
        <span class="falta-seta">{aberto ? '▲' : '▼'}</span>
      </button>
      {extra}
      {aberto && (
        <div class="falta-corpo">
          {r.alertas.map((a) => <p class="falta-alerta" key={a.id}>⚠ {a.texto}</p>)}
          {grupos.map((gr) => {
            const its = r.itens.filter((x) => x.grupo === gr);
            const falta = its.filter((x) => !x.feito).length;
            return (
              <div class="falta-grupo" key={gr}>
                <p class="falta-grupo-tit"><b>{gr}</b> <span class="contador">{its.length - falta}/{its.length}</span></p>
                {its.map((x) => (
                  <label class={`falta-item ${x.feito ? 'feito' : ''}`} key={x.id}>
                    <input type="checkbox" checked={x.feito} disabled={x.auto && x.feito && !x.dispensado}
                      onChange={(e) => marcar(x.id, e.currentTarget.checked)} />
                    <span>{x.texto}{x.dispensado && <small> (não se aplica)</small>}{!x.feito && x.dica && <small class="dica"> {x.dica}</small>}</span>
                  </label>
                ))}
              </div>
            );
          })}
          <p class="dica">Os itens com conferência automática são marcados quando o dado é registrado no app; marque um deles à mão só se não se aplicar a este caso.</p>
        </div>
      )}
    </section>
  );
}
