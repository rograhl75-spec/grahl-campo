import { ouvirAtualizacao } from '../atualizacao.js';
import { Honorarios } from './Honorarios.jsx';
import { useEffect, useState } from 'preact/hooks';
import { onSyncState, sincronizarAgora } from '../sync.js';
import { useHash, ir, useLive } from './hooks.js';
import { db } from '../db.js';
import { RoteiroPerguntas } from './Campo.jsx';
import { Casos } from './Casos.jsx';
import { Caso } from './Caso.jsx';
import { Config } from './Config.jsx';
import { Paradigmas } from './Paradigmas.jsx';
import { Icone } from './Icone.jsx';
import { iniciarBasesUsuario } from '../basesUsuario.js';
import { ouvir as ouvirGravador, pararGravacao, recuperarGravacao } from '../gravador.js';
import { avisarAlteracao } from '../sync.js';
import { avisar } from './dialogo.jsx';
import { PainelTarefas } from './Tarefas.jsx';

// altura real do cabeçalho (ele quebra em 2–3 linhas no tablet em retrato): as abas fixas ficam logo abaixo
function useAlturaTopo() {
  useEffect(() => {
    const el = document.querySelector('.topo');
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--topo-h', `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
}

export function App() {
  useAlturaTopo();
  useEffect(() => { iniciarBasesUsuario(); }, []);
  const hash = useHash();
  const partes = hash.replace(/^#\/?/, '').split('/');
  // janela separada do roteiro de perguntas (ao lado do Meet): só o roteiro, sem o topo do app
  if (partes[0] === 'roteiro' && partes[1]) return <JanelaRoteiro id={decodeURIComponent(partes[1])} />;
  let tela;
  if (partes[0] === 'caso' && partes[1]) tela = <Caso key={partes[1]} id={decodeURIComponent(partes[1])} aba={partes[2] || 'resumo'} />;
  else if (partes[0] === 'config') tela = <Config aba={partes[1] || 'nuvem'} />;
  else if (partes[0] === 'honorarios') tela = <Honorarios />;
  else if (partes[0] === 'paradigmas') tela = <Paradigmas aba={partes[1] || 'veiculos'} />;
  else tela = <Casos />;
  return (
    <div class="app">
      <header class="topo">
        <a class="marca" href="#/" title="Casos">
          <img src={`${import.meta.env.BASE_URL}logo-sm.png`} alt="GRAHL" />
          <span class="marca-txt">Campo<small>Perícias · v{__APP_VERSION__}</small></span>
        </a>
        <nav>
          <a href="#/" class={partes[0] === '' || partes[0] === 'caso' || partes[0] === 'honorarios' ? 'ativo' : ''}>Casos</a>
          <a href="#/paradigmas" class={partes[0] === 'paradigmas' ? 'ativo' : ''}>Bases técnicas</a>
          <a href="#/config" class={partes[0] === 'config' ? 'ativo' : ''}>Configurações</a>
        </nav>
        <ModoCampo />
        <SyncBadge />
        <AvisoAtualizacao />
      </header>
      <BarraGravacao />
      <AvisoEspaco />
      <main>{tela}</main>
      <PainelTarefas />
    </div>
  );
}

function ModoCampo() {
  const ler = () => { try { return localStorage.getItem('modoCampo') === '1'; } catch (e) { return false; } };
  const [on, setOn] = useState(ler());
  useEffect(() => { document.body.classList.toggle('modo-campo', on); }, [on]);
  const alterna = () => { const n = !on; setOn(n); try { localStorage.setItem('modoCampo', n ? '1' : '0'); } catch (e) { /* ignore */ } };
  return (
    <button type="button" class={`modo-btn ${on ? 'on' : ''}`} onClick={alterna} title="Letras e botões maiores, alto contraste">
      <Icone nome="sol" tam={16} />{on ? 'Modo campo ligado' : 'Modo campo'}
    </button>
  );
}

function SyncBadge() {
  const [s, setS] = useState(null);
  useEffect(() => onSyncState(setS), []);
  if (!s) return null;
  let cls = 'ok', txt;
  const pend = s.pending + s.fotosPendentes;
  if (!s.configured) { cls = 'neutro'; txt = s.desligada ? 'Salvo neste aparelho (nuvem desligada)' : 'Salvo neste aparelho (nuvem não configurada)'; }
  else if (!s.user) { cls = 'alerta'; txt = 'Salvo neste aparelho · entre para sincronizar'; }
  else if (!s.online) { cls = 'alerta'; txt = pend ? `Sem internet · ${pend} alteração(ões) guardadas no aparelho` : 'Sem internet · tudo guardado no aparelho'; }
  else if (s.error) { cls = 'erro'; txt = `Salvo no aparelho · nuvem com erro: ${s.error}`; }
  else if (pend) { cls = 'alerta'; txt = `Salvo no aparelho · enviando ${pend}…`; }
  else if (s.fotosComFalha) { cls = 'alerta'; txt = `Sincronizado · ${s.fotosComFalha} arquivo(s) não subiram – toque para tentar de novo`; }
  else txt = `Sincronizado${s.lastSync ? ' às ' + new Date(s.lastSync).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''}`;
  return (
    <button type="button" class={`sync ${cls}`} title={txt} aria-live="polite"
      onClick={() => (s.configured && s.user ? sincronizarAgora() : ir('/config/nuvem'))}>
      <span class="ponto" />{txt}
    </button>
  );
}

// Barra fixa enquanto grava: aparece em qualquer aba (a gravação não para ao trocar de tela)
function BarraGravacao() {
  const [g, setG] = useState({ gravando: false });
  const [seg, setSeg] = useState(0);
  useEffect(() => ouvirGravador(setG), []);
  useEffect(() => {
    // gravação interrompida (o sistema fechou a página): o que foi gravado volta como áudio da vistoria
    recuperarGravacao().then((r) => { if (r) { avisarAlteracao(); avisar(`Uma gravação interrompida foi recuperada (${r.nome}). Está na Diligência, na vistoria correspondente.`); } }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!g.gravando) return undefined;
    const t = setInterval(() => setSeg((Date.now() - g.inicio) / 1000), 1000);
    return () => clearInterval(t);
  }, [g.gravando, g.inicio]);
  if (!g.gravando) return null;
  const mm = `${String(Math.floor(seg / 60)).padStart(2, '0')}:${String(Math.floor(seg % 60)).padStart(2, '0')}`;
  return (
    <div class="barra-gravacao" role="status">
      <span class="ponto" aria-hidden="true" /> Gravando a {g.n}ª vistoria · {mm}
      <a href={`#/caso/${encodeURIComponent(g.caseId)}/campo`}>abrir</a>
      <button type="button" onClick={async () => { try { await pararGravacao(); } catch (e) { window.alert(e.message); } avisarAlteracao(); }}>■ Parar e salvar</button>
    </div>
  );
}

// versão nova publicada: avisa e o app recarrega sozinho quando nada estiver em andamento
function AvisoAtualizacao() {
  const [st, setSt] = useState({ pendente: false, versao: '' });
  useEffect(() => ouvirAtualizacao(setSt), []);
  if (!st.pendente) return null;
  return <span class="aviso-atualizacao" title="O app recarrega sozinho quando não houver gravação, envio ao Claude ou campo em edição">⟳ Atualizando para a {st.versao ? `v${st.versao}` : 'versão nova'}…</span>;
}

function JanelaRoteiro({ id }) {
  const rec = useLive(() => db.records.get(id), [id], null);
  useEffect(() => { if (rec?.data) document.title = `Roteiro – ${rec.data.autorNome || 'entrevista'}`; }, [rec?.data?.autorNome]);
  if (!rec) return <p class="vazio">Carregando o caso…</p>;
  return (
    <main class="janela-roteiro">
      <p class="falta-grupo-tit"><b>{rec.data.autorNome || 'Caso'}</b>{rec.data.numero ? <small class="dica"> · {rec.data.numero}</small> : null}</p>
      <small class="dica">Esta janela acompanha o caso: o que você marcar aqui aparece no app, e vice-versa.</small>
      <RoteiroPerguntas rec={rec} janela />
    </main>
  );
}


// aparelho perto do limite de armazenamento: avisa antes de a gravação ou um anexo falhar por falta de espaço
function AvisoEspaco() {
  const [pct, setPct] = useState(NaN);
  useEffect(() => {
    const ver = () => import('../espaco.js').then((m) => m.estadoEspaco()).then((e) => setPct(e.pct)).catch(() => {});
    ver();
    const t = setInterval(ver, 10 * 60 * 1000);
    return () => clearInterval(t);
  }, []);
  if (!(pct >= 80)) return null;
  return (
    <div class="alerta-prazo" role="status">⚠ O armazenamento deste aparelho está {Math.round(pct)}% cheio. Antes de gravar ou anexar, libere espaço em <a href="#/config/aparelho">Configurações → Este aparelho</a> (arquivos de casos encerrados que já estão na nuvem).</div>
  );
}
