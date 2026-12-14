// =========================================================
// Planeador Inteligente de Estudo — Matemática A
// CONFIGURAÇÃO EDITÁVEL
// ---------------------------------------------------------
// Tudo o que muda com o tempo (datas oficiais, produtos, links,
// distribuição do tempo) está aqui. A lógica não precisa de ser
// alterada para atualizar estes valores. Ver README.md.
// =========================================================

export const CONFIG = {
  appId: "planeador-mat-a",
  version: "1.0.0",

  // Chave do localStorage. Mudar só se o formato dos dados mudar
  // de forma incompatível (ver storage.js → migrate()).
  storageKey: "am-planeador-mat-a",
  schemaVersion: 1,

  // ---------------------------------------------------------
  // Exame. NUNCA preencher `officialDate` com datas propostas ou
  // não confirmadas. Só depois de publicado o despacho do
  // calendário em Diário da República / EduQA.
  // Quando `officialDate` tiver valor, o formulário mostra o botão
  // "Usar a data oficial" (o aluno continua a poder escolher outra).
  // ---------------------------------------------------------
  exam: {
    code: "635",
    year: 2027,
    officialDate: null,          // ex.: "2027-06-23" — só quando for oficial
    officialDateSource: "",      // ex.: "Despacho n.º …/2026, Diário da República"
    calendarNote:
      "À data desta versão, o calendário oficial dos exames de 2027 ainda não tinha sido publicado. " +
      "Confirma a data no site do EduQA ou na tua escola e indica-a aqui.",
    durationMin: 150,            // duração da prova (sem tolerância) — Informação-Prova 2027
    toleranceMin: 30
  },

  // Referência curricular usada para organizar os temas (ver resources.js).
  curriculum: {
    label: "Informação-Prova de Matemática A 2027 (prova 635), EduQA, novembro de 2026",
    url: "https://eduqa.pt/wp-content/uploads/2026/12/IP-EX-MatA635-2027.pdf",
    note:
      "A Informação-Prova de 2027 tem por referência as Aprendizagens Essenciais de Matemática A homologadas em 2023. " +
      "Os temas Introdução à inferência estatística, Primitivas e integrais definidos e Matrizes são opcionais: " +
      "a prova inclui um item para cada um e o aluno responde apenas a um.",
    officialSite: "https://eduqa.pt/"
  },

  // ---------------------------------------------------------
  // Distribuição do tempo por fase (frações; cada fase soma 1).
  // Categorias: consolidacao · misto · avaliacao · erros
  // Num plano de 8 semanas o total fica próximo de 50/25/15/10.
  // ---------------------------------------------------------
  planning: {
    maxSessionMin: 60,         // sessões mais longas são divididas
    minSessionMin: 15,
    maxDayMin: 240,
    maxPlanDays: 400,
    intensiveBelowWeeks: 8,
    fullMockMinDayMin: 150,    // dia com ≥150 min pode ter um simulado de uma só vez
    reviewIntervalsDays: [3, 7, 14, 28],
    maxReviewShare: 0.3,       // máx. 30% da consolidação em revisões espaçadas
    phaseWeights: {
      consolidacao: { consolidacao: 0.75, misto: 0.10, avaliacao: 0.05, erros: 0.10 },
      misto:        { consolidacao: 0.40, misto: 0.40, avaliacao: 0.10, erros: 0.10 },
      simulados:    { consolidacao: 0.20, misto: 0.30, avaliacao: 0.35, erros: 0.15 },
      final:        { consolidacao: 0.40, misto: 0.00, avaliacao: 0.20, erros: 0.40 }
    },
    // Minutos estimados por exercício (inclui a autocorreção) por nível das fichas.
    minutesPerExercise: { 1: 7, 2: 9, 3: 12, 4: 16 },
    // Peso de prioridade de cada nível de confiança (1 = muitas dificuldades).
    needByRating: { 1: 1.0, 2: 0.8, 3: 0.55, 4: 0.3, 5: 0.15 },
    // Primeiro nível das fichas a trabalhar, por nível de confiança.
    startLevelByRating: { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4 }
  },

  // ---------------------------------------------------------
  // Produtos e recomendações. Não inventar preços, descontos ou
  // testemunhos. Confirmar sempre com a loja/página de vendas.
  // ---------------------------------------------------------
  products: {
    notacerta: {
      enabled: true,
      name: "NotaCerta",
      price: "3,90 €",
      summary: "Três exames-modelo completos de Matemática A, com correções comentadas e grelhas de classificação.",
      checkoutUrl: "https://pay.hotmart.com/F107690780Y?off=1xns6g0o",
      infoUrl: "/pagina-vendas-notacerta.html",
      cta: "Quero treinar com exames completos",
      examsIncluded: 3,
      // Mostrar a recomendação a partir de N dias antes do 1.º simulado do plano.
      showDaysBeforeFirstMock: 14
    },

    course: {
      enabled: true,
      name: "Curso de Preparação para o Exame Nacional de Matemática A",
      url: "/cursos/exame-nacional-mat-a/",
      infoUrl: "/cursos/exame-nacional-mat-a/info.html",
      hours: 12,
      // Mudar para true apenas quando as inscrições estiverem efetivamente abertas.
      enrollmentOpen: false,
      enrollUrl: "/cursos/exame-nacional-mat-a/inscricao.html",
      openText: "As inscrições estão abertas. Curso online de 12 horas para alunos do 12.º ano.",
      closedText: "As inscrições da edição atual estão encerradas. Consulta a página do curso para veres as informações da próxima edição."
    },

    // Produto futuro. Só aparece quando enabled === true E checkoutUrl
    // for um link real da Hotmart (https://pay.hotmart.com/...).
    premiumWorkbook: {
      enabled: false,
      name: "Caderno de Preparação Matemática A — 8 Semanas",
      price: "",                // preencher com o preço real quando publicado
      summary: "Calendário de estudo, exercícios originais organizados por semana, testes intermédios, resoluções completas, grelhas de autoavaliação e caderno de erros.",
      checkoutUrl: "",
      infoUrl: "",
      cta: "Ver o Caderno de Preparação"
    }
  },

  links: {
    fichas: "/conteudos/exercicios/",
    videos: "/conteudos/videos/",
    explicacoes: "/explicacoes/secundario.html",
    blogExame: "/conteudos/blog/como-passar-no-exame-nacional-de-matematica-a.html"
  }
};

/** Devolve true se o produto premium pode ser mostrado (link real e ativado). */
export function premiumAvailable(cfg = CONFIG) {
  const p = cfg.products.premiumWorkbook;
  return Boolean(p && p.enabled && typeof p.checkoutUrl === "string" &&
    /^https:\/\/pay\.hotmart\.com\/[A-Za-z0-9]+/.test(p.checkoutUrl));
}

export default CONFIG;
