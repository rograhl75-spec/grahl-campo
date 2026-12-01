// ======================================================================
// Roteiro de perguntas da entrevista (online ou presencial sem vistoria): por vínculo, conforme a atividade
// (motorista, saúde, indústria, químicos, rural, eletricidade, vigilante, construção) e a época (categoria
// até 28/04/1995, EPI a partir de 03/12/1998), mais as perguntas ainda abertas da última revisão do Claude.
// Sem custo: monta-se no aparelho, sem internet. Cada pergunta é marcável (fica em c.roteiroCampo).
// ======================================================================
import { ehVinculoMotorista } from './docx/penosidade.js';

const v = (x) => (x === undefined || x === null ? '' : String(x).trim());
const br = (iso) => v(iso).replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, '$3/$2/$1');

export const ATIVIDADES = [
  { k: 'saude', nome: 'Saúde (contato com pacientes e material contaminado)', re: /enferm|m[eé]dic|dentist|odont|farm[aá]c|drogar|laborat|hospital|cl[ií]nica|sa[uú]de|agente comunit|radiolog|fisioter|veterin|necrot|coleta de lixo|gari|bioqu[ií]m|patolog/i, q: [
    'Atendia pessoas doentes? Que tipo de paciente e quantos por dia?',
    'Quais procedimentos fazia (injeções, curativos, coleta de sangue, glicemia, acesso na veia, vacinas) e quantos por dia ou por semana? Desde quando?',
    'Manuseava agulhas, seringas, lâminas e lixo contaminado? Como era o descarte e quem fazia a coleta?',
    'Teve acidente com agulha ou com material contaminado? Quando?',
    'Havia sala própria para os procedimentos, pia, luvas, máscara e jaleco? Desde quando?',
    'Usava produtos químicos (formol, glutaraldeído, álcool, hipoclorito, mercúrio) ou trabalhava perto de raio-X?',
  ] },
  { k: 'rural', nome: 'Rural / agrícola', re: /rural|lavoura|agr[ií]col|cana|cortador|colheita|planta[çc][ãa]o|boia|safra|lavrador|ro[çc]a|pecu[aá]r|ordenh|granja|avi[aá]rio/i, q: [
    'Quais tarefas fazia em cada época do ano (plantio, tratos, colheita; safra e entressafra)?',
    'Cortava cana queimada? Até quando houve queima na sua frente de trabalho?',
    'Aplicava veneno ou ficava perto da aplicação? Quais produtos, com que equipamento (costal, trator, avião)?',
    'Trabalhava ao sol o dia todo? Havia pausas e sombra?',
    'Operava trator ou máquina, ou ficava perto delas? Quanto tempo por dia?',
  ] },
  { k: 'industria', nome: 'Indústria / máquinas', re: /ind[uú]stri|f[aá]brica|metal|soldad|torneir|mec[aâ]nic|serral|caldeir|operador de m[aá]quin|prensa|marcen|serrar|madeir|movel|t[eê]xtil|tecel|frigor|abate|gr[aá]fic|pl[aá]stic|borrach|percint|pneu|cer[aâ]mic|olaria|fundi[çc]|usina|metal[uú]rg|montador|ajudante de produ|auxiliar de produ|auxiliar geral/i, q: [
    'Quais máquinas operava ou ficavam perto de você (a que distância)? Ficavam ligadas o dia todo?',
    'Dava para conversar com o colega a um metro sem gritar?',
    'Havia calor (forno, caldeira, estufa), poeira, fumos de solda ou vibração (ferramentas, máquinas)?',
    'Usava óleo, graxa, solvente, tinta ou cola? Como era o contato (mãos, pano, respingos)?',
    'O barracão era fechado ou aberto? Tinha exaustor ou ventilação?',
  ] },
  { k: 'quimico', nome: 'Produtos químicos', re: /pintor|frentista|posto de combust|lavador|limpeza|zelador|servente|faxin|oficina|borracheir|lanterneir|funilei|galvan|qu[ií]mic|solvente|tinta|thinner|agrot[óo]x|defensiv|dedetiz|tratamento de [áa]gua|piscin/i, q: [
    'Quais produtos usava (nome comercial e marca)? Tem foto do rótulo ou a ficha (FDS)?',
    'Como usava: com as mãos, pano, pincel, pistola, pulverizador? Quanto tempo por dia?',
    'Tinha cheiro forte? Era em local fechado? Havia exaustor?',
    'Usava luvas e máscara com filtro? Quais, e desde quando?',
  ] },
  { k: 'eletric', nome: 'Eletricidade', re: /eletricist|eletric|energia|linha viva|subesta|cabine prim|alta tens/i, q: [
    'Trabalhava em equipamentos ligados (energizados)? Qual a tensão (127, 220, 380, 440 V ou alta tensão)?',
    'Com que frequência entrava em cabine, subestação ou painel energizado?',
    'Desligava e bloqueava antes de mexer? Tinha treinamento NR-10 e roupa ou EPI contra arco elétrico?',
  ] },
  { k: 'vigilante', nome: 'Vigilante / segurança', re: /vigilan|seguran[çc]a patrimonial|vigia\b|guarda\b|escolta|transporte de valores/i, q: [
    'Trabalhava armado? Que local vigiava (banco, empresa, transporte de valores, evento)?',
    'Fazia ronda à noite? Já houve assalto, troca de tiros ou ameaça?',
    'Tinha curso de vigilante e porte de arma pela empresa?',
  ] },
  { k: 'construcao', nome: 'Construção civil', re: /pedreir|servente de obra|constru[çc]|carpint|armador|obra|azulejist|encanador|gesseir/i, q: [
    'Em que obras e etapas trabalhava (fundação, estrutura, alvenaria, acabamento)?',
    'Usava betoneira, martelete, serra ou lixadeira? Cortava ou lixava concreto, cerâmica ou granito?',
    'Tinha contato com cimento e cal molhados nas mãos? Usava luvas?',
    'Trabalhava em altura (andaime, telhado)?',
  ] },
];

const MOTORISTA = [
  'Quais caminhões, carretas ou ônibus dirigiu nesse vínculo (marca, modelo, ano) e por quanto tempo em cada um?',
  'Como era a cabine: ar-condicionado, direção hidráulica, câmbio, estado do banco?',
  'O que transportava? Carregava ou descarregava? Quantas entregas por dia, e quanto tempo em cada uma?',
  'Quais trajetos (cidades, estados, estrada de terra) e quantos quilômetros por dia?',
  'Horário de saída e de chegada, horas dirigindo por dia, pausas, viagens à noite e pernoite na cabine?',
  'Abastecia o veículo? Com que frequência e quanto tempo levava?',
  'Havia pressão de prazo, metas ou agendamento? Transportava dinheiro? Sofreu acidente ou assalto?',
  'Fazia manutenção, lavagem ou troca de pneus do veículo?',
];

const GERAIS = (d, temEpi, ateCategoria, encerrado) => [
  ['local', 'Onde ficava o local de trabalho (endereço e cidade)? A empresa ainda existe? Mudou de endereço no período?'],
  ['dia', 'Qual era a sua função e como era um dia de trabalho, do começo ao fim?'],
  ['mudanca', 'Teve mudança de função, setor ou local? Em que época?'],
  ['jornada', 'Horário de entrada e saída, intervalo, dias da semana, turnos, horas extras e plantões?'],
  ...(ateCategoria ? [['categoria', `Até 28/04/1995: o cargo exato registrado na carteira e se fazia sempre a mesma atividade (enquadramento por categoria).`]] : []),
  ...(temEpi ? [['epi', 'Recebia EPI? Quais (protetor de ouvido, luvas, máscara…), desde quando, assinava ficha de entrega, trocava com que frequência, o uso era fiscalizado?']] : []),
  ['docs', 'Que documentos tem desse período: PPP, LTCAT, ficha de EPI, holerites, fotos, crachá?'],
  ...(encerrado ? [['fechada', 'Se a empresa fechou: quem trabalhou com você (nome e contato)? Existe empresa parecida em funcionamento na região?']] : []),
];

// tipos de atividade do vínculo
export function atividadesDoVinculo(r) {
  const d = r.data || r;
  const t = [d.cargo, d.funcao, d.setor, d.atividades, d.profissiografia, d.empresa, d.agentes].map(v).join(' ');
  return ATIVIDADES.filter((a) => a.re.test(t));
}

// perguntas ainda abertas na seção "Perguntas a fazer" da última revisão
export function perguntasDaRevisao(revisao, itensDaRevisao) {
  if (!revisao || typeof revisao !== 'object' || !revisao.texto) return [];
  const its = itensDaRevisao(revisao.texto);
  const out = []; let dentro = false;
  for (const x of its) {
    if (x.tipo === 'titulo') { dentro = /pergunta/i.test(x.t); continue; }
    if (dentro && x.tipo === 'item' && !(revisao.feitos || {})[x.i] && !/^nada a apontar/i.test(x.t)) out.push({ i: x.i, texto: x.t });
  }
  return out;
}

// grupos: [{ grupo, chave, itens: [{ id, texto }] }]
export function roteiroDaEntrevista(c = {}, periodos = []) {
  const pers = periodos.filter((r) => !r.deleted).sort((a, b) => v(a.data.inicio).localeCompare(v(b.data.inicio)));
  return pers.map((r, i) => {
    const d = r.data;
    const fim = v(d.fim) || '9999-12-31';
    const temEpi = fim >= '1998-12-03';
    const ateCategoria = v(d.inicio) && v(d.inicio) <= '1995-04-28';
    const encerrado = /fechad|extint|baixad|encerrad|n[ãa]o existe mais|fal[êe]ncia|falid/i.test(`${d.notas || ''} ${d.fonte || ''} ${d.atividades || ''}`);
    const itens = GERAIS(d, temEpi, ateCategoria, encerrado).map(([k, t]) => ({ id: `ent-${r.id}-${k}`, texto: t }));
    const tipos = [];
    if (ehVinculoMotorista(r)) { tipos.push('Motorista'); MOTORISTA.forEach((t, j) => itens.push({ id: `ent-${r.id}-mot${j}`, texto: t })); }
    for (const a of atividadesDoVinculo(r)) { tipos.push(a.nome.replace(/ \(.*$/, '')); a.q.forEach((t, j) => itens.push({ id: `ent-${r.id}-${a.k}${j}`, texto: t })); }
    if (!tipos.length) itens.push({ id: `ent-${r.id}-agentes`, texto: 'Havia barulho, calor, poeira, produtos químicos, contato com doentes ou eletricidade no trabalho? Descreva cada um: onde, quanto tempo por dia.' });
    return { grupo: `V${i + 1} – ${d.empresa || 'vínculo'} (${br(d.inicio) || '?'} a ${d.fim ? br(d.fim) : 'atual'})${d.cargo ? ` · ${d.cargo}` : ''}`, tipos, itens };
  });
}

// ---------- Perguntas específicas do caso, pelo Claude (antes da entrevista) ----------
// O Claude lê os autos/documentos e o cadastro e sugere perguntas que só este caso pede (lacunas, divergências
// entre documentos, datas, funções, agentes alegados), sem repetir o roteiro fixo acima.
export function promptPerguntasClaude({ c = {}, periodos = [], texto = '', criterios = '' }) {
  const grupos = roteiroDaEntrevista(c, periodos);
  const fixo = grupos.map((g) => `${g.grupo}\n${g.itens.map((x) => `  - ${x.texto}`).join('\n')}`).join('\n');
  return `Sou o perito e vou fazer a ENTREVISTA com o segurado ${c.autorNome || ''} (por videochamada ou presencial). Leia os autos ou documentos anexados e os dados do caso abaixo e prepare as perguntas ESPECÍFICAS deste caso, para eu fazer durante a conversa.

O QUE BUSCAR
- Lacunas que impedem concluir cada vínculo: atividade real, local, jornada, agentes, períodos de troca de função ou de local.
- Divergências entre documentos (CTPS × CNIS × PPP × contrato social × relato; datas, cargos, setores, valores de exposição) – a pergunta deve deixar claro o que diverge.
- Agentes alegados na inicial, no pedido ou nos documentos que ainda não têm descrição de exposição (fonte, contato, frequência, tempo).
- Documentos que só o segurado pode trazer e que resolveriam um ponto (diga qual ponto).

REGRAS
- Não repita as perguntas do roteiro fixo abaixo (gerais e por atividade); acrescente só o que é próprio deste caso.
- Cada pergunta em linguagem simples, para ler ao segurado, com até duas frases; no "motivo", em poucas palavras, o ponto do laudo que ela resolve e a fonte (ex.: "PPP de 2019 diz setor Depósito × CTPS motorista").
- No máximo 8 perguntas por vínculo e 5 gerais; só as que mudam a conclusão. Vínculo sem pergunta específica: lista vazia.
- Respeite as decisões do perito registradas no caso (datas adotadas, vínculos excluídos, dados dispensados): não pergunte sobre elas.
- Use o rótulo do vínculo exatamente como na lista (V1, V2…).

RESPONDA SOMENTE com um JSON:
{"vinculos": [{"vinculo": "V1", "perguntas": [{"pergunta": "", "motivo": ""}]}], "gerais": [{"pergunta": "", "motivo": ""}]}

ROTEIRO FIXO (não repetir):
${fixo}

${criterios}

---
${texto}`;
}

// resposta do Claude → { em, itens: [{ id, v, texto, motivo }] } (v = 'V1'…, ou '' para as gerais)
export function lerPerguntasClaude(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  const itens = [];
  let n = 0;
  for (const g of o.gerais || []) if (v(g.pergunta)) itens.push({ id: `cl-${++n}`, v: '', texto: v(g.pergunta), motivo: v(g.motivo) });
  for (const bloco of o.vinculos || []) {
    const rot = (v(bloco.vinculo).match(/V\d+/i) || [''])[0].toUpperCase();
    for (const g of bloco.perguntas || []) if (v(g.pergunta)) itens.push({ id: `cl-${++n}`, v: rot, texto: v(g.pergunta), motivo: v(g.motivo) });
  }
  return { em: new Date().toISOString(), itens };
}
