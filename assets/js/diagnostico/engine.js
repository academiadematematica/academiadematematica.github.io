// Motor comum dos diagnósticos: funções puras (sem DOM), testadas em tests/diagnosticos.test.mjs.
// Recebe sempre a configuração do diagnóstico (ver /ferramentas/<diagnostico>/config.js).

/** Baralha uma cópia de `arr` (Fisher–Yates). `rng` devolve valores em [0, 1). */
export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Sorteia uma prova: para cada domínio, uma questão por cada nível em `slots`,
 * preferindo questões que não estejam em `avoidIds` (as da tentativa anterior).
 * Devolve as questões pela ordem dos domínios e, dentro de cada um, por nível,
 * com as opções baralhadas e o índice da opção certa em `correct`.
 */
export function drawTest(config, { rng = Math.random, avoidIds = [] } = {}) {
  const avoid = new Set(avoidIds);
  const test = [];
  for (const d of config.domains) {
    const used = new Set();
    for (const level of [...d.slots].sort((a, b) => a - b)) {
      const pool = config.questions.filter(q => q.domain === d.name && q.level === level && !used.has(q.id));
      if (!pool.length) throw new Error(`Sem questões de nível ${level} suficientes em "${d.name}"`);
      const fresh = pool.filter(q => !avoid.has(q.id));
      const pick = shuffle(fresh.length ? fresh : pool, rng)[0];
      used.add(pick.id);
      const options = shuffle([pick.answer, ...pick.distractors], rng);
      test.push({ ...pick, options, correct: options.indexOf(pick.answer) });
    }
  }
  return test;
}

export function levelFor(score, { good, mid }) {
  if (score < mid) return {
    name: "Conhecimentos a consolidar",
    description: "Há fundamentos importantes a recuperar. Recomenda-se uma revisão estruturada antes de avançar para exercícios mais exigentes."
  };
  if (score < good) return {
    name: "Nível intermédio",
    description: "Já existe uma base de trabalho, mas algumas matérias precisam de consolidação e prática regular."
  };
  return {
    name: "Bons fundamentos",
    description: "Demonstraste segurança nesta amostra de questões. O passo seguinte é aprofundar os temas que este diagnóstico não avalia e treinar questões de prova."
  };
}

export function calculateResults(config, test, answers) {
  const { good } = config.thresholds;
  const total = test.length;
  const isRight = i => answers[i] === test[i].correct;
  const correct = test.filter((q, i) => isRight(i)).length;
  const score = total ? Math.round(correct / total * 100) : 0;
  const byDomain = config.domains.map(d => {
    const idx = test.map((q, i) => i).filter(i => test[i].domain === d.name);
    const hits = idx.filter(isRight).length;
    return { domain: d.name, correct: hits, total: idx.length, score: idx.length ? Math.round(hits / idx.length * 100) : 0 };
  });
  return {
    total, correct, score, byDomain,
    level: levelFor(score, config.thresholds),
    strengths: byDomain.filter(d => d.score >= good).sort((a, b) => b.score - a.score),
    weaknesses: byDomain.filter(d => d.score < good).sort((a, b) => a.score - b.score)
  };
}

/**
 * Plano de estudo com os domínios abaixo de `good`: os marcados com `first` vêm à frente;
 * os restantes do resultado mais baixo para o mais alto (empate: ordem da prova).
 */
export function buildStudyPlan(config, results) {
  const info = Object.fromEntries(config.domains.map((d, order) => [d.name, { ...d, order }]));
  const weak = results.byDomain
    .filter(d => d.score < config.thresholds.good)
    .sort((a, b) =>
      (!!info[b.domain].first - !!info[a.domain].first) ||
      a.score - b.score ||
      info[a.domain].order - info[b.domain].order);

  const steps = weak.length
    ? weak.map(d => ({ domain: d.domain, score: d.score, ...info[d.domain].plan, links: info[d.domain].links || [] }))
    : [{ domain: null, score: null, ...config.allGoodPlan, links: [] }];
  return steps.map((s, i) => ({ ...s, step: i + 1, title: `${i + 1}. ${s.title}` }));
}

const LETTER = i => String.fromCharCode(65 + i);

/** Texto simples com o resultado (vai no email enviado ao professor). */
export function resultSummary(config, test, answers, results, recommendedId) {
  const offer = config.offers.find(o => o.id === recommendedId);
  const lines = [
    `${config.name}`,
    `Resultado global: ${results.score}/100 (${results.correct} certas em ${results.total}) - ${results.level.name}`,
    "",
    "Por domínio:",
    ...results.byDomain.map(d => `- ${d.domain}: ${d.score}% (${d.correct}/${d.total})`),
    "",
    `Sugestão mostrada ao aluno: ${offer ? offer.title : "-"}`,
    "",
    "Questão a questão:"
  ];
  test.forEach((q, i) => {
    const a = answers[i];
    const state = a === null ? "EM BRANCO" : a === q.correct ? "CERTA" : "ERRADA";
    const given = a === null ? "-" : `${LETTER(a)}) ${q.options[a]}`;
    lines.push(`${i + 1}. [${q.id}] ${state} | resposta: ${given} | certa: ${q.answer} | ${q.prompt}`);
  });
  return lines.join("\n");
}
