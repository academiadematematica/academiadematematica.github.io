// =========================================================
// Vistas (geração de HTML). Sem estado próprio: recebem dados e
// devolvem texto HTML. Todo o texto do utilizador passa por esc().
// =========================================================

import { CONFIG, premiumAvailable } from "./config.js";
import { THEMES, activeUnits, unitById, fichaLabel, FICHAS, OPTIONAL_CHOICES } from "./resources.js";
import { CATEGORY_LABELS, PHASE_LABELS, computeProgress, filterTasks, priorityUnits } from "./planner.js";
import * as D from "./dates.js";

export const ERROR_KINDS = [
  { id: "calculo", label: "Erro de cálculo" },
  { id: "algebrico", label: "Erro algébrico" },
  { id: "interpretacao", label: "Interpretação incorreta" },
  { id: "metodo", label: "Escolha inadequada de método" },
  { id: "justificacao", label: "Falta de justificação" },
  { id: "teoria", label: "Desconhecimento teórico" }
];

export const RATING_LABELS = {
  1: "Tenho muitas dificuldades",
  2: "Tenho algumas dificuldades",
  3: "Consigo resolver exercícios básicos",
  4: "Domino a maioria dos exercícios",
  5: "Tenho bastante confiança"
};

const MINUTE_OPTIONS = [30, 45, 60, 90, 120];

export const TABS = [
  { id: "hoje", label: "Hoje" },
  { id: "calendario", label: "Calendário" },
  { id: "tarefas", label: "Tarefas" },
  { id: "progresso", label: "Progresso" },
  { id: "erros", label: "Caderno de erros" },
  { id: "temas", label: "Temas" },
  { id: "plano", label: "Plano e definições" }
];

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const icon = (name, cls = "icon") => `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="/assets/img/icons.svg#${name}"></use></svg>`;

const ext = url => /^https?:\/\//.test(url);
const linkAttrs = url => (ext(url) ? ` target="_blank" rel="noopener"` : "");
const newTab = url => (ext(url) ? `<span class="sr-only"> (abre noutro separador)</span>` : "");

// ---------------------------------------------------------
// ETAPA 1 — Introdução
// ---------------------------------------------------------
export function viewIntro({ persistent }) {
  return `
  <div class="pl-intro">
    <div class="pl-intro__main card">
      <h2 class="pl-h2" tabindex="-1" data-focus>Um plano de estudo feito para ti, em 3 minutos</h2>
      <p>Indicas a data do exame, os dias e o tempo que tens e a tua confiança em cada tema. O planeador distribui o trabalho até ao exame e diz-te o que fazer em cada sessão, com exercícios concretos das fichas gratuitas da Academia.</p>
      <ul class="pl-benefits">
        <li>${icon("target")}<span><strong>Prioridades claras:</strong> mais tempo para os temas onde tens mais dificuldades, sem abandonar os outros.</span></li>
        <li>${icon("calendar")}<span><strong>Sessões realistas:</strong> respeita o tempo que indicas, com sessões de no máximo 60 minutos.</span></li>
        <li>${icon("layers")}<span><strong>Do básico à prova:</strong> recuperação, treino misto, revisões espaçadas, simulados e revisão final.</span></li>
        <li>${icon("check")}<span><strong>Acompanhamento:</strong> marca o que fizeste, regista o tempo de estudo e os teus erros, e vê a tua evolução.</span></li>
      </ul>
      <ol class="pl-howto">
        <li><strong>Datas e objetivo</strong> — quando começas e quando é o exame.</li>
        <li><strong>Disponibilidade</strong> — em que dias estudas e quanto tempo.</li>
        <li><strong>Confiança nos temas</strong> — de 1 a 5, em cada tema da prova.</li>
      </ol>
      <p class="pl-meta">${icon("clock")} Configuração: cerca de 3 minutos · Gratuito · Sem registo</p>
      <div class="btn-group">
        <button type="button" class="btn btn--primary" data-action="start-setup">Criar o meu plano de estudo</button>
        <label class="btn btn--secondary pl-file">
          Importar cópia de segurança
          <input type="file" accept="application/json,.json" data-action="import-file" class="sr-only">
        </label>
      </div>
    </div>
    <aside class="pl-intro__aside">
      <div class="note">
        <p><strong>Os teus dados ficam só neste navegador.</strong> Não há conta nem envio para servidores. Não há sincronização entre dispositivos: usa sempre o mesmo navegador ou exporta uma cópia de segurança.</p>
        ${persistent ? "" : `<p class="pl-warn-inline"><strong>Atenção:</strong> este navegador não está a permitir guardar dados. Podes usar o planeador, mas o plano perde-se ao fechar a página.</p>`}
      </div>
      <div class="note">
        <p><strong>Programa considerado:</strong> temas da <a href="${esc(CONFIG.curriculum.url)}"${linkAttrs(CONFIG.curriculum.url)}>Informação-Prova de Matemática A 2027${newTab(CONFIG.curriculum.url)}</a> (EduQA). O planeador não prevê classificações nem garante resultados: organiza o teu estudo.</p>
      </div>
    </aside>
  </div>`;
}

// ---------------------------------------------------------
// ETAPA 2 — Configuração
// ---------------------------------------------------------
export function viewSetup({ draft, step, errors = [], mode = "create", today }) {
  const steps = ["Datas e objetivo", "Disponibilidade", "Confiança nos temas"];
  const errFor = f => errors.filter(e => e.field === f);
  const errHtml = f => errFor(f).map(e => `<p class="pl-field-error" id="err-${f}">${esc(e.message)}</p>`).join("");
  const inv = f => (errFor(f).length ? ` aria-invalid="true" aria-describedby="err-${f}"` : "");

  const summary = errors.length ? `
    <div class="pl-errors" role="alert" tabindex="-1" data-focus-error>
      <p><strong>Falta corrigir ${errors.length === 1 ? "um ponto" : errors.length + " pontos"}:</strong></p>
      <ul>${errors.map(e => `<li><a href="#f-${e.field}">${esc(e.message)}</a></li>`).join("")}</ul>
    </div>` : "";

  let body = "";
  if (step === 0) {
    const weeks = draft.startDate && draft.examDate && draft.examDate > draft.startDate ? D.diffDays(draft.startDate, draft.examDate) / 7 : null;
    const official = CONFIG.exam.officialDate;
    body = `
      <fieldset class="pl-fieldset">
        <legend class="sr-only">Datas e objetivo</legend>
        <div class="field">
          <label for="f-examDate">Data do exame</label>
          <input type="date" id="f-examDate" name="examDate" value="${esc(draft.examDate || "")}" min="${esc(D.addDays(today, 1))}" required${inv("examDate")}>
          ${errHtml("examDate")}
          <p class="pl-hint">${official
            ? `Data oficial da 1.ª fase: <strong>${esc(D.fmtLong(official))}</strong> (${esc(CONFIG.exam.officialDateSource)}). <button type="button" class="pl-linkbtn" data-action="use-official-date">Usar a data oficial</button>`
            : esc(CONFIG.exam.calendarNote)}</p>
        </div>
        <div class="field">
          <label for="f-startDate">Data de início do estudo</label>
          <input type="date" id="f-startDate" name="startDate" value="${esc(draft.startDate || "")}" ${mode === "create" ? `min="${esc(today)}"` : "disabled"} required${inv("startDate")}>
          ${errHtml("startDate")}
          ${mode === "edit" ? `<p class="pl-hint">A data de início não muda ao recalcular: as tarefas novas começam hoje.</p>` : ""}
        </div>
        <p class="pl-live" aria-live="polite">${weeks !== null ? `Tens <strong>${weeks < 1 ? "menos de uma semana" : `${Math.floor(weeks)} semana${Math.floor(weeks) === 1 ? "" : "s"}${weeks % 1 >= 0.15 ? ` e ${Math.round((weeks % 1) * 7)} dia${Math.round((weeks % 1) * 7) === 1 ? "" : "s"}` : ""}`}</strong> até ao exame.${weeks < CONFIG.planning.intensiveBelowWeeks ? " Como são menos de 8 semanas, o plano vai ser intensivo." : ""}` : ""}</p>
        <div class="field">
          <label for="f-goal">Classificação que pretendes, em valores (opcional)</label>
          <input type="number" id="f-goal" name="goal" min="0" max="20" step="0.5" inputmode="decimal" value="${esc(draft.goal ?? "")}" class="pl-input-sm"${inv("goal")}>
          ${errHtml("goal")}
          <p class="pl-hint">Serve só para contextualizar o plano. Não é uma previsão da tua nota.</p>
        </div>
      </fieldset>`;
  } else if (step === 1) {
    const total = Object.values(draft.days).reduce((a, b) => a + (Number(b) || 0), 0);
    body = `
      <fieldset class="pl-fieldset" id="f-days"${inv("days")}>
        <legend>Em que dias podes estudar, e quanto tempo?</legend>
        <p class="pl-hint">Indica o tempo real que consegues manter. Mais de 60 minutos num dia é dividido em várias sessões.</p>
        ${errHtml("days")}
        <div class="pl-days">
          ${D.WEEKDAYS_UI.map(({ n, long }) => {
            const v = Number(draft.days[n] || 0);
            const isOther = v > 0 && !MINUTE_OPTIONS.includes(v);
            return `
            <div class="pl-day ${v > 0 ? "is-on" : ""}">
              <label for="f-day-${n}">${long}</label>
              <select id="f-day-${n}" name="day-${n}" data-day="${n}">
                <option value="0"${v === 0 ? " selected" : ""}>Não estudo</option>
                ${MINUTE_OPTIONS.map(m => `<option value="${m}"${v === m ? " selected" : ""}>${D.fmtMinutes(m)}</option>`).join("")}
                <option value="outro"${isOther ? " selected" : ""}>Outro tempo…</option>
              </select>
              <div class="pl-day__other" ${isOther ? "" : "hidden"}>
                <label for="f-day-other-${n}" class="sr-only">Minutos à ${long.toLowerCase()}</label>
                <input type="number" id="f-day-other-${n}" data-day-other="${n}" min="${CONFIG.planning.minSessionMin}" max="${CONFIG.planning.maxDayMin}" step="5" inputmode="numeric" value="${isOther ? v : ""}" placeholder="min">
                <span aria-hidden="true">min</span>
              </div>
            </div>`;
          }).join("")}
        </div>
        <p class="pl-live" aria-live="polite">Total: <strong>${D.fmtMinutes(total)}</strong> por semana.</p>
      </fieldset>`;
  } else {
    const units = activeUnits(draft.optional || "");
    body = `
      <fieldset class="pl-fieldset" id="f-optional">
        <legend>Tema opcional</legend>
        <p class="pl-hint">Na prova há um item para cada tema opcional e respondes só a um. Escolhe o que vais preparar.</p>
        <div class="pl-radios">
          ${OPTIONAL_CHOICES.map(o => `
            <label class="pl-radio"><input type="radio" name="optional" value="${o.id}"${(draft.optional || "") === o.id ? " checked" : ""}> ${esc(o.label)}</label>`).join("")}
        </div>
      </fieldset>
      <div class="pl-scale" id="f-ratings">
        <p><strong>Qual é a tua confiança em cada tema?</strong></p>
        <ol class="pl-scale__legend">
          ${[1, 2, 3, 4, 5].map(r => `<li><span class="pl-dot pl-dot--${r}" aria-hidden="true">${r}</span> ${RATING_LABELS[r]}</li>`).join("")}
        </ol>
        ${errHtml("ratings")}
      </div>
      ${THEMES.filter(t => units.some(u => u.theme === t.id)).map(t => `
        <section class="pl-theme" aria-labelledby="th-${t.id}">
          <h3 class="pl-theme__title" id="th-${t.id}">${esc(t.name)}${t.optional ? ` <span class="badge">Opcional</span>` : ""}</h3>
          ${units.filter(u => u.theme === t.id).map(u => ratingField(u, draft.ratings[u.id])).join("")}
        </section>`).join("")}`;
  }

  return `
  <form class="pl-setup card" novalidate data-form="setup">
    <div class="pl-steps" aria-hidden="true">
      ${steps.map((s, i) => `<span class="pl-steps__item ${i === step ? "is-current" : i < step ? "is-done" : ""}">${i + 1}. ${s}</span>`).join("")}
    </div>
    <h2 class="pl-h2" tabindex="-1" data-focus>Passo ${step + 1} de 3 · ${steps[step]}</h2>
    ${mode === "edit" ? `<p class="note">Estás a alterar o plano. As tarefas concluídas mantêm-se; as restantes são reorganizadas a partir de hoje.</p>` : ""}
    ${summary}
    ${body}
    <div class="pl-setup__nav">
      ${step > 0 ? `<button type="button" class="btn btn--secondary" data-action="setup-back">Voltar</button>` : `<button type="button" class="btn btn--secondary" data-action="setup-cancel">${mode === "edit" ? "Cancelar" : "Voltar ao início"}</button>`}
      ${step < 2 ? `<button type="submit" class="btn btn--primary">Continuar</button>`
        : `<button type="submit" class="btn btn--primary">${mode === "edit" ? "Recalcular o plano" : "Gerar o meu plano"}</button>`}
    </div>
  </form>`;
}

function ratingField(u, value) {
  const fichas = u.fichas.map(f => `<a href="${esc(FICHAS[f].url)}">${esc(fichaLabel(f))}</a>`).join(" · ");
  return `
  <fieldset class="pl-rating">
    <legend>${esc(u.name.replace(" (opcional)", ""))}</legend>
    <div class="pl-rating__opts">
      ${[1, 2, 3, 4, 5].map(r => `
        <label class="pl-rating__opt">
          <input type="radio" name="rating-${u.id}" value="${r}"${Number(value) === r ? " checked" : ""}>
          <span class="pl-rating__num">${r}</span><span class="sr-only"> — ${RATING_LABELS[r]}</span>
        </label>`).join("")}
    </div>
    <p class="pl-rating__fichas">Fichas: ${fichas}</p>
  </fieldset>`;
}

// ---------------------------------------------------------
// Componentes do plano
// ---------------------------------------------------------
const catClass = c => `pl-cat pl-cat--${c}`;

export function taskCard(t, { today, compact = false, showDate = true } = {}) {
  const overdue = !t.done && t.date < today;
  const isToday = t.date === today;
  const units = (t.unitIds || []).map(id => unitById(id)?.short).filter(Boolean);
  const res = (t.resources || []).map(r => {
    const cls = r.kind === "produto" ? "pl-res pl-res--produto" : "pl-res";
    return `<li class="${cls}"><a href="${esc(r.url)}"${linkAttrs(r.url)}>${esc(r.label)}${newTab(r.url)}</a>${r.note ? `<span class="pl-res__note">${esc(r.note)}</span>` : ""}</li>`;
  }).join("");
  return `
  <article class="pl-task ${t.done ? "is-done" : ""} ${overdue ? "is-overdue" : ""} ${compact ? "is-compact" : ""}" data-task="${esc(t.id)}">
    <div class="pl-task__head">
      <input type="checkbox" id="chk-${esc(t.id)}" data-action="toggle-task" data-id="${esc(t.id)}"${t.done ? " checked" : ""}>
      <label for="chk-${esc(t.id)}" class="pl-task__title">${esc(t.title)}<span class="sr-only">${t.done ? " (concluída)" : " (por concluir)"}</span></label>
    </div>
    <p class="pl-task__meta">
      ${showDate ? `<span>${icon("calendar")}${esc(D.fmtShort(t.date))}${isToday ? " · hoje" : ""}</span>` : ""}
      <span>${icon("clock")}${D.fmtMinutes(t.minutes)}</span>
      <span class="${catClass(t.category)}">${esc(CATEGORY_LABELS[t.category])}</span>
      ${overdue ? `<span class="pl-flag">Em atraso</span>` : ""}
    </p>
    ${compact ? "" : `
    <p class="pl-task__obj"><strong>Objetivo:</strong> ${esc(t.objective)}</p>
    <details class="pl-task__details"${isToday && !t.done ? " open" : ""}>
      <summary>O que fazer nesta sessão</summary>
      <dl class="pl-task__dl">
        ${units.length ? `<dt>Tema</dt><dd>${esc(units.join(", "))}</dd>` : ""}
        <dt>Atividade</dt><dd><ol>${t.activity.map(a => `<li>${esc(a)}</li>`).join("")}</ol></dd>
        <dt>Critério de conclusão</dt><dd>${esc(t.criterion)}</dd>
        ${res ? `<dt>Recursos</dt><dd><ul class="pl-res-list">${res}</ul></dd>` : ""}
      </dl>
      <button type="button" class="btn btn--secondary btn--sm" data-action="log-from-task" data-id="${esc(t.id)}">Registar tempo de estudo</button>
    </details>`}
  </article>`;
}

function progressBar(pct, label) {
  return `<div class="pl-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="${esc(label)}"><span style="width:${pct}%"></span></div>`;
}

export function viewHeader(state, today) {
  const plan = state.plan;
  const pr = computeProgress(plan, state.logs, today);
  const daysLeft = D.diffDays(today, plan.examDate);
  const phases = plan.phases;
  const phaseNow = today < plan.startDate ? null : (today >= plan.examDate ? null : phaseKey(today, phases));
  return `
  <div class="pl-summary card">
    <div class="pl-summary__col">
      <p class="pl-summary__big">${daysLeft > 0 ? `Faltam <strong>${daysLeft}</strong> dia${daysLeft === 1 ? "" : "s"}` : daysLeft === 0 ? "<strong>O exame é hoje.</strong> Boa prova!" : "<strong>O exame já passou.</strong>"}</p>
      <p class="pl-muted">Exame: ${esc(D.fmtLong(plan.examDate))}</p>
      ${phaseNow ? `<p class="pl-phase-now">Fase atual: <strong>${esc(PHASE_LABELS[phaseNow])}</strong></p>` : today < plan.startDate ? `<p class="pl-phase-now">O plano começa a ${esc(D.fmtLong(plan.startDate))}.</p>` : ""}
    </div>
    <div class="pl-summary__col">
      <p class="pl-summary__pct"><strong>${pr.pct}%</strong> do plano concluído</p>
      ${progressBar(pr.pct, "Progresso global do plano")}
      <p class="pl-muted">${pr.doneCount} de ${pr.total} sessões · ${D.fmtMinutes(pr.doneMin)} de ${D.fmtMinutes(pr.plannedMin)}${pr.overdue ? ` · <a href="#" data-action="goto-overdue">${pr.overdue} em atraso</a>` : ""}</p>
    </div>
  </div>`;
}

function phaseKey(date, phases) {
  if (date >= phases.finalStart) return "final";
  if (date >= phases.simStart) return "simulados";
  if (date >= phases.mixStart) return "misto";
  return "consolidacao";
}

export function viewTabs(active) {
  return `
  <div class="pl-tabs" role="tablist" aria-label="Secções do plano">
    ${TABS.map(t => `<button type="button" role="tab" id="tab-${t.id}" aria-controls="panel" aria-selected="${t.id === active}" tabindex="${t.id === active ? 0 : -1}" data-action="tab" data-tab="${t.id}">${esc(t.label)}</button>`).join("")}
  </div>`;
}

// ---------------------------------------------------------
// Recomendações comerciais (contextuais)
// ---------------------------------------------------------
export function notaCertaCard({ reason } = {}) {
  const nc = CONFIG.products.notacerta;
  if (!nc.enabled) return "";
  return `
  <aside class="pl-reco card" aria-labelledby="reco-nc">
    <p class="eyebrow">Recomendação para os simulados</p>
    <h3 id="reco-nc" class="pl-h3">${esc(nc.name)} · ${esc(nc.price)}</h3>
    <p>${reason ? esc(reason) + " " : ""}${esc(nc.summary)}</p>
    <p class="pl-muted">Os exames nacionais anteriores (gratuitos, no site do EduQA) também servem para os simulados do plano.</p>
    <div class="btn-group">
      <a class="btn btn--primary" href="${esc(nc.checkoutUrl)}" target="_blank" rel="noopener" data-reco="notacerta">${esc(nc.cta)}<span class="sr-only"> (abre a página de pagamento noutro separador)</span></a>
      <a class="btn btn--secondary" href="${esc(nc.infoUrl)}">Ver o que inclui</a>
    </div>
  </aside>`;
}

export function courseCard() {
  const c = CONFIG.products.course;
  if (!c.enabled) return "";
  return `
  <aside class="pl-reco card" aria-labelledby="reco-course">
    <p class="eyebrow">Preferes estudar com acompanhamento?</p>
    <h3 id="reco-course" class="pl-h3">${esc(c.name)}</h3>
    <p>${esc(c.enrollmentOpen ? c.openText : c.closedText)}</p>
    <div class="btn-group">
      ${c.enrollmentOpen ? `<a class="btn btn--primary" href="${esc(c.enrollUrl)}">Ver inscrições</a>` : ""}
      <a class="btn btn--secondary" href="${esc(c.url)}">Informações do curso</a>
    </div>
  </aside>`;
}

export function premiumCard() {
  if (!premiumAvailable()) return "";
  const p = CONFIG.products.premiumWorkbook;
  return `
  <aside class="pl-reco card" aria-labelledby="reco-premium">
    <p class="eyebrow">Material complementar</p>
    <h3 id="reco-premium" class="pl-h3">${esc(p.name)}${p.price ? ` · ${esc(p.price)}` : ""}</h3>
    <p>${esc(p.summary)}</p>
    <div class="btn-group">
      <a class="btn btn--primary" href="${esc(p.checkoutUrl)}" target="_blank" rel="noopener">${esc(p.cta)}<span class="sr-only"> (abre noutro separador)</span></a>
      ${p.infoUrl ? `<a class="btn btn--secondary" href="${esc(p.infoUrl)}">Saber mais</a>` : ""}
    </div>
  </aside>`;
}

/** O NotaCerta aparece quando o aluno está perto da fase de treino com provas completas. */
export function showNotaCerta(plan, today) {
  const nc = CONFIG.products.notacerta;
  if (!nc.enabled || !plan) return false;
  const pivot = plan.meta.firstMockDate || plan.phases.simStart;
  return today >= D.addDays(pivot, -nc.showDaysBeforeFirstMock) && today < plan.examDate;
}

// ---------------------------------------------------------
// Separadores
// ---------------------------------------------------------
export function viewToday(state, today) {
  const plan = state.plan;
  const todays = plan.tasks.filter(t => t.date === today);
  const next = plan.tasks.find(t => t.date > today && !t.done);
  const overdue = plan.tasks.filter(t => !t.done && t.date < today);
  const week = plan.weeks.find(w => today >= w.weekStart && today < D.addDays(w.weekStart, 7));
  const phase = today >= plan.startDate && today < plan.examDate ? phaseKey(today, plan.phases) : null;
  return `
  <h2 class="pl-h2" tabindex="-1" data-focus>Hoje · ${esc(D.fmtLong(today))}</h2>
  ${phase ? `<p class="pl-muted">${esc(phaseExplain(phase))}</p>` : ""}
  <div class="pl-cols">
    <div>
      <h3 class="pl-h3">Sessões de hoje</h3>
      ${todays.length ? todays.map(t => taskCard(t, { today, showDate: false })).join("")
        : `<p class="pl-empty">Hoje não tens sessões planeadas.${next ? ` A próxima é ${esc(D.fmtShort(next.date))}: <strong>${esc(next.title)}</strong>.` : ""}</p>`}
      ${todays.length && next ? `<p class="pl-muted">Próxima sessão: ${esc(D.fmtShort(next.date))} · ${esc(next.title)}</p>` : ""}
      ${overdue.length ? `
        <div class="note pl-note-warn">
          <p><strong>${overdue.length} sessão${overdue.length === 1 ? "" : "ões"} em atraso.</strong> Se não as conseguires recuperar, recalcula o plano: as concluídas mantêm-se e o resto é reorganizado.</p>
          <div class="btn-group"><button type="button" class="btn btn--secondary btn--sm" data-action="goto-overdue">Ver sessões em atraso</button>
          <button type="button" class="btn btn--secondary btn--sm" data-action="recalc-now">Recalcular a partir de hoje</button></div>
        </div>` : ""}
    </div>
    <div>
      ${week ? `
      <section class="card pl-week-obj" aria-labelledby="wobj">
        <h3 class="pl-h3" id="wobj">Objetivos da semana ${week.index}</h3>
        <ul class="checklist">${week.objectives.map(o => `<li>${esc(o)}</li>`).join("")}</ul>
        <p class="pl-muted">${D.fmtMinutes(week.minutes)} planeados · fase: ${esc(PHASE_LABELS[week.phase])}</p>
      </section>` : ""}
      ${showNotaCerta(plan, today) ? notaCertaCard({ reason: "Estás a entrar na fase de treino com provas completas." }) : ""}
    </div>
  </div>`;
}

function phaseExplain(p) {
  return {
    consolidacao: "Fase de recuperação e consolidação: recuperar as bases dos temas prioritários, com revisões espaçadas e algum treino misto.",
    misto: "Fase de treino misto: exercícios de vários temas misturados, como no exame, e mini-testes cronometrados.",
    simulados: "Fase de simulados: provas completas cronometradas, correção com critérios e revisão de erros.",
    final: "Revisão final: sem matéria nova. Revê os temas prioritários, o formulário e o caderno de erros."
  }[p];
}

export function viewCalendar(state, today, weekIndex) {
  const plan = state.plan;
  const weeks = plan.weeks.slice();
  // A semana do exame entra sempre no calendário (mesmo sem sessões).
  const examWeek = D.mondayOf(plan.examDate);
  if (!weeks.some(w => w.weekStart === examWeek)) {
    weeks.push({ weekStart: examWeek, index: weeks.length + 1, phase: "final", minutes: 0, taskCount: 0,
      objectives: [`Exame Nacional de Matemática A: ${D.fmtLong(plan.examDate)}.`] });
  }
  if (!weeks.length) return `<p class="pl-empty">O plano não tem sessões.</p>`;
  let idx = weekIndex;
  if (idx == null) {
    const cur = weeks.findIndex(w => today >= w.weekStart && today < D.addDays(w.weekStart, 7));
    idx = cur >= 0 ? cur : (today < weeks[0].weekStart ? 0 : weeks.length - 1);
  }
  idx = Math.max(0, Math.min(weeks.length - 1, idx));
  const w = weeks[idx];
  const days = Array.from({ length: 7 }, (_, i) => D.addDays(w.weekStart, i));
  return `
  <h2 class="pl-h2" tabindex="-1" data-focus>Calendário semanal</h2>
  <div class="pl-weeknav">
    <button type="button" class="btn btn--secondary btn--sm" data-action="week" data-week="${idx - 1}" ${idx === 0 ? "disabled" : ""}>← Semana anterior</button>
    <label class="sr-only" for="week-select">Escolher semana</label>
    <select id="week-select" data-action="week-select">
      ${weeks.map((x, i) => `<option value="${i}"${i === idx ? " selected" : ""}>Semana ${x.index} · ${D.fmtDayMonth(x.weekStart)} a ${D.fmtDayMonth(D.addDays(x.weekStart, 6))}</option>`).join("")}
    </select>
    <button type="button" class="btn btn--secondary btn--sm" data-action="week" data-week="${idx + 1}" ${idx === weeks.length - 1 ? "disabled" : ""}>Semana seguinte →</button>
    <button type="button" class="btn btn--secondary btn--sm" data-action="week" data-week="current">Semana atual</button>
  </div>
  <section class="card pl-week-obj" aria-labelledby="wk-obj-t">
    <h3 class="pl-h3" id="wk-obj-t">Semana ${w.index}: objetivos</h3>
    <ul class="checklist">${w.objectives.map(o => `<li>${esc(o)}</li>`).join("")}</ul>
    <p class="pl-muted">${D.fmtMinutes(w.minutes)} planeados · ${esc(PHASE_LABELS[w.phase])}</p>
  </section>
  <div class="pl-cal" role="list">
    ${days.map(d => {
      const ts = plan.tasks.filter(t => t.date === d);
      const isEx = d === plan.examDate;
      return `
      <div class="pl-cal__day ${d === today ? "is-today" : ""} ${ts.length ? "" : "is-empty"}" role="listitem">
        <p class="pl-cal__date">${esc(D.fmtShort(d))}${d === today ? ` <span class="badge">Hoje</span>` : ""}</p>
        ${isEx ? `<p class="pl-cal__exam">${icon("award")} Exame</p>` : ""}
        ${ts.length ? ts.map(t => taskCard(t, { today, compact: true, showDate: false })).join("") : isEx ? "" : `<p class="pl-muted">Sem sessões</p>`}
      </div>`;
    }).join("")}
  </div>
  <p class="pl-muted">Para veres a atividade completa de cada sessão, abre o separador <a href="#" data-action="tab" data-tab="tarefas">Tarefas</a> ou <a href="#" data-action="tab" data-tab="hoje">Hoje</a>.</p>`;
}

export function viewTasks(state, today, filter) {
  const plan = state.plan;
  const list = filterTasks(plan.tasks, filter, today);
  const filters = [["all", "Todas"], ["pending", "Por concluir"], ["done", "Concluídas"], ["week", "Semana atual"], ["overdue", "Em atraso"]];
  const shown = filter === "overdue" ? plan.tasks.filter(t => !t.done && t.date < today) : list;
  const groups = new Map();
  for (const t of shown) {
    const wk = D.mondayOf(t.date);
    if (!groups.has(wk)) groups.set(wk, []);
    groups.get(wk).push(t);
  }
  return `
  <h2 class="pl-h2" tabindex="-1" data-focus>Tarefas</h2>
  <fieldset class="pl-filter">
    <legend class="sr-only">Mostrar</legend>
    ${filters.map(([id, label]) => `<label class="pl-chip"><input type="radio" name="filter" value="${id}" data-action="filter"${filter === id ? " checked" : ""}> ${label}</label>`).join("")}
  </fieldset>
  <p class="pl-muted" aria-live="polite">${shown.length} sessão${shown.length === 1 ? "" : "ões"}.</p>
  ${shown.length ? [...groups.entries()].map(([wk, ts]) => {
    const w = plan.weeks.find(x => x.weekStart === wk);
    return `
    <section class="pl-group" aria-labelledby="g-${wk}">
      <h3 class="pl-h3" id="g-${wk}">Semana ${w ? w.index : ""} · ${D.fmtDayMonth(wk)} a ${D.fmtDayMonth(D.addDays(wk, 6))}</h3>
      ${ts.map(t => taskCard(t, { today })).join("")}
    </section>`;
  }).join("") : `<p class="pl-empty">Não há sessões neste filtro.</p>`}`;
}

export function viewProgress(state, today, ui = {}) {
  const plan = state.plan;
  const pr = computeProgress(plan, state.logs, today);
  const cfg = state.config;
  const pri = priorityUnits(cfg.ratings, cfg.optional || "").slice(0, 5);
  const first = state.ratingHistory[0]?.ratings || cfg.ratings;
  const maxW = Math.max(1, ...pr.weekly.map(w => Math.max(w.plannedMin, w.loggedMin)));
  const units = activeUnits(cfg.optional || "");
  const editLog = ui.editLogId ? state.logs.find(l => l.id === ui.editLogId) : null;
  const logs = state.logs.slice().sort((a, b) => b.date.localeCompare(a.date));
  return `
  <h2 class="pl-h2" tabindex="-1" data-focus>Progresso</h2>
  <div class="pl-kpis">
    ${kpi(`${pr.pct}%`, "Conclusão global", progressBar(pr.pct, "Conclusão global"))}
    ${kpi(pr.doneCount, "Sessões concluídas")}
    ${kpi(pr.pendingCount, "Sessões pendentes", pr.overdue ? `<span class="pl-flag">${pr.overdue} em atraso</span>` : "")}
    ${kpi(D.fmtMinutes(pr.plannedMin), "Tempo planeado")}
    ${kpi(D.fmtMinutes(pr.doneMin), "Tempo das sessões concluídas")}
    ${kpi(D.fmtMinutes(pr.loggedMin), "Tempo de estudo registado")}
  </div>

  <section class="card" aria-labelledby="evo-t">
    <h3 class="pl-h3" id="evo-t">Evolução semanal</h3>
    <div class="table-wrap">
    <table class="pl-evo">
      <caption class="sr-only">Minutos planeados, concluídos e registados por semana</caption>
      <thead><tr><th scope="col">Semana</th><th scope="col">Planeado</th><th scope="col">Concluído</th><th scope="col">Registado</th><th scope="col"><span class="sr-only">Gráfico</span></th></tr></thead>
      <tbody>
      ${pr.weekly.map(w => `
        <tr class="${w.isCurrent ? "is-current" : ""}">
          <th scope="row">${w.index}${w.isCurrent ? " (atual)" : ""}<span class="pl-muted"> · ${D.fmtDayMonth(w.weekStart)}</span></th>
          <td>${D.fmtMinutes(w.plannedMin)}</td>
          <td>${D.fmtMinutes(w.doneMin)}</td>
          <td>${D.fmtMinutes(w.loggedMin)}</td>
          <td class="pl-evo__bars" aria-hidden="true">
            <span class="pl-evo__b pl-evo__b--plan" style="width:${(w.plannedMin / maxW) * 100}%"></span>
            <span class="pl-evo__b pl-evo__b--done" style="width:${(w.doneMin / maxW) * 100}%"></span>
            <span class="pl-evo__b pl-evo__b--log" style="width:${(w.loggedMin / maxW) * 100}%"></span>
          </td>
        </tr>`).join("")}
      </tbody>
    </table>
    </div>
    <p class="pl-legend" aria-hidden="true"><span class="pl-key pl-key--plan"></span>Planeado <span class="pl-key pl-key--done"></span>Concluído <span class="pl-key pl-key--log"></span>Registado</p>
  </section>

  <div class="pl-cols">
    <section class="card" aria-labelledby="pri-t">
      <h3 class="pl-h3" id="pri-t">Temas prioritários</h3>
      <ol class="pl-pri">${pri.map(p => `<li><strong>${esc(p.unit.short)}</strong> <span class="pl-muted">· confiança ${p.rating}/5</span></li>`).join("")}</ol>
      <p class="pl-muted">Mudou alguma coisa? Atualiza a confiança no separador <a href="#" data-action="tab" data-tab="temas">Temas</a>.</p>
    </section>
    <section class="card" aria-labelledby="conf-t">
      <h3 class="pl-h3" id="conf-t">Evolução da confiança</h3>
      <div class="table-wrap"><table class="pl-conf">
        <caption class="sr-only">Confiança inicial e atual em cada tema (1 a 5)</caption>
        <thead><tr><th scope="col">Tema</th><th scope="col">Início</th><th scope="col">Atual</th></tr></thead>
        <tbody>${units.map(u => {
          const a = Number(first[u.id]) || null, b = Number(cfg.ratings[u.id]);
          const delta = a ? b - a : 0;
          return `<tr><th scope="row">${esc(u.short)}</th><td>${a ?? "—"}</td><td>${b}${delta ? ` <span class="${delta > 0 ? "pl-up" : "pl-down"}">(${delta > 0 ? "+" : ""}${delta})</span>` : ""}</td></tr>`;
        }).join("")}</tbody>
      </table></div>
    </section>
  </div>

  <section class="card" aria-labelledby="log-t" id="registo">
    <h3 class="pl-h3" id="log-t">Registo de sessões de estudo</h3>
    <p class="pl-muted">Regista o tempo real que estudaste (com ou sem sessão do plano). Fica só neste navegador.</p>
    <form class="pl-form" data-form="log" novalidate>
      <input type="hidden" name="id" value="${esc(editLog?.id || "")}">
      <input type="hidden" name="taskId" value="${esc(editLog?.taskId || ui.logTaskId || "")}">
      <div class="pl-form__row">
        <div class="field"><label for="log-date">Data</label>
          <input type="date" id="log-date" name="date" required max="${esc(today)}" value="${esc(editLog?.date || ui.logDraft?.date || today)}"></div>
        <div class="field"><label for="log-min">Tempo efetivo (minutos)</label>
          <input type="number" id="log-min" name="minutes" required min="1" max="600" step="1" inputmode="numeric" value="${esc(editLog?.minutes ?? ui.logDraft?.minutes ?? "")}"></div>
        <div class="field"><label for="log-unit">Tema trabalhado</label>
          <select id="log-unit" name="unitId">
            <option value="">Vários temas / geral</option>
            ${units.map(u => `<option value="${u.id}"${(editLog?.unitId || ui.logDraft?.unitId) === u.id ? " selected" : ""}>${esc(u.short)}</option>`).join("")}
          </select></div>
      </div>
      <div class="field"><label for="log-notes">Observações (opcional)</label>
        <textarea id="log-notes" name="notes" rows="2" maxlength="500">${esc(editLog?.notes || ui.logDraft?.notes || "")}</textarea></div>
      <p class="pl-field-error" data-log-error hidden></p>
      <div class="btn-group">
        <button type="submit" class="btn btn--primary">${editLog ? "Guardar alterações" : "Registar sessão"}</button>
        ${editLog || ui.logDraft ? `<button type="button" class="btn btn--secondary" data-action="log-cancel">Cancelar</button>` : ""}
      </div>
    </form>
    ${logs.length ? `
    <div class="table-wrap"><table class="pl-table">
      <caption class="sr-only">Sessões registadas</caption>
      <thead><tr><th scope="col">Data</th><th scope="col">Tempo</th><th scope="col">Tema</th><th scope="col">Observações</th><th scope="col"><span class="sr-only">Ações</span></th></tr></thead>
      <tbody>${logs.map(l => `
        <tr><td>${esc(D.fmtNumeric(l.date))}</td><td>${D.fmtMinutes(l.minutes)}</td><td>${esc(unitById(l.unitId)?.short || "Geral")}</td><td>${esc(l.notes || "")}</td>
        <td class="pl-actions"><button type="button" class="pl-linkbtn" data-action="log-edit" data-id="${esc(l.id)}">Editar<span class="sr-only"> registo de ${esc(D.fmtNumeric(l.date))}</span></button>
        <button type="button" class="pl-linkbtn pl-linkbtn--danger" data-action="log-delete" data-id="${esc(l.id)}">Apagar<span class="sr-only"> registo de ${esc(D.fmtNumeric(l.date))}</span></button></td></tr>`).join("")}
      </tbody></table></div>` : `<p class="pl-empty">Ainda não registaste sessões.</p>`}
  </section>`;
}

function kpi(value, label, extra = "") {
  return `<div class="pl-kpi card"><p class="pl-kpi__v">${value}</p><p class="pl-kpi__l">${esc(label)}</p>${extra}</div>`;
}

export function viewErrors(state, today, ui = {}) {
  const units = activeUnits(state.config.optional || "");
  const edit = ui.editErrorId ? state.errors.find(e => e.id === ui.editErrorId) : null;
  const fStatus = ui.errFilter || "todos";
  const fUnit = ui.errUnit || "";
  const list = state.errors
    .filter(e => fStatus === "todos" || e.status === fStatus)
    .filter(e => !fUnit || e.unitId === fUnit)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || "").localeCompare(a.createdAt || ""));
  const pending = state.errors.filter(e => e.status === "por-rever").length;
  return `
  <h2 class="pl-h2" tabindex="-1" data-focus>Caderno de erros</h2>
  <p class="pl-muted">Registar o erro e voltar a ele mais tarde é uma das formas mais eficazes de não o repetir. ${pending ? `Tens <strong>${pending}</strong> erro${pending === 1 ? "" : "s"} por rever.` : ""}</p>
  <section class="card" aria-labelledby="err-form-t">
    <h3 class="pl-h3" id="err-form-t">${edit ? "Editar erro" : "Registar um erro"}</h3>
    <form class="pl-form" data-form="error" novalidate>
      <input type="hidden" name="id" value="${esc(edit?.id || "")}">
      <div class="pl-form__row">
        <div class="field"><label for="err-unit">Tema</label>
          <select id="err-unit" name="unitId">
            <option value="">Geral / vários temas</option>
            ${units.map(u => `<option value="${u.id}"${edit?.unitId === u.id ? " selected" : ""}>${esc(u.short)}</option>`).join("")}
          </select></div>
        <div class="field"><label for="err-kind">Tipo de dificuldade</label>
          <select id="err-kind" name="kind" required>
            ${ERROR_KINDS.map(k => `<option value="${k.id}"${edit?.kind === k.id ? " selected" : ""}>${esc(k.label)}</option>`).join("")}
          </select></div>
        <div class="field"><label for="err-date">Data</label>
          <input type="date" id="err-date" name="date" required value="${esc(edit?.date || today)}"></div>
      </div>
      <div class="field"><label for="err-desc">Descrição do erro</label>
        <textarea id="err-desc" name="description" rows="3" required maxlength="1000" placeholder="Ex.: Ficha de Probabilidade, ex. 7 — somei probabilidades de acontecimentos que não eram incompatíveis.">${esc(edit?.description || "")}</textarea>
        <p class="pl-field-error" data-err-error hidden></p></div>
      <div class="field"><label for="err-notes">Observações (opcional)</label>
        <textarea id="err-notes" name="notes" rows="2" maxlength="1000" placeholder="O que devias ter feito; como evitar.">${esc(edit?.notes || "")}</textarea></div>
      <fieldset class="pl-radios-inline"><legend>Estado de revisão</legend>
        <label class="pl-radio"><input type="radio" name="status" value="por-rever"${!edit || edit.status === "por-rever" ? " checked" : ""}> Por rever</label>
        <label class="pl-radio"><input type="radio" name="status" value="revisto"${edit?.status === "revisto" ? " checked" : ""}> Revisto</label>
      </fieldset>
      <div class="btn-group">
        <button type="submit" class="btn btn--primary">${edit ? "Guardar alterações" : "Registar erro"}</button>
        ${edit ? `<button type="button" class="btn btn--secondary" data-action="err-cancel">Cancelar</button>` : ""}
      </div>
    </form>
  </section>
  <section aria-labelledby="err-list-t">
    <h3 class="pl-h3" id="err-list-t">Registos (${state.errors.length})</h3>
    <div class="pl-filter-row">
      <div class="field"><label for="err-f-status">Estado</label>
        <select id="err-f-status" data-action="err-filter">
          <option value="todos"${fStatus === "todos" ? " selected" : ""}>Todos</option>
          <option value="por-rever"${fStatus === "por-rever" ? " selected" : ""}>Por rever</option>
          <option value="revisto"${fStatus === "revisto" ? " selected" : ""}>Revistos</option>
        </select></div>
      <div class="field"><label for="err-f-unit">Tema</label>
        <select id="err-f-unit" data-action="err-filter-unit">
          <option value="">Todos os temas</option>
          ${units.map(u => `<option value="${u.id}"${fUnit === u.id ? " selected" : ""}>${esc(u.short)}</option>`).join("")}
        </select></div>
    </div>
    ${list.length ? list.map(e => `
      <article class="pl-err card ${e.status === "revisto" ? "is-done" : ""}">
        <p class="pl-task__meta">
          <span>${icon("calendar")}${esc(D.fmtNumeric(e.date))}</span>
          <span class="pl-cat pl-cat--erros">${esc(ERROR_KINDS.find(k => k.id === e.kind)?.label || e.kind)}</span>
          <span>${esc(unitById(e.unitId)?.short || "Geral")}</span>
          <span class="${e.status === "revisto" ? "pl-ok" : "pl-flag"}">${e.status === "revisto" ? "Revisto" : "Por rever"}</span>
        </p>
        <p>${esc(e.description)}</p>
        ${e.notes ? `<p class="pl-muted">${esc(e.notes)}</p>` : ""}
        <div class="pl-actions">
          <button type="button" class="pl-linkbtn" data-action="err-toggle" data-id="${esc(e.id)}">${e.status === "revisto" ? "Marcar como por rever" : "Marcar como revisto"}<span class="sr-only">: ${esc(e.description.slice(0, 40))}</span></button>
          <button type="button" class="pl-linkbtn" data-action="err-edit" data-id="${esc(e.id)}">Editar<span class="sr-only"> erro: ${esc(e.description.slice(0, 40))}</span></button>
          <button type="button" class="pl-linkbtn pl-linkbtn--danger" data-action="err-delete" data-id="${esc(e.id)}">Apagar<span class="sr-only"> erro: ${esc(e.description.slice(0, 40))}</span></button>
        </div>
      </article>`).join("") : `<p class="pl-empty">${state.errors.length ? "Nenhum registo com estes filtros." : "Ainda não registaste erros. Faz-o sempre que corrigires um exercício ou um simulado."}</p>`}
  </section>`;
}

export function viewThemes(state, ui = {}) {
  const cfg = state.config;
  const draft = ui.ratingsDraft || cfg.ratings;
  const optional = ui.optionalDraft ?? (cfg.optional || "");
  const units = activeUnits(optional);
  const pri = priorityUnits(draft, optional);
  const level = id => {
    const i = pri.findIndex(p => p.unit.id === id);
    return i < Math.ceil(pri.length / 3) ? ["Alta", "high"] : i < Math.ceil((2 * pri.length) / 3) ? ["Média", "mid"] : ["Baixa", "low"];
  };
  return `
  <h2 class="pl-h2" tabindex="-1" data-focus>Temas da prova e confiança</h2>
  <p class="pl-muted">Temas da <a href="${esc(CONFIG.curriculum.url)}"${linkAttrs(CONFIG.curriculum.url)}>${esc(CONFIG.curriculum.label)}${newTab(CONFIG.curriculum.url)}</a>. ${esc(CONFIG.curriculum.note)}</p>
  <p class="pl-muted">As unidades de estudo e a ligação às fichas são a organização de estudo da Academia; confirma os conteúdos de cada tema nas Aprendizagens Essenciais.</p>
  <form data-form="ratings" novalidate>
    <fieldset class="pl-fieldset">
      <legend>Tema opcional</legend>
      <div class="pl-radios">
        ${OPTIONAL_CHOICES.map(o => `<label class="pl-radio"><input type="radio" name="optional" value="${o.id}"${optional === o.id ? " checked" : ""}> ${esc(o.label)}</label>`).join("")}
      </div>
    </fieldset>
    <ol class="pl-scale__legend">
      ${[1, 2, 3, 4, 5].map(r => `<li><span class="pl-dot pl-dot--${r}" aria-hidden="true">${r}</span> ${RATING_LABELS[r]}</li>`).join("")}
    </ol>
    ${THEMES.filter(t => units.some(u => u.theme === t.id)).map(t => `
      <section class="pl-theme" aria-labelledby="tt-${t.id}">
        <h3 class="pl-theme__title" id="tt-${t.id}">${esc(t.name)}${t.optional ? ` <span class="badge">Opcional</span>` : ""}</h3>
        ${units.filter(u => u.theme === t.id).map(u => {
          const [lbl, cls] = level(u.id);
          return `<div class="pl-theme__unit">${ratingField(u, draft[u.id])}<p class="pl-prio pl-prio--${cls}">Prioridade ${lbl.toLowerCase()}</p></div>`;
        }).join("")}
      </section>`).join("")}
    <div class="pl-sticky-actions">
      <p class="pl-muted">Ao guardar, o plano é recalculado a partir de hoje. As sessões concluídas mantêm-se e os exercícios já feitos não se repetem.</p>
      <button type="submit" class="btn btn--primary">Guardar e recalcular as próximas semanas</button>
    </div>
  </form>`;
}

export function viewOverview(state, today) {
  const plan = state.plan, cfg = state.config, m = plan.meta;
  const weekly = Object.values(cfg.days).reduce((a, b) => a + (Number(b) || 0), 0);
  const ph = plan.phases;
  const segs = [
    ["consolidacao", plan.startDate, ph.mixStart], ["misto", ph.mixStart, ph.simStart],
    ["simulados", ph.simStart, ph.finalStart], ["final", ph.finalStart, plan.examDate]
  ].filter(([, a, b]) => b > a);
  const total = D.diffDays(plan.startDate, plan.examDate) || 1;
  const cm = m.categoryMinutes, tm = m.totalMinutes || 1;
  const dayNames = D.WEEKDAYS_UI.filter(d => Number(cfg.days[d.n]) > 0).map(d => `${d.short} ${cfg.days[d.n]} min`).join(" · ");
  return `
  <h2 class="pl-h2" tabindex="-1" data-focus>Visão geral do plano</h2>
  ${m.warnings.length ? `<div class="pl-warnings">${m.warnings.map(w => `<p class="note ${w.level === "warn" ? "pl-note-warn" : ""}">${esc(w.text)}</p>`).join("")}</div>` : ""}
  <div class="pl-kpis">
    ${kpi(esc(D.fmtNumeric(plan.examDate)), "Data do exame")}
    ${kpi(`${Math.round(m.totalWeeks * 10) / 10}`, "Semanas de preparação")}
    ${kpi(D.fmtMinutes(weekly), "Estudo por semana")}
    ${kpi(D.fmtMinutes(m.totalMinutes), "Tempo total planeado")}
    ${kpi(plan.tasks.length, "Sessões")}
    ${kpi(m.mocksPlanned, "Simulados")}
  </div>
  <p class="pl-muted">Disponibilidade: ${esc(dayNames)}${cfg.goal !== null && cfg.goal !== "" && cfg.goal !== undefined ? ` · Objetivo: ${esc(cfg.goal)} valores (contexto, não previsão)` : ""}.</p>

  <section class="card" aria-labelledby="ph-t">
    <h3 class="pl-h3" id="ph-t">Fases da preparação</h3>
    <div class="pl-timeline" aria-hidden="true">
      ${segs.map(([k, a, b]) => `<span class="pl-timeline__seg pl-timeline__seg--${k}" style="flex:${D.diffDays(a, b) / total}">${D.diffDays(a, b) >= 7 ? esc(PHASE_LABELS[k]) : ""}</span>`).join("")}
    </div>
    <ul class="pl-phase-list">
      ${segs.map(([k, a, b]) => `<li><span class="pl-key pl-key--${k}" aria-hidden="true"></span><strong>${esc(PHASE_LABELS[k])}</strong>: ${esc(D.fmtDayMonth(a))} a ${esc(D.fmtDayMonth(D.addDays(b, -1)))} — ${esc(phaseExplain(k))}</li>`).join("")}
    </ul>
  </section>

  <section class="card" aria-labelledby="dist-t">
    <h3 class="pl-h3" id="dist-t">Distribuição do tempo</h3>
    <ul class="pl-dist">
      ${Object.keys(CATEGORY_LABELS).map(c => {
        const p = Math.round((cm[c] / tm) * 100);
        return `<li><span class="pl-dist__l">${esc(CATEGORY_LABELS[c])}</span><span class="pl-dist__bar"><span class="pl-cat--${c}-bg" style="width:${p}%"></span></span><span class="pl-dist__v">${p}% · ${D.fmtMinutes(cm[c])}</span></li>`;
      }).join("")}
    </ul>
    <p class="pl-muted">Ponto de partida: cerca de 50% recuperação e consolidação, 25% prática mista, 15% avaliação e simulados e 10% revisão de erros, ajustado ao tempo que falta e ao teu progresso.</p>
  </section>

  <div class="pl-cols">
    ${showNotaCerta(plan, today) || m.mocksPlanned ? notaCertaCard({ reason: m.firstMockDate ? `O teu plano tem ${m.mocksPlanned} simulado${m.mocksPlanned === 1 ? "" : "s"}, o primeiro a ${D.fmtDayMonth(m.firstMockDate)}.` : "" }) : ""}
    ${courseCard()}
    ${premiumCard()}
  </div>

  <section class="card" aria-labelledby="set-t">
    <h3 class="pl-h3" id="set-t">Definições e dados</h3>
    <div class="pl-settings">
      <div>
        <h4>Alterar o plano</h4>
        <p class="pl-muted">Mudaste de disponibilidade ou a data do exame mudou? Recalcula: as sessões concluídas mantêm-se.</p>
        <button type="button" class="btn btn--secondary btn--sm" data-action="edit-setup">Alterar datas e disponibilidade</button>
      </div>
      <div>
        <h4>Imprimir ou guardar em PDF</h4>
        <p class="pl-muted">Usa a impressão do navegador (escolhe "Guardar como PDF" para ficar com o ficheiro).</p>
        <button type="button" class="btn btn--secondary btn--sm" data-action="print">Imprimir o plano</button>
      </div>
      <div>
        <h4>Cópia de segurança</h4>
        <p class="pl-muted">Os dados não são sincronizados entre dispositivos. Exporta um ficheiro para os passar para outro navegador.</p>
        <div class="btn-group">
          <button type="button" class="btn btn--secondary btn--sm" data-action="export">Exportar cópia</button>
          <label class="btn btn--secondary btn--sm pl-file">Importar cópia<input type="file" accept="application/json,.json" data-action="import-file" class="sr-only"></label>
        </div>
      </div>
      <div>
        <h4>Recomeçar</h4>
        <p class="pl-muted">Apaga o plano, os registos e o caderno de erros deste navegador.</p>
        <button type="button" class="btn btn--secondary btn--sm pl-danger" data-action="reset">Apagar dados e recomeçar</button>
      </div>
    </div>
  </section>`;
}

// ---------------------------------------------------------
// Versão de impressão
// ---------------------------------------------------------
export function viewPrint(state, today) {
  const plan = state.plan, cfg = state.config;
  const weekly = Object.values(cfg.days).reduce((a, b) => a + (Number(b) || 0), 0);
  const pr = computeProgress(plan, state.logs, today);
  return `
  <header class="pp-head">
    <p class="pp-brand">Academia de Matemática · academiadematematica.github.io</p>
    <h1>Plano de estudo — Matemática A (prova ${esc(CONFIG.exam.code)})</h1>
    <p>Exame: <strong>${esc(D.fmtLong(plan.examDate))}</strong> · Início: ${esc(D.fmtLong(plan.startDate))} · ${D.fmtMinutes(weekly)} por semana · ${plan.tasks.length} sessões · ${D.fmtMinutes(plan.meta.totalMinutes)} no total</p>
    <p>Progresso à data de impressão (${esc(D.fmtNumeric(today))}): ${pr.doneCount} de ${pr.total} sessões concluídas (${pr.pct}%).</p>
  </header>
  ${plan.weeks.map(w => {
    const ts = plan.tasks.filter(t => D.mondayOf(t.date) === w.weekStart);
    return `
    <section class="pp-week">
      <h2>Semana ${w.index} · ${esc(D.fmtDayMonth(w.weekStart))} a ${esc(D.fmtDayMonth(D.addDays(w.weekStart, 6)))} <span>· ${esc(PHASE_LABELS[w.phase])} · ${D.fmtMinutes(w.minutes)}</span></h2>
      <p class="pp-obj"><strong>Objetivos:</strong> ${esc(w.objectives.join(" "))}</p>
      <table>
        <thead><tr><th class="pp-c">✓</th><th>Dia</th><th>Sessão</th><th>Min</th><th>O que fazer</th><th>Concluída quando…</th></tr></thead>
        <tbody>${ts.map(t => `
          <tr><td class="pp-c">${t.done ? "☑" : "☐"}</td><td>${esc(D.fmtShort(t.date))}</td><td><strong>${esc(t.title)}</strong></td><td>${t.minutes}</td>
          <td>${t.activity.filter(a => !a.startsWith("Porquê")).map(a => esc(a)).join("<br>")}</td><td>${esc(t.criterion)}</td></tr>`).join("")}
        </tbody>
      </table>
    </section>`;
  }).join("")}
  <footer class="pp-foot">
    <p>Fichas gratuitas: academiadematematica.github.io/conteudos/exercicios/ · Programa: ${esc(CONFIG.curriculum.label)}.</p>
    <p>Plano gerado pelo Planeador Inteligente de Estudo da Academia de Matemática. Não prevê classificações: organiza o estudo.</p>
  </footer>`;
}
