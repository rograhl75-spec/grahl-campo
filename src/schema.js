// Listas de opções e definições de campos. Para acrescentar uma opção,
// basta editar este arquivo.

export const TIPO_ATUACAO = ['Judicial', 'Extrajudicial'];

export const JUSTICA = [
  'Justiça do Trabalho',
  'Justiça Federal',
  'Justiça Estadual – competência delegada (previdenciária)',
  'Justiça Estadual – Vara da Fazenda Pública',
  'Justiça Estadual – Vara Cível',
  'Juizado Especial Federal',
  'Outra',
];

// Previdenciário na Justiça Federal ou na competência delegada: os honorários do perito são pagos ao final
// (requisição), sem adiantamento
export const semAdiantamentoPrev = (c = {}) => c.tipoAtuacao !== 'Extrajudicial'
  && (/Federal|delegada/i.test(c.justica || '') || (/Previdenci/i.test(c.materia || '') && /\bINSS\b|Instituto Nacional do Seguro Social/i.test(c.reuNome || '')));

export const MATERIA = ['Trabalhista', 'Previdenciária', 'Acidentária', 'Administrativa (servidor)', 'Cível', 'Outra'];

export const PAPEL = [
  'Perito do Juízo',
  'Assistente técnico do autor / reclamante',
  'Assistente técnico do réu / reclamada',
  'Laudo extrajudicial (contratante)',
  'Parecer técnico extrajudicial (segurado / advogado)',
];
export const ehParecerTecnico = (c = {}) => /Parecer técnico extrajudicial/i.test(c.papel || '');
export const ehAssistenteTecnico = (c = {}) => /Assistente técnico/i.test(c.papel || '');

// Nomes das etapas conforme o trabalho: extrajudicial não tem autos nem petições; assistente técnico e parecer
// produzem parecer, não laudo. Usado nas abas, no "Próximo passo" e nos textos que apontam para uma etapa.
const NUM_ETAPA = { autos: 1, campo: 2, laudo: 3, peticoes: 4 };
export function rotuloEtapa(k, c = {}) {
  const extra = c.tipoAtuacao === 'Extrajudicial';
  if (k === 'autos') return extra ? 'Documentos' : 'Autos';
  if (k === 'campo') return 'Campo';
  if (k === 'laudo') return ehAssistenteTecnico(c) || ehParecerTecnico(c) ? 'Parecer' : 'Laudo';
  if (k === 'peticoes') return extra ? 'Outros documentos' : 'Petições';
  return k;
}
export const nomeEtapa = (k, c = {}) => `${NUM_ETAPA[k]}. ${rotuloEtapa(k, c)}`;
// textos fixos que citam "1. Autos", "3. Laudo" ou "4. Petições": troca pelo nome da etapa deste caso
export function ajustarEtapas(texto, c = {}) {
  const t = String(texto ?? '');
  // extrajudicial: "diligência" → "vistoria" (títulos e descrições fixos dos documentos e das pendências)
  const base = c.tipoAtuacao === 'Extrajudicial' ? t.replace(/dilig[êe]ncia pericial/gi, 'vistoria técnica').replace(/DILIGÊNCIA/g, 'VISTORIA').replace(/Diligência/g, 'Vistoria').replace(/diligência/g, 'vistoria') : t;
  return base.replace(/\b1\. Autos\b/g, nomeEtapa('autos', c)).replace(/\b3\. Laudo\b/g, nomeEtapa('laudo', c)).replace(/\b4\. Petições\b/g, nomeEtapa('peticoes', c));
}
// diligência (judicial) ou vistoria (extrajudicial)
export const termoDiligencia = (c = {}) => (c.tipoAtuacao === 'Extrajudicial' ? 'Vistoria' : 'Diligência');
// quem é entrevistado: segurado (previdenciário), servidor, trabalhador
export function termoEntrevistado(c = {}) {
  if (/servidor/i.test(c.materia || '') || /Fazenda/i.test(c.justica || '')) return 'servidor';
  if (contextoLegal(c).prev) return 'segurado';
  return 'trabalhador';
}

export const OBJETO = [
  'Insalubridade', 'Periculosidade', 'Aposentadoria especial', 'LTCAT', 'PPP',
  'Acidente / doença ocupacional', 'Adicional (servidor público)', 'Penosidade (motorista)', 'Outro',
];

// Finalidade do parecer técnico extrajudicial (sai na identificação e no objetivo)
export const FINALIDADE_PARECER = [
  'Requerimento administrativo de aposentadoria especial (INSS)',
  'Revisão de benefício (INSS)',
  'Instrução de ação judicial previdenciária',
  'Outra',
];

// Grupos de veículo da entrevista do motorista (dinâmica de vibração e ruído); orientam a escolha do paradigma
export const GRUPOS_VEICULO = [
  'Caminhão leve 3/4 / VUC',
  'Caminhão toco (chassi rígido, eixo simples)',
  'Caminhão truck (chassi rígido, eixo duplo)',
  'Cavalo mecânico com cabine convencional / semiavançada, sem ar-condicionado (projeto antigo)',
  'Cavalo mecânico com cabine avançada (cara-chata)',
  'Caminhão pesado moderno (câmbio automatizado, suspensão de cabine, ar-condicionado)',
  'Ônibus (transporte coletivo)',
  'Van / utilitário',
  'Máquina agrícola ou de construção',
];
// tipo usado na busca do banco de paradigmas para cada grupo
export const TIPO_DO_GRUPO = ['3/4', 'Toco', 'Truck', 'Cavalo', 'Cavalo', 'Cavalo', 'Ônibus', 'Van', 'Trator'];
// família técnica (banco de paradigmas) que cada grupo indica; '' = depende do modelo (motor dianteiro x cabine avançada)
export const FAMILIA_DO_GRUPO = ['F3', '', '', 'F5', 'F6', 'F8', 'F2', 'F3', ''];
// campos que "Copiar do vínculo" leva de um vínculo para outro com as mesmas atividades
export const CAMPOS_VEICULO_COPIAVEIS = ['veiculoTipo', 'veiculoMarca', 'veiculoModelo', 'veiculoAno', 'conducaoH', 'conducaoBase', 'grupoVeiculo', 'familiaVeiculo', 'carroceria', 'tipoCarga',
  'carregaDescarrega', 'abastecimento', 'acidenteVinculo', 'assaltoVinculo', 'tipoTransporte', 'jornadaSemanal', 'pausas', 'noturnoPernoite', 'cargaDescarga', 'vias', 'cabine', 'riscoAcidente', 'pressao', 'fisiologicas',
  'paradigmaRuido', 'paradigmaVibracao', 'cambio', 'segundoMotorista', 'lavagemManutencao', 'tanqueSuplementar', 'inflamaveis'];
export const familiaDoGrupo = (g) => FAMILIA_DO_GRUPO[GRUPOS_VEICULO.indexOf(g)] || '';
export const tipoDoGrupo = (g) => TIPO_DO_GRUPO[GRUPOS_VEICULO.indexOf(g)] || '';

// Entrevista do motorista por vínculo (complementa os fatores de penosidade)
export const CAMPOS_ENTREVISTA_MOTORISTA = [
  ['grupoVeiculo', 'Grupo do veículo', 'select', GRUPOS_VEICULO],
  ['familiaVeiculo', 'Família técnica do paradigma (F1…F9; em branco = pelo grupo)', 'text'],
  ['carroceria', 'Carroceria / reboque (ex.: graneleiro, baú, porta-contêiner, caçamba)', 'text'],
  ['tipoCarga', 'Tipo de carga (ex.: grãos, frigorificada, perecíveis, passageiros)', 'text'],
  ['carregaDescarrega', 'Carregava / descarregava?', 'select', ['Não', 'Carregava', 'Descarregava', 'Carregava e descarregava']],
  ['abastecimento', 'Onde abastecia', 'text'],
  ['acidenteVinculo', 'Acidente de trânsito no vínculo (Não, ou descreva)', 'text'],
  ['assaltoVinculo', 'Assalto / roubo de carga no vínculo (Não, ou descreva)', 'text'],
  // perguntas que os quesitos do INSS para motorista sempre fazem
  ['cambio', 'Câmbio e direção (ex.: manual 13 marchas, direção hidráulica; automático)', 'text'],
  ['segundoMotorista', 'Segundo motorista (revezamento)?', 'select', ['Não', 'Sim']],
  ['lavagemManutencao', 'Lavagem, limpeza e manutenção do veículo – quem fazia', 'text'],
  ['tanqueSuplementar', 'Tanque suplementar de combustível (Não, ou capacidade)', 'text'],
  ['inflamaveis', 'Transportava inflamáveis? (Não, ou o quê e quanto)', 'text'],
];

export const FASE = [
  'A preparar', 'Aguardando depósito dos honorários', 'Diligência agendada', 'Diligência realizada', 'Laudo / parecer em elaboração',
  'Aguardando manifestação / esclarecimentos', 'Respondendo quesitos suplementares', 'Concluído', 'Arquivado',
];

// Data da vistoria marcada (hoje ou adiante) e caso ainda antes da diligência: a fase passa a "Diligência agendada"
const FASES_ANTES_DA_VISTORIA = ['', 'A preparar', 'Aguardando depósito dos honorários'];
export function faseComVistoriaMarcada(c = {}, hoje = (() => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); })()) {
  const data = String(c.dataDiligencia || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data < hoje) return null;
  return FASES_ANTES_DA_VISTORIA.includes(c.fase || '') ? 'Diligência agendada' : null;
}

export const ORIGEM_QUESITO = ['Juízo', 'Autor / Reclamante', 'Réu / Reclamada', 'INSS', 'Complementares', 'Outro'];
// "Complementares" = pedido de esclarecimentos ao perito depois do laudo (art. 477, § 2º, do CPC).
// O valor gravado continua "Complementares" (compatível com os casos já cadastrados); só o rótulo muda.
export const ROTULO_ORIGEM = { Complementares: 'Esclarecimentos ao perito (após o laudo)' };
export const rotuloOrigem = (o) => ROTULO_ORIGEM[o] || o;

// Extrajudicial: quem contratou o trabalho (decide os modelos sugeridos)
export const CONTRATADO_POR = ['Empresa', 'Trabalhador / segurado', 'Advogado'];

// Acidente do trabalho (judicial ou extrajudicial)
export const CAMPOS_ACIDENTE = [
  ['acidenteData', 'Data do acidente', 'date'],
  ['acidenteHora', 'Horário', 'time'],
  ['acidenteLocal', 'Local / setor do acidente', 'text'],
  ['acidenteAtividade', 'Atividade em execução no momento', 'area'],
  ['acidenteMaquina', 'Máquina, equipamento, ferramenta ou estrutura envolvida (marca, modelo, ano)', 'area'],
  ['acidenteRelato', 'Dinâmica do acidente – relato do acidentado', 'area'],
  ['acidenteRelatoEmpresa', 'Dinâmica do acidente – versão da empresa / testemunhas', 'area'],
  ['acidenteLesao', 'Lesão informada (sem diagnóstico médico)', 'text'],
  ['acidenteCat', 'CAT (nº e data) / boletim de ocorrência / análise da empresa', 'text'],
  ['acidenteAlteracoes', 'Alterações no local ou na máquina depois do acidente', 'area'],
];
export const ehAcidente = (c = {}) => (c.objeto || []).includes('Acidente / doença ocupacional')
  || ((c.materia === 'Acidentária' || c.materia === 'Cível') && !(c.objeto || []).some((o) => /Insalub|Periculos|Aposentadoria|LTCAT|PPP|Adicional/.test(o)));

export const AGENTES_MEDICAO = [
  'Ruído', 'Calor (IBUTG)', 'Vibração de corpo inteiro (VCI)', 'Vibração de mãos e braços (VMB)',
  'Agente químico', 'Outro',
];

export const TIPO_DOC = [
  'Petição inicial', 'Contestação', 'PPP', 'LTCAT', 'PGR / PPRA', 'PCMSO / ASO', 'Ficha de EPI',
  'Laudo pericial', 'CTPS / CNIS', 'Ordem de serviço', 'Despacho / decisão', 'Outro',
];

export const CONDICAO_CALOR = [
  'Ambiente interno ou externo sem carga solar direta',
  'Ambiente externo com carga solar direta',
];

// Campos do caso agrupados para as telas (chave, rótulo, tipo)
export const CAMPOS_PROCESSO = [
  ['classe', 'Classe (ex.: Procedimento Comum, Carta Precatória, Ação Trabalhista – Rito Ordinário)', 'text'],
  ['numero', 'Número do processo', 'text'],
  ['juizo', 'Vara / Juízo (como sai no endereçamento, ex.: "6ª Vara Federal de Londrina – Seção Judiciária do Paraná")', 'text'],
  ['juizoDeprecante', 'Juízo deprecante (carta precatória)', 'text'],
  ['comarca', 'Comarca / Subseção', 'text'],
  ['dataAjuizamento', 'Data de ajuizamento', 'date'],
  ['valorCausa', 'Valor da causa', 'text'],
  ['rito', 'Rito', 'text'],
  ['peritoJuizo', 'Perito do Juízo (quando atuo como assistente)', 'text'],
  ['refLaudo', 'Laudo analisado (ID / mov. / fls.)', 'text'],
  ['despachoRef', 'Despacho de referência (ex.: "despacho do evento 56" ou "despacho/decisão de 28/09/2026")', 'text'],
];

export const FORMAS_PAGAMENTO = ['Adiantamento no início e saldo ao final', 'Integral após a entrega do laudo (sem adiantamento)', 'Ao final, pela parte sucumbente (Justiça do Trabalho)'];
// Honorários e itens do despacho (perito do juízo)
export const CAMPOS_HONORARIOS = [
  ['honorariosItem', 'Item do despacho que fixou os honorários (ex.: "item 1.2")', 'text'],
  ['honorariosFixados', 'Valor fixado (R$)', 'text'],
  ['honorariosTabela', 'Valor máximo da tabela (R$) – ex.: 362,00', 'text'],
  ['honorariosAjg', 'Parte com justiça gratuita (AJG)? Em branco: Sim na Justiça Federal e na competência delegada', 'select', ['Sim', 'Não']],
  ['honorariosMultiplicador', 'Majoração pedida (vezes o máximo da tabela) – só com AJG', 'select', ['2', '3']],
  ['honHorasAnalise', 'Horas – análise dos autos e planejamento', 'text'],
  ['honHorasDeslocamento', 'Horas – deslocamento (ida e volta)', 'text'],
  ['honHorasDiligencia', 'Horas – diligência, vistoria e avaliações', 'text'],
  ['honHorasLaudo', 'Horas – laudo e respostas aos quesitos', 'text'],
  ['honValorHora', 'Valor da hora técnica (R$)', 'text'],
  ['honKm', 'Distância percorrida, ida e volta (km)', 'text'],
  ['honValorKm', 'Valor por km (R$) – combustível e uso do veículo', 'text'],
  ['honOutrasDespesas', 'Outras despesas (R$) – pedágio, hospedagem, alimentação', 'text'],
  ['honDespesasDescricao', 'Quais são as outras despesas', 'text'],
  ['foraDomicilio', 'Perícia fora do meu domicílio profissional?', 'select', ['Sim', 'Não']],
  ['similaridade', 'Perícia por similaridade (empresa paradigma)?', 'select', ['Sim', 'Não']],
  ['empresaOriginal', 'Empregadora original (quando por similaridade)', 'text'],
  ['complexidadeExtra', 'Outros motivos de complexidade (um por linha)', 'area'],
  ['honorariosForma', 'Forma de pagamento fixada no despacho', 'select', FORMAS_PAGAMENTO],
  ['honorariosAdiantamento', 'Valor a receber no início dos trabalhos (R$) – em branco = 50% do fixado; previdenciário na Justiça Federal ou na competência delegada: sem adiantamento', 'text'],
  ['honorariosDepositante', 'Quem faz o depósito (ex.: "o Município de Moreira Sales")', 'text'],
  ['itemDeposito', 'Item do despacho que manda depositar (ex.: "7, b")', 'text'],
  ['itemAceite', 'Item do despacho que intima o perito a aceitar (ex.: "7, c")', 'text'],
  ['itemAlvara', 'Item do despacho sobre o alvará / levantamento (ex.: "7, d")', 'text'],
  ['limiteTabelaPublico', 'Despacho limita à tabela o pagamento com recursos públicos?', 'select', ['Sim', 'Não']],
  ['itemDataPericia', 'Item do despacho sobre a indicação da data da perícia (ex.: "7, g")', 'text'],
  ['antecedenciaDias', 'Antecedência para informar a data (dias úteis) – ex.: 10', 'text'],
  ['itensVistoria', 'Itens do despacho sobre vistoria e partes (ex.: "2 e 3")', 'text'],
  ['itemOficio', 'Item do despacho sobre o ofício à empresa (ex.: "6")', 'text'],
  ['prazoLaudoDias', 'Prazo para entrega do laudo após a vistoria (dias)', 'text'],
  ['itemPrazoLaudo', 'Item do despacho sobre o prazo do laudo (ex.: "3")', 'text'],
];

// Recebimento dos honorários periciais (perito do juízo): conferido no sistema do tribunal (eproc, Projudi, PJe)
export const SITUACOES_HONORARIOS = ['A receber', 'Adiantamento recebido', 'Alvará / requisição expedido', 'Quitado', 'Sem honorários / dispensado'];
export const CAMPOS_RECEBIMENTO_HON = [
  ['honSituacao', 'Situação dos honorários (em branco = calculada pelos valores recebidos)', 'select', SITUACOES_HONORARIOS],
  ['honSentencaEm', 'Sentença em (data)', 'date'],
  ['honTransitoEm', 'Trânsito em julgado em (data)', 'date'],
  ['honRequisicaoEm', 'Requisição / RPV / alvará expedido em', 'date'],
  ['honRequisicaoRef', 'Nº da requisição, RPV ou alvará (e o evento)', 'text'],
  ['honAdiantRecebidoEm', 'Adiantamento recebido em', 'date'],
  ['honAdiantRecebidoValor', 'Valor do adiantamento recebido (R$)', 'text'],
  ['honRecebidoEm', 'Saldo (ou valor integral) recebido em', 'date'],
  ['honRecebidoValor', 'Valor do saldo recebido (R$)', 'text'],
  ['honConferidoEm', 'Conferido no sistema do tribunal em', 'date'],
  ['honObs', 'Observações do recebimento (alvará, RPV, requisição, conta)', 'area'],
];

export const CAMPOS_PERFIL = [
  ['nome', 'Nome (como sai nos documentos)', 'text'],
  ['titulos', 'Formação', 'text'],
  ['crea', 'Registro principal', 'text'],
  ['vistoCrea', 'Visto', 'text'],
  ['cpf', 'CPF (sai na petição de indicação e no item 16 do PPP)', 'text'],
  ['nit', 'NIT (sai no PPP, campo 16 – responsável pelos registros ambientais)', 'text'],
  ['crqSp', 'CRQ-IV (São Paulo) – nº do registro', 'text'],
  ['crqPr', 'CRQ-IX (Paraná) – nº do registro', 'text'],
  ['rg', 'RG', 'text'],
  ['endereco', 'Endereço profissional', 'text'],
  ['telefone', 'Telefone', 'text'],
  ['email', 'E-mail', 'text'],
  ['cidade', 'Cidade (local da assinatura)', 'text'],
  ['conta1Rotulo', 'Conta 1 – nome curto (ex.: "Pessoa física – Banco do Brasil")', 'text'],
  ['conta1', 'Conta 1 – dados (banco, agência, conta, titular, CPF/CNPJ, PIX)', 'area'],
  ['conta2Rotulo', 'Conta 2 – nome curto (ex.: "Grahl Consultoria – Sicredi")', 'text'],
  ['conta2', 'Conta 2 – dados (banco, agência, conta, titular, CPF/CNPJ, PIX)', 'area'],
  ['jurisprudenciaPadrao', 'Súmulas e jurisprudência nos laudos e pareceres (padrão; cada caso pode mudar)', 'select', ['Incluir em seção própria', 'Não incluir']],
  ['curriculoUrl', 'Currículo (link ou "anexo") – sai no aceite do encargo (art. 465, § 2º, II, do CPC)', 'text'],
  ['penosidadeTextoSim', 'Texto padrão – penosidade caracterizada (vazio: o texto do app)', 'area'],
  ['penosidadeTextoNao', 'Texto padrão – penosidade não caracterizada (vazio: o texto do app)', 'area'],
];

export const CAMPOS_PARTES = [
  ['autorNome', 'Autor / reclamante / segurado', 'text'],
  ['autorCpf', 'CPF / NIT', 'text'],
  ['autorNascimento', 'Data de nascimento', 'date'],
  ['autorAdv', 'Advogado do autor (uso interno, não sai nos documentos)', 'text'],
  ['reuNome', 'Réu / reclamada / INSS / empresa', 'text'],
  ['reuCnpj', 'CNPJ', 'text'],
  ['reuAdv', 'Advogado do réu (uso interno, não sai nos documentos)', 'text'],
  ['contratante', 'Contratante (extrajudicial / assistência)', 'text'],
];

export const CAMPOS_PRAZOS = [
  ['dataDiligencia', 'Data da diligência', 'date'],
  ['horaDiligencia', 'Horário marcado', 'time'],
  ['prazoLaudo', 'Prazo do laudo / parecer', 'date'],
  ['prazoManifestacao', 'Prazo de manifestação', 'date'],
  ['prazoEsclarecimentos', 'Prazo dos esclarecimentos / quesitos suplementares', 'date'],
];

// Depois do laudo: quesitos suplementares e pedidos de esclarecimento (art. 477, §§ 1º e 2º, do CPC)
export const CAMPOS_ESCLARECIMENTOS = [
  ['laudoRefPerito', 'Laudo apresentado (ex.: "mov. 64.1" ou "evento 45")', 'text'],
  ['laudoData', 'Data da juntada do laudo', 'date'],
  ['esclDecisaoRef', 'Decisão que determinou a resposta (ex.: "decisão do mov. 71.1")', 'text'],
  ['prazoEsclarecimentos', 'Prazo para responder (o mesmo prazo de esclarecimentos dos Dados do caso)', 'date'],
  ['esclRetificacoes', 'Retificações de erro material no laudo (uma por linha, ex.: "Resposta ao quesito 1 do INSS: onde se lê 11h00 às 13h00, leia-se 09h00 às 10h30")', 'area'],
  ['esclRatifica', 'Os esclarecimentos mantêm as conclusões do laudo?', 'select', ['Sim', 'Não']],
  ['esclParecerATRef', 'Parecer do assistente técnico a esclarecer (parte e mov.)', 'text'],
  ['esclParecerAT', 'Pontos do parecer do assistente técnico (um por linha: "alegação do assistente :: esclarecimento do perito")', 'area'],
  ['esclObservacoes', 'Esclarecimentos complementares, ex.: pontos levantados pelo Juízo (saem antes da conclusão; em branco = não sai)', 'area'],
];

// Quesito suplementar = formulado depois da apresentação do laudo
export const ehSuplementar = (q) => !!(q && q.data && q.data.suplementar === 'Sim');

// rótulos da síntese no trabalho extrajudicial (não há autos, inicial nem contestação)
export const ROTULOS_SINTESE_EXTRA = {
  funcoes: 'Cargos / funções e períodos informados',
  atividadesAlegadas: 'Atividades informadas (segurado, contratante ou documentos)',
  agentesAlegados: 'Agentes nocivos / riscos a avaliar',
  pedidos: 'O que o contratante pediu (objeto do parecer ou laudo)',
  preliminares: 'Pontos de atenção (documentos, divergências, limitações)',
  roteiro: 'Roteiro da entrevista ou da vistoria / documentos a pedir',
};
export const CAMPOS_SINTESE = [
  ['funcoes', 'Cargos / funções e período alegados', 'area'],
  ['atividadesAlegadas', 'Atividades descritas na inicial', 'area'],
  ['agentesAlegados', 'Agentes nocivos / riscos alegados', 'area'],
  ['pedidos', 'Pedidos técnicos (o que precisa ser respondido)', 'area'],
  ['defesa', 'Tese técnica da defesa / contestação', 'area'],
  ['preliminares', 'Pontos de atenção / preliminares periciais', 'area'],
  ['analiseEpi', 'Análise crítica dos EPIs (fichas, CA, periodicidade)', 'area'],
  ['roteiro', 'Roteiro da vistoria / documentos a solicitar', 'area'],
  ['observacoes', 'Observações gerais', 'area'],
  ['conclusaoLaudo', 'Conclusão do laudo / parecer já apresentado (por agente e período)', 'area'],
];

export const CAMPOS_DILIGENCIA = [
  ['vistoriaData', 'Data da vistoria', 'date'],
  ['vistoriaInicio', 'Hora de início', 'time'],
  ['vistoriaFim', 'Hora de término', 'time'],
  ['vistoriaLocal', 'Local (empresa / unidade)', 'text'],
  ['vistoriaProprietario', 'Proprietário pessoa física (nome completo, quando não há empresa)', 'text'],
  ['vistoriaVeiculo', 'Veículo / equipamento paradigma (marca, modelo, ano)', 'text'],
  ['vistoriaContato', 'Contato do responsável / proprietário', 'text'],
  ['vistoriaEndereco', 'Endereço', 'text'],
  ['vistoriaGps', 'Coordenadas GPS', 'text'],
  ['vistoriaPresentes', 'Pessoas presentes (nome – função – quem representa)', 'area'],
  ['vistoriaIntimacao', 'Comunicação da data às partes e aos assistentes (ex.: "intimação do evento 52, de 10/10/2026")', 'text'],
  ['vistoriaCondicoes', 'Condições do dia (clima, produção normal?, paradas)', 'area'],
  ['vistoriaNotas', 'Anotações gerais da diligência', 'area'],
];

export const CAMPOS_POSTO = [
  ['nome', 'Posto / setor / função avaliada', 'text'],
  ['descricao', 'Descrição da atividade observada', 'area'],
  // trecho do vínculo que o posto representa (atividade diferente antes ou depois): em branco = o vínculo inteiro
  ['desde', 'Representa o vínculo a partir de (só se não for o vínculo inteiro)', 'date'],
  ['ate', 'Representa o vínculo até (só se não for o vínculo inteiro)', 'date'],
  // veículo avaliado (motorista): sem o CRLV, os dados vêm da consulta pública da placa (Sinesp Cidadão), com a data
  ['placa', 'Placa do veículo avaliado (motorista / operador)', 'text'],
  ['veiculoAvaliado', 'Veículo avaliado – marca, modelo, ano e fonte (CRLV, ou "consulta da placa no Sinesp Cidadão em dd/mm/aaaa")', 'text'],
  ['infoTrabalhador', 'Informações do trabalhador / segurado', 'area'],
  ['infoEmpresa', 'Informações da empresa / acompanhante', 'area'],
  ['agentes', 'Agentes identificados no local', 'area'],
  ['fontes', 'Fontes geradoras e sua localização (LTCAT, art. 276, VI)', 'area'],
  ['viaPeriodicidade', 'Via e periodicidade da exposição (LTCAT, art. 276, VII)', 'area'],
  ['jornada', 'Jornada / tempo de exposição', 'text'],
  ['epc', 'EPC existentes', 'area'],
  ['epi', 'EPI observados (tipo, CA, uso efetivo)', 'area'],
];

// Campos do posto conforme o caso: placa e veículo avaliado só para motorista / operador; via e periodicidade
// (LTCAT, art. 276, VII) só no extrajudicial. Campo já preenchido aparece sempre.
export function camposDoPosto(campos, { motorista = false, ltcat = false, dados = {} } = {}) {
  const cheio = (k) => String(dados[k] ?? '').trim() !== '';
  return campos.filter(([k]) => cheio(k) || ((k !== 'placa' && k !== 'veiculoAvaliado') || motorista) && (k !== 'viaPeriodicidade' || ltcat));
}

export const CATEGORIAS_SEGURADO = ['Empregado', 'Contribuinte individual', 'Cooperado (cooperativa de trabalho)', 'Avulso'];
export const CAMPOS_PERIODO = [
  ['empresa', 'Empresa', 'text'],
  ['cnpj', 'CNPJ', 'text'],
  ['inicio', 'Início', 'date'],
  ['fim', 'Fim', 'date'],
  ['cargo', 'Cargo / função', 'text'],
  ['setor', 'Setor', 'text'],
  ['atividades', 'Atividades', 'area'],
  ['agentes', 'Agentes / enquadramento pretendido', 'area'],
  ['fonte', 'Fonte, com onde está (ex.: CTPS – ev. 1, OUT4, p. 12)', 'text'],
  ['categoriaSegurado', 'Categoria do segurado no período', 'select', CATEGORIAS_SEGURADO],
  ['local', 'Local de trabalho no período (endereço / cidade)', 'text'],
  ['cbo', 'CBO (para o PPP) – ex.: "9503-05 – Supervisor de manutenção eletromecânica"', 'text'],
  ['funcao', 'Função (PPP, campo 13; em branco = o cargo)', 'text'],
  ['profissiografia', 'Profissiografia para o PPP (descrição das atividades; em branco = "Atividades")', 'area'],
  ['afastamentos', 'Afastamentos por benefício (um por linha: "13/11/2025 a 11/01/2026 – B31")', 'area'],
  ['notas', 'Notas de trabalho (não saem no laudo nem no PPP)', 'area'],
];

// LTCAT + PPP: quem emite o PPP e os dados administrativos do formulário
// modalidade da avaliação: ajusta a natureza (2.1), a diligência (2.2) e o item 4 do LTCAT
export const MODALIDADE_AVALIACAO = ['Presencial (vistoria no local de trabalho)', 'Remota (entrevista por videoconferência)', 'Entrevista presencial (sem vistoria – local de trabalho extinto)', 'Documental (sem vistoria nem entrevista)'];
export const DOCS_EMPRESA = ['Citar no laudo', 'Somente referência (não citar)'];
// documentos da empresa só como referência: o que o caso disser; em branco, no trabalho extrajudicial, não se citam
export const semDocsEmpresa = (c = {}) => /^Somente/.test(String(c.docsEmpresa || '')) || (!String(c.docsEmpresa || '').trim() && c.tipoAtuacao === 'Extrajudicial');
export const AUTORIA_FOTOS = ['Registro fotográfico do signatário', 'Fornecidas pelo contratante', 'Fornecidas pelo segurado', 'Fornecidas pela empresa'];
export const remota = (c) => /^(Remota|Documental|Entrevista presencial)/.test(String((c || {}).modalidade || ''));
export const EMITENTE_PPP = ['Empresa (empregador)', 'Cooperativa de trabalho', 'Próprio segurado (contribuinte individual)'];
export const CAMPOS_PPP = [
  ['pppEmitente', 'Quem emite o PPP', 'select', EMITENTE_PPP],
  ['pppEmitenteNome', 'Emitente – nome empresarial (ou nome do segurado)', 'text'],
  ['pppEmitenteCnpj', 'Emitente – CNPJ / CAEPF / CPF', 'text'],
  ['pppCnae', 'CNAE do emitente', 'text'],
  ['pppEndereco', 'Endereço do estabelecimento', 'text'],
  ['pppNit', 'NIT do segurado', 'text'],
  ['autorCtps', 'CTPS do segurado (nº, série, UF)', 'text'],
  ['pppSexo', 'Sexo do segurado', 'select', ['Masculino', 'Feminino']],
  ['pppRepresentante', 'Representante legal do emitente (nome)', 'text'],
  ['pppRepresentanteNit', 'Representante legal – NIT / CPF', 'text'],
  ['pppObs', 'Observações do PPP', 'area'],
  ['docsEmpresa', 'Documentos ambientais da empresa (PGR, LTCAT, PCMSO)', 'select', DOCS_EMPRESA],
  ['fotosAutoria', 'Autoria das fotos (fonte das figuras)', 'select', AUTORIA_FOTOS],
];

// Agentes avaliados no LTCAT (biológicos, químicos e físicos sem medição), com o resultado por época:
// alimentam o item 5, a síntese do enquadramento e a seção de exposição do PPP
// "Não avaliado (sem medição)": agente do Anexo IV de avaliação quantitativa sem medição – vai ao PPP como presente,
// intensidade "não quantificada"; "Não se aplica": época fora do período avaliado (ex.: vínculo iniciado depois de 1997)
export const NAO_AVALIADO = 'Não avaliado (sem medição)';
export const RESULTADO_AGENTE = ['Caracteriza', 'Não caracteriza', NAO_AVALIADO, 'Não enquadrável', 'Não se aplica', 'A confirmar'];
export const CAMPOS_AGENTE_AVALIADO = [
  ['nome', 'Agente (ex.: "Microrganismos e parasitas infectocontagiosos vivos e suas toxinas")', 'text'],
  ['tipo', 'Tipo', 'select', ['Biológico', 'Químico', 'Físico']],
  ['vinculos', 'Vínculos (V1, V2…; em branco = todos)', 'text'],
  ['expInicio', 'Exposição a partir de (só se não for o vínculo inteiro)', 'date'],
  ['expFim', 'Exposição até (só se não for o vínculo inteiro)', 'date'],
  ['cas', 'Nº CAS (químicos)', 'text'],
  ['ip346', 'Óleo mineral – extrato em DMSO (IP 346), conforme a FDS', 'select', ['< 3 % (óleo altamente refinado)', '≥ 3 % ou não tratado / pouco tratado', 'Não informado na FDS']],
  ['circunstancias', 'Circunstâncias da exposição durante a jornada (art. 68, § 2º, I, do Dec. 3.048/99)', 'area'],
  ['fonte', 'Fontes e possibilidades de liberação (art. 68, § 2º, II)', 'area'],
  ['vias', 'Meios de contato e vias de absorção (art. 68, § 2º, III)', 'area'],
  ['frequencia', 'Intensidade, frequência e duração do contato (art. 68, § 2º, III)', 'area'],
  ['efeitos', 'Efeitos à saúde / toxicologia (quadro de características dos químicos)', 'area'],
  ['limites', 'Limites e classificação (NR-15, LINACH, IARC) – em branco: banco de químicos', 'text'],
  ['codAte97', 'Código até 05/03/1997 (Dec. 53.831/64 e 83.080/79)', 'text'],
  ['resAte97', 'Resultado até 05/03/1997', 'select', RESULTADO_AGENTE],
  ['codDesde97', 'Código a partir de 06/03/1997 (Anexo IV)', 'text'],
  ['resDesde97', 'Resultado a partir de 06/03/1997', 'select', RESULTADO_AGENTE],
  ['resDesde2014', 'Resultado a partir de 08/10/2014 (LINACH Grupo 1 com CAS; em branco = o mesmo de 06/03/1997)', 'select', RESULTADO_AGENTE],
  ['intensidade', 'Intensidade / concentração (PPP)', 'text'],
  ['tecnica', 'Técnica utilizada (PPP) – ex.: "Qualitativa"', 'text'],
  ['epcEficaz', 'EPC eficaz', 'select', ['Sim', 'Não', 'Não se aplica']],
  ['epiEficaz', 'EPI eficaz', 'select', ['Sim', 'Não', 'Não se aplica']],
  ['ca', 'CA do EPI', 'text'],
  ['fundamentacao', 'Fundamentação técnica (vai para o item 5 do LTCAT)', 'area'],
  ['integridadeFisica', 'Risco à integridade física fora do Anexo IV (eletricidade após 05/03/1997, inflamáveis, explosivos) – registro no LTCAT; o PPP só remete', 'select', ['Caracterizada tecnicamente', 'Não caracterizada', 'Não se aplica']],
  ['criterioIntegridade', 'Critério técnico do risco à integridade física (em branco: NR-16 / NR-10 pelo nome do agente)', 'text'],
];

export const CAMPOS_DOC = [
  ['tipo', 'Tipo', 'select', TIPO_DOC],
  ['identificacao', 'Identificação (emitente, data e onde está: evento ou arquivo e página)', 'text'],
  ['analise', 'Análise / o que consta', 'area'],
];

export const CAMPOS_EPI = [
  ['descricao', 'EPI', 'text'],
  ['ca', 'CA', 'text'],
  ['dataEntrega', 'Data de entrega', 'date'],
  ['obs', 'Observações (validade do CA, assinatura, troca)', 'text'],
  ['ref', 'Onde está (evento ou documento e página – ex.: ev. 20, OUT3, p. 2)', 'text'],
];

export const CAMPOS_EQUIP = [
  ['nome', 'Equipamento', 'text'],
  ['fabricante', 'Fabricante', 'text'],
  ['modelo', 'Modelo', 'text'],
  ['serie', 'Número de série', 'text'],
  ['certificado', 'Certificado de calibração nº', 'text'],
  ['laboratorio', 'Laboratório', 'text'],
  ['dataCalibracao', 'Data da calibração', 'date'],
  ['proximaCalibracao', 'Próxima calibração (opcional)', 'date'],
  ['incerteza', 'Incerteza expandida do certificado (k = 2) – ex.: "±0,3 dB"; o Claude preenche ao ler as medições, se o PDF estiver anexado', 'text'],
  ['obs', 'Observações', 'area'],
];

// Incerteza expandida (k = 2) lida dos certificados dos equipamentos de fábrica, pelo número de série
export const INCERTEZAS_PADRAO = {
  '2504040190AA': '±0,3 dB (k = 2) – ponderação A e sistema detector; linearidade de nível ±0,2 dB',
  '25021804704B': '±0,2 °C (k = 2) – sensores de globo, bulbo seco e bulbo úmido',
  '25030407607A': 'até 3,0 % (k = 2) – VCI (ACL-2): até 3,0 %, ponderações Wd/Wk; VMB (ACL-1): até 2,0 %, ponderação Wh; linearidade até 1,1 %',
};

// ARTs do signatário (Configurações → ARTs): uma por finalidade; o caso escolhe a sua (Laudo → Redigir e gerar)
export const FINALIDADES_ART = ['Perícias judiciais (perito do juízo)', 'Assistência técnica', 'LTCAT / PPP', 'Laudos e pareceres extrajudiciais', 'Outra'];
export const CAMPOS_ART = [
  ['numero', 'Nº da ART', 'text'],
  ['finalidade', 'Finalidade', 'select', FINALIDADES_ART],
  ['trabalhos', 'Nº de trabalhos previstos na ART (quantidade) – cada caso que escolher a ART conta um', 'num'],
  ['conselho', 'Conselho (ex.: CREA-PR)', 'text'],
  ['descricao', 'Descrição / atividades cobertas', 'area'],
  ['inicio', 'Início da vigência', 'date'],
  ['fim', 'Fim da vigência (em branco = sem prazo)', 'date'],
];
// finalidade que combina com o caso: sugestão na escolha da ART
export function finalidadeArtDoCaso(c = {}) {
  if (c.tipoAtuacao === 'Extrajudicial') return /ltcat|ppp/i.test(`${c.objeto || ''} ${c.tipoTrabalho || ''}`) ? 'LTCAT / PPP' : 'Laudos e pareceres extrajudiciais';
  return /assistente/i.test(c.papel || '') ? 'Assistência técnica' : 'Perícias judiciais (perito do juízo)';
}
export const rotuloArt = (a) => [a.data.numero && `ART nº ${a.data.numero}`, a.data.finalidade, a.data.conselho].filter(Boolean).join(' – ') || 'ART';

export const EQUIPAMENTOS_INICIAIS = [
  {
    nome: 'Dosímetro de ruído', fabricante: 'Inlite', modelo: 'DoseMax V2', serie: '2504040190AA',
    certificado: '0323/2025', laboratorio: 'Teslab – Calibração & Ensaio (Novo Hamburgo/RS)',
    dataCalibracao: '2025-06-26', obs: 'Calibração conforme ANSI S1.25 (1991); ABNT NBR ISO/IEC 17025.', ordem: 1,
  },
  {
    nome: 'Medidor de IBUTG (termômetro de globo digital)', fabricante: 'Inlite', modelo: 'iTemp', serie: '25021804704B',
    certificado: 'LT-600 223 R', laboratorio: 'Escala Produtos e Serviços de Calibração Ltda. (RBC)',
    dataCalibracao: '2025-06-11', obs: 'Sensores de globo, bulbo seco e bulbo úmido calibrados.', ordem: 2,
  },
  {
    nome: 'Medidor de vibração', fabricante: 'Inlite', modelo: 'AxPro', serie: '25030407607A',
    certificado: 'RBC5-12932-417', laboratorio: 'Calilab – Laboratório de Calibração e Ensaios (RBC)',
    dataCalibracao: '2025-05-29', obs: 'Acelerômetros: ACL-1 (VMB) 1462; ACL-2 (VCI) 1356.', ordem: 3,
  },
  {
    nome: 'Calibrador acústico (IEC 60942, classe 1)', fabricante: 'Inlite', modelo: 'CalPro', serie: '25098232',
    certificado: '0138/2025', laboratorio: 'Teslab – Calibração & Ensaio (RBC, CAL 0793)', dataCalibracao: '2025-03-26', obs: '', ordem: 4,
  },
];

export function tituloCaso(d) {
  const nome = d.autorNome || d.contratante || 'Caso sem nome';
  const contra = d.reuNome ? ` × ${d.reuNome}` : '';
  return nome + contra;
}

// caso novo: o tipo de trabalho é escolhido na primeira tela do caso ("Que trabalho é este?")
export const NOVO_CASO = { objeto: [], fase: 'A preparar' };
export const MODELOS_TRABALHO = [
  { rot: 'Perícia judicial – trabalhista', sub: 'insalubridade, periculosidade (Justiça do Trabalho)', d: { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', justica: 'Justiça do Trabalho', materia: 'Trabalhista', objeto: ['Insalubridade'], modalidade: 'Presencial (vistoria no local de trabalho)' } },
  { rot: 'Perícia judicial – previdenciária', sub: 'aposentadoria especial, motorista (JF / JEF)', d: { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', justica: 'Justiça Federal', materia: 'Previdenciária', objeto: ['Aposentadoria especial'], modalidade: 'Presencial (vistoria no local de trabalho)' } },
  { rot: 'Perícia judicial – servidor público', sub: 'adicional de insalubridade ou periculosidade (Fazenda Pública)', d: { tipoAtuacao: 'Judicial', papel: 'Perito do Juízo', justica: 'Justiça Estadual – Vara da Fazenda Pública', materia: 'Administrativa (servidor)', objeto: ['Adicional (servidor público)'], modalidade: 'Presencial (vistoria no local de trabalho)' } },
  { rot: 'Assistente técnico', sub: 'do autor ou da empresa, em perícia judicial', d: { tipoAtuacao: 'Judicial', papel: 'Assistente técnico do autor / reclamante', justica: 'Justiça do Trabalho', materia: 'Trabalhista', objeto: ['Insalubridade'], modalidade: 'Presencial (vistoria no local de trabalho)' } },
  { rot: 'LTCAT + PPP', sub: 'extrajudicial, para o segurado ou a empresa', d: { tipoAtuacao: 'Extrajudicial', papel: 'Laudo extrajudicial (contratante)', objeto: ['LTCAT', 'PPP'], contratadoPor: 'Trabalhador / segurado', modalidade: 'Presencial (vistoria no local de trabalho)' } },
  { rot: 'Parecer técnico', sub: 'para o segurado ou o advogado (aposentadoria especial, penosidade)', d: { tipoAtuacao: 'Extrajudicial', papel: 'Parecer técnico extrajudicial (segurado / advogado)', objeto: ['Aposentadoria especial'], contratadoPor: 'Trabalhador / segurado', modalidade: 'Remota (entrevista por videoconferência)' } },
  { rot: 'Laudo de insalubridade / periculosidade', sub: 'extrajudicial, para a empresa ou o trabalhador', d: { tipoAtuacao: 'Extrajudicial', papel: 'Laudo extrajudicial (contratante)', objeto: ['Insalubridade', 'Periculosidade'], contratadoPor: 'Empresa', modalidade: 'Presencial (vistoria no local de trabalho)' } },
  { rot: 'Acidente do trabalho', sub: 'laudo de acidente (judicial ou extrajudicial)', d: { tipoAtuacao: 'Extrajudicial', papel: 'Laudo extrajudicial (contratante)', objeto: ['Acidente / doença ocupacional'], modalidade: 'Presencial (vistoria no local de trabalho)' } },
];
// próximo passo pela fase do caso (o banner do topo e o cartão da tela inicial)
export function etapaDaFase(c = {}) {
  const f = c.fase || 'A preparar';
  if (f === 'A preparar' || f === 'Aguardando depósito dos honorários') return c.papel === 'Perito do Juízo' ? 'peticoes' : 'autos';
  if (f === 'Diligência agendada') return 'campo';
  if (f === 'Diligência realizada' || f === 'Laudo / parecer em elaboração') return 'laudo';
  if (f === 'Aguardando manifestação / esclarecimentos' || f === 'Respondendo quesitos suplementares') return 'peticoes';
  return '';
}

// Finalidade do caso: decide qual legislação os documentos e as instruções usam.
// true = previdenciário (tempo especial); false = trabalhista / servidor; undefined = outro.
export const reuEhInss = (c = {}) => /\bINSS\b|Instituto Nacional do Seguro Social/i.test(c.reuNome || '');
const OBJ_PREV = /Aposentadoria|LTCAT|PPP/;
const OBJ_TRAB = /Insalub|Periculos|Adicional/;
export function contextoLegal(c = {}) {
  if (c.materia === 'Previdenciária') return { prev: true };
  if (c.tipoAtuacao === 'Extrajudicial') {
    // extrajudicial: a finalidade sai do objeto marcado (sem objeto = LTCAT, como antes)
    const obj = c.objeto || [];
    if (obj.some((o) => OBJ_PREV.test(o))) return { prev: true };
    if (obj.some((o) => OBJ_TRAB.test(o))) return { prev: false };
    if (ehAcidente(c)) return {};
    return { prev: true };
  }
  // ação contra o INSS fora da Justiça do Trabalho é previdenciária, mesmo com a matéria marcada errada
  if (reuEhInss(c) && c.justica !== 'Justiça do Trabalho' && c.materia !== 'Acidentária') return { prev: true };
  if (c.materia === 'Trabalhista' || c.materia === 'Administrativa (servidor)' || c.justica === 'Justiça do Trabalho' || /Fazenda/i.test(c.justica || '')) return { prev: false };
  return {};
}

// Local da vistoria para documentos: empresa ou, sem empresa, o proprietário pessoa física (ex.: veículo paradigma)
export function localVistoria(c) {
  const prop = String(c.vistoriaProprietario || '').trim();
  if (!prop) return String(c.vistoriaLocal || '').trim();
  const veic = String(c.vistoriaVeiculo || '').trim();
  return `${prop} (pessoa física${veic ? `, proprietário do veículo paradigma ${veic}` : ''})`;
}

// ---------- Várias vistorias no mesmo caso (2ª diligência, continuação, redesignação) ----------
// A 1ª usa os campos de sempre (vistoriaData, vistoriaInicio…); a 2ª em diante, vistoria2Data, vistoria3Data…
// (campos soltos no caso, para a mesclagem campo a campo entre aparelhos continuar valendo).
export const CAMPOS_VISTORIA = ['Data', 'Inicio', 'Fim', 'Local', 'Endereco', 'Gps', 'Presentes', 'Condicoes', 'Objetivo', 'Transcricao'];
// anexo de áudio gravado na vistoria (descrição fixa, para não aparecer nas listas de autos e de apêndices)
export const DESC_AUDIO = 'audio-vistoria';
export const chaveVistoria = (n, campo) => (n <= 1 ? `vistoria${campo}` : `vistoria${n}${campo}`);
export const qtdVistorias = (c = {}) => Math.max(1, Number(c.vistoriasQtd) || 1);
const isoBR = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? String(iso).slice(0, 10).split('-').reverse().join('/') : String(iso || ''));
// Lista das vistorias: { n, rotulo, data, inicio, fim, local, endereco, gps, presentes, condicoes, objetivo }.
// Local e endereço em branco na 2ª em diante = os da 1ª. Vistorias extras totalmente vazias ficam de fora.
export function vistoriasDoCaso(c = {}) {
  const lista = [];
  for (let n = 1; n <= qtdVistorias(c); n++) {
    const g = (campo) => String(c[chaveVistoria(n, campo)] || '').trim();
    const v = { n, rotulo: `${n}ª vistoria`, data: g('Data'), inicio: g('Inicio'), fim: g('Fim'), local: g('Local'), endereco: g('Endereco'),
      gps: g('Gps'), presentes: g('Presentes'), condicoes: g('Condicoes'), objetivo: g('Objetivo'), transcricao: g('Transcricao') };
    if (n > 1 && !Object.entries(v).some(([k, x]) => !['n', 'rotulo'].includes(k) && x)) continue;
    if (n > 1) { v.local = v.local || lista[0].local; v.endereco = v.endereco || lista[0].endereco; }
    lista.push(v);
  }
  if (lista[0]) lista[0].local = localVistoria(c) || lista[0].local;
  return lista;
}
// a vistoria mais recente (a última com data; senão a 1ª): usada no termo de presença e nas petições do dia
export function vistoriaAtual(c = {}) {
  const l = vistoriasDoCaso(c);
  return [...l].reverse().find((v) => v.data) || l[0];
}
// "01/09/2026" ou "01/09/2026 e 17/11/2026"
export function datasDasVistorias(c = {}) {
  const ds = vistoriasDoCaso(c).map((v) => isoBR(v.data)).filter(Boolean);
  return ds.length <= 1 ? (ds[0] || '') : `${ds.slice(0, -1).join(', ')} e ${ds[ds.length - 1]}`;
}
export const variasVistorias = (c = {}) => vistoriasDoCaso(c).filter((v) => v.data).length > 1;

// Assistente técnico: itens a verificar no trabalho do perito (aba Campo → Acompanhamento da perícia)
export const ITENS_ACOMPANHAMENTO = ['Instrumentos utilizados e certificados de calibração apresentados', 'Calibração do dosímetro antes e depois da medição',
  'Tempo de amostragem representativo da jornada', 'Postos e atividades avaliados (todos os do período discutido?)', 'Condições de operação no dia (normais ou atípicas)',
  'Documentos solicitados e recebidos pelo perito', 'Informações colhidas e de quem', 'Pedidos e observações apresentados pela assistência'];
