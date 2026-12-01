import { useState } from 'preact/hooks';
import { db, createRecord } from '../db.js';
import { avisarAlteracao } from '../sync.js';
import { FASE, NOVO_CASO, etapaDaFase } from '../schema.js';
import { dataBR } from '../docx/reports.js';
import { useLive, ir } from './hooks.js';
import { usosDaArt, situacaoArt } from '../artUso.js';
import { sincronizarRecebimentos } from '../recebimentos.js';
import { useEffect } from 'preact/hooks';
import { prazosDoCaso, diasUteisAte } from '../prazos.js';

function semAcento(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
function hojeIso() { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
function diasAte(iso) { return Math.round((new Date(iso + 'T12:00:00') - new Date(hojeIso() + 'T12:00:00')) / 86400000); }

export const FASE_COR = {
  'A preparar': 'f-prep', 'Aguardando depósito dos honorários': 'f-dep', 'Diligência agendada': 'f-agend', 'Diligência realizada': 'f-real', 'Laudo / parecer em elaboração': 'f-laudo',
  'Aguardando manifestação / esclarecimentos': 'f-aguard', 'Respondendo quesitos suplementares': 'f-supl', 'Concluído': 'f-ok', 'Arquivado': 'f-arq',
};

export function siglaTipo(d) {
  if (d.tipoAtuacao === 'Extrajudicial') return ['EXTRA', 't-extra', 'Extrajudicial'];
  if (/Fazenda/i.test(d.justica || '') || d.materia === 'Administrativa (servidor)') return ['FAZ', 't-faz', 'Fazenda Pública'];
  if (d.materia === 'Previdenciária' || d.materia === 'Acidentária') return ['PREV', 't-prev', d.materia];
  if (/\bINSS\b|Instituto Nacional do Seguro Social/i.test(d.reuNome || '') && d.justica !== 'Justiça do Trabalho') return ['PREV', 't-prev', 'Previdenciária'];
  return ['TRAB', 't-trab', d.materia || 'Trabalhista'];
}

// grupos da tela inicial (mesma ordem da sigla): cada tipo com a sua agenda e os seus cartões
export const CLASSE_TIPO = { EXTRA: 't-extra', PREV: 't-prev', TRAB: 't-trab', FAZ: 't-faz' };
export const TIPOS_CASO = [['EXTRA', 'Extrajudicial'], ['PREV', 'Judicial – previdenciário'], ['TRAB', 'Judicial – trabalhista'], ['FAZ', 'Judicial – Fazenda Pública']];
const lerTipo = () => { try { return localStorage.getItem('casos.tipo') || 'todos'; } catch { return 'todos'; } };
const gravarTipo = (t) => { try { localStorage.setItem('casos.tipo', t); } catch { /* sem armazenamento */ } };

export function papelCurto(p) {
  if (p === 'Perito do Juízo') return 'Perito';
  if (/autor/i.test(p || '')) return 'Assist. autor';
  if (/réu/i.test(p || '')) return 'Assist. réu';
  if (/Parecer/i.test(p || '')) return 'Parecer';
  return 'Laudo extrajudicial';
}

const somaDias = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const FASES_LAUDO_PENDENTE = ['A preparar', 'Aguardando depósito dos honorários', 'Diligência agendada', 'Diligência realizada', 'Laudo / parecer em elaboração', undefined, ''];
// prazos vencidos há até 15 dias continuam visíveis (em vermelho); diligência passada não é prazo
function vencidoRelevante(rot, data, d, hoje) {
  if (!data || data >= hoje || rot === 'Diligência' || data < somaDias(hoje, -15)) return false;
  if (/laudo/i.test(rot)) return FASES_LAUDO_PENDENTE.includes(d.fase);
  if (/Esclarecimentos/.test(rot)) return d.fase === 'Respondendo quesitos suplementares';
  return true;
}
export function proximaData(d, hoje = hojeIso()) {
  const datas = [['Diligência', d.dataDiligencia], ['Laudo', d.prazoLaudo], ['Manifestação', d.prazoManifestacao], ['Esclarecimentos', d.prazoEsclarecimentos]];
  // prazos com contagem: ficam até serem marcados como cumpridos (vencidos não somem)
  const abertos = prazosDoCaso(d).filter((p) => !p.feito && p.vence).map((p) => [p.oque ? `Prazo: ${p.oque.slice(0, 40)}` : 'Prazo', p.vence]);
  const venc = [...datas.filter(([r, x]) => vencidoRelevante(r, x, d, hoje)), ...abertos.filter(([, x]) => x < hoje)].sort((a, b) => a[1].localeCompare(b[1]));
  datas.push(...abertos);
  const fut = datas.filter(([, x]) => x && x >= hoje).sort((a, b) => a[1].localeCompare(b[1]));
  return venc[0] ? [...venc[0], true] : fut[0] ? [...fut[0], false] : null;
}

function compromissos(casos) {
  const hoje = hojeIso();
  const lim = somaDias(hoje, 30);
  const out = [];
  for (const c of casos) {
    const d = c.data;
    // prazos com contagem: em qualquer fase (intimação depois do laudo), até serem marcados como cumpridos
    for (const p of prazosDoCaso(d)) {
      if (p.feito || !p.vence) continue;
      const rot = `Prazo: ${p.oque || 'intimação'}${p.ref ? ` (${p.ref})` : ''}`;
      if (p.vence < hoje) out.push({ c, rot, data: p.vence, vencido: true });
      else if (p.vence <= lim) out.push({ c, rot, data: p.vence });
    }
    if (['Concluído', 'Arquivado'].includes(d.fase)) continue;
    for (const [rot, data, hora] of [['Diligência', d.dataDiligencia, d.horaDiligencia], ['Prazo do laudo', d.prazoLaudo], ['Manifestação', d.prazoManifestacao], ['Esclarecimentos', d.prazoEsclarecimentos]]) {
      if (data && data >= hoje && data <= lim) out.push({ c, rot, data, hora });
      else if (vencidoRelevante(rot, data, d, hoje)) out.push({ c, rot, data, hora, vencido: true });
    }
  }
  return out.sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || '')));
}

export function Casos() {
  const casos = useLive(async () => (await db.records.where('kind').equals('caso').toArray()).filter((c) => !c.deleted), [], null);
  const [busca, setBusca] = useState('');
  const [fase, setFase] = useState('ativos');
  const [tipo, setTipoEstado] = useState(lerTipo);
  const setTipo = (t) => { setTipoEstado(t); gravarTipo(t); };

  const novo = async () => {
    const r = await createRecord('caso', null, { ...NOVO_CASO, objeto: [] });
    avisarAlteracao();
    ir(`/caso/${r.id}/cadastro`);
  };

  if (!casos) return <p class="vazio">Carregando…</p>;
  const termo = semAcento(busca.trim());
  const emAndamento = (c) => !['Concluído', 'Arquivado'].includes(c.data.fase);
  // contagem por tipo: casos em andamento
  const porTipo = {};
  for (const c of casos) if (emAndamento(c)) { const t = siglaTipo(c.data)[0]; porTipo[t] = (porTipo[t] || 0) + 1; }
  const tiposPresentes = TIPOS_CASO.filter(([t]) => casos.some((c) => siglaTipo(c.data)[0] === t));
  const tipoAtivo = tipo !== 'todos' && tiposPresentes.some(([t]) => t === tipo) ? tipo : 'todos';
  const doTipo = tipoAtivo === 'todos' ? casos : casos.filter((c) => siglaTipo(c.data)[0] === tipoAtivo);
  const contagem = {};
  for (const c of doTipo) contagem[c.data.fase || 'A preparar'] = (contagem[c.data.fase || 'A preparar'] || 0) + 1;
  const ativos = doTipo.filter(emAndamento).length;
  let lista = doTipo.filter((c) => {
    const d = c.data;
    if (fase === 'ativos' && ['Concluído', 'Arquivado'].includes(d.fase)) return false;
    if (fase !== 'ativos' && fase !== 'todos' && (d.fase || 'A preparar') !== fase) return false;
    if (!termo) return true;
    return semAcento([d.numero, d.autorNome, d.reuNome, d.contratante, d.juizo, d.comarca, d.vistoriaLocal, d.autorCpf, d.reuCnpj].join(' ')).includes(termo);
  });
  // ordem: prazos vencidos, depois a próxima data, depois os sem data (mais recentes primeiro)
  const chave = (c) => { const p = proximaData(c.data); return p ? (p[2] ? '0' : '1') + p[1] : '2'; };
  lista = lista.sort((a, b) => chave(a).localeCompare(chave(b)) || b.updatedAt - a.updatedAt);
  const prox = compromissos(doTipo);
  // "todos os tipos": cartões em seções por tipo, cada uma na ordem das datas
  const secoes = tipoAtivo === 'todos' && tiposPresentes.length > 1 && !termo
    ? TIPOS_CASO.map(([t, rot]) => [t, rot, lista.filter((c) => siglaTipo(c.data)[0] === t)]).filter(([, , l]) => l.length) : null;

  return (
    <div class="pagina">
      <div class="barra-casos">
        <input class="busca" type="search" placeholder="Buscar por nome, número, CPF, CNPJ, empresa, vara…" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
        <a class="botao sec grande" href="#/honorarios" title="Honorários das perícias judiciais: o que falta receber, para conferir no eproc, no Projudi e no PJe">Honorários judiciais</a>
        <button type="button" class="primario grande" onClick={novo}>＋ Novo caso</button>
      </div>

      <AvisoPrazos casos={casos} />
      <AvisoArts casos={casos} />
      <AvisoRecebimentos />

      {tiposPresentes.length > 1 && (
        <div class="chips filtros tipos-caso">
          {[['todos', 'Todos os tipos'], ...tiposPresentes].map(([t, rot]) => (
            <button type="button" class={`chip ${tipoAtivo === t ? 'on' : ''}`} onClick={() => setTipo(t)}>
              {t !== 'todos' && <span class={`sigla ${CLASSE_TIPO[t]}`}>{t}</span>}
              {' '}{rot}
              {t !== 'todos' && porTipo[t] ? <span class="chip-n">{porTipo[t]}</span> : null}
            </button>
          ))}
        </div>
      )}

      {!busca && (
        <section class="painel">
          <div class="painel-titulo">
            <h2>Agenda – vencidos e próximos 30 dias{tipoAtivo !== 'todos' ? ` – ${TIPOS_CASO.find(([t]) => t === tipoAtivo)[1]}` : ''}</h2>
            <span class="painel-resumo">{ativos} caso(s) em andamento</span>
          </div>
          {!prox.length && <p class="vazio">Nenhuma diligência ou prazo cadastrado para os próximos 30 dias.</p>}
          <div class="agenda">
            {prox.map(({ c, rot, data, hora, vencido }) => {
              const dias = diasAte(data);
              const [sig, cls] = siglaTipo(c.data);
              return (
                <a class={`agenda-item ${vencido ? 'vencido' : dias <= 3 ? 'urgente' : dias <= 7 ? 'breve' : ''}`} href={`#/caso/${c.id}/${/dilig|vistoria/i.test(rot) ? 'campo' : /laudo/i.test(rot) ? 'laudo' : /esclarec|manifesta|suplement/i.test(rot) ? 'peticoes' : 'autos'}`}>
                  <div class="agenda-data">
                    <b>{dataBR(data).slice(0, 5)}</b>
                    <small>{vencido ? `vencido há ${-dias} dia${dias === -1 ? '' : 's'}` : dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : `em ${dias} dias`}</small>
                  </div>
                  <div class="agenda-info">
                    <div><span class={`sigla ${cls}`}>{sig}</span> <b>{rot}</b>{hora ? ` às ${hora}` : ''}</div>
                    <div class="agenda-nome">{c.data.autorNome || 'Caso sem nome'}{c.data.reuNome ? ` × ${c.data.reuNome}` : ''}</div>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      )}

      <div class="chips filtros">
        {['ativos', ...FASE.filter((f) => contagem[f] || fase === f), 'todos'].map((f) => (
          <button type="button" class={`chip ${fase === f ? 'on' : ''}`} onClick={() => setFase(f)}>
            {f === 'ativos' ? 'Em andamento' : f === 'todos' ? 'Todos' : f}
            {f !== 'ativos' && f !== 'todos' && contagem[f] ? <span class="chip-n">{contagem[f]}</span> : null}
          </button>
        ))}
      </div>
      {!lista.length && (
        <div class="vazio grande">
          {casos.length ? 'Nenhum caso com esse filtro.' : 'Nenhum caso ainda. Toque em "Novo caso" ou traga os casos do app antigo em Configurações.'}
        </div>
      )}
      {secoes ? secoes.map(([t, rot, l]) => (
        <section class="grupo-tipo" key={t}>
          <h3 class="grupo-tipo-titulo"><span class={`sigla ${CLASSE_TIPO[t]}`}>{t}</span> {rot} <span class="chip-n">{l.length}</span></h3>
          <div class="cartoes">{l.map((c) => <CartaoCaso c={c} key={c.id} />)}</div>
        </section>
      )) : (
        <div class="cartoes">
          {lista.map((c) => <CartaoCaso c={c} key={c.id} />)}
        </div>
      )}
    </div>
  );
}

function CartaoCaso({ c }) {
  const d = c.data;
  const [sig, cls, rotTipo] = siglaTipo(d);
  const prox = proximaData(d);
  return (
    <a class={`cartao ${cls}`} href={`#/caso/${c.id}/${etapaDaFase(d) || 'autos'}`}>
      <div class="cartao-topo">
        <span class={`sigla ${cls}`} title={rotTipo}>{sig}</span>
        <span class="cartao-papel">{papelCurto(d.papel)}</span>
        <span class={`fase ${FASE_COR[d.fase] || 'f-prep'}`}>{d.fase || 'A preparar'}</span>
      </div>
      <div class="cartao-autor">{d.autorNome || d.contratante || 'Caso sem nome'}</div>
      {d.reuNome && <div class="cartao-reu">× {d.reuNome}</div>}
      <div class="cartao-proc">{d.tipoAtuacao === 'Extrajudicial' ? (d.objeto || []).join(' · ') || 'extrajudicial' : d.numero || 'sem número'}</div>
      {d.juizo && <div class="cartao-juizo">{d.juizo}</div>}
      <div class="cartao-rodape">
        {prox ? <span class={prox[2] || diasAte(prox[1]) <= 7 ? 'data-alerta' : ''}>{prox[2] ? '⚠ ' : ''}{prox[0]}{prox[2] ? ' vencido' : ''}: <b>{dataBR(prox[1])}</b></span> : <span class="suave">Sem data marcada</span>}
      </div>
    </a>
  );
}

// ARTs esgotadas ou perto do fim (só as que já têm uso e o nº de trabalhos informado)
function AvisoArts({ casos }) {
  const lista = useLive(async () => {
    const arts = (await db.records.where('kind').equals('artCad').toArray()).filter((a) => !a.deleted);
    const out = [];
    for (const a of arts) {
      const n = (await usosDaArt(a.id, casos)).length;
      const s = situacaoArt(a, n);
      if (n && s.previstos && s.nivel !== 'ok') out.push({ a, s });
    }
    return out;
  }, [casos.length, casos.map((c) => c.data.artId || '').join('|')], []);
  if (!lista.length) return null;
  return (
    <div class="evidencias alerta" role="status">
      {lista.map(({ a, s }) => <span><b>ART nº {a.data.numero || '—'}</b>{a.data.finalidade ? ` (${a.data.finalidade})` : ''}: {s.texto}.</span>)}
      <span><a href="#/config/arts">Configurações → ARTs</a>: relatório de uso e cadastro da nova ART.</span>
    </div>
  );
}

// app de recebimentos: uma rodada por sessão ao abrir a tela inicial (casos extrajudiciais novos e mudanças de fase)
let rodadaRecebimentos = null;
function AvisoRecebimentos() {
  const [r, setR] = useState(null);
  useEffect(() => {
    if (!rodadaRecebimentos) rodadaRecebimentos = sincronizarRecebimentos().catch((e) => ({ erro: e.message }));
    rodadaRecebimentos.then(setR);
  }, []);
  if (!r) return null;
  if (r.erro) return <div class="evidencias alerta" role="status"><span>App de recebimentos: {r.erro} <a href="#/config/recebimentos">Configurações → Recebimentos</a></span></div>;
  if (!r.pendentes && !r.criados) return null;
  return (
    <div class="evidencias" role="status">
      {r.criados > 0 && <span>✓ {r.criados} trabalho(s) extrajudicial(is) criado(s) no app de recebimentos.</span>}
      {r.pendentes > 0 && <span>{r.pendentes} caso(s) extrajudicial(is) aguardam você ligar ou criar no app de recebimentos: <a href="#/config/recebimentos">Configurações → Recebimentos → Prévia</a>.</span>}
    </div>
  );
}


// Prazos vencidos ou a até 2 dias úteis, em qualquer caso: sempre visível (também durante a busca)
function AvisoPrazos({ casos }) {
  const lista = [];
  for (const c of casos || []) {
    if (c.deleted) continue;
    for (const p of prazosDoCaso(c.data)) {
      if (p.feito || !p.vence) continue;
      const n = diasUteisAte(p.vence);
      if (n <= 2) lista.push({ c, p, n });
    }
  }
  if (!lista.length) return null;
  lista.sort((a, b) => a.n - b.n);
  return (
    <section class="painel aviso-prazos">
      <h2>⏰ Prazos vencendo</h2>
      {lista.map(({ c, p, n }) => (
        <a class={`agenda-item ${n < 0 ? 'vencido' : 'urgente'}`} href={`#/caso/${c.id}/autos`} key={`${c.id}-${p.id}`}>
          <div class="agenda-data"><b>{dataBR(p.vence).slice(0, 5)}</b><small>{n < 0 ? `vencido há ${-n} dia(s) útil(eis)` : n === 0 ? 'vence hoje' : `faltam ${n} dia(s) útil(eis)`}</small></div>
          <div class="agenda-info"><div><b>{p.oque || 'Prazo'}</b>{p.ref ? ` – ${p.ref}` : ''}</div><div class="agenda-nome">{c.data.autorNome || 'Caso sem nome'}{c.data.numero ? ` · ${c.data.numero}` : ''}</div></div>
        </a>
      ))}
    </section>
  );
}
