// Interface comum dos diagnósticos.
// Uso (na página de cada diagnóstico):
//   import config from "./config.js";
//   import { start } from "/assets/js/diagnostico/app.js";
//   start(config, document.getElementById("diagnostico"));
//
// As respostas ficam só na memória da página. Só saem do browser se o aluno
// preencher e enviar o formulário do fim (Formspree).
import { drawTest, calculateResults, buildStudyPlan, resultSummary } from "./engine.js";

const LETTER = i => String.fromCharCode(65 + i);
const MSG_SERVER = "Não foi possível enviar. Tenta novamente dentro de instantes ou escreve-nos para academiadematematicamo@gmail.com.";
const MSG_NETWORK = "Parece não haver ligação à internet. Verifica a ligação e tenta novamente.";

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...children.flat().filter(c => c != null));
  return e;
}

export function start(config, root) {
  const N = config.domains.reduce((n, d) => n + d.slots.length, 0);
  const { good, mid } = config.thresholds;
  let test = [], answers = [], current = 0, lastIds = [], finished = false;
  let results = null, recommended = null;
  const q = {}, rv = {};   // elementos do ecrã de questões e de revisão

  // ---------- Estrutura ----------
  const panels = {
    intro: renderIntro(),
    instructions: renderInstructions(),
    quiz: renderQuizShell(),
    review: renderReviewShell(),
    results: el("div", { class: "diag-results" })
  };
  root.replaceChildren(...Object.values(panels));
  show("intro", null);

  function show(name, focusEl) {
    for (const [k, p] of Object.entries(panels)) p.hidden = k !== name;
    if (focusEl === null) return;  // primeira apresentação: não mexer no scroll
    root.scrollIntoView({ block: "start" });
    const target = focusEl || panels[name].querySelector("h2");
    if (target) { target.setAttribute("tabindex", "-1"); target.focus({ preventScroll: true }); }
  }

  function newTest() {
    test = drawTest(config, { avoidIds: lastIds });
    lastIds = test.map(q => q.id);
    answers = Array(test.length).fill(null);
    current = 0; finished = false;
  }
  const answered = () => answers.filter(a => a !== null).length;

  // ---------- Apresentação ----------
  function renderIntro() {
    const names = config.domains.map(d => d.name.toLowerCase());
    return el("div", { class: "diag-panel" },
      el("h2", { text: "Como é o diagnóstico" }),
      el("div", { class: "diag-benefits" },
        benefit("01", "Ponto de partida", `Resultado global e por matéria, em ${config.domains.length} domínios.`),
        benefit("02", "Prioridades", "Plano de estudo e correção de cada questão."),
        benefit("03", "Sempre diferente", "As questões são sorteadas de cada vez que fazes o teste.")),
      el("p", { class: "note small" },
        el("strong", { text: "Nota: " }),
        `É um instrumento pedagógico e indicativo, com ${N} questões sobre ${names.slice(0, -1).join(", ")} e ${names.at(-1)}. `,
        "Não é uma prova oficial e não prevê a tua nota. Não precisas de registo; as respostas só saem do teu browser se decidires enviá-las no fim."),
      el("div", { class: "btn-group" },
        el("button", { type: "button", class: "btn btn--primary", text: "Começar diagnóstico →", onclick: () => show("instructions") })),
      el("p", { class: "small muted", text: `Reserva ${config.minutes} minutos. Podes rever e alterar as respostas antes de concluir.` }));
  }
  function benefit(n, title, text) {
    return el("div", { class: "diag-benefit" },
      el("span", { class: "diag-benefit__n", "aria-hidden": "true", text: n }),
      el("div", {}, el("h3", { text: title }), el("p", { text })));
  }

  function renderInstructions() {
    return el("div", { class: "diag-panel" },
      el("p", { class: "eyebrow", text: "Antes de começar" }),
      el("h2", { text: "Como funciona" }),
      el("ul", { class: "checklist" },
        el("li", { text: `${N} perguntas de escolha múltipla, com dificuldade progressiva dentro de cada matéria.` }),
        el("li", { text: "Escolhe uma opção por pergunta. Podes avançar, voltar atrás e mudar respostas." }),
        el("li", { text: "Todas as questões valem o mesmo. Respostas erradas não descontam." }),
        el("li", { text: "Se não souberes, deixa em branco e continua: conta como errada, mas não bloqueia." }),
        el("li", { text: "No fim revês o resumo e só depois vês o relatório." })),
      el("p", { class: "small muted", text: "Tem papel e lápis à mão. Não uses calculadora: o objetivo é perceber o que sabes fazer sozinho." }),
      el("div", { class: "btn-group" },
        el("button", { type: "button", class: "btn btn--primary", text: "Iniciar teste →",
          onclick: () => { newTest(); show("quiz", q.title); renderQuestion(); } })));
  }

  // ---------- Questões ----------
  function renderQuizShell() {
    q.domain = el("p", { class: "eyebrow" });
    q.count = el("p", { class: "small muted diag-quiz-top__count" });
    q.pct = el("span", { class: "diag-quiz-top__pct", "aria-hidden": "true" });
    q.fill = el("span");
    q.bar = el("div", { class: "diag-track diag-track--main", role: "progressbar", "aria-label": "Progresso do diagnóstico",
      "aria-valuemin": "1", "aria-valuemax": String(N) }, q.fill);
    q.level = el("p", { class: "diag-question__level" });
    q.title = el("h2", { class: "diag-question__title", tabindex: "-1" });
    q.options = el("div", { class: "diag-options" });
    q.prev = el("button", { type: "button", class: "btn btn--secondary", text: "← Anterior",
      onclick: () => { if (current > 0) { current--; renderQuestion(); } } });
    q.next = el("button", { type: "button", class: "btn btn--primary",
      onclick: () => { if (current < test.length - 1) { current++; renderQuestion(); } else { renderReview(); show("review"); } } });
    q.answered = el("span", { class: "small muted", "aria-live": "polite" });
    return el("div", { class: "diag-panel" },
      el("div", { class: "diag-quiz-top" }, el("div", {}, q.domain, q.count), q.pct),
      q.bar,
      el("fieldset", { class: "diag-question" },
        el("legend", { class: "sr-only", text: "Escolhe uma resposta" }), q.level, q.title, q.options),
      el("div", { class: "diag-actions" }, q.prev, q.answered, q.next),
      el("p", { class: "diag-center" },
        el("button", { type: "button", class: "diag-textbtn", text: "Rever todas as respostas",
          onclick: () => { renderReview(); show("review"); } })));
  }

  function updateProgress() {
    const pct = Math.round((current + 1) / test.length * 100);
    q.answered.textContent = `${answered()} de ${test.length} respondidas`;
    q.pct.textContent = `${pct}%`;
    q.fill.style.width = `${pct}%`;
    q.bar.setAttribute("aria-valuenow", String(current + 1));
  }

  function renderQuestion() {
    const item = test[current];
    q.domain.textContent = item.domain;
    q.count.textContent = `Questão ${current + 1} de ${test.length}`;
    q.level.textContent = `Nível ${item.level} · ${config.levels[item.level - 1]}`;
    q.title.textContent = item.prompt;
    q.options.replaceChildren(...item.options.map((option, i) => {
      const input = el("input", { type: "radio", name: "diag-answer", value: String(i) });
      input.checked = answers[current] === i;
      input.addEventListener("change", () => { answers[current] = i; updateProgress(); });
      return el("label", { class: "diag-option" }, input,
        el("span", { class: "diag-option__letter", text: LETTER(i) }), el("span", { text: option }));
    }));
    q.prev.disabled = current === 0;
    q.next.textContent = current === test.length - 1 ? "Rever respostas →" : "Seguinte →";
    updateProgress();
    q.title.focus({ preventScroll: true });
  }

  // ---------- Revisão ----------
  function renderReviewShell() {
    rv.list = el("div", { class: "diag-review" });
    rv.warning = el("p", { class: "note small", role: "status" });
    return el("div", { class: "diag-panel" },
      el("p", { class: "eyebrow", text: "Confirmação" }),
      el("h2", { text: "Revê as tuas respostas" }),
      el("p", { class: "muted", text: "Escolhe uma questão para a editar. As que estão em branco aparecem assinaladas." }),
      rv.list, rv.warning,
      el("div", { class: "diag-actions" },
        el("button", { type: "button", class: "btn btn--secondary", text: "← Continuar a responder",
          onclick: () => { show("quiz", q.title); renderQuestion(); } }),
        el("button", { type: "button", class: "btn btn--primary", text: "Concluir e ver resultados",
          onclick: () => { finished = true; renderResults(); show("results"); } })));
  }

  function renderReview() {
    rv.list.replaceChildren(...test.map((item, i) => {
      const a = answers[i];
      const status = a === null ? "Sem resposta" : `Opção ${LETTER(a)}`;
      return el("button", {
        type: "button", class: "diag-review-item" + (a === null ? " is-empty" : ""),
        "aria-label": `Questão ${i + 1}, ${item.domain}: ${status}. Editar.`,
        onclick: () => { current = i; show("quiz", q.title); renderQuestion(); }
      },
        el("span", { class: "diag-review-item__n", text: `Q${i + 1}` }),
        el("span", { class: "diag-review-item__domain", text: item.domain }),
        el("strong", { class: "diag-review-item__status", text: status }),
        el("span", { class: "diag-review-item__edit", text: "Editar" }));
    }));
    const missing = test.length - answered();
    rv.warning.textContent = missing
      ? `Tens ${missing} ${missing === 1 ? "questão sem resposta" : "questões sem resposta"}. Contam como erradas, mas podes concluir na mesma.`
      : "Todas as questões têm resposta. Podes ainda editar qualquer uma antes de concluir.";
  }

  // ---------- Relatório ----------
  function stateLabel(score) {
    return score >= good ? ["Bom domínio", "good"] : score >= mid ? ["A consolidar", "mid"] : ["Prioridade de estudo", "low"];
  }

  function renderResults() {
    results = calculateResults(config, test, answers);
    recommended = config.recommend(results);
    const plan = buildStudyPlan(config, results);
    const r = results;

    const circle = el("div", { class: "diag-score__circle" },
      el("span", { class: "diag-score__value", text: String(r.score) }),
      el("span", { class: "diag-score__unit", text: "/ 100" }));
    circle.style.setProperty("--p", r.score);

    const domainCards = r.byDomain.map(d => {
      const [label, cls] = stateLabel(d.score);
      const fill = el("span"); fill.style.width = `${d.score}%`;
      return el("article", { class: `diag-card diag-domain is-${cls}` },
        el("h4", { text: d.domain }),
        el("p", { class: "diag-domain__score", text: `${d.score}%` }),
        el("div", { class: "diag-track" }, fill),
        el("p", { class: "diag-domain__detail", text: `${d.correct} de ${d.total} certas · ${label}` }));
    });

    const planItems = plan.map(p => el("li", { class: "diag-card diag-plan__item" },
      el("h4", { text: p.title }),
      el("p", { class: "diag-plan__reason", text: p.reason }),
      el("p", { text: p.action }),
      p.links.length ? el("p", { class: "diag-plan__links" }, "Praticar grátis: ",
        p.links.flatMap(([t, u], i) => [i ? " · " : null, el("a", { href: u, text: t })])) : null));

    const corrections = test.map((item, i) => {
      const a = answers[i], ok = a === item.correct;
      return el("details", { class: "diag-corr " + (ok ? "is-right" : "is-wrong") },
        el("summary", {},
          el("span", { class: "diag-corr__mark", "aria-hidden": "true", text: ok ? "✓" : "✗" }),
          el("span", { text: `Q${i + 1}. ${item.prompt}` }),
          el("span", { class: "sr-only", text: ok ? " (certa)" : " (errada ou em branco)" })),
        el("div", { class: "diag-corr__body" },
          el("p", { text: `A tua resposta: ${a === null ? "em branco" : `${LETTER(a)}) ${item.options[a]}`}` }),
          el("p", { text: `Resposta certa: ${LETTER(item.correct)}) ${item.answer}` }),
          el("p", { text: item.solution }),
          el("p", { class: "muted", text: item.explanation })));
    });

    // a oferta sugerida vem primeiro (ocupa a linha toda); as outras mantêm a ordem
    const sorted = [...config.offers].sort((a, b) => (b.id === recommended) - (a.id === recommended));
    const offers = sorted.map(o => {
      const featured = o.id === recommended;
      return el("article", { class: "diag-card diag-offer" + (featured ? " is-featured" : "") },
        el("span", { class: "diag-offer__tag", text: featured ? `Sugerido para ti · ${o.tag}` : o.tag }),
        el("h4", { text: o.title }),
        el("p", { class: "diag-offer__price", text: o.price }),
        el("p", { class: "diag-offer__desc", text: o.desc }),
        el("a", { class: "btn btn--sm " + (featured ? "btn--primary" : "btn--secondary"), href: o.url, text: o.action }));
    });

    panels.results.replaceChildren(
      el("p", { class: "eyebrow", text: "O teu relatório" }),
      el("h2", { text: `O teu resultado: ${config.name}` }),
      el("p", { class: "muted", text: "Uma leitura do teu desempenho nesta amostra de questões, não uma previsão de nota." }),
      el("div", { class: "diag-score" }, circle,
        el("div", { class: "diag-score__copy" },
          el("p", { class: "eyebrow", text: "Resultado global" }),
          el("h3", { text: r.level.name }),
          el("p", { text: r.level.description }),
          el("p", { class: "diag-score__count", text: `${r.correct} respostas certas em ${r.total}.` }),
          config.email ? el("p", { class: "diag-noprint" }, el("a", { href: "#diag-enviar", text: "Enviar o resultado ao professor ↓" })) : null)),
      el("h3", { class: "diag-h3", text: "Desempenho por domínio" }),
      el("div", { class: "diag-domains" }, domainCards),
      el("p", { class: "diag-fineprint", text: "Cada domínio tem poucas questões: um único erro pode mudar bastante a percentagem. Usa estes valores como pista, não como medida exata." }),
      el("h3", { class: "diag-h3", text: "Plano de estudo sugerido" }),
      el("p", { class: "diag-intro", text: "Os temas de base vêm primeiro, porque os outros dependem deles. Os restantes estão ordenados do resultado mais baixo para o mais alto." }),
      el("ol", { class: "diag-plan" }, planItems),
      config.notCovered ? el("div", { class: "note diag-gap" }, el("p", { text: config.notCovered })) : null,
      el("h3", { class: "diag-h3", text: "Correção questão a questão" }),
      el("div", { class: "diag-correction" }, corrections),
      el("h3", { class: "diag-h3", text: "Próximo passo" }),
      el("p", { class: "diag-intro", text: "Orientações de estudo, não uma obrigação de compra. As fichas e vídeos gratuitos do site continuam a ser uma boa opção." }),
      el("div", { class: "diag-offers" }, offers),
      config.email ? renderEmailForm() : null,
      el("div", { class: "diag-actions diag-actions--end diag-noprint" },
        el("button", { type: "button", class: "btn btn--secondary", text: "Imprimir / guardar PDF", onclick: () => {
          panels.results.querySelectorAll(".diag-corr").forEach(d => { d.open = true; });
          window.print();
        } }),
        el("button", { type: "button", class: "btn btn--primary", text: "Fazer um novo teste", onclick: () => {
          if (window.confirm("Queres fazer um novo teste? As questões serão outras e este resultado deixa de estar visível.")) {
            newTest(); show("quiz", q.title); renderQuestion();
          }
        } })),
      el("p", { class: "small muted diag-disclaimer", text: `O resultado depende só destas ${test.length} questões. Confirma sempre o programa e os critérios da instituição a que te candidatas.` }));
  }

  // ---------- Envio do resultado ----------
  function renderEmailForm() {
    const cfg = config.email;
    const uid = `diag-${config.id}`;
    const status = el("p", { class: "form-status", role: "status", "aria-live": "polite", hidden: true });
    const button = el("button", { type: "submit", class: "btn btn--primary", text: "Enviar resultado" });
    const field = (name, label, attrs = {}, optional = false) => el("div", { class: "field" },
      el("label", { for: `${uid}-${name}` }, label, optional ? el("span", { class: "optional", text: " (opcional)" }) : null),
      el(attrs.tag || "input", { id: `${uid}-${name}`, name, ...attrs, tag: null }));

    const form = el("form", { class: "form", novalidate: false },
      el("div", { class: "form-row form-row--2" },
        field("name", "Nome", { type: "text", autocomplete: "name", required: true }),
        field("email", "Email", { type: "email", autocomplete: "email", required: true })),
      cfg.extraField ? field(cfg.extraField.name, cfg.extraField.label, { type: "text", placeholder: cfg.extraField.placeholder }, true) : null,
      field("message", "Mensagem", { tag: "textarea", rows: "3", placeholder: "Ex.: quando é a tua prova, que dificuldades sentes" }, true),
      el("div", { class: "hp-field", "aria-hidden": "true" },
        el("label", { for: `${uid}-gotcha`, text: "Não preencher este campo" }),
        el("input", { id: `${uid}-gotcha`, type: "text", name: "_gotcha", tabindex: "-1", autocomplete: "off" })),
      el("div", { class: "diag-consent" },
        el("input", { id: `${uid}-consent`, type: "checkbox", name: "consentimento", value: "sim", required: true }),
        el("label", { for: `${uid}-consent` },
          "Aceito enviar estes dados e o resultado do diagnóstico à Academia de Matemática, para me responderem por email. ",
          el("a", { href: "/privacidade.html", text: "Política de privacidade" }), ".")),
      status, button);

    form.addEventListener("submit", e => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      status.hidden = true;
      button.disabled = true; button.textContent = "A enviar…";
      const data = new FormData(form);
      const name = (data.get("name") || "").toString().trim();
      data.set("id", config.name);
      data.set("_subject", `${config.name}: ${results.score}/100 - ${name}`);
      data.set("pontuacao", `${results.score}/100`);
      data.set("resultado", resultSummary(config, test, answers, results, recommended));
      fetch(cfg.endpoint, { method: "POST", body: data, headers: { Accept: "application/json" } })
        .then(res => {
          if (!res.ok) throw new Error("server");
          box.replaceChildren(
            el("h3", { class: "diag-h3 diag-h3--flush", text: "Resultado enviado" }),
            el("p", { class: "form-status form-status--success", role: "status",
              text: `Obrigado, ${name || "recebemos o teu resultado"}! Vais receber uma resposta no email que indicaste.` }));
          box.querySelector("h3").setAttribute("tabindex", "-1");
          box.querySelector("h3").focus();
        })
        .catch(err => {
          status.textContent = err.message === "server" ? MSG_SERVER : MSG_NETWORK;
          status.className = "form-status form-status--error";
          status.hidden = false;
          button.disabled = false; button.textContent = "Enviar resultado";
        });
    });

    const box = el("section", { class: "diag-send diag-noprint", id: "diag-enviar", "aria-labelledby": `${uid}-send-title` },
      el("h3", { class: "diag-h3 diag-h3--flush", id: `${uid}-send-title`, text: cfg.title }),
      el("p", { text: cfg.text }),
      form);
    return box;
  }

  window.addEventListener("beforeunload", e => {
    if (!finished && answered() > 0) { e.preventDefault(); e.returnValue = ""; }
  });
}
