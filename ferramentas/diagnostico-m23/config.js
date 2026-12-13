// Configuração do Diagnóstico M23.
// Tudo o que é específico deste diagnóstico está aqui e em questions.js;
// o motor e a interface são comuns (/assets/js/diagnostico/).
// Para criar outro diagnóstico, ver ferramentas/LEIAME.md na raiz do projeto.
import { questions } from "./questions.js";

const ALGEBRA = "Fundamentos matemáticos e álgebra";

export default {
  id: "m23",
  name: "Diagnóstico de Matemática M23",
  minutes: "25 a 35",
  questions,

  // Nomes dos níveis de dificuldade (nível 1, 2, 3).
  levels: ["Fundamentos", "Aplicação", "Consolidação"],

  // Limites (em %) para "bom domínio" e "a consolidar". Abaixo de `mid`: prioridade.
  thresholds: { good: 75, mid: 50 },

  // Domínios, pela ordem em que aparecem na prova.
  // `slots`: nível de cada questão sorteada (o número de elementos é o número de questões).
  // `first: true`: o domínio vai sempre à frente no plano (os outros dependem dele).
  domains: [
    { name: ALGEBRA, slots: [1, 1, 2, 2, 3], first: true,
      plan: { title: "Recuperar fundamentos e álgebra",
        reason: "A álgebra sustenta a resolução de equações, o estudo de funções e quase todos os temas seguintes.",
        action: "Rever operações, sinais, frações, potências, equações, inequações, sistemas e fatorização antes de avançar." },
      links: [] },
    { name: "Funções", slots: [1, 1, 2, 3],
      plan: { title: "Consolidar funções",
        reason: "A leitura de funções depende de manipulação algébrica e de interpretação de expressões.",
        action: "Estudar imagens, zeros, domínio, retas (declive e ordenada na origem), parábolas e composição." },
      links: [["Ficha de funções (10.º ano)", "/conteudos/exercicios/10-ano/funcoes.html"]] },
    { name: "Sucessões", slots: [1, 2, 3],
      plan: { title: "Trabalhar sucessões",
        reason: "É importante distinguir padrões aditivos e multiplicativos e aplicar o termo geral.",
        action: "Treinar progressões aritméticas e geométricas, razão, termo geral e soma de termos." },
      links: [["Ficha de sucessões (11.º ano)", "/conteudos/exercicios/11-ano/sucessoes.html"]] },
    { name: "Geometria e trigonometria", slots: [1, 2, 2, 3],
      plan: { title: "Rever geometria e trigonometria",
        reason: "Aplicar fórmulas exige identificar corretamente lados, ângulos e relações geométricas.",
        action: "Praticar áreas e perímetros, teorema de Pitágoras, razões trigonométricas, distância e ponto médio." },
      links: [["Ficha de geometria analítica (10.º ano)", "/conteudos/exercicios/10-ano/geometria-analitica.html"],
              ["Ficha de trigonometria (11.º ano)", "/conteudos/exercicios/11-ano/trigonometria.html"]] },
    { name: "Probabilidades e combinatória", slots: [1, 2, 3],
      plan: { title: "Consolidar contagem e probabilidade",
        reason: "Contar bem os casos e ler bem a experiência é a base de qualquer probabilidade.",
        action: "Rever regra de Laplace, princípio multiplicativo, permutações, combinações e extrações sem reposição." },
      links: [["Ficha de contagem (11.º ano)", "/conteudos/exercicios/11-ano/contagem.html"],
              ["Ficha de probabilidade (12.º ano)", "/conteudos/exercicios/12-ano/probabilidade.html"]] },
    { name: "Estatística", slots: [1, 2, 3],
      plan: { title: "Rever estatística descritiva",
        reason: "É preciso distinguir medidas de localização e interpretar transformações dos dados.",
        action: "Praticar média (simples e ponderada), mediana, moda, amplitude e efeito de transformações nos dados." },
      links: [["Ficha de estatística (10.º ano)", "/conteudos/exercicios/10-ano/estatistica.html"]] }
  ],

  // Plano quando todos os domínios estão em "bom domínio".
  allGoodPlan: {
    title: "Avançar para os temas seguintes",
    reason: "Tiveste 75% ou mais em todos os domínios avaliados.",
    action: "Passar para os temas que este diagnóstico não avalia (exponenciais e logaritmos, limites, derivadas…) e treinar provas com tempo controlado."
  },

  // Aviso no relatório: temas importantes que a prova não avalia.
  notCovered: "Este diagnóstico avalia só bases. Não inclui temas que costumam sair nas provas M23, como funções exponenciais e logarítmicas, limites e continuidade, derivadas, geometria no espaço e números complexos. Confirma o programa da tua instituição.",

  // Produtos e serviços sugeridos. Preços: confirmar com /loja/ sempre que mudarem.
  offers: [
    { id: "manual", tag: "Rever a matéria", title: "Manual de Preparação M23", price: "14,90 €",
      desc: "383 páginas em 12 capítulos, a explicar a matéria desde o início.",
      url: "/loja/manual-m23.html", action: "Ver o Manual" },
    { id: "caderno", tag: "Treinar para a prova", title: "Caderno de Exercícios M23", price: "19,90 €",
      desc: "576 exercícios, 3 provas globais e 4 simulações, tudo com resolução completa.",
      url: "/loja/caderno-exercicios-m23.html", action: "Ver o Caderno" },
    { id: "pack", tag: "Estudar e treinar", title: "Pack Completo M23", price: "23,90 €",
      desc: "Manual + Caderno de Exercícios, organizados nos mesmos 12 módulos.",
      url: "/loja/pack-completo-m23.html", action: "Ver o Pack" },
    { id: "course", tag: "Aulas em turma", title: "Curso M23 · 48 horas", price: "Pré-inscrições abertas",
      desc: "Aulas online em direto, em horário pós-laboral. Início em fevereiro de 2027.",
      url: "/cursos/curso-m23/", action: "Ver o curso" },
    { id: "tutoring", tag: "Apoio individual", title: "Explicações M23", price: "Acompanhamento personalizado",
      desc: "Para trabalhar dificuldades específicas, ao teu ritmo.",
      url: "/explicacoes/maiores-de-23.html", action: "Ver explicações" }
  ],

  // Escolhe a oferta destacada (id de `offers`) a partir dos resultados.
  recommend(r) {
    const algebra = r.byDomain.find(d => d.domain === ALGEBRA).score;
    if (r.weaknesses.length >= 4 && r.score < 50) return "course";
    if (algebra < 50 || r.score < 50) return "manual";
    if (r.score < 75) return "pack";
    return "caderno";
  },

  // Envio do resultado por email (Formspree, o mesmo endpoint do formulário de contacto).
  email: {
    endpoint: "https://formspree.io/f/mzdyzojw",
    title: "Queres uma opinião sobre o teu resultado?",
    text: "Envia o teu resultado ao professor Miguel Oliveira e recebe por email uma sugestão de como organizar a tua preparação. É gratuito e sem compromisso.",
    // Campo extra opcional (aparece no formulário e no email).
    extraField: { name: "instituicao", label: "Instituição e curso a que te candidatas", placeholder: "Ex.: Universidade do Minho, Engenharia Informática" }
  }
};
