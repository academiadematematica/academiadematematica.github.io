// =========================================================
// Planeador Inteligente de Estudo — Matemática A
// Controlador da interface: estado, eventos e navegação.
// =========================================================

import { CONFIG } from "./config.js";
import { activeUnits } from "./resources.js";
import { generatePlan, validateInput, computeProgress } from "./planner.js";
import * as Store from "./storage.js";
import * as V from "./views.js";
import * as D from "./dates.js";

const root = document.getElementById("planeador");
const statusEl = document.getElementById("pl-status");
const printRoot = document.getElementById("print-root");
const dialog = document.getElementById("pl-dialog");

let state = Store.load();
const ui = {
  view: state.plan ? "plan" : "intro",
  step: 0, draft: null, errors: [], mode: "create",
  tab: state.prefs.tab || "hoje",
  filter: state.prefs.filter || "week",
  weekIndex: null,
  focus: null,       // "heading" | "error" | seletor CSS
  banner: null       // { level, text }
};

/** Data de hoje. Os testes automáticos podem fixá-la em window.__PLANEADOR_TODAY__. */
function today() {
  const t = window.__PLANEADOR_TODAY__;
  return typeof t === "string" && D.isISODate(t) ? t : D.todayISO();
}

function announce(msg) {
  if (!statusEl) return;
  statusEl.textContent = "";
  window.setTimeout(() => { statusEl.textContent = msg; }, 30);
}

function persist() {
  const ok = Store.save(state);
  if (!ok && Store.isPersistent()) {
    ui.banner = { level: "warn", text: "Não foi possível guardar os dados neste navegador (o espaço pode estar cheio). Exporta uma cópia de segurança para não perderes o progresso." };
  }
  return ok;
}

// ---------------------------------------------------------
// Renderização
// ---------------------------------------------------------
function render() {
  const t = today();
  let html = "";
  const persistent = Store.isPersistent();
  const storageBanner = !persistent ? `<p class="note pl-note-warn" role="status">Este navegador não está a permitir guardar dados (por exemplo, em modo privado). Podes continuar, mas o plano perde-se ao fechar a página. Exporta uma cópia de segurança se quiseres guardá-lo.</p>` : "";
  const banner = ui.banner ? `<p class="note ${ui.banner.level === "warn" ? "pl-note-warn" : ""}" role="status">${V.esc(ui.banner.text)}</p>` : "";

  if (ui.view === "intro") {
    html = banner + V.viewIntro({ persistent });
  } else if (ui.view === "setup") {
    html = banner + V.viewSetup({ draft: ui.draft, step: ui.step, errors: ui.errors, mode: ui.mode, today: t });
  } else {
    let panel = "";
    switch (ui.tab) {
      case "calendario": panel = V.viewCalendar(state, t, ui.weekIndex); break;
      case "tarefas": panel = V.viewTasks(state, t, ui.filter); break;
      case "progresso": panel = V.viewProgress(state, t, ui); break;
      case "erros": panel = V.viewErrors(state, t, ui); break;
      case "temas": panel = V.viewThemes(state, ui); break;
      case "plano": panel = V.viewOverview(state, t); break;
      default: panel = V.viewToday(state, t);
    }
    html = `
      ${storageBanner}${banner}
      ${V.viewHeader(state, t)}
      ${V.viewTabs(ui.tab)}
      <div id="panel" role="tabpanel" aria-labelledby="tab-${ui.tab}" class="pl-panel">${panel}</div>`;
  }
  root.innerHTML = html;
  root.setAttribute("aria-busy", "false");
  applyFocus();
}

function applyFocus() {
  const f = ui.focus;
  ui.focus = null;
  if (!f) return;
  let el = null;
  if (f === "heading") el = root.querySelector("[data-focus]");
  else if (f === "error") el = root.querySelector("[data-focus-error]") || root.querySelector("[data-focus]");
  else el = root.querySelector(f);
  if (el) {
    el.focus({ preventScroll: f !== "heading" && f !== "error" });
    if (f === "heading" || f === "error") el.scrollIntoView({ block: "start", behavior: "auto" });
  }
}

// ---------------------------------------------------------
// Diálogo de confirmação (dialog nativo; alternativa: confirm())
// ---------------------------------------------------------
function confirmDialog({ title, text, confirmLabel = "Confirmar", danger = false }) {
  if (!dialog || typeof dialog.showModal !== "function") return Promise.resolve(window.confirm(`${title}\n\n${text}`));
  return new Promise(resolve => {
    dialog.innerHTML = `
      <form method="dialog" class="pl-dialog">
        <h2 id="pl-dialog-t" class="pl-h3">${V.esc(title)}</h2>
        <p id="pl-dialog-d">${V.esc(text)}</p>
        <div class="btn-group">
          <button value="cancel" class="btn btn--secondary" autofocus>Cancelar</button>
          <button value="ok" class="btn ${danger ? "btn--primary pl-danger-solid" : "btn--primary"}">${V.esc(confirmLabel)}</button>
        </div>
      </form>`;
    dialog.setAttribute("aria-labelledby", "pl-dialog-t");
    dialog.setAttribute("aria-describedby", "pl-dialog-d");
    const opener = document.activeElement;
    const onClose = () => {
      dialog.removeEventListener("close", onClose);
      resolve(dialog.returnValue === "ok");
      if (opener && document.contains(opener)) opener.focus();
    };
    dialog.addEventListener("close", onClose);
    dialog.returnValue = "";
    dialog.showModal();
  });
}

// ---------------------------------------------------------
// Configuração (etapa 2)
// ---------------------------------------------------------
function defaultDraft() {
  const t = today();
  return {
    startDate: t,
    examDate: "",
    goal: "",
    days: { 0: 0, 1: 60, 2: 0, 3: 60, 4: 0, 5: 60, 6: 60 },
    ratings: {},
    optional: ""
  };
}

function startSetup(mode = "create") {
  ui.view = "setup";
  ui.mode = mode;
  ui.step = 0;
  ui.errors = [];
  ui.draft = mode === "edit" ? structuredClone(state.config) : defaultDraft();
  if (mode === "edit" && ui.draft.goal === null) ui.draft.goal = "";
  ui.focus = "heading";
  render();
}

const STEP_FIELDS = [["startDate", "examDate", "goal"], ["days"], ["ratings"]];

function draftToInput(d) {
  const days = {};
  for (let i = 0; i < 7; i++) days[i] = Number(d.days[i]) || 0;
  const ratings = {};
  for (const u of activeUnits(d.optional || "")) if (d.ratings[u.id]) ratings[u.id] = Number(d.ratings[u.id]);
  return {
    startDate: d.startDate, examDate: d.examDate, days, ratings,
    optional: d.optional || "",
    goal: d.goal === "" || d.goal === null || d.goal === undefined ? null : Number(d.goal)
  };
}

function submitSetup() {
  const input = draftToInput(ui.draft);
  const v = validateInput(input, { today: today(), allowPastStart: ui.mode === "edit" });
  const fields = STEP_FIELDS[ui.step];
  // Erros dos passos já percorridos (o último passo valida tudo).
  const relevant = v.errors.filter(e => ui.step === 2 ? true : fields.includes(e.field));
  if (relevant.length) {
    ui.errors = relevant;
    if (ui.step === 2) {
      const firstBad = STEP_FIELDS.findIndex(fs => relevant.some(e => fs.includes(e.field)));
      if (firstBad >= 0 && firstBad < 2) ui.step = firstBad;
    }
    ui.focus = "error";
    render();
    return;
  }
  ui.errors = [];
  if (ui.step < 2) { ui.step++; ui.focus = "heading"; render(); return; }

  if (ui.mode === "edit") {
    state.config = input;
    recalc("O plano foi recalculado a partir de hoje. As sessões concluídas mantêm-se.");
  } else {
    const plan = generatePlan(input, { today: today(), generation: 1 });
    state.config = input;
    state.plan = plan;
    state.ratingHistory = [{ date: today(), ratings: { ...input.ratings } }];
    ui.view = "plan";
    ui.tab = "hoje";
    ui.weekIndex = null;
    persist();
    ui.focus = "heading";
    render();
    announce(`Plano criado: ${plan.tasks.length} sessões até ao exame.`);
  }
}

function recalc(message) {
  const prev = state.plan;
  const gen = (prev?.generation || 1) + 1;
  state.plan = generatePlan(state.config, { today: today(), history: prev ? prev.tasks : [], generation: gen });
  ui.view = "plan";
  ui.weekIndex = null;
  persist();
  ui.banner = { level: "info", text: message };
  ui.focus = "heading";
  render();
  announce(message);
}

function onSetupInput(e) {
  const el = e.target;
  const d = ui.draft;
  if (!d) return;
  if (el.name === "examDate" || el.name === "startDate" || el.name === "goal") {
    d[el.name] = el.value;
    if (el.name !== "goal") updateWeeksLive();
    return;
  }
  if (el.dataset.day !== undefined) {
    const n = el.dataset.day;
    const other = root.querySelector(`[data-day-other="${n}"]`);
    const wrap = other?.closest(".pl-day__other");
    if (el.value === "outro") {
      wrap.hidden = false;
      d.days[n] = Number(other.value) || 0;
      if (e.type === "change") other.focus();
    } else {
      if (wrap) wrap.hidden = true;
      d.days[n] = Number(el.value);
    }
    el.closest(".pl-day")?.classList.toggle("is-on", Number(d.days[n]) > 0 || el.value === "outro");
    updateDaysLive();
    return;
  }
  if (el.dataset.dayOther !== undefined) {
    d.days[el.dataset.dayOther] = Number(el.value) || 0;
    updateDaysLive();
    return;
  }
  if (el.name === "optional" && e.type === "change") {
    d.optional = el.value;
    ui.focus = `input[name="optional"][value="${el.value}"]`;
    render();
    return;
  }
  if (el.name && el.name.startsWith("rating-")) d.ratings[el.name.slice(7)] = Number(el.value);
}

function updateWeeksLive() {
  const p = root.querySelector(".pl-live");
  const d = ui.draft;
  if (!p) return;
  if (!(D.isISODate(d.startDate) && D.isISODate(d.examDate) && d.examDate > d.startDate)) { p.textContent = ""; return; }
  const days = D.diffDays(d.startDate, d.examDate);
  const w = Math.floor(days / 7), r = days % 7;
  const txt = w < 1 ? "menos de uma semana" : `${w} semana${w === 1 ? "" : "s"}${r ? ` e ${r} dia${r === 1 ? "" : "s"}` : ""}`;
  p.innerHTML = `Tens <strong>${txt}</strong> até ao exame.${days / 7 < CONFIG.planning.intensiveBelowWeeks ? " Como são menos de 8 semanas, o plano vai ser intensivo." : ""}`;
}

function updateDaysLive() {
  const p = root.querySelector(".pl-live");
  if (!p) return;
  const total = Object.values(ui.draft.days).reduce((a, b) => a + (Number(b) || 0), 0);
  p.innerHTML = `Total: <strong>${D.fmtMinutes(total)}</strong> por semana.`;
}

// ---------------------------------------------------------
// Ações do plano
// ---------------------------------------------------------
function findTask(id) { return state.plan?.tasks.find(t => t.id === id); }

function toggleTask(id, checked) {
  const t = findTask(id);
  if (!t) return;
  t.done = checked;
  t.doneAt = checked ? new Date().toISOString() : null;
  persist();
  ui.focus = `#chk-${CSS.escape(id)}`;
  render();
  const pr = computeProgress(state.plan, state.logs, today());
  announce(`${checked ? "Sessão concluída" : "Sessão marcada por concluir"}. Progresso: ${pr.pct}%.`);
}

function saveLog(form) {
  const fd = new FormData(form);
  const date = String(fd.get("date") || "");
  const minutes = Number(fd.get("minutes"));
  const errEl = form.querySelector("[data-log-error]");
  const problems = [];
  if (!D.isISODate(date)) problems.push("Indica a data da sessão.");
  else if (date > today()) problems.push("A data não pode ser futura.");
  if (!(minutes >= 1 && minutes <= 600)) problems.push("Indica o tempo efetivo, entre 1 e 600 minutos.");
  if (problems.length) {
    errEl.textContent = problems.join(" ");
    errEl.hidden = false;
    errEl.setAttribute("role", "alert");
    form.querySelector(!D.isISODate(date) || date > today() ? "#log-date" : "#log-min").focus();
    return;
  }
  const id = String(fd.get("id") || "");
  const rec = { date, minutes: Math.round(minutes), unitId: String(fd.get("unitId") || ""), notes: String(fd.get("notes") || "").trim(), taskId: String(fd.get("taskId") || "") };
  if (id) Object.assign(state.logs.find(l => l.id === id) || {}, rec);
  else state.logs.push({ id: Store.uid("log"), createdAt: new Date().toISOString(), ...rec });
  ui.editLogId = null; ui.logDraft = null; ui.logTaskId = null;
  persist();
  ui.focus = "#log-t";
  render();
  announce(id ? "Registo atualizado." : `Sessão de ${D.fmtMinutes(rec.minutes)} registada.`);
}

function saveError(form) {
  const fd = new FormData(form);
  const description = String(fd.get("description") || "").trim();
  const date = String(fd.get("date") || "");
  const errEl = form.querySelector("[data-err-error]");
  if (!description || !D.isISODate(date)) {
    errEl.textContent = !description ? "Descreve o erro (o que aconteceu e onde)." : "Indica uma data válida.";
    errEl.hidden = false;
    errEl.setAttribute("role", "alert");
    form.querySelector(!description ? "#err-desc" : "#err-date").focus();
    return;
  }
  const id = String(fd.get("id") || "");
  const rec = {
    unitId: String(fd.get("unitId") || ""), kind: String(fd.get("kind") || "calculo"),
    description, date, notes: String(fd.get("notes") || "").trim(),
    status: fd.get("status") === "revisto" ? "revisto" : "por-rever"
  };
  if (id) Object.assign(state.errors.find(x => x.id === id) || {}, rec, { updatedAt: new Date().toISOString() });
  else state.errors.push({ id: Store.uid("err"), createdAt: new Date().toISOString(), ...rec });
  ui.editErrorId = null;
  persist();
  ui.focus = "#err-form-t";
  render();
  announce(id ? "Erro atualizado." : "Erro registado no caderno.");
}

function saveRatings(form) {
  const fd = new FormData(form);
  const optional = String(fd.get("optional") || "");
  const ratings = {};
  for (const u of activeUnits(optional)) {
    const v = fd.get("rating-" + u.id);
    if (v) ratings[u.id] = Number(v);
  }
  const input = { ...state.config, ratings, optional };
  const v = validateInput(input, { today: today(), allowPastStart: true });
  const bad = v.errors.filter(e => e.field === "ratings");
  if (bad.length) {
    ui.banner = { level: "warn", text: "Indica a confiança em todos os temas (incluindo o tema opcional escolhido)." };
    ui.focus = "heading";
    render();
    return;
  }
  state.config = input;
  state.ratingHistory.push({ date: today(), ratings: { ...ratings } });
  ui.ratingsDraft = null; ui.optionalDraft = undefined;
  ui.tab = "hoje";
  recalc("Confiança atualizada. As prioridades das próximas semanas foram recalculadas; as sessões concluídas mantêm-se.");
}

function exportData() {
  const blob = new Blob([Store.exportJSON(state)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `plano-matematica-a-${today()}.json`;
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  announce("Cópia de segurança exportada.");
}

async function importData(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const imported = Store.importJSON(text);
    if (state.plan) {
      const ok = await confirmDialog({ title: "Substituir os dados atuais?", text: "A cópia importada substitui o plano, os registos e o caderno de erros deste navegador.", confirmLabel: "Substituir", danger: true });
      if (!ok) return;
    }
    state = imported;
    ui.view = state.plan ? "plan" : "intro";
    ui.tab = "hoje";
    persist();
    ui.banner = { level: "info", text: "Cópia de segurança importada." };
    ui.focus = "heading";
    render();
  } catch (err) {
    ui.banner = { level: "warn", text: err.message || "Não foi possível importar o ficheiro." };
    ui.focus = "heading";
    render();
  }
}

async function resetAll() {
  const ok = await confirmDialog({
    title: "Apagar todos os dados?",
    text: "Vais apagar o plano, as sessões concluídas, os registos de estudo e o caderno de erros guardados neste navegador. Esta ação não pode ser desfeita.",
    confirmLabel: "Apagar tudo e recomeçar", danger: true
  });
  if (!ok) return;
  Store.clear();
  state = Store.emptyState();
  Object.assign(ui, { view: "intro", tab: "hoje", filter: "week", banner: { level: "info", text: "Os dados foram apagados. Podes criar um plano novo." }, focus: "heading" });
  render();
  announce("Dados apagados.");
}

function preparePrint() {
  if (state.plan && printRoot) printRoot.innerHTML = V.viewPrint(state, today());
}

// ---------------------------------------------------------
// Eventos (delegação)
// ---------------------------------------------------------
root.addEventListener("click", async e => {
  const el = e.target.closest("[data-action]");
  if (!el || !root.contains(el)) return;
  const a = el.dataset.action;
  if (["toggle-task", "filter", "import-file", "week-select", "err-filter", "err-filter-unit"].includes(a)) return; // tratados em change
  if (el.tagName === "A") e.preventDefault();

  switch (a) {
    case "start-setup": ui.banner = null; startSetup("create"); break;
    case "edit-setup": ui.banner = null; startSetup("edit"); break;
    case "setup-back": ui.step = Math.max(0, ui.step - 1); ui.errors = []; ui.focus = "heading"; render(); break;
    case "setup-cancel": ui.view = state.plan ? "plan" : "intro"; ui.errors = []; ui.focus = "heading"; render(); break;
    case "use-official-date":
      ui.draft.examDate = CONFIG.exam.officialDate; ui.focus = "#f-examDate"; render(); break;
    case "tab":
      ui.tab = el.dataset.tab; ui.banner = null; state.prefs.tab = ui.tab; persist();
      ui.focus = el.getAttribute("role") === "tab" ? `#tab-${ui.tab}` : "heading"; render(); break;
    case "week": {
      const w = el.dataset.week;
      ui.weekIndex = w === "current" ? null : Number(w);
      ui.focus = "#week-select";
      render(); break;
    }
    case "goto-overdue": ui.tab = "tarefas"; ui.filter = "overdue"; ui.focus = "heading"; render(); break;
    case "recalc-now": recalc("O plano foi reorganizado a partir de hoje. As sessões concluídas mantêm-se."); break;
    case "log-from-task": {
      const t = findTask(el.dataset.id);
      if (!t) break;
      ui.tab = "progresso";
      ui.logDraft = { date: t.date <= today() ? t.date : today(), minutes: t.minutes, unitId: t.unitIds?.[0] || "", notes: t.title };
      ui.logTaskId = t.id; ui.editLogId = null;
      ui.focus = "#log-min"; render();
      document.getElementById("registo")?.scrollIntoView({ block: "start" });
      break;
    }
    case "log-cancel": ui.logDraft = null; ui.editLogId = null; ui.logTaskId = null; ui.focus = "#log-t"; render(); break;
    case "log-edit": ui.editLogId = el.dataset.id; ui.logDraft = null; ui.focus = "#log-date"; render(); break;
    case "log-delete": {
      const ok = await confirmDialog({ title: "Apagar este registo?", text: "O registo de tempo de estudo será apagado.", confirmLabel: "Apagar", danger: true });
      if (ok) { state.logs = state.logs.filter(l => l.id !== el.dataset.id); persist(); ui.focus = "#log-t"; render(); announce("Registo apagado."); }
      break;
    }
    case "err-edit": ui.editErrorId = el.dataset.id; ui.focus = "#err-desc"; render(); break;
    case "err-cancel": ui.editErrorId = null; ui.focus = "#err-form-t"; render(); break;
    case "err-toggle": {
      const x = state.errors.find(r => r.id === el.dataset.id);
      if (x) { x.status = x.status === "revisto" ? "por-rever" : "revisto"; persist(); ui.focus = `[data-action="err-toggle"][data-id="${CSS.escape(x.id)}"]`; render(); announce(x.status === "revisto" ? "Erro marcado como revisto." : "Erro marcado como por rever."); }
      break;
    }
    case "err-delete": {
      const ok = await confirmDialog({ title: "Apagar este erro?", text: "O registo será apagado do caderno de erros.", confirmLabel: "Apagar", danger: true });
      if (ok) { state.errors = state.errors.filter(r => r.id !== el.dataset.id); if (ui.editErrorId === el.dataset.id) ui.editErrorId = null; persist(); ui.focus = "#err-list-t"; render(); announce("Erro apagado."); }
      break;
    }
    case "print": preparePrint(); window.print(); break;
    case "export": exportData(); break;
    case "reset": resetAll(); break;
  }
});

root.addEventListener("change", e => {
  const el = e.target;
  const a = el.dataset.action;
  if (ui.view === "setup") { onSetupInput(e); return; }
  if (a === "toggle-task") { toggleTask(el.dataset.id, el.checked); return; }
  if (a === "filter") { ui.filter = el.value; state.prefs.filter = el.value; persist(); ui.focus = `input[name="filter"][value="${el.value}"]`; render(); return; }
  if (a === "week-select") { ui.weekIndex = Number(el.value); ui.focus = "#week-select"; render(); return; }
  if (a === "import-file") { importData(el.files && el.files[0]); el.value = ""; return; }
  if (a === "err-filter") { ui.errFilter = el.value; ui.focus = "#err-f-status"; render(); return; }
  if (a === "err-filter-unit") { ui.errUnit = el.value; ui.focus = "#err-f-unit"; render(); return; }
  // Separador Temas: guardar o rascunho das escolhas antes de submeter.
  const form = el.closest('[data-form="ratings"]');
  if (form) {
    if (el.name === "optional") {
      ui.optionalDraft = el.value;
      ui.ratingsDraft = collectRatings(form);
      ui.focus = `input[name="optional"][value="${el.value}"]`;
      render();
    } else if (el.name?.startsWith("rating-")) {
      ui.ratingsDraft = collectRatings(form);
    }
  }
});

function collectRatings(form) {
  const out = { ...(ui.ratingsDraft || state.config.ratings) };
  for (const inp of form.querySelectorAll('input[type="radio"][name^="rating-"]:checked')) out[inp.name.slice(7)] = Number(inp.value);
  return out;
}

root.addEventListener("input", e => {
  if (ui.view === "setup" && e.target.type !== "radio" && e.target.tagName !== "SELECT") onSetupInput(e);
});

root.addEventListener("submit", e => {
  e.preventDefault();
  const f = e.target.dataset.form;
  if (f === "setup") submitSetup();
  else if (f === "log") saveLog(e.target);
  else if (f === "error") saveError(e.target);
  else if (f === "ratings") saveRatings(e.target);
});

// Teclado nos separadores (setas, Home, End).
root.addEventListener("keydown", e => {
  const tab = e.target.closest('[role="tab"]');
  if (!tab) return;
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  let i = tabs.indexOf(tab);
  if (e.key === "ArrowRight") i = (i + 1) % tabs.length;
  else if (e.key === "ArrowLeft") i = (i - 1 + tabs.length) % tabs.length;
  else if (e.key === "Home") i = 0;
  else if (e.key === "End") i = tabs.length - 1;
  else return;
  e.preventDefault();
  tabs[i].click();
});

window.addEventListener("beforeprint", preparePrint);

// Outros separadores do navegador com o planeador aberto: manter os dados coerentes.
window.addEventListener("storage", e => {
  if (e.key !== CONFIG.storageKey) return;
  state = Store.load();
  if (!state.plan && ui.view === "plan") ui.view = "intro";
  if (ui.view !== "setup") render();
});

render();
