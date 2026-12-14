// =========================================================
// Armazenamento local (localStorage), com alternativa em memória
// ---------------------------------------------------------
// Os dados ficam apenas neste navegador e neste dispositivo.
// Não há sincronização nem envio para servidores. Se o localStorage
// não estiver disponível (modo privado restrito, bloqueio de cookies,
// quota cheia), a aplicação continua a funcionar em memória e avisa
// que os dados se perdem ao fechar a página.
// =========================================================

import { CONFIG } from "./config.js";

let memory = null;
let available = null;
let lastError = null;

function probe() {
  if (available !== null) return available;
  try {
    const k = "__am_probe__";
    window.localStorage.setItem(k, "1");
    window.localStorage.removeItem(k);
    available = true;
  } catch (e) {
    available = false;
    lastError = e;
  }
  return available;
}

export function isPersistent() { return probe(); }
export function getLastError() { return lastError; }

export function emptyState() {
  return {
    schema: CONFIG.schemaVersion,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    config: null,
    plan: null,
    logs: [],
    errors: [],
    ratingHistory: [],
    prefs: { filter: "week", tab: "hoje", weekIndex: null }
  };
}

/** Garante a forma mínima do estado (dados antigos ou incompletos). */
export function migrate(raw) {
  const base = emptyState();
  if (!raw || typeof raw !== "object") return base;
  const s = { ...base, ...raw };
  s.logs = Array.isArray(raw.logs) ? raw.logs : [];
  s.errors = Array.isArray(raw.errors) ? raw.errors : [];
  s.ratingHistory = Array.isArray(raw.ratingHistory) ? raw.ratingHistory : [];
  s.prefs = { ...base.prefs, ...(raw.prefs || {}) };
  if (s.plan && !Array.isArray(s.plan.tasks)) s.plan = null;
  s.schema = CONFIG.schemaVersion;
  return s;
}

export function load() {
  if (!probe()) return memory ? migrate(memory) : emptyState();
  try {
    const txt = window.localStorage.getItem(CONFIG.storageKey);
    if (!txt) return emptyState();
    return migrate(JSON.parse(txt));
  } catch (e) {
    lastError = e;
    return emptyState();
  }
}

/** @returns {boolean} true se ficou guardado de forma persistente. */
export function save(state) {
  state.updatedAt = new Date().toISOString();
  memory = state;
  if (!probe()) return false;
  try {
    window.localStorage.setItem(CONFIG.storageKey, JSON.stringify(state));
    return true;
  } catch (e) {
    lastError = e;
    return false;
  }
}

export function clear() {
  memory = null;
  if (!probe()) return true;
  try {
    window.localStorage.removeItem(CONFIG.storageKey);
    return true;
  } catch (e) {
    lastError = e;
    return false;
  }
}

/** Texto JSON para cópia de segurança (descarregada pelo próprio navegador). */
export function exportJSON(state) {
  return JSON.stringify({ app: CONFIG.appId, exportedAt: new Date().toISOString(), state }, null, 2);
}

/** Lê uma cópia de segurança. Lança erro com mensagem clara se for inválida. */
export function importJSON(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("O ficheiro não é uma cópia de segurança válida (JSON inválido)."); }
  if (!data || data.app !== CONFIG.appId || !data.state) throw new Error("Este ficheiro não foi criado pelo Planeador de Matemática A.");
  const s = migrate(data.state);
  if (s.plan && (!Array.isArray(s.plan.tasks) || s.plan.tasks.some(t => typeof t.date !== "string"))) throw new Error("A cópia de segurança está incompleta.");
  return s;
}

export function uid(prefix = "id") {
  return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}
