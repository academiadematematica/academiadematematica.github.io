// =========================================================
// Estrutura curricular e recursos
// ---------------------------------------------------------
// 1) THEMES: temas da Informação-Prova de Matemática A 2027
//    (EduQA, novembro de 2026), pela ordem do documento.
// 2) FICHAS: fichas gratuitas publicadas em /conteudos/exercicios/
//    (URL real + n.º de exercícios por nível I–IV).
// 3) UNITS: unidades de estudo usadas pelo planeador. Cada unidade
//    liga um tema oficial às fichas que o trabalham. O agrupamento
//    das unidades é uma organização de estudo da Academia; a lista
//    de conteúdos de cada tema deve ser confirmada nas Aprendizagens
//    Essenciais aplicáveis.
//
// Para atualizar o programa (ex.: Informação-Prova 2028), editar só
// este ficheiro: acrescentar/retirar temas e unidades. O algoritmo
// usa apenas os campos aqui definidos.
// =========================================================

export const THEMES = [
  { id: "modelos", name: "Modelos matemáticos para a cidadania", optional: false },
  { id: "estatistica", name: "Estatística", optional: false },
  { id: "geo-sintetica", name: "Geometria sintética no plano", optional: false },
  { id: "funcoes", name: "Funções", optional: false },
  { id: "geo-analitica", name: "Geometria analítica no plano e no espaço", optional: false },
  { id: "discreta", name: "Matemática Discreta", optional: false },
  { id: "complexos", name: "Números complexos", optional: false },
  { id: "probabilidade", name: "Probabilidade", optional: false },
  { id: "inferencia", name: "Introdução à inferência estatística", optional: true },
  { id: "primitivas", name: "Primitivas imediatas e Integrais definidos", optional: true },
  { id: "matrizes", name: "Matrizes", optional: true }
];

const B = "/conteudos/exercicios/";

// levels: n.º de exercícios dos níveis I (Básico), II (Intermédio),
// III (Avançado) e IV (Desafio). A numeração dos exercícios é contínua.
export const FICHAS = {
  "10-estatistica": { title: "Estatística", year: 10, url: B + "10-ano/estatistica.html", levels: [4, 5, 4, 3] },
  "10-funcoes": { title: "Funções", year: 10, url: B + "10-ano/funcoes.html", levels: [4, 5, 4, 2] },
  "10-geometria-analitica": { title: "Geometria Analítica", year: 10, url: B + "10-ano/geometria-analitica.html", levels: [4, 5, 4, 2] },
  "10-geometria-sintetica": { title: "Geometria Sintética", year: 10, url: B + "10-ano/geometria-sintetica.html", levels: [4, 5, 4, 2] },
  "10-modelos-eleicoes-partilha": { title: "Modelos Matemáticos nas Eleições e na Partilha", year: 10, url: B + "10-ano/modelos-eleicoes-partilha.html", levels: [4, 4, 4, 2] },
  "10-modelos-financas": { title: "Modelos Matemáticos em Finanças", year: 10, url: B + "10-ano/modelos-financas.html", levels: [4, 5, 4, 2] },
  "11-calculo-diferencial": { title: "Cálculo Diferencial", year: 11, url: B + "11-ano/calculo-diferencial.html", levels: [4, 5, 4, 2] },
  "11-contagem": { title: "Contagem", year: 11, url: B + "11-ano/contagem.html", levels: [4, 5, 4, 2] },
  "11-funcoes": { title: "Funções", year: 11, url: B + "11-ano/funcoes.html", levels: [4, 5, 4, 2] },
  "11-produto-escalar": { title: "Produto Escalar", year: 11, url: B + "11-ano/produto-escalar.html", levels: [4, 5, 4, 2] },
  "11-sucessoes": { title: "Sucessões", year: 11, url: B + "11-ano/sucessoes.html", levels: [4, 5, 3, 2] },
  "11-trigonometria": { title: "Trigonometria", year: 11, url: B + "11-ano/trigonometria.html", levels: [4, 5, 4, 2] },
  "12-funcao-composta-derivadas": { title: "Função Composta e Derivadas", year: 12, url: B + "12-ano/funcao-composta-derivadas.html", levels: [4, 6, 4, 2] },
  "12-funcoes-continuas-derivaveis": { title: "Funções Contínuas e Deriváveis", year: 12, url: B + "12-ano/funcoes-continuas-derivaveis.html", levels: [4, 6, 4, 2] },
  "12-funcoes-exponenciais-logaritmicas": { title: "Funções Exponenciais e Logarítmicas", year: 12, url: B + "12-ano/funcoes-exponenciais-logaritmicas.html", levels: [4, 6, 4, 2] },
  "12-inferencia-estatistica": { title: "Introdução à Inferência Estatística", year: 12, url: B + "12-ano/inferencia-estatistica.html", levels: [4, 6, 4, 2] },
  "12-matrizes": { title: "Matrizes", year: 12, url: B + "12-ano/matrizes.html", levels: [4, 5, 4, 2] },
  "12-numeros-complexos": { title: "Números Complexos", year: 12, url: B + "12-ano/numeros-complexos.html", levels: [4, 5, 4, 2] },
  "12-primitivas-integrais": { title: "Primitivas e Integrais Definidos", year: 12, url: B + "12-ano/primitivas-integrais.html", levels: [4, 5, 4, 2] },
  "12-probabilidade": { title: "Probabilidade", year: 12, url: B + "12-ano/probabilidade.html", levels: [4, 6, 4, 2] },
  "12-resolucao-aproximada-equacoes": { title: "Resolução Aproximada de Equações", year: 12, url: B + "12-ano/resolucao-aproximada-equacoes.html", levels: [4, 6, 4, 2] }
};

export const LEVEL_NAMES = { 1: "Básico", 2: "Intermédio", 3: "Avançado", 4: "Desafio" };
export const LEVEL_ROMAN = { 1: "I", 2: "II", 3: "III", 4: "IV" };

// weight: extensão relativa da unidade (estimativa da Academia, não
// oficial) — unidades maiores recebem mais tempo para o mesmo nível
// de confiança. requires: unidades que convém trabalhar antes.
// optionalGroup: só entra no plano se o aluno escolher este tema opcional.
export const UNITS = [
  { id: "funcoes-base", theme: "funcoes", name: "Funções: generalidades e funções reais",
    short: "Funções (10.º/11.º)", fichas: ["10-funcoes", "11-funcoes"], weight: 1.4, requires: [] },
  { id: "trigonometria", theme: "funcoes", name: "Trigonometria e funções trigonométricas",
    short: "Trigonometria", fichas: ["11-trigonometria"], weight: 1.2, requires: [] },
  { id: "sucessoes", theme: "funcoes", name: "Sucessões e progressões",
    short: "Sucessões", fichas: ["11-sucessoes"], weight: 0.9, requires: [] },
  { id: "calculo", theme: "funcoes", name: "Limites, continuidade e derivadas",
    short: "Limites e derivadas", fichas: ["11-calculo-diferencial", "12-funcoes-continuas-derivaveis", "12-funcao-composta-derivadas"],
    weight: 2.0, requires: ["funcoes-base"] },
  { id: "explog", theme: "funcoes", name: "Funções exponenciais e logarítmicas",
    short: "Exponenciais e logaritmos", fichas: ["12-funcoes-exponenciais-logaritmicas"], weight: 1.4, requires: ["funcoes-base"] },
  { id: "aproximada", theme: "funcoes", name: "Resolução aproximada de equações",
    short: "Resolução aproximada", fichas: ["12-resolucao-aproximada-equacoes"], weight: 0.6, requires: ["calculo"] },
  { id: "geo-analitica", theme: "geo-analitica", name: "Geometria analítica e produto escalar",
    short: "Geometria analítica", fichas: ["10-geometria-analitica", "11-produto-escalar"], weight: 1.5, requires: [] },
  { id: "geo-sintetica", theme: "geo-sintetica", name: "Geometria sintética no plano",
    short: "Geometria sintética", fichas: ["10-geometria-sintetica"], weight: 0.8, requires: [] },
  { id: "contagem", theme: "discreta", name: "Contagem e cálculo combinatório",
    short: "Cálculo combinatório", fichas: ["11-contagem"], weight: 1.0, requires: [] },
  { id: "probabilidade", theme: "probabilidade", name: "Probabilidade",
    short: "Probabilidade", fichas: ["12-probabilidade"], weight: 1.3, requires: ["contagem"] },
  { id: "complexos", theme: "complexos", name: "Números complexos",
    short: "Números complexos", fichas: ["12-numeros-complexos"], weight: 1.2, requires: ["trigonometria"] },
  { id: "estatistica", theme: "estatistica", name: "Estatística",
    short: "Estatística", fichas: ["10-estatistica"], weight: 0.9, requires: [] },
  { id: "modelos", theme: "modelos", name: "Modelos matemáticos (eleições, partilha e finanças)",
    short: "Modelos matemáticos", fichas: ["10-modelos-eleicoes-partilha", "10-modelos-financas"], weight: 0.9, requires: [] },
  { id: "opt-inferencia", theme: "inferencia", name: "Introdução à inferência estatística (opcional)",
    short: "Inferência estatística", fichas: ["12-inferencia-estatistica"], weight: 0.6, requires: ["probabilidade"], optionalGroup: "inferencia" },
  { id: "opt-primitivas", theme: "primitivas", name: "Primitivas imediatas e integrais definidos (opcional)",
    short: "Primitivas e integrais", fichas: ["12-primitivas-integrais"], weight: 0.6, requires: ["calculo"], optionalGroup: "primitivas" },
  { id: "opt-matrizes", theme: "matrizes", name: "Matrizes (opcional)",
    short: "Matrizes", fichas: ["12-matrizes"], weight: 0.6, requires: [], optionalGroup: "matrizes" }
];

export const OPTIONAL_CHOICES = [
  { id: "inferencia", label: "Introdução à inferência estatística" },
  { id: "primitivas", label: "Primitivas imediatas e integrais definidos" },
  { id: "matrizes", label: "Matrizes" },
  { id: "", label: "Ainda não decidi" }
];

// Recursos externos usados nas tarefas (apenas links verificados).
export const EXTERNAL = {
  pastExams: {
    label: "Exames nacionais anteriores (EduQA, gratuito)",
    url: "https://eduqa.pt/",
    note: "Enunciados e critérios de classificação oficiais. Procura a prova 635 na secção de provas e exames."
  },
  infoProva: {
    label: "Informação-Prova de Matemática A 2027",
    url: "https://eduqa.pt/wp-content/uploads/2026/12/IP-EX-MatA635-2027.pdf"
  }
};

// ---------- utilitários ----------
export function themeById(id) { return THEMES.find(t => t.id === id); }
export function unitById(id) { return UNITS.find(u => u.id === id); }
export function fichaById(id) { return FICHAS[id]; }

/** Unidades ativas para um plano (exclui temas opcionais não escolhidos). */
export function activeUnits(optionalChoice) {
  return UNITS.filter(u => !u.optionalGroup || u.optionalGroup === optionalChoice);
}

/** Nível (1–4) do exercício n (1-based) de uma ficha. */
export function levelOfExercise(fichaId, n) {
  const lv = FICHAS[fichaId].levels;
  let acc = 0;
  for (let i = 0; i < lv.length; i++) {
    acc += lv[i];
    if (n <= acc) return i + 1;
  }
  return lv.length;
}

/** Primeiro número de exercício de um nível. */
export function firstExerciseOfLevel(fichaId, level) {
  const lv = FICHAS[fichaId].levels;
  let n = 1;
  for (let i = 0; i < level - 1; i++) n += lv[i];
  return n;
}

export function totalExercises(fichaId) {
  return FICHAS[fichaId].levels.reduce((a, b) => a + b, 0);
}

/** Link para um nível de uma ficha (as fichas têm âncoras #nivel-i … #nivel-iv). */
export function fichaLevelUrl(fichaId, level) {
  const roman = { 1: "i", 2: "ii", 3: "iii", 4: "iv" }[level] || "i";
  return FICHAS[fichaId].url + "#nivel-" + roman;
}

export function fichaLabel(fichaId) {
  const f = FICHAS[fichaId];
  return `Ficha de ${f.title} (${f.year}.º ano)`;
}
