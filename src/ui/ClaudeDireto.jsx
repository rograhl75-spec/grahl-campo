// Botão "Enviar direto ao Claude": manda a instrução do app e os anexos pela API e devolve a resposta para a
// tela (no lugar de copiar, colar no claude.ai e colar a resposta de volta). Sem chave configurada, mostra só
// o caminho para configurar – o botão de copiar da tela continua funcionando como antes.
import { useState, useEffect } from 'preact/hooks';
import { useHash } from './hooks.js';
import { iniciarTarefa, tarefaPorChave, ouvirTarefas, esquecerTarefa, pedirPermissaoNotificacao } from '../tarefasClaude.js';
import { db } from '../db.js';
import { obterAnexo } from '../sync.js';
import { confirmar } from './dialogo.jsx';
import { perguntarClaude, temClaude, configClaude, MODELOS_CLAUDE, MODELO_SIMPLES } from '../claudeApi.js';

// PDFs dos autos guardados na etapa 1. Autos (item A)
export async function anexosDosAutos(caseId) {
  const regs = (await db.records.where('[caseId+kind]').equals([caseId, 'anexo']).toArray())
    .filter((r) => !r.deleted && r.data.descricao === 'autos').sort((a, b) => a.createdAt - b.createdAt);
  const out = [];
  // "chave": o mesmo PDF dos autos é reaproveitado entre os envios do caso (cache) – muda se o arquivo for trocado
  // PDF registrado no caso mas sem o arquivo na nuvem (envio interrompido em outro aparelho): segue sem ele e avisa
  const faltando = [];
  for (const r of regs) {
    let blob;
    try { blob = await obterAnexo(r.id); } catch (e) {
      if (/object-not-found|não está neste aparelho|não chegou à nuvem|só no aparelho em que foi anexado/i.test(String(e.code || '') + String(e.message || ''))) { faltando.push({ nome: r.data.nome || 'autos.pdf', tamanho: r.data.tamanho }); continue; }
      throw e;
    }
    out.push({ blob, nome: r.data.nome || 'autos.pdf', mime: 'application/pdf', chave: `autos:${r.id}:${blob.size}` });
  }
  // registro antigo do mesmo arquivo (anexado de novo neste aparelho): já foi enviado pela cópia nova, sem aviso
  const enviados = new Set(regs.filter((r) => out.some((o) => o.chave.startsWith(`autos:${r.id}:`))).map((r) => `${r.data.nome}|${r.data.tamanho}`));
  const falta = faltando.filter((f) => !enviados.has(`${f.nome}|${f.tamanho}`)).map((f) => f.nome);
  if (falta.length) out.faltando = falta;
  return out;
}

// Com a chave de API, o caminho por copiar e colar no claude.ai fica recolhido (alternativa); sem ela, aberto
export function ModoManual({ children, rotulo = 'Alternativa sem a chave de API: copiar e colar no claude.ai' }) {
  if (!temClaude()) return <>{children}</>;
  return <details class="modo-manual"><summary>{rotulo}</summary>{children}</details>;
}

const brl = (usd) => `US$ ${usd.toFixed(2).replace('.', ',')}`;

// instrucao: texto ou função async que o devolve; anexos: função async → [{ blob, nome, mime }]
// permitirArquivos: mostra o seletor de arquivos (FDS, relatórios, laudos); web: pesquisa na internet
// onResposta(texto, r): recebe a resposta (pode ser async); rotulo: texto do botão
// acompanha a tarefa do Claude com esta chave (redesenha a cada mudança de etapa ou de estado)
export function useTarefa(chave) {
  const [, setN] = useState(0);
  useEffect(() => ouvirTarefas(() => setN((n) => n + 1)), []);
  return tarefaPorChave(chave);
}

export function BotaoClaudeDireto({ instrucao, anexos, permitirArquivos = false, rotuloArquivos = 'Anexar arquivos (PDF, fotos ou texto)', web = false, maxTokens, onResposta, rotulo = 'Enviar direto ao Claude', sec = false, simples = false, chave: chaveProp, titulo }) {
  const hash = useHash();
  // a tarefa continua em segundo plano: o botão acompanha a sua pela chave (tela + botão)
  const chave = chaveProp || `${hash.replace(/\?.*$/, '')}|${rotulo}`;
  const t = useTarefa(chave);
  const ocupado = t?.estado === 'andamento';
  const [erroLocal, setErroLocal] = useState('');
  const [arquivos, setArquivos] = useState([]);
  if (!temClaude()) {
    return <p class="dica">Para enviar direto ao Claude, sem copiar e colar, configure a chave de API em <a href="#/config">Configurações → Claude (API)</a>.</p>;
  }
  const enviar = async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { setErroLocal('Sem internet: o envio ao Claude precisa de conexão. Tente de novo quando a internet voltar (o que você anexou ou colou continua aqui).'); return; }
    setErroLocal('');
    pedirPermissaoNotificacao();
    if (t) esquecerTarefa(t.id);
    const arqs = arquivos;
    const caseId = decodeURIComponent((location.hash.match(/^#\/caso\/([^/?]+)/) || [])[1] || '') || null;
    let caso = '';
    try { const c = caseId ? (await db.records.get(caseId))?.data : null; caso = c ? (c.autorNome || c.contratante || '') : ''; } catch { caso = ''; }
    iniciarTarefa({ chave, titulo: titulo || rotulo, caso, caseId, link: location.hash, executar: async (setEtapa) => {
      try {
        // a instrução pode vir com um contexto separado ({ instrucao, contexto }), que vai com cache
        const bruto = typeof instrucao === 'function' ? await instrucao() : instrucao;
        const texto = bruto && typeof bruto === 'object' ? bruto.instrucao : bruto;
        const contexto = bruto && typeof bruto === 'object' ? bruto.contexto : '';
        const dosAutos = (anexos && await anexos()) || [];
        const faltaTxt = dosAutos.faltando?.length ? ` Atenção: ${dosAutos.faltando.length === 1 ? 'o PDF' : 'os PDFs'} ${dosAutos.faltando.map((n) => `"${n}"`).join(', ')} dos autos não ${dosAutos.faltando.length === 1 ? 'está' : 'estão'} na nuvem nem neste aparelho e não ${dosAutos.faltando.length === 1 ? 'foi enviado' : 'foram enviados'}. Em Autos (etapa 1), exclua o registro e anexe o PDF de novo, ou abra o caso no aparelho em que ele foi anexado para concluir o envio.` : '';
        const lista = [...dosAutos, ...arqs.map((f) => ({ blob: f, nome: f.name, mime: f.type }))];
        const r = await perguntarClaude({ instrucao: texto, contexto, anexos: lista, web, maxTokens, onEtapa: setEtapa, simples, confirmarCusto: (m) => confirmar(m, { ok: 'Enviar', cancelar: 'Cancelar' }) });
        const extra = await onResposta(r.texto, r);
        const modelo = ([...MODELOS_CLAUDE, MODELO_SIMPLES].find((m) => String(r.modelo || '').startsWith(m.id)) || MODELOS_CLAUDE.find((m) => m.id === configClaude().modelo) || {}).nome?.replace(/\s*\(.*$/, '') || r.modelo;
        const lidoTxt = r.uso.lido ? ` ${Math.round(r.uso.lido / 1000)} mil tokens dos autos reaproveitados (economia de cerca de ${brl(r.economia)}).` : r.uso.gravado ? ' Autos guardados para reaproveitamento nos próximos envios deste caso.' : '';
        const msg = (`✓ Resposta do ${modelo} recebida – ${Math.round((r.uso.entrada + r.uso.gravado + r.uso.lido) / 1000)} mil tokens de entrada e ${Math.round(r.uso.saida / 1000)} mil de saída, cerca de ${brl(r.custo)}.${lidoTxt}${r.cortada ? ' A resposta atingiu o limite de tamanho e pode estar incompleta.' : ''}${r.avisos?.length ? ` Atenção: ${r.avisos.join(' ')}` : ''}${extra ? ` ${extra}` : ''}${faltaTxt}`);
        setArquivos([]);
        return { msg, resumo: typeof extra === 'string' && extra ? extra : 'Resposta recebida.' };
      } catch (e) {
        throw new Error(/Failed to fetch|NetworkError|dynamically imported module/i.test(String(e.message || e)) ? 'A conexão caiu durante o envio. Confira a internet e tente de novo.' : (e.message || String(e)));
      }
    } });
  };
  const etapa = ocupado ? t.etapa : '';
  const msg = t?.estado === 'ok' ? t.msg : '';
  const erro = erroLocal || (t?.estado === 'erro' ? t.erro : '');
  return (
    <div class="claude-direto">
      {permitirArquivos && (
        <label class="botao-arquivo sec">{arquivos.length ? `${arquivos.length} arquivo(s) para enviar – trocar` : `＋ ${rotuloArquivos}`}
          <input type="file" multiple hidden accept="application/pdf,.pdf,image/*,.txt,.md,.json,.csv" onChange={(e) => { setArquivos([...e.currentTarget.files]); e.currentTarget.value = ''; }} />
        </label>
      )}
      <button type="button" class={sec ? 'sec' : 'primario'} disabled={ocupado} onClick={enviar}>{ocupado ? 'Enviando ao Claude…' : rotulo}</button>
      {etapa && <p class="dica">{etapa} – roda em segundo plano: pode abrir outro caso e mandar outro documento; o aviso aparece quando terminar (mantenha o app aberto).</p>}
      {msg && <p class="ok-msg">{msg}</p>}
      {erro && <p class="erro-msg">{erro}</p>}
    </div>
  );
}
