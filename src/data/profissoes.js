// ======================================================================
// Banco de profissões: o que o signatário já estudou para cada atividade da área da saúde – CBO,
// profissiografia, agentes avaliados (com o código e o resultado de cada época, os elementos do art. 68 do
// Decreto 3.048/1999 e a toxicologia), roteiro de entrevista e documentos a pedir. Serve de ponto de partida:
// o app carrega os agentes no caso (etapa 1. Autos) e a instrução do Claude leva a mesma referência.
// Os agentes "A confirmar" dependem da entrevista (uso, período e frequência). Resultados são os critérios
// do signatário: revise-os em cada caso.
// ======================================================================

export const PROFISSOES = [
  {
    id: 'dentista',
    nome: 'Cirurgião-dentista',
    re: /dentista|odont[oó]log/i,
    cbo: '2232-08',
    cboNome: 'Cirurgião-dentista – clínico geral',
    profissiografia: "Exame clínico, diagnóstico e planejamento; anestesia local; restaurações em resina com condicionamento ácido e sistemas adesivos; endodontia com irrigação e medicação intracanal; raspagem e tratamento periodontal; exodontias e pequenas cirurgias; moldagens e provisórios em resina acrílica; tomadas radiográficas intraorais; desinfecção de superfícies e preparo de instrumental para esterilização. Contato direto e habitual com sangue, saliva, secreções e aerossóis dos pacientes e com instrumental perfurocortante contaminado, em todos os atendimentos da jornada.",
    epi: 'Luvas de procedimento, máscara, óculos ou protetor facial, gorro e avental; avental de chumbo nas tomadas radiográficas. Sem registros de fornecimento (CA, troca, treinamento e higienização), o EPI não é considerado eficaz (art. 291 da IN 128/2022); para os agentes biológicos, as barreiras reduzem, mas não eliminam, o contato com sangue, saliva, aerossóis e perfurocortantes.',
    roteiro: [
      'Formatura, inscrição no CRO e início da atividade; locais de atendimento por época (endereços e períodos), CNPJ/CAEPF do consultório.',
      'Rotina: dias e horário de atendimento, pacientes por dia, procedimentos mais frequentes (restauração, endodontia, periodontia, exodontia, cirurgia, implante, prótese, clareamento).',
      'Amálgama: se usou, mercúrio a granel ou encapsulado, amalgamador, até quando.',
      'Químicos de cada procedimento (condicionadores ácidos, hipoclorito, EDTA, medicações intracanais, resinas, desinfetantes, revelador radiográfico): uso, período e frequência; fotografar os rótulos.',
      'Raios X: aparelho, desde quando, radiografias por dia, posição do operador no disparo, dosímetro e laudo radiométrico; radiologia convencional (câmara escura) até quando.',
      'Biossegurança: esterilização (autoclave ou estufa), desinfecção, coletor de perfurocortantes, PGRSS; EPI usados e desde quando.',
      'Afastamentos por benefício (CNIS) e categoria no RGPS por época (autônomo, cooperado, empregado).',
    ],
    documentos: ['Diploma e certidão do CRO (data de inscrição)', 'CNIS', 'Comprovantes do endereço do consultório por época (alvarás, licença sanitária, IPTU)', 'CNPJ ou CAEPF, se houver', 'Ficha e declaração da cooperativa, se cooperado', 'Laudo radiométrico e registro do aparelho de raios X', 'Fichas com dados de segurança (FDS) dos produtos', 'ART'],
    agentes: [
  {
    "nome": "Microrganismos e parasitas infectocontagiosos vivos e suas toxinas",
    "tipo": "Biológico",
    "fonte": "Atendimento clínico odontológico: sangue, saliva, aerossóis da alta rotação e perfurocortantes contaminados",
    "resAte97": "Caracteriza",
    "resDesde97": "Caracteriza",
    "epcEficaz": "Não",
    "epiEficaz": "Não",
    "fundamentacao": "Na clínica odontológica, o cirurgião-dentista mantém contato direto e habitual com sangue, saliva e secreções dos pacientes, com aerossóis gerados pela caneta de alta rotação e pelo ultrassom e com instrumental perfurocortante contaminado (anestesia, exodontia, raspagem, endodontia, cirurgias e implantes), em todos os atendimentos da jornada. A exposição é inerente à atividade e não depende de tempo mínimo diário. O consultório odontológico é estabelecimento de saúde, e a atividade corresponde ao cód. 1.3.2 do Decreto 53.831/1964 (assistência odontológica) e ao cód. 1.3.4 do Anexo I do Decreto 83.080/1979 (dentistas) até 05/03/1997, e ao cód. 3.0.1, alínea \"a\", do Anexo IV dos Decretos 2.172/1997 e 3.048/1999 a partir de 06/03/1997. Luvas, máscara e óculos reduzem, mas não eliminam, o contato com material biológico e o risco de acidente perfurocortante.",
    "circunstancias": "Atendimento clínico de todos os pacientes da jornada, com procedimentos invasivos (anestesia, exodontia, raspagem, endodontia, cirurgias e implantes) e preparo com alta rotação.",
    "vias": "Contato cutaneomucoso com sangue, saliva e secreções; inalação de aerossóis; via percutânea em acidentes com perfurocortantes.",
    "frequencia": "Habitual e permanente: em todos os atendimentos, durante toda a jornada clínica."
  },
  {
    "nome": "Mercúrio (amálgama)",
    "tipo": "Químico",
    "fonte": "Dosagem e trituração do amálgama (mercúrio a granel ou cápsulas no amalgamador), condensação na cavidade e remoção de restaurações com alta rotação, com liberação de vapor de mercúrio na sala clínica.",
    "codAte97": "1.2.8, II, do Dec. 53.831/64 (emprego de amálgama e derivados)",
    "resAte97": "A confirmar",
    "codDesde97": "1.0.15 do Anexo IV – avaliação quantitativa (NR-15, Anexo 11: 0,04 mg/m³)",
    "resDesde97": "A confirmar",
    "fundamentacao": "Até 05/03/1997, o emprego de amálgama e derivados consta do cód. 1.2.8, II, do Decreto 53.831/1964, com enquadramento qualitativo, por presunção de exposição. A partir de 06/03/1997, o mercúrio metálico é agente do cód. 1.0.15 do Anexo IV, de avaliação quantitativa (NR-15, Anexo 11, limite de 0,04 mg/m³); sem a medição da concentração de vapor de mercúrio, a exposição não é caracterizada, e o agente, se usado, consta do PPP como presente, com a intensidade não quantificada. Desde 2019, o amálgama só é comercializado na forma encapsulada. O enquadramento até 05/03/1997 depende da confirmação do uso habitual de amálgama.",
    "cas": "7439-97-6",
    "circunstancias": "Preparo, condensação e brunidura de restaurações de amálgama e remoção de restaurações antigas.",
    "vias": "Inalação de vapor de mercúrio; contato com a pele na manipulação.",
    "frequencia": "Conforme o período e a frequência de uso do amálgama informados pelo segurado.",
    "efeitos": "Neurotóxico e nefrotóxico: tremores, alterações de humor e de memória, insônia, gengivite e estomatite, lesão renal; efeito cumulativo.",
    "epcEficaz": "Não",
    "epiEficaz": "Não"
  },
  {
    "nome": "Ácido fosfórico 37% (gel condicionador)",
    "tipo": "Químico",
    "fonte": "Condicionamento ácido do esmalte e da dentina no próprio dente, com ácido fosfórico a 37% em gel, aplicado com seringa",
    "codAte97": "1.2.9 do Dec. 53.831/64 (outros tóxicos inorgânicos – ácidos)",
    "resAte97": "Caracteriza",
    "codDesde97": "1.0.12 do Anexo IV (fósforo e seus compostos tóxicos) – avaliação qualitativa (NR-15, Anexo 13)",
    "resDesde97": "Caracteriza",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.9 do Decreto 53.831/1964 (halogênios e seus eletrólitos tóxicos – ácidos, bases e sais), pela manipulação habitual do produto na rotina clínica. A partir de 06/03/1997, o ácido fosfórico, composto de fósforo, enquadra-se no cód. 1.0.12 do Anexo IV (fósforo e seus compostos tóxicos), cujas atividades listadas são exemplificativas (nota explicativa do Anexo IV), com avaliação qualitativa pelo Anexo 13 da NR-15; a manipulação habitual do condicionador ácido em cada restauração caracteriza a exposição.",
    "cas": "7664-38-2",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, no condicionamento do esmalte e da dentina (no dente) antes dos sistemas adesivos.",
    "vias": "Contato com a pele e as mucosas; inalação de névoa na aplicação e na lavagem.",
    "frequencia": "Habitual, em cada restauração em resina; aplicação de pequeno volume, por segundos.",
    "efeitos": "Corrosivo: queimaduras de pele, olhos e mucosas; a névoa irrita as vias respiratórias.",
    "epcEficaz": "Não",
    "epiEficaz": "Não"
  },
  {
    "nome": "Ácido fluorídrico 5 a 10% (condicionador de porcelana)",
    "tipo": "Químico",
    "fonte": "Condicionamento da peça de porcelana (fora da boca do paciente), com ácido fluorídrico a 5–10% em gel",
    "codAte97": "1.2.9 do Dec. 53.831/64 (outros tóxicos inorgânicos – ácidos)",
    "resAte97": "Caracteriza",
    "codDesde97": "flúor e fluoretos não constam do Anexo IV",
    "resDesde97": "Não enquadrável",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.9 do Decreto 53.831/1964 (halogênios e seus eletrólitos tóxicos – ácidos, bases e sais), pela manipulação habitual do produto na rotina clínica. A partir de 06/03/1997, flúor e fluoretos não constam do Anexo IV.",
    "cas": "7664-39-3",
    "circunstancias": "Uso na rotina clínica do consultório, no preparo de peças de porcelana para cimentação: o ácido é aplicado na peça, não no dente.",
    "vias": "Contato com a pele e as mucosas; inalação de vapores na aplicação.",
    "frequencia": "Habitual, em cada cimentação de peça de porcelana; pequeno volume.",
    "efeitos": "Corrosivo: penetra a pele e causa necrose profunda e hipocalcemia; irritação grave de olhos e vias respiratórias.",
    "epcEficaz": "Não",
    "epiEficaz": "Não"
  },
  {
    "nome": "Hipoclorito de sódio (irrigação endodôntica)",
    "tipo": "Químico",
    "fonte": "Solução diluída para irrigação de canais e desinfecção",
    "codAte97": "1.2.9 do Dec. 53.831/64 (outros tóxicos inorgânicos)",
    "resAte97": "Caracteriza",
    "codDesde97": "1.0.9 do Anexo IV (cloro e seus compostos tóxicos) – avaliação qualitativa (NR-15, Anexo 13 – álcalis cáusticos)",
    "resDesde97": "Caracteriza",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.9 do Decreto 53.831/1964 (halogênios e seus eletrólitos tóxicos – ácidos, bases e sais), pela manipulação habitual do produto na rotina clínica. A partir de 06/03/1997, o hipoclorito de sódio, composto de cloro do cód. 1.0.9 do Anexo IV – cujas atividades listadas são exemplificativas (nota explicativa do Anexo IV) –, é álcali cáustico avaliado de forma qualitativa pelo Anexo 13 da NR-15 (operações diversas – manuseio de álcalis cáusticos); a manipulação habitual na irrigação endodôntica e na desinfecção caracteriza a exposição.",
    "cas": "7681-52-9",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, na irrigação dos canais em endodontia e na desinfecção de superfícies.",
    "vias": "Contato com a pele e as mucosas; inalação de vapores e de cloro liberado.",
    "frequencia": "Habitual, em cada tratamento endodôntico e na desinfecção entre atendimentos.",
    "efeitos": "Álcali cáustico, corrosivo e irritante: queimaduras e dermatite de contato, lesões oculares, irritação das vias respiratórias; libera cloro em contato com ácidos.",
    "epcEficaz": "Não",
    "epiEficaz": "Não",
    "limites": "NR-15, Anexo 13 – operações diversas: manuseio de álcalis cáusticos (avaliação qualitativa); IARC Grupo 3"
  },
  {
    "nome": "Resinas e adesivos metacrílicos (BIS-GMA, TEGDMA, HEMA)",
    "tipo": "Químico",
    "fonte": "Restaurações em resina composta e sistemas adesivos",
    "codAte97": "1.2.11 do Dec. 53.831/64 (tóxicos orgânicos – ésteres)",
    "resAte97": "Caracteriza",
    "codDesde97": "não constam do Anexo IV",
    "resDesde97": "Não enquadrável",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.11 do Decreto 53.831/1964 (tóxicos orgânicos – ésteres), pela manipulação habitual do produto na rotina clínica. A partir de 06/03/1997, os metacrilatos não constam do Anexo IV.",
    "cas": "1565-94-2 (BIS-GMA); 109-16-0 (TEGDMA); 868-77-9 (HEMA)",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, nas restaurações em resina composta e na aplicação de sistemas adesivos.",
    "vias": "Contato com a pele (mãos) e as mucosas; inalação de vapores de monômeros e solventes.",
    "frequencia": "Habitual, em cada restauração em resina.",
    "efeitos": "Sensibilizantes: dermatite de contato alérgica, rinite e asma ocupacional.",
    "epcEficaz": "Não",
    "epiEficaz": "Não"
  },
  {
    "nome": "Radiações ionizantes (raios X intraoral)",
    "tipo": "Físico",
    "fonte": "Aparelho de raios X intraoral na sala clínica",
    "codAte97": "1.1.4 (Dec. 53.831/64) / 1.1.3 (Dec. 83.080/79)",
    "resAte97": "A confirmar",
    "codDesde97": "2.0.3 (Anexo IV)",
    "resDesde97": "A confirmar",
    "fundamentacao": "Depende do número de radiografias por dia, da posição do operador no disparo, do dosímetro pessoal e do laudo radiométrico do aparelho.",
    "circunstancias": "Tomadas radiográficas intraorais na própria sala clínica, com o operador junto ao paciente.",
    "vias": "Exposição externa à radiação X durante o disparo.",
    "frequencia": "A confirmar: radiografias por dia, posição do operador no disparo e comprimento do cabo do disparador.",
    "epcEficaz": "Não",
    "epiEficaz": "Não"
  },
  {
    "nome": "Paramonoclorofenol (curativo intracanal)",
    "tipo": "Químico",
    "fonte": "Medicação intracanal em endodontia, aplicada gota a gota com bolinha de algodão",
    "codAte97": "1.2.11 do Dec. 53.831/64 (tóxicos orgânicos)",
    "resAte97": "Caracteriza",
    "codDesde97": "1.0.3 do Anexo IV (benzeno e seus compostos tóxicos – derivados) – avaliação qualitativa",
    "resDesde97": "Caracteriza",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.11 do Decreto 53.831/1964 (tóxicos orgânicos), pela manipulação habitual do produto na rotina clínica. A partir de 06/03/1997, o paramonoclorofenol, derivado clorado do benzeno (clorofenol), enquadra-se no cód. 1.0.3 do Anexo IV (benzeno e seus compostos tóxicos), de avaliação qualitativa; a manipulação habitual na endodontia caracteriza a exposição.",
    "cas": "106-48-9",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, como medicação intracanal nos tratamentos endodônticos.",
    "vias": "Contato com a pele e as mucosas; inalação de vapores fenólicos.",
    "frequencia": "Habitual, em cada tratamento endodôntico com curativo de demora.",
    "efeitos": "Irritante e corrosivo para a pele e as mucosas; absorção pela pele.",
    "epcEficaz": "Não",
    "epiEficaz": "Não"
  },
  {
    "nome": "Tricresol formalina (curativo pulpar)",
    "tipo": "Químico",
    "fonte": "Curativo de demora em pulpotomias, em pequena quantidade",
    "codAte97": "1.2.11 do Dec. 53.831/64 (tóxicos orgânicos)",
    "resAte97": "Caracteriza",
    "codDesde97": "cresóis e formaldeído não constam do Anexo IV",
    "resDesde97": "Não enquadrável",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.11 do Decreto 53.831/1964 (tóxicos orgânicos – fenóis e aldeídos), pela manipulação habitual do produto na rotina clínica. A partir de 06/03/1997, cresóis e formaldeído não constam do Anexo IV; a classificação do formaldeído no Grupo 1 da LINACH não basta sem o agente constar do Anexo IV.",
    "cas": "1319-77-3 (cresóis); 50-00-0 (formaldeído)",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, em curativos de demora em pulpotomias.",
    "vias": "Contato com a pele e as mucosas; inalação de vapores de cresóis e formaldeído.",
    "frequencia": "Habitual, nos tratamentos pulpares.",
    "efeitos": "Cresóis corrosivos para a pele e as mucosas; formaldeído irritante, sensibilizante e cancerígeno (LINACH Grupo 1).",
    "epcEficaz": "Não",
    "epiEficaz": "Não"
  },
  {
    "nome": "Formaldeído / formocresol",
    "tipo": "Químico",
    "fonte": "Curativos intracanais e pastilhas de formol para desinfecção",
    "codAte97": "1.2.11 do Dec. 53.831/64 (tóxicos orgânicos – aldeídos)",
    "resAte97": "Caracteriza",
    "codDesde97": "não consta do Anexo IV (LINACH Grupo 1 não basta)",
    "resDesde97": "Não enquadrável",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.11 do Decreto 53.831/1964 (tóxicos orgânicos – aldeídos), pela manipulação habitual do produto na rotina clínica. A partir de 06/03/1997, o formaldeído não consta do Anexo IV; embora classificado no Grupo 1 da LINACH, o enquadramento como cancerígeno exige que o agente conste do Anexo IV. Há entendimento de que, a partir de 08/10/2014, o agente do Grupo 1 da LINACH com registro no CAS é avaliado de forma qualitativa (art. 68, § 4º, do Decreto 3.048/1999); a IN 128/2022 (art. 298) exige, além disso, que o agente conste do Anexo IV. O volume usado em pulpotomia e endodontia é mínimo.",
    "cas": "50-00-0",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, em curativos intracanais (formocresol) e na desinfecção com pastilhas de formol.",
    "vias": "Inalação de vapores; contato com a pele e as mucosas.",
    "frequencia": "Habitual, nos tratamentos endodônticos e pulpares.",
    "efeitos": "Irritante de olhos e vias respiratórias; sensibilizante (dermatite e asma); cancerígeno para humanos (LINACH Grupo 1; IARC Grupo 1).",
    "epcEficaz": "Não",
    "epiEficaz": "Não"
  },
  {
    "nome": "Metilmetacrilato (resina acrílica autopolimerizável)",
    "tipo": "Químico",
    "fonte": "Mistura pó/líquido para provisórios e moldeiras individuais",
    "codAte97": "1.2.11 do Dec. 53.831/64 (tóxicos orgânicos – ésteres)",
    "resAte97": "Caracteriza",
    "codDesde97": "não consta do Anexo IV",
    "resDesde97": "Não enquadrável",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.11 do Decreto 53.831/1964 (tóxicos orgânicos – ésteres), pela manipulação habitual do produto na rotina clínica. A partir de 06/03/1997, o metilmetacrilato não consta do Anexo IV.",
    "cas": "80-62-6",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, na mistura pó/líquido para provisórios e moldeiras individuais.",
    "vias": "Inalação do monômero volátil; contato com a pele.",
    "frequencia": "Habitual, na confecção de provisórios.",
    "efeitos": "Irritante de pele, olhos e vias respiratórias; sensibilizante (dermatite de contato e asma).",
    "epcEficaz": "Não",
    "epiEficaz": "Não"
  },
  {
    "nome": "Glutaraldeído e desinfetantes fenólicos",
    "tipo": "Químico",
    "fonte": "Desinfecção química a frio de instrumental e superfícies e solução reveladora de filmes radiográficos",
    "codAte97": "1.2.11 do Dec. 53.831/64 (tóxicos orgânicos – aldeídos e fenóis)",
    "resAte97": "Caracteriza",
    "codDesde97": "não constam do Anexo IV",
    "resDesde97": "Não enquadrável",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.11 do Decreto 53.831/1964 (tóxicos orgânicos – aldeídos e fenóis), pela manipulação habitual do produto na rotina clínica. A partir de 06/03/1997, glutaraldeído e fenóis não constam do Anexo IV.",
    "cas": "111-30-8 (glutaraldeído)",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, na desinfecção química de instrumental e superfícies e na revelação de radiografias.",
    "vias": "Inalação de vapores; contato com a pele.",
    "frequencia": "Habitual, na desinfecção entre atendimentos.",
    "efeitos": "Glutaraldeído irritante e sensibilizante respiratório e cutâneo (asma e dermatite); fenóis corrosivos e absorvidos pela pele.",
    "epcEficaz": "Não",
    "epiEficaz": "Não"
  },
  {
    "nome": "Álcool etílico 70% (desinfecção de superfícies)",
    "tipo": "Químico",
    "cas": "64-17-5",
    "fonte": "Fricção de superfícies e equipamentos com álcool 70% entre atendimentos",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, na desinfecção de superfícies entre pacientes.",
    "vias": "Inalação de vapores; contato com a pele.",
    "frequencia": "Habitual, entre atendimentos; pequeno volume, uso como saneante.",
    "efeitos": "Irritante de olhos e vias respiratórias em concentrações elevadas; ressecamento e dermatite de contato.",
    "codAte97": "1.2.11 do Dec. 53.831/64 (III – álcoois)",
    "resAte97": "Não caracteriza",
    "codDesde97": "não consta do Anexo IV",
    "resDesde97": "Não enquadrável",
    "epcEficaz": "Não",
    "epiEficaz": "Não",
    "fundamentacao": "Até 05/03/1997, o enquadramento literal no cód. 1.2.11 do Decreto 53.831/1964 (álcoois) é possível, mas o uso é de saneante, em pequeno volume, sem exposição permanente a vapores; não caracteriza. A partir de 06/03/1997, o álcool etílico não consta do Anexo IV."
  },
  {
    "nome": "Hidroquinona (revelador radiográfico)",
    "tipo": "Químico",
    "cas": "123-31-9",
    "fonte": "Solução reveladora de filmes radiográficos na câmara escura (radiologia convencional)",
    "circunstancias": "Revelação manual de filmes radiográficos na câmara escura, no período em que o consultório usou radiologia convencional.",
    "vias": "Contato com a pele; inalação de vapores da solução.",
    "frequencia": "A confirmar: período de uso da radiologia convencional e número de revelações por dia.",
    "efeitos": "Irritante e sensibilizante da pele; despigmentação cutânea; irritação ocular.",
    "codAte97": "1.2.11 do Dec. 53.831/64 (tóxicos orgânicos – fenóis)",
    "resAte97": "A confirmar",
    "codDesde97": "não consta do Anexo IV",
    "resDesde97": "Não enquadrável",
    "epcEficaz": "Não",
    "epiEficaz": "Não",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.11 do Decreto 53.831/1964 (tóxicos orgânicos – fenóis). Aplica-se só ao período de radiologia convencional, com revelação em câmara escura. A partir de 06/03/1997, a hidroquinona não consta do Anexo IV."
  },
  {
    "nome": "EDTA e sais fluoretados (endodontia e prevenção)",
    "tipo": "Químico",
    "cas": "60-00-4 (EDTA); 7681-49-4 (fluoreto de sódio)",
    "fonte": "Quelante na irrigação endodôntica (EDTA) e aplicação tópica de flúor",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, na endodontia (EDTA) e na aplicação tópica de flúor.",
    "vias": "Contato com a pele e as mucosas.",
    "frequencia": "Habitual, nos tratamentos endodônticos e preventivos; pequeno volume.",
    "efeitos": "Irritantes de pele, olhos e mucosas; fluoretos tóxicos por ingestão.",
    "codAte97": "1.2.9 do Dec. 53.831/64 (outros tóxicos inorgânicos – sais e bases)",
    "resAte97": "Caracteriza",
    "codDesde97": "não constam do Anexo IV",
    "resDesde97": "Não enquadrável",
    "epcEficaz": "Não",
    "epiEficaz": "Não",
    "fundamentacao": "Até 05/03/1997, enquadramento qualitativo, por presunção de exposição, no cód. 1.2.9 do Decreto 53.831/1964 (halogênios e seus eletrólitos tóxicos – ácidos, bases e sais). A partir de 06/03/1997, EDTA e fluoretos não constam do Anexo IV."
  },
  {
    "nome": "Clorexidina e PVPI (antissepsia)",
    "tipo": "Químico",
    "cas": "55-56-1 (clorexidina); 25655-41-8 (PVPI)",
    "fonte": "Antissepsia intra e extraoral, inclusive em cirurgias e implantes",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, na antissepsia do paciente antes de procedimentos cirúrgicos e implantes.",
    "vias": "Contato com a pele e as mucosas.",
    "frequencia": "Habitual, antes dos procedimentos cirúrgicos; pequeno volume.",
    "efeitos": "Irritantes e sensibilizantes da pele e das mucosas (dermatite de contato).",
    "codAte97": "1.2.9 / 1.2.11 do Dec. 53.831/64 (enquadramento forçado)",
    "resAte97": "Não caracteriza",
    "codDesde97": "não constam do Anexo IV",
    "resDesde97": "Não enquadrável",
    "epcEficaz": "Não",
    "epiEficaz": "Não",
    "fundamentacao": "Até 05/03/1997, clorexidina e iodopovidona (PVPI) não correspondem com propriedade aos códigos 1.2.9 e 1.2.11 do Decreto 53.831/1964 e são usadas em pequeno volume, como antissépticos; não caracterizam. A partir de 06/03/1997, não constam do Anexo IV."
  },
  {
    "nome": "Peróxidos (clareamento dental)",
    "tipo": "Químico",
    "cas": "7722-84-1 (peróxido de hidrogênio); 124-43-6 (peróxido de carbamida)",
    "fonte": "Géis clareadores aplicados nos dentes do paciente",
    "circunstancias": "Uso na rotina clínica do consultório, durante os atendimentos da jornada, nos clareamentos dentais.",
    "vias": "Contato com a pele e as mucosas.",
    "frequencia": "Eventual a habitual, conforme a demanda de clareamentos; pequeno volume.",
    "efeitos": "Oxidantes: irritação e queimaduras de pele, olhos e mucosas.",
    "codAte97": "1.2.9 do Dec. 53.831/64, por analogia",
    "resAte97": "Não caracteriza",
    "codDesde97": "não constam do Anexo IV",
    "resDesde97": "Não enquadrável",
    "epcEficaz": "Não",
    "epiEficaz": "Não",
    "fundamentacao": "Até 05/03/1997, o enquadramento no cód. 1.2.9 do Decreto 53.831/1964 só se faria por analogia, e o uso de gel clareador é pontual; não caracteriza. A partir de 06/03/1997, os peróxidos não constam do Anexo IV."
  }
],
  },
  {
    id: 'medico',
    nome: 'Médico',
    // "receita médica", "prescrição médica", "atestado médico" não indicam a profissão
    re: /(?<!receita |prescri[çc][ãa]o |receitu[aá]rio |atestado |consulta |indica[çc][ãa]o |orienta[çc][ãa]o |encaminhamento )\bm[eé]dic[oa]\b/i,
    cbo: '2251',
    cboNome: 'Médico (conferir a especialidade na CBO)',
    profissiografia: 'Atendimento clínico de pacientes, exame físico, procedimentos e prescrição, com contato direto e habitual com pacientes, sangue, secreções e materiais contaminados.',
    epi: 'Luvas, máscara, avental e protetor facial conforme o procedimento; sem registros dos requisitos do art. 291 da IN 128/2022, o EPI não é considerado eficaz.',
    roteiro: ['Locais de atendimento por época (consultório, hospital, pronto-atendimento)', 'Especialidade e procedimentos', 'Contato com pacientes infectocontagiosos e materiais contaminados', 'Radiações ionizantes (radiologia, hemodinâmica, ortopedia)', 'Químicos (glutaraldeído, formaldeído, gases anestésicos)'],
    documentos: ['Diploma e certidão do CRM', 'CNIS', 'Declarações dos hospitais e clínicas', 'ART'],
    agentes: [{
  "nome": "Microrganismos e parasitas infectocontagiosos vivos e suas toxinas",
  "tipo": "Biológico",
  "fonte": "Atendimento de pacientes e manuseio de materiais contaminados",
  "circunstancias": "Atendimento clínico e procedimentos em todos os pacientes da jornada.",
  "vias": "Contato cutaneomucoso com sangue e secreções; inalação de aerossóis; via percutânea em acidentes com perfurocortantes.",
  "frequencia": "Habitual e permanente: em todos os atendimentos da jornada.",
  "resAte97": "Caracteriza",
  "resDesde97": "Caracteriza",
  "epcEficaz": "Não",
  "epiEficaz": "Não",
  "fundamentacao": "Até 05/03/1997, cód. 1.3.2 do Decreto 53.831/1964 (assistência médica e hospitalar) e cód. 1.3.4 do Anexo I do Decreto 83.080/1979 (médicos); a partir de 06/03/1997, cód. 3.0.1, alínea \"a\", do Anexo IV dos Decretos 2.172/1997 e 3.048/1999 (estabelecimentos de saúde, contato com pacientes portadores de doenças infectocontagiosas ou manuseio de materiais contaminados)."
}],
  },
  {
    id: 'enfermagem',
    nome: 'Enfermagem (enfermeiro, técnico e auxiliar)',
    re: /enfermeir|enfermagem|t[eé]cnic[oa] de enferm|auxiliar de enferm/i,
    cbo: '2235-05 / 3222-05',
    cboNome: 'Enfermeiro / técnico de enfermagem (conferir na CBO)',
    profissiografia: 'Assistência direta a pacientes: administração de medicamentos, curativos, coleta de material, higiene e cuidados, com contato habitual com sangue, secreções, excreções e perfurocortantes.',
    epi: 'Luvas, máscara, avental e óculos conforme o procedimento; sem registros dos requisitos do art. 291 da IN 128/2022, o EPI não é considerado eficaz.',
    roteiro: ['Setores por época (internação, UTI, pronto-socorro, isolamento, centro cirúrgico)', 'Procedimentos e contato com pacientes infectocontagiosos', 'Químicos (glutaraldeído, formaldeído, quimioterápicos)', 'Radiações ionizantes (hemodinâmica, centro cirúrgico)'],
    documentos: ['Certidão do COREN', 'CNIS e CTPS', 'PPP e LTCAT dos empregadores', 'ART'],
    agentes: [{
  "nome": "Microrganismos e parasitas infectocontagiosos vivos e suas toxinas",
  "tipo": "Biológico",
  "fonte": "Assistência direta a pacientes e manuseio de materiais contaminados",
  "circunstancias": "Assistência direta aos pacientes durante toda a jornada.",
  "vias": "Contato cutaneomucoso com sangue e secreções; inalação de aerossóis; via percutânea em acidentes com perfurocortantes.",
  "frequencia": "Habitual e permanente: em todos os atendimentos da jornada.",
  "resAte97": "Caracteriza",
  "resDesde97": "Caracteriza",
  "epcEficaz": "Não",
  "epiEficaz": "Não",
  "fundamentacao": "Até 05/03/1997, cód. 1.3.2 do Decreto 53.831/1964 (assistência hospitalar) e cód. 1.3.4 do Anexo I do Decreto 83.080/1979 (enfermeiros); a partir de 06/03/1997, cód. 3.0.1, alínea \"a\", do Anexo IV dos Decretos 2.172/1997 e 3.048/1999."
}],
  },
];

const v = (x) => (x === undefined || x === null ? '' : String(x).trim());
// profissão do caso: a escolhida no cadastro ou a reconhecida pelo cargo / funções
// tipo de veículo/máquina: uma profissão que fala de um tipo (ex.: caminhão) não serve a um caso de outro tipo (ônibus)
const TIPOS_VEICULO = [/caminh|carret|bitrem|rodotrem|truck/i, /onibus|coletiv|cobrador|micro-?onibus/i, /trator|colheitadeir|maquin.*agric/i, /empilhadeir/i, /ambulanc/i, /taxi|aplicativo/i];
const semAcento = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function serveAoTexto(p, txt) {
  const nomeP = semAcento(`${p.nome || ''} ${p.palavrasChave || ''}`);
  const t = semAcento(txt);
  for (const re of TIPOS_VEICULO) {
    if (!re.test(nomeP)) continue;
    // a profissão é desse tipo: o texto precisa falar desse tipo, ou não falar de nenhum outro
    if (re.test(t)) continue;
    if (TIPOS_VEICULO.some((o) => o !== re && o.test(t))) return false;
  }
  return true;
}

// palavras-chave diferentes de uma profissão encontradas no texto (com e sem acento)
export function acertos(re, txt) {
  if (!re || !String(txt || '').trim()) return 0;
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  const achados = new Set();
  for (const s of [String(txt), semAcento(txt)]) for (const m of s.matchAll(g)) if (m[0]) achados.add(semAcento(m[0]).toLowerCase());
  return achados.size;
}

export function profissaoDoCaso(c = {}, periodos = []) {
  if (v(c.profissao)) return PROFISSOES.find((p) => p.id === c.profissao || p.nome === c.profissao) || null;
  // o cargo pesa mais que as atividades; as profissões do signatário vêm antes das do app; sem diferença de acento
  const semAc = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const ordem = [...PROFISSOES.filter((p) => p.usuario), ...PROFISSOES.filter((p) => !p.usuario)];
  const cargos = periodos.map((r) => `${(r.data || r).cargo || ''} ${(r.data || r).funcao || ''}`).map(v).join(' ');
  const t = [c.funcoes, c.atividadesAlegadas, ...periodos.map((r) => `${(r.data || r).cargo || ''} ${(r.data || r).atividades || ''}`)].map(v).join(' ');
  // pontuação: palavras-chave diferentes achadas (no cargo valem 3, nas funções e atividades, 1); vence a maior;
  // empate: as do signatário antes das do app, na ordem de cadastro
  const tudo = `${cargos} ${t}`;
  let melhor = null, nota = 0;
  for (const x of ordem) {
    if (!serveAoTexto(x, tudo)) continue;
    const n = 3 * acertos(x.re, cargos) + acertos(x.re, t);
    if (n > nota) { melhor = x; nota = n; }
  }
  return melhor;
}

// referência da profissão para a instrução do Claude (critérios do signatário)
export function referenciaProfissao(p) {
  if (!p) return '';
  const res = (a, cod, r) => `${r || 'a confirmar'}${cod ? ` (cód. ${cod})` : ''}`;
  return [`REFERÊNCIA DA PROFISSÃO – ${p.nome.toUpperCase()} (critérios já adotados pelo signatário em laudos anteriores; use como ponto de partida e ajuste ao que o segurado informar)`,
    `- CBO: ${p.cbo} (${p.cboNome}). Profissiografia padrão: ${p.profissiografia}`,
    `- EPI: ${p.epi}`,
    '- Agentes avaliados ("agentesAvaliados"): inclua os que o segurado usa ou usou, com os campos do art. 68 (circunstancias, fonte, vias, frequencia), CAS e efeitos; mantenha os resultados abaixo, salvo informação concreta em contrário; agente que o segurado não usa fica de fora; uso a confirmar fica "A confirmar". Deixe "tecnica" vazio (o app preenche pelo Manual de Aposentadoria Especial do INSS).',
    ...p.agentes.map((a) => `  • [${a.tipo}] ${a.nome}: até 05/03/1997 ${res(a, a.codAte97, a.resAte97)}; a partir de 06/03/1997 ${res(a, a.codDesde97, a.resDesde97)}`),
    `- Roteiro de entrevista: ${p.roteiro.join(' ')}`,
    `- Documentos a pedir: ${p.documentos.join('; ')}.`].join('\n');
}
