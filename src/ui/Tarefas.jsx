// Painel das tarefas do Claude em segundo plano (canto inferior da tela): as em andamento, com a etapa,
// e o aviso quando cada uma termina (pronto ou falhou), com o atalho para o caso.
import { useEffect, useState } from 'preact/hooks';
import { listaTarefas, ouvirTarefas, dispensarTarefa, emAndamentoClaude } from '../tarefasClaude.js';

const tempo = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`; };

const CHAVE_MIN = 'campo-tarefas-minimizado';
const lerMin = () => { try { return localStorage.getItem(CHAVE_MIN) === '1'; } catch { return false; } };

export function PainelTarefas() {
  const [, setN] = useState(0);
  // painel recolhido num selo pequeno (fica lembrado): não cobre a tela enquanto se trabalha em outro caso
  const [min, setMin] = useState(lerMin);
  const minimizar = (v) => { setMin(v); try { localStorage.setItem(CHAVE_MIN, v ? '1' : '0'); } catch { /* ignora */ } };
  useEffect(() => ouvirTarefas(() => setN((n) => n + 1)), []);
  // relógio das tarefas em andamento
  const andamento = emAndamentoClaude();
  useEffect(() => {
    if (!andamento.length) return undefined;
    const t = setInterval(() => setN((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [andamento.length]);
  // fechar ou recarregar o app interrompe o envio: o navegador pergunta antes
  useEffect(() => {
    const f = (e) => { if (emAndamentoClaude().length) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', f);
    return () => window.removeEventListener('beforeunload', f);
  }, []);
  const avisos = listaTarefas().filter((t) => t.estado !== 'andamento' && !t.dispensada);
  if (!andamento.length && !avisos.length) return null;
  return (
    <div class="tarefas-painel" aria-live="polite">
      {avisos.map((t) => (
        <div class={`tarefa-aviso ${t.estado === 'ok' ? 'ok' : 'falhou'}`} role="status" key={t.id}>
          <div class="tarefa-aviso-topo">
            <b>{t.estado === 'ok' ? '✓ Pronto' : '✕ Não concluído'}: {t.titulo}</b>
            <button type="button" class="tarefa-fechar" aria-label="Fechar o aviso" onClick={() => dispensarTarefa(t.id)}>×</button>
          </div>
          {t.caso && <div class="tarefa-caso">{t.caso}</div>}
          <div class="tarefa-txt">{t.estado === 'ok' ? t.resumo : t.erro}</div>
          {t.link && location.hash !== t.link && <a class="tarefa-link" href={t.link} onClick={() => dispensarTarefa(t.id)}>{t.caseId ? "Abrir o caso" : "Voltar à tela do envio"}</a>}
        </div>
      ))}
      {andamento.length > 0 && min && (
        <button type="button" class="tarefa-selo" onClick={() => minimizar(false)} aria-label="Mostrar as tarefas do Claude">
          <span class="tarefa-giro" aria-hidden="true" /> Claude trabalhando ({andamento.length})
        </button>
      )}
      {andamento.length > 0 && !min && (
        <div class="tarefa-andamento">
          <div class="tarefa-aviso-topo">
            <b><span class="tarefa-giro" aria-hidden="true" /> Claude trabalhando ({andamento.length})</b>
            <button type="button" class="tarefa-fechar" aria-label="Minimizar" title="Minimizar" onClick={() => minimizar(true)}>–</button>
          </div>
          {andamento.map((t) => (
            <div class="tarefa-item" key={t.id}>
              <a href={t.link || '#/'}>{[t.caso, t.titulo].filter(Boolean).join(' – ')}</a>
              <span>{t.etapa} · {tempo(Date.now() - t.inicio)}</span>
            </div>
          ))}
          <small>Pode abrir outro caso e mandar outro documento. Mantenha o app aberto.</small>
        </div>
      )}
    </div>
  );
}
