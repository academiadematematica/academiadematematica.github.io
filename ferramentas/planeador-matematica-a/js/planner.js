// =========================================================
// ALGORITMO DE PLANEAMENTO (sem acesso ao DOM — testável em Node)
// ---------------------------------------------------------
// Visão geral (detalhes no README.md, secção "Algoritmo"):
//
// 1. Dias e sessões. Percorre os dias entre o início e a véspera do
//    exame. Cada dia disponível é dividido em sessões de no máximo
//    60 min (ex.: 90 min → 2 × 45 min). Exceção: num dia com 150 min
//    ou mais, um simulado completo pode ocupar 150 min seguidos.
//
// 2. Fases (calculadas a partir da data do exame):
//      consolidação → treino misto → simulados → revisão final
//    Cada fase tem uma distribuição-alvo do tempo por categoria
//    (CONFIG.planning.phaseWeights). Num plano de 8 semanas o total
//    fica próximo de 50% consolidação · 25% misto · 15% avaliação ·
//    10% erros; planos longos têm mais consolidação, planos curtos
//    chegam mais cedo ao treino de prova.
//
// 3. Escolha da categoria de cada sessão: "défice" acumulado
//    (tempo-alvo − tempo atribuído). Escolhe-se a categoria com maior
//    défice entre as elegíveis (ex.: não há mini-testes antes de haver
//    temas estudados). Resultado: mistura regular, sem blocos rígidos.
//
// 4. Escolha do tema: prioridade = peso da unidade × necessidade
//    (necessidade depende da confiança 1–5; nunca é zero, por isso
//    nenhum tema é abandonado). Também por défice, com pré-requisitos
//    (ex.: limites e derivadas só depois de funções) e sem repetir o
//    mesmo tema em sessões seguidas quando há alternativa.
//
// 5. Conteúdo: cada unidade tem uma fila de exercícios reais das
//    fichas da Academia, a começar no nível adequado à confiança
//    (1–2: Básico; 3: Intermédio; 4: Avançado; 5: Desafio). As sessões
//    retiram exercícios da fila até preencher o tempo, por isso não há
//    repetições. Esgotada a fila, passa-se a itens de exames nacionais.
//
// 6. Revisões espaçadas (3, 7, 14 e 28 dias depois do estudo) com
//    repetição justificada: recuperação ativa de conteúdos já estudados.
//
// 7. Simulados (fase de simulados) completos ou em partes consecutivas,
//    sempre seguidos de uma sessão de correção com os critérios.
//
// 8. Recalcular: as tarefas concluídas ficam como estão; os exercícios
//    já feitos saem das filas; o resto é planeado de novo a partir de hoje.
// =========================================================

import { CONFIG } from "./config.js";
import {
  activeUnits, unitById, FICHAS, levelOfExercise, fichaLevelUrl, fichaLabel,
  LEVEL_ROMAN, EXTERNAL
} from "./resources.js";
import * as D from "./dates.js";

export const CATEGORY_LABELS = {
  consolidacao: "Recuperação e consolidação",
  misto: "Prática mista",
  avaliacao: "Avaliação e simulados",
  erros: "Revisão de erros"
};

export const PHASE_LABELS = {
  consolidacao: "Recuperação e consolidação",
  misto: "Treino misto",
  simulados: "Simulados e treino de prova",
  final: "Revisão final"
};

export const TYPE_LABELS = {
  estudo: "Recuperação",
  aplicacao: "Aplicação",
  desafio: "Desafio",
  exame: "Itens de exame",
  revisao: "Revisão espaçada",
  misto: "Treino misto",
  miniteste: "Mini-teste",
  simulado: "Simulado",
  correcao: "Correção do simulado",
  erros: "Caderno de erros",
  final: "Revisão final",
  vespera: "Véspera do exame"
};

const CATS = ["consolidacao", "misto", "avaliacao", "erros"];

// ---------------------------------------------------------
// Validação
// ---------------------------------------------------------

/**
 * Valida a configuração do plano.
 * @returns {{ok:boolean, errors:{field:string,message:string}[]}}
 */
export function validateInput(input, { today = D.todayISO(), allowPastStart = false, cfg = CONFIG } = {}) {
  const errors = [];
  const P = cfg.planning;
  const add = (field, message) => errors.push({ field, message });

  if (!D.isISODate(input.startDate)) add("startDate", "Indica a data de início do estudo.");
  if (!D.isISODate(input.examDate)) add("examDate", "Indica a data do exame.");

  if (D.isISODate(input.startDate) && D.isISODate(input.examDate)) {
    if (!allowPastStart && input.startDate < today) add("startDate", "A data de início não pode ser anterior a hoje.");
    if (input.examDate <= input.startDate) add("examDate", "A data do exame tem de ser posterior à data de início.");
    else if (D.diffDays(input.startDate, input.examDate) > P.maxPlanDays)
      add("examDate", `O planeador aceita no máximo ${P.maxPlanDays} dias entre o início e o exame.`);
    if (input.examDate <= today) add("examDate", "A data do exame tem de ser futura.");
  }

  const days = input.days || {};
  const used = Object.entries(days).filter(([, m]) => Number(m) > 0);
  if (!used.length) add("days", "Escolhe pelo menos um dia da semana para estudar.");
  for (const [wd, m] of used) {
    const n = Number(m);
    if (!Number.isFinite(n) || n < P.minSessionMin || n > P.maxDayMin)
      add("days", `O tempo de estudo por dia tem de estar entre ${P.minSessionMin} e ${P.maxDayMin} minutos (dia ${wd}).`);
  }

  const units = activeUnits(input.optional || "");
  for (const u of units) {
    const r = Number((input.ratings || {})[u.id]);
    if (!(r >= 1 && r <= 5 && Number.isInteger(r))) { add("ratings", "Indica o teu nível de confiança em todos os temas."); break; }
  }

  if (input.goal !== null && input.goal !== undefined && input.goal !== "") {
    const g = Number(input.goal);
    if (!Number.isFinite(g) || g < 0 || g > 20) add("goal", "O objetivo deve estar entre 0 e 20 valores (ou fica em branco).");
  }

  // Há pelo menos um dia de estudo no intervalo?
  if (!errors.length) {
    const days2 = studyDays(input.startDate, input.examDate, days);
    if (!days2.length) add("days", "Não há nenhum dia de estudo entre a data de início e o exame com os dias escolhidos.");
  }
  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------
// Utilitários de calendário
// ---------------------------------------------------------

/** Divide os minutos de um dia em sessões de no máximo maxS (múltiplos de 5). */
export function splitDay(min, maxS = CONFIG.planning.maxSessionMin) {
  min = Math.floor(min / 5) * 5;
  if (min <= 0) return [];
  if (min <= maxS) return [min];
  const n = Math.ceil(min / maxS);
  const base = Math.floor(min / n / 5) * 5;
  const out = Array(n).fill(base);
  let rest = min - base * n;
  for (let i = 0; rest > 0; i = (i + 1) % n) { out[i] += 5; rest -= 5; }
  return out;
}

/** Datas de estudo (início inclusive, exame exclusive) com minutos > 0. */
export function studyDays(startDate, examDate, days) {
  const out = [];
  for (let d = startDate; d < examDate; d = D.addDays(d, 1)) {
    const m = Number(days[D.weekday(d)] || 0);
    if (m > 0) out.push(d);
  }
  return out;
}

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** Datas de início de cada fase. */
export function computePhases(startDate, examDate) {
  const total = D.diffDays(startDate, examDate);
  const finalDays = clamp(Math.round(total * 0.08), Math.min(2, total), 7);
  const simDays = clamp(Math.round(total * 0.30), Math.min(7, total), 42);
  const mixDays = clamp(Math.round(total * 0.55), Math.min(14, total), 84);
  const at = n => { const d = D.addDays(examDate, -n); return d < startDate ? startDate : d; };
  return {
    totalDays: total,
    mixStart: at(Math.max(mixDays, simDays)),
    simStart: at(Math.max(simDays, finalDays)),
    finalStart: at(finalDays)
  };
}

export function phaseOf(date, phases) {
  if (date >= phases.finalStart) return "final";
  if (date >= phases.simStart) return "simulados";
  if (date >= phases.mixStart) return "misto";
  return "consolidacao";
}

// ---------------------------------------------------------
// Prioridades
// ---------------------------------------------------------

export function unitScore(unit, rating, { behind = false, cfg = CONFIG } = {}) {
  const need = cfg.planning.needByRating[rating] ?? 0.55;
  const focus = behind && rating >= 4 ? 0.5 : 1;
  return unit.weight * need * focus;
}

/** Unidades ordenadas da mais prioritária para a menos prioritária. */
export function priorityUnits(ratings, optional = "", opts = {}) {
  return activeUnits(optional)
    .map(u => ({ unit: u, rating: Number(ratings[u.id]) || 3, score: unitScore(u, Number(ratings[u.id]) || 3, opts) }))
    .sort((a, b) => b.score - a.score || a.rating - b.rating);
}

// ---------------------------------------------------------
// Filas de exercícios
// ---------------------------------------------------------

function buildQueue(unit, rating, consumed, cfg) {
  const start = cfg.planning.startLevelByRating[rating] ?? 1;
  const main = [], desafio = [];
  for (const fid of unit.fichas) {
    const total = FICHAS[fid].levels.reduce((a, b) => a + b, 0);
    for (let n = 1; n <= total; n++) {
      const level = levelOfExercise(fid, n);
      if (level < start) continue;
      const item = { fichaId: fid, n, level, used: consumed.has(fid + "#" + n) };
      (level === 4 && start < 4 ? desafio : main).push(item);
    }
  }
  return main.concat(desafio);
}

function exKey(e) { return e.fichaId + "#" + e.n; }

/** Descreve uma lista de exercícios agrupada por ficha: "exercícios 1 a 4 e 6". */
export function describeExercises(list) {
  const byF = new Map();
  for (const e of list) {
    if (!byF.has(e.fichaId)) byF.set(e.fichaId, []);
    byF.get(e.fichaId).push(e);
  }
  const parts = [];
  for (const [fid, arr] of byF) {
    const ns = arr.map(e => e.n).sort((a, b) => a - b);
    const ranges = [];
    let s = ns[0], p = ns[0];
    for (let i = 1; i <= ns.length; i++) {
      if (i < ns.length && ns[i] === p + 1) { p = ns[i]; continue; }
      ranges.push(s === p ? `${s}` : `${s} a ${p}`);
      s = p = ns[i];
    }
    const lv = [...new Set(arr.map(e => e.level))].sort();
    const lvTxt = lv.length === 1 ? `nível ${LEVEL_ROMAN[lv[0]]}` : `níveis ${LEVEL_ROMAN[lv[0]]}–${LEVEL_ROMAN[lv[lv.length - 1]]}`;
    const exTxt = ns.length === 1 ? `exercício ${ranges[0]}` : `exercícios ${joinPt(ranges)}`;
    parts.push({ fichaId: fid, text: `${fichaLabel(fid)}: ${exTxt} (${lvTxt})`, level: lv[0], count: ns.length });
  }
  return parts;
}

function joinPt(arr) {
  if (arr.length <= 1) return arr.join("");
  return arr.slice(0, -1).join(", ") + " e " + arr[arr.length - 1];
}

// ---------------------------------------------------------
// Geração do plano
// ---------------------------------------------------------

/**
 * Gera (ou recalcula) o plano.
 * @param {object} input  { startDate, examDate, days:{0..6:min}, ratings:{unitId:1..5}, optional, goal }
 * @param {object} opts   { today, history: tarefas do plano anterior (para recalcular), generation }
 */
export function generatePlan(input, { today = D.todayISO(), history = null, generation = 1, cfg = CONFIG } = {}) {
  const P = cfg.planning;
  const units = activeUnits(input.optional || "");
  const ratings = input.ratings;
  const days = normalizeDays(input.days);

  // --- Histórico (recalcular) ---
  const kept = (history || []).filter(t => t.done).map(t => ({ ...t }));
  const isRecalc = Array.isArray(history);
  const fromDate = isRecalc ? (today > input.startDate ? today : input.startDate) : input.startDate;
  const pastDue = (history || []).filter(t => t.date < fromDate);
  const missed = pastDue.filter(t => !t.done);
  const behind = isRecalc && pastDue.length >= 4 && missed.length / pastDue.length > 0.4;

  const consumed = new Set();
  for (const t of kept) for (const k of t.exercises || []) consumed.add(k);

  const phases = computePhases(input.startDate, input.examDate);

  // --- Estado por unidade ---
  const state = new Map();
  for (const u of units) {
    const rating = Number(ratings[u.id]);
    state.set(u.id, {
      unit: u, rating, score: unitScore(u, rating, { behind, cfg }),
      queue: buildQueue(u, rating, consumed, cfg),
      sessions: 0, lastStudy: null, reviewsDone: 0, reviewDue: null,
      theoryDone: false, target: 0, actual: 0, mixTarget: 0, mixActual: 0, examItemSessions: 0
    });
  }
  // Semear o estado com as tarefas já concluídas.
  let mockIndex = 0;
  for (const t of kept.slice().sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot))) {
    for (const uid of t.unitIds || []) {
      const s = state.get(uid);
      if (!s) continue;
      if (t.category === "consolidacao" && t.type !== "revisao" && t.type !== "final") {
        s.sessions++; s.lastStudy = t.date; s.theoryDone = s.theoryDone || !!t.theory;
        s.reviewDue = D.addDays(t.date, P.reviewIntervalsDays[Math.min(s.reviewsDone, P.reviewIntervalsDays.length - 1)]);
      } else if (t.type === "revisao") {
        s.reviewsDone++;
        s.reviewDue = s.reviewsDone < P.reviewIntervalsDays.length ? D.addDays(t.date, P.reviewIntervalsDays[s.reviewsDone]) : null;
      } else if (t.category === "misto") s.sessions = Math.max(s.sessions, 1);
    }
    if (t.type === "simulado") mockIndex = Math.max(mockIndex, t.mockIndex || 0);
  }

  // Minutos já ocupados por tarefas concluídas em dias futuros.
  const keptByDay = new Map();
  for (const t of kept) if (t.date >= fromDate) keptByDay.set(t.date, (keptByDay.get(t.date) || 0) + t.minutes);

  const allDays = studyDays(fromDate, input.examDate, days);
  const lastStudyDay = allDays[allDays.length - 1];
  const hasVespera = allDays.length > 3;

  // Sessões disponíveis em cada dia (para saber se ainda há tempo de terminar
  // e corrigir um simulado antes da véspera).
  const dayCap = d => Number(days[D.weekday(d)]) - (keptByDay.get(d) || 0);
  const sessionsOnDay = d => (dayCap(d) < P.minSessionMin ? 0 : splitDay(dayCap(d), P.maxSessionMin).filter(x => x >= P.minSessionMin).length);
  const sessionsAfterDay = new Map();
  {
    let acc = 0;
    for (let i = allDays.length - 1; i >= 0; i--) {
      sessionsAfterDay.set(allDays[i], acc);
      if (!(hasVespera && allDays[i] === lastStudyDay)) acc += sessionsOnDay(allDays[i]);
    }
  }

  const target = { consolidacao: 0, misto: 0, avaliacao: 0, erros: 0 };
  const actual = { consolidacao: 0, misto: 0, avaliacao: 0, erros: 0 };
  let reviewMin = 0, consMin = 0;
  let doneSessions = kept.length;
  let avalDone = kept.some(t => t.category === "avaliacao");
  let pendingParts = null;          // { mockIndex, part, parts, partMin }
  let pendingCorrection = null;     // mockIndex
  // Recalcular a meio de um simulado: continua nas partes que faltam;
  // simulado terminado sem correção: a correção vem primeiro.
  if (mockIndex > 0) {
    const doneParts = kept.filter(t => t.type === "simulado" && t.mockIndex === mockIndex);
    const lastPart = Math.max(...doneParts.map(t => t.part || 1));
    const parts = doneParts[0].parts || 1;
    const corrected = kept.some(t => t.type === "correcao" && t.mockIndex === mockIndex);
    if (lastPart < parts) pendingParts = { mockIndex, part: lastPart + 1, parts, partMin: Math.max(...doneParts.map(t => t.minutes)) };
    else if (!corrected) pendingCorrection = mockIndex;
  }
  let lastUnitId = null;
  let mixCount = 0;
  let finalCount = 0;
  let fullMockPossible = false;

  const tasks = [];
  let seq = 0;
  const newId = (date) => `g${generation}-${date}-${++seq}`;

  for (const date of allDays) {
    let cap = Number(days[D.weekday(date)]) - (keptByDay.get(date) || 0);
    if (cap < P.minSessionMin) continue;
    if (cap >= P.fullMockMinDayMin) fullMockPossible = true;
    const phase = phaseOf(date, phases);
    const w = P.phaseWeights[phase];
    let slot = 0;
    const push = (t) => { t.id = newId(date); t.date = date; t.slot = slot++; t.phase = phase; t.done = false; tasks.push(t); doneSessions++; };

    // Véspera: uma só sessão leve.
    if (date === lastStudyDay && hasVespera) {
      const m = Math.min(cap, 45);
      push(makeVespera(m, state));
      for (const c of CATS) target[c] += w[c] * m;
      actual.erros += m;
      continue;
    }

    // Simulado completo de uma vez, se o dia tiver tempo e a avaliação estiver em défice.
    if (phase === "simulados" && !pendingParts && pendingCorrection === null && cap >= P.fullMockMinDayMin) {
      const len = cfg.exam.durationMin;
      const after = splitDay(cap - len, P.maxSessionMin).filter(x => x >= P.minSessionMin).length + sessionsAfterDay.get(date);
      if (after >= 1 && target.avaliacao + w.avaliacao * len - actual.avaliacao > 0) {
        for (const c of CATS) target[c] += w[c] * len;
        mockIndex++;
        push(makeMock({ mockIndex, part: 1, parts: 1, minutes: len }, cfg));
        actual.avaliacao += len; avalDone = true;
        pendingCorrection = mockIndex;
        cap -= len;
      }
    }

    const lens = splitDay(cap, P.maxSessionMin).filter(x => x >= P.minSessionMin);
    for (let li = 0; li < lens.length; li++) {
      const len = lens[li];
      const sessionsLeft = lens.length - li + sessionsAfterDay.get(date); // inclui a atual
      for (const c of CATS) target[c] += w[c] * len;

      // 1) Partes de um simulado em curso.
      if (pendingParts) {
        const pm = Math.min(len, pendingParts.partMin);
        push(makeMock({ mockIndex: pendingParts.mockIndex, part: pendingParts.part, parts: pendingParts.parts, minutes: pm }, cfg));
        actual.avaliacao += pm;
        if (pendingParts.part === pendingParts.parts) { pendingCorrection = pendingParts.mockIndex; pendingParts = null; }
        else pendingParts.part++;
        continue;
      }
      // 2) Correção logo a seguir ao simulado.
      if (pendingCorrection !== null) {
        push(makeCorrection(pendingCorrection, len));
        actual.erros += len; pendingCorrection = null;
        continue;
      }

      // 3) Categoria com maior défice entre as elegíveis.
      const studied = [...state.values()].filter(s => s.sessions >= 1);
      const known = [...state.values()].filter(s => s.sessions >= 1 || s.rating >= 3);
      const elig = {
        consolidacao: true,
        misto: phase !== "final" && known.length >= 2,
        avaliacao: phase === "simulados" ? true : (phase === "final" ? len >= 20 : studied.some(s => s.sessions >= 2) || known.some(s => s.rating >= 4 && s.sessions >= 1)),
        erros: doneSessions >= 3 || avalDone
      };
      let cat = "consolidacao", best = -Infinity;
      for (const c of CATS) {
        if (!elig[c]) continue;
        const def = target[c] - actual[c];
        if (def > best + 1e-9) { best = def; cat = c; }
      }

      if (cat === "avaliacao" && phase === "simulados" && sessionsLeft >= Math.ceil(cfg.exam.durationMin / len) + 1) {
        mockIndex++;
        const parts = Math.ceil(cfg.exam.durationMin / len);
        const partMin = Math.ceil(cfg.exam.durationMin / parts / 5) * 5;
        const pm = Math.min(len, partMin);
        push(makeMock({ mockIndex, part: 1, parts, minutes: pm }, cfg));
        actual.avaliacao += pm; avalDone = true;
        if (parts > 1) pendingParts = { mockIndex, part: 2, parts, partMin };
        else pendingCorrection = mockIndex;
        continue;
      }
      if (cat === "avaliacao") {
        const t = makeMiniTest(len, state, phase);
        if (t) { push(t); actual.avaliacao += len; avalDone = true; continue; }
        cat = "consolidacao";
      }
      if (cat === "erros") {
        push(makeErrorsSession(len, phase));
        actual.erros += len;
        continue;
      }
      if (cat === "misto") {
        mixCount++;
        const t = makeMixed(len, state, phase, mixCount, P);
        push(t); actual.misto += len;
        continue;
      }

      // Consolidação: revisão espaçada (se houver revisões em atraso) ou trabalho novo.
      if (phase === "final") {
        push(makeFinalReview(len, state, finalCount++));
        actual.consolidacao += len; consMin += len;
        continue;
      }
      const due = [...state.values()].filter(s => s.reviewDue && s.reviewDue <= date).sort((a, b) => a.reviewDue.localeCompare(b.reviewDue));
      if (due.length && reviewMin + len <= P.maxReviewShare * (consMin + len) + 1e-9) {
        const chosen = due.slice(0, len >= 40 ? 2 : 1);
        push(makeReview(len, chosen));
        for (const s of chosen) {
          s.reviewsDone++;
          s.reviewDue = s.reviewsDone < P.reviewIntervalsDays.length ? D.addDays(date, P.reviewIntervalsDays[s.reviewsDone]) : null;
        }
        reviewMin += len; consMin += len; actual.consolidacao += len;
        continue;
      }
      const s = pickUnit(state, len, lastUnitId);
      const t = makeStudy(len, s, date, P);
      push(t);
      lastUnitId = s.unit.id;
      consMin += len; actual.consolidacao += len;
    }
  }

  // Simulado em partes que não chegou a terminar antes do exame: corta-se o
  // simulado incompleto para não deixar tarefas sem sentido.
  if (pendingParts) {
    const idx = pendingParts.mockIndex;
    for (let i = tasks.length - 1; i >= 0; i--) {
      const t = tasks[i];
      if (t.type === "simulado" && t.mockIndex === idx) {
        Object.assign(t, makeMiniTestFallback(t.minutes));
      }
    }
  }

  const allTasks = kept.concat(tasks).sort((a, b) => (a.date === b.date ? a.slot - b.slot : a.date.localeCompare(b.date)));
  const weeks = buildWeeks(allTasks, input.examDate);
  const meta = buildMeta({ input, tasks: allTasks, newTasks: tasks, phases, state, fullMockPossible, missed, behind, fromDate, cfg });

  return {
    generation, generatedAt: new Date().toISOString(), fromDate,
    examDate: input.examDate, startDate: input.startDate,
    phases, tasks: allTasks, weeks, meta
  };
}

function normalizeDays(days) {
  const out = {};
  for (let i = 0; i < 7; i++) out[i] = Math.max(0, Number((days || {})[i]) || 0);
  return out;
}

function pickUnit(state, len, lastUnitId) {
  const all = [...state.values()];
  const ready = all.filter(s => s.unit.requires.every(r => {
    const rs = state.get(r);
    return !rs || rs.rating >= 3 || rs.sessions >= 1;
  }));
  const pool = ready.length ? ready : all;
  const totalScore = pool.reduce((a, s) => a + s.score, 0) || 1;
  for (const s of pool) s.target += (s.score / totalScore) * len;
  let best = null, bestDef = -Infinity;
  for (const s of pool) {
    let def = s.target - s.actual;
    if (s.unit.id === lastUnitId && pool.length > 1) def -= len; // evita o mesmo tema seguido
    if (def > bestDef) { bestDef = def; best = s; }
  }
  best.actual += len;
  return best;
}

// ---------------------------------------------------------
// Construtores de tarefas
// ---------------------------------------------------------

function nextExercises(s, budget, P, minLevel = 1) {
  const out = [];
  let used = 0;
  for (const e of s.queue) {
    if (e.used || e.level < minLevel) continue;
    const m = P.minutesPerExercise[e.level];
    if (out.length && used + m > budget) break;
    if (!out.length && m > budget * 1.15) break;
    e.used = true; out.push(e); used += m;
  }
  return { list: out, minutes: used };
}

function fichaResources(list) {
  const seen = new Set(), out = [];
  for (const e of list) {
    if (seen.has(e.fichaId)) continue;
    seen.add(e.fichaId);
    out.push({ kind: "ficha", label: fichaLabel(e.fichaId), url: fichaLevelUrl(e.fichaId, e.level) });
  }
  return out;
}

const pastExamsRes = () => ({ kind: "oficial", label: EXTERNAL.pastExams.label, url: EXTERNAL.pastExams.url, note: EXTERNAL.pastExams.note });

function makeStudy(len, s, date, P) {
  const u = s.unit;
  let theory = 0;
  const steps = [];
  if (!s.theoryDone && s.rating <= 2 && len >= 25) {
    theory = len >= 45 ? 15 : 10;
    steps.push(`Revê a teoria do tema durante ${theory} min (caderno, manual ou resumo): definições, propriedades e fórmulas que aparecem nos exercícios.`);
    s.theoryDone = true;
  }
  const { list } = nextExercises(s, len - theory, P);
  s.sessions++; s.lastStudy = date;
  const iv = P.reviewIntervalsDays[Math.min(s.reviewsDone, P.reviewIntervalsDays.length - 1)];
  const newDue = D.addDays(date, iv);
  s.reviewDue = s.reviewDue && s.reviewDue < newDue ? s.reviewDue : newDue;

  if (!list.length) {
    s.examItemSessions++;
    return {
      category: "consolidacao", type: "exame", unitIds: [u.id], minutes: len, theory: theory > 0,
      title: `${TYPE_LABELS.exame} · ${u.short}`,
      objective: `Aplicar ${u.name.toLowerCase()} em itens ao nível do exame.`,
      activity: [...steps,
        `Já trabalhaste os exercícios das fichas deste tema. Resolve itens de exames nacionais anteriores (prova 635) sobre ${u.name.toLowerCase()}.`,
        "Corrige cada resposta com os critérios de classificação oficiais e regista os erros no caderno de erros."],
      criterion: "Resolveste e corrigiste pelo menos 3 itens de exame do tema.",
      resources: [pastExamsRes()], exercises: []
    };
  }
  const maxLevel = Math.max(...list.map(e => e.level));
  const minLevel = Math.min(...list.map(e => e.level));
  const type = maxLevel === 4 && minLevel >= 3 ? "desafio" : (minLevel >= 3 || maxLevel >= 3 && minLevel >= 2 ? "aplicacao" : "estudo");
  const desc = describeExercises(list);
  const objective = {
    estudo: `Recuperar as bases de ${u.name.toLowerCase()}.`,
    aplicacao: `Aplicar ${u.name.toLowerCase()} em exercícios de dificuldade crescente.`,
    desafio: `Resolver problemas de maior exigência sobre ${u.name.toLowerCase()}.`
  }[type];
  return {
    category: "consolidacao", type, unitIds: [u.id], minutes: len, theory: theory > 0,
    title: `${TYPE_LABELS[type]} · ${u.short}`,
    objective,
    activity: [...steps,
      ...desc.map(d => `Resolve: ${d.text}. Tenta sempre antes de abrir a resolução.`),
      "Corrige cada exercício com a resolução da ficha e regista no caderno de erros o que falhou."],
    criterion: `Resolveste e corrigiste os ${list.length} exercício${list.length > 1 ? "s" : ""} indicados.`,
    resources: fichaResources(list), exercises: list.map(exKey)
  };
}

function makeReview(len, chosen) {
  const names = joinPt(chosen.map(s => s.unit.short));
  return {
    category: "consolidacao", type: "revisao", unitIds: chosen.map(s => s.unit.id), minutes: len,
    title: `${TYPE_LABELS.revisao} · ${names}`,
    objective: `Consolidar o que já estudaste de ${names} antes que se esqueça.`,
    activity: [
      "Sem consultar nada, escreve numa folha as ideias, fórmulas e passos de resolução principais do tema.",
      "Compara com os teus apontamentos e completa o que faltou.",
      "Refaz 2 ou 3 exercícios já resolvidos em que tiveste dificuldades (vê o caderno de erros), sem olhar para a resolução.",
      "Porquê repetir: recordar de memória, com intervalos, é uma das formas mais eficazes de fixar a matéria."
    ],
    criterion: "Fizeste o resumo de memória e refizeste os exercícios sem consultar a resolução.",
    resources: chosen.flatMap(s => s.unit.fichas.slice(0, 1).map(f => ({ kind: "ficha", label: fichaLabel(f), url: FICHAS[f].url }))),
    exercises: []
  };
}

function makeMixed(len, state, phase, mixCount, P) {
  const known = [...state.values()].filter(s => s.sessions >= 1 || s.rating >= 3);
  const k = Math.min(len <= 30 ? 2 : 3, known.length);
  const tot = known.reduce((a, s) => a + Math.sqrt(s.score), 0) || 1;
  for (const s of known) s.mixTarget += (Math.sqrt(s.score) / tot) * len;
  const chosen = known.slice().sort((a, b) => (b.mixTarget - b.mixActual) - (a.mixTarget - a.mixActual)).slice(0, k);
  const per = len / chosen.length;
  for (const s of chosen) s.mixActual += per;
  const names = joinPt(chosen.map(s => s.unit.short));
  const useExams = phase !== "consolidacao" && mixCount % 2 === 0;

  if (!useExams) {
    const all = [];
    const noEx = [];
    for (const s of chosen) {
      const { list } = nextExercises(s, per, P, 2);
      if (list.length) all.push(...list); else noEx.push(s);
    }
    if (all.length) {
      const desc = describeExercises(all);
      const act = [
        "Resolve os exercícios alternando os temas (não faças todos os do mesmo tema seguidos): identificar o método é parte do treino.",
        ...desc.map(d => `${d.text}.`)
      ];
      if (noEx.length) act.push(`Para ${joinPt(noEx.map(s => s.unit.short))}, resolve 1 ou 2 itens de exames anteriores sobre o tema.`);
      act.push("Corrige no fim e regista os erros no caderno de erros.");
      return {
        category: "misto", type: "misto", unitIds: chosen.map(s => s.unit.id), minutes: len,
        title: `${TYPE_LABELS.misto} · ${names}`,
        objective: "Treinar a escolha do método certo quando os temas aparecem misturados, como no exame.",
        activity: act,
        criterion: "Resolveste os exercícios alternando temas e corrigiste-os todos.",
        resources: fichaResources(all).concat(noEx.length ? [pastExamsRes()] : []),
        exercises: all.map(exKey)
      };
    }
  }
  return {
    category: "misto", type: "misto", unitIds: chosen.map(s => s.unit.id), minutes: len,
    title: `${TYPE_LABELS.misto} com itens de exame · ${names}`,
    objective: "Treinar itens de exame de vários temas, com tempo controlado.",
    activity: [
      `Numa prova 635 de um ano anterior, resolve os itens sobre ${names} (cerca de ${Math.max(2, Math.round(len / 12))} itens).`,
      "Controla o tempo: aponta quantos minutos demoraste em cada item.",
      "Corrige com os critérios de classificação oficiais e regista os erros no caderno de erros."
    ],
    criterion: "Resolveste e corrigiste os itens, com o tempo de cada um registado.",
    resources: [pastExamsRes()], exercises: []
  };
}

function makeMiniTest(len, state, phase) {
  const cands = [...state.values()].filter(s => s.sessions >= 1)
    .sort((a, b) => (a.miniTests || 0) - (b.miniTests || 0) || b.score - a.score || b.sessions - a.sessions);
  if (!cands.length) return null;
  const chosen = cands.slice(0, 2);
  for (const s of chosen) s.miniTests = (s.miniTests || 0) + 1;
  const names = joinPt(chosen.map(s => s.unit.short));
  const m = phase === "final" ? Math.min(len, 45) : len;
  const work = Math.max(10, m - 10);
  return {
    category: "avaliacao", type: "miniteste", unitIds: chosen.map(s => s.unit.id), minutes: m,
    title: `${TYPE_LABELS.miniteste} · ${names}`,
    objective: "Verificar, em condições de prova, o que já consegues fazer sozinho.",
    activity: [
      `Escolhe 3 ou 4 itens de exames anteriores sobre ${names} que ainda não tenhas resolvido.`,
      `Resolve-os em ${work} min cronometrados, sem consultar nada (só o formulário da prova).`,
      "Usa o tempo restante para corrigir com os critérios oficiais e regista os erros no caderno de erros."
    ],
    criterion: "Fizeste o mini-teste dentro do tempo e corrigiste-o com os critérios.",
    resources: [pastExamsRes()], exercises: []
  };
}

function makeMiniTestFallback(minutes) {
  return {
    category: "avaliacao", type: "miniteste", unitIds: [], minutes, part: undefined, parts: undefined, mockIndex: undefined,
    title: `${TYPE_LABELS.miniteste} · itens de vários temas`,
    objective: "Treinar itens de exame com tempo controlado.",
    activity: [
      `Resolve itens de uma prova 635 anterior durante ${Math.max(10, minutes - 10)} min cronometrados.`,
      "Corrige com os critérios oficiais e regista os erros."
    ],
    criterion: "Resolveste e corrigiste os itens dentro do tempo.",
    resources: [pastExamsRes()], exercises: []
  };
}

function makeMock({ mockIndex, part, parts, minutes }, cfg) {
  const nc = cfg.products.notacerta;
  const resources = [pastExamsRes()];
  if (nc.enabled && mockIndex <= nc.examsIncluded)
    resources.push({ kind: "produto", product: "notacerta", label: `NotaCerta — exame-modelo ${mockIndex} com correção comentada (${nc.price})`, url: nc.checkoutUrl });
  const full = parts === 1;
  const title = full ? `${TYPE_LABELS.simulado} n.º ${mockIndex} (prova completa)` : `${TYPE_LABELS.simulado} n.º ${mockIndex} · parte ${part} de ${parts}`;
  const activity = full ? [
    `Resolve uma prova completa em ${cfg.exam.durationMin} minutos seguidos, como no dia do exame: sem telemóvel, só com o material permitido e o formulário da prova.`,
    "Usa uma prova 635 de um ano anterior que ainda não tenhas feito ou um exame-modelo.",
    "Não corrijas ainda: a correção é a sessão seguinte.",
    "É a única sessão mais longa do plano, porque reproduz a duração real da prova."
  ] : [
    `Resolve a parte ${part} de ${parts} de uma prova completa (cerca de ${Math.round(100 / parts)}% dos itens, pela ordem do enunciado), em ${minutes} min cronometrados.`,
    part === 1 ? "Escolhe uma prova 635 de um ano anterior que ainda não tenhas feito ou um exame-modelo, e usa a mesma prova em todas as partes." : "Continua a mesma prova onde paraste.",
    "Sem consultar resoluções. Guarda as respostas: a correção é feita no fim da última parte."
  ];
  return {
    category: "avaliacao", type: "simulado", unitIds: [], minutes, mockIndex, part, parts,
    title, objective: "Treinar a prova completa: gestão do tempo, escolha dos itens e resistência.",
    activity, criterion: full ? "Terminaste a prova dentro dos 150 minutos." : `Resolveste a parte ${part} dentro do tempo.`,
    resources, exercises: []
  };
}

function makeCorrection(mockIndex, len) {
  return {
    category: "erros", type: "correcao", unitIds: [], minutes: len, mockIndex,
    title: `${TYPE_LABELS.correcao} n.º ${mockIndex}`,
    objective: "Transformar os erros do simulado em pontos a trabalhar.",
    activity: [
      "Corrige o simulado com os critérios de classificação (os da prova oficial ou os do exame-modelo) e calcula a pontuação.",
      "Para cada item com perda de pontos, regista no caderno de erros: tema, tipo de erro e o que devias ter feito.",
      "Identifica os 2 temas onde perdeste mais pontos e, se for o caso, atualiza a tua confiança nesses temas e recalcula o plano."
    ],
    criterion: "Corrigiste a prova toda e registaste os erros no caderno de erros.",
    resources: [pastExamsRes()], exercises: []
  };
}

function makeErrorsSession(len, phase) {
  return {
    category: "erros", type: "erros", unitIds: [], minutes: len,
    title: phase === "final" ? `${TYPE_LABELS.erros} · revisão final` : TYPE_LABELS.erros,
    objective: "Rever os erros registados para não os repetir.",
    activity: [
      "Abre o separador Caderno de erros e filtra os registos por rever.",
      "Para cada erro, refaz o exercício sem ver a resolução e escreve em uma frase o que vais fazer de diferente.",
      "Marca como revisto quando o resolveres bem. Se não tiveres registos, revê os exercícios em que demoraste mais."
    ],
    criterion: "Refizeste os exercícios dos erros por rever e atualizaste o estado de cada registo.",
    resources: [], exercises: []
  };
}

function makeFinalReview(len, state, n = 0) {
  const ranked = [...state.values()].sort((a, b) => b.score - a.score).slice(0, 6);
  const off = (n * 2) % Math.max(1, ranked.length);
  const top = ranked.slice(off, off + 2).length === 2 ? ranked.slice(off, off + 2) : ranked.slice(0, 2);
  const names = joinPt(top.map(s => s.unit.short));
  return {
    category: "consolidacao", type: "final", unitIds: top.map(s => s.unit.id), minutes: len,
    title: `${TYPE_LABELS.final} · ${names}`,
    objective: "Rever sem matéria nova: consolidar os temas prioritários.",
    activity: [
      `Revê os resumos e os exercícios-chave de ${names}.`,
      "Revê o formulário da prova: o que lá está e, sobretudo, o que não está e tens de saber.",
      "Refaz 2 exercícios já resolvidos destes temas, sem consultar. Não comeces matéria nova."
    ],
    criterion: "Revês os dois temas e o formulário sem abrir matéria nova.",
    resources: [{ kind: "oficial", label: EXTERNAL.infoProva.label, url: EXTERNAL.infoProva.url }],
    exercises: []
  };
}

function makeVespera(minutes, state) {
  return {
    category: "erros", type: "vespera", unitIds: [], minutes,
    title: TYPE_LABELS.vespera,
    objective: "Chegar ao exame descansado e com o essencial fresco.",
    activity: [
      "Revisão leve: relê o caderno de erros e o formulário. Não resolvas provas completas.",
      "Prepara o material (identificação, canetas, calculadora permitida) e confirma a hora e o local da prova.",
      "Dorme bem. O descanso conta tanto como mais uma hora de estudo."
    ],
    criterion: "Material preparado e revisão leve feita.",
    resources: [], exercises: []
  };
}

// ---------------------------------------------------------
// Semanas, objetivos e indicadores
// ---------------------------------------------------------

export function buildWeeks(tasks, examDate) {
  const map = new Map();
  for (const t of tasks) {
    const wk = D.mondayOf(t.date);
    if (!map.has(wk)) map.set(wk, []);
    map.get(wk).push(t);
  }
  const keys = [...map.keys()].sort();
  return keys.map((wk, i) => {
    const ts = map.get(wk);
    const minutes = ts.reduce((a, t) => a + t.minutes, 0);
    const phaseCount = {};
    for (const t of ts) phaseCount[t.phase] = (phaseCount[t.phase] || 0) + t.minutes;
    const phase = Object.entries(phaseCount).sort((a, b) => b[1] - a[1])[0][0];
    const unitMin = {};
    for (const t of ts) if (t.category === "consolidacao" && t.type !== "final")
      for (const u of t.unitIds) unitMin[u] = (unitMin[u] || 0) + t.minutes / t.unitIds.length;
    const topUnits = Object.entries(unitMin).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => unitById(id)?.short).filter(Boolean);
    const obj = [];
    if (topUnits.length) obj.push(`Consolidar ${joinPt(topUnits)}.`);
    const mixN = ts.filter(t => t.category === "misto").length;
    if (mixN) obj.push(`${mixN} ${mixN > 1 ? "sessões" : "sessão"} de treino misto.`);
    const mocks = [...new Set(ts.filter(t => t.type === "simulado").map(t => t.mockIndex))];
    if (mocks.length) obj.push(`Fazer e corrigir o simulado n.º ${joinPt(mocks.map(String))}.`);
    const mini = ts.filter(t => t.type === "miniteste").length;
    if (mini) obj.push(`${mini} mini-teste${mini > 1 ? "s" : ""} cronometrado${mini > 1 ? "s" : ""}.`);
    if (ts.some(t => t.type === "erros" || t.type === "correcao")) obj.push("Rever o caderno de erros.");
    if (phase === "final") obj.push("Revisão final, sem matéria nova.");
    return { weekStart: wk, index: i + 1, phase, minutes, taskCount: ts.length, objectives: obj };
  });
}

function buildMeta({ input, tasks, newTasks, phases, state, fullMockPossible, missed, behind, fromDate, cfg }) {
  const P = cfg.planning;
  const totalMinutes = tasks.reduce((a, t) => a + t.minutes, 0);
  const categoryMinutes = { consolidacao: 0, misto: 0, avaliacao: 0, erros: 0 };
  for (const t of tasks) categoryMinutes[t.category] += t.minutes;
  const daysLeft = D.diffDays(fromDate, input.examDate);
  const weeksLeft = daysLeft / 7;
  const totalWeeks = D.diffDays(input.startDate, input.examDate) / 7;
  const intensive = weeksLeft < P.intensiveBelowWeeks;
  const mocks = [...new Set(tasks.filter(t => t.type === "simulado").map(t => t.mockIndex))];
  const firstMock = tasks.find(t => t.type === "simulado");
  const unitsCovered = new Set();
  for (const t of tasks) if (t.category === "consolidacao" || t.category === "misto") for (const u of t.unitIds) unitsCovered.add(u);
  const notCovered = [...state.values()].filter(s => !unitsCovered.has(s.unit.id)).map(s => s.unit.short);
  const weeklyMin = Object.values(normalizeDays(input.days)).reduce((a, b) => a + b, 0);

  const warnings = [];
  if (intensive) warnings.push({ level: "info", text: `Faltam cerca de ${Math.max(1, Math.round(weeksLeft))} semana${Math.round(weeksLeft) === 1 ? "" : "s"} para o exame: a preparação será mais intensiva. O plano dá prioridade aos temas onde tens menos confiança e chega mais cedo ao treino de prova.` });
  if (daysLeft < 14) warnings.push({ level: "warn", text: "Com menos de duas semanas, não é realista rever toda a matéria. O plano concentra-se nos temas prioritários, em itens de exame e na revisão de erros." });
  if (weeklyMin < 120) warnings.push({ level: "warn", text: "Tens menos de 2 horas de estudo por semana. Se conseguires mais tempo, atualiza a disponibilidade e recalcula o plano." });
  if (notCovered.length) warnings.push({ level: "info", text: `Sem sessão dedicada neste plano (por falta de tempo): ${joinPt(notCovered)}. Estes temas aparecem nos simulados; se puderes, aumenta o tempo de estudo.` });
  if (!input.optional) warnings.push({ level: "info", text: "Ainda não escolheste o tema opcional (inferência, primitivas e integrais, ou matrizes). Na prova respondes só a um destes itens: escolhe um e recalcula o plano." });
  if (mocks.length && !fullMockPossible) warnings.push({ level: "info", text: "Os simulados estão divididos em partes porque nenhum dos teus dias tem 150 minutos. Antes do exame, tenta fazer pelo menos uma prova completa de seguida." });
  if (!mocks.length && daysLeft >= 7) warnings.push({ level: "info", text: "Com o tempo disponível não foi possível incluir um simulado completo. Faz pelo menos uma prova completa antes do exame, se conseguires." });
  if (behind) warnings.push({ level: "warn", text: `Ficaram por fazer ${missed.length} sessões anteriores. Para recuperares, o plano reduziu o tempo dos temas onde já tens confiança e manteve o foco nos prioritários.` });

  return {
    intensive, totalWeeks, weeksLeft, daysLeft, totalMinutes, categoryMinutes,
    mocksPlanned: mocks.length, firstMockDate: firstMock ? firstMock.date : null,
    newTaskCount: newTasks.length, droppedMissed: missed.length, behind, warnings,
    fullMockPossible
  };
}

/**
 * Indicadores de progresso.
 * @param {object} plan  plano gerado
 * @param {object[]} logs registos de sessões { date, minutes }
 */
export function computeProgress(plan, logs = [], today = D.todayISO()) {
  const tasks = plan?.tasks || [];
  const done = tasks.filter(t => t.done);
  const plannedMin = tasks.reduce((a, t) => a + t.minutes, 0);
  const doneMin = done.reduce((a, t) => a + t.minutes, 0);
  const loggedMin = logs.reduce((a, l) => a + (Number(l.minutes) || 0), 0);
  const overdue = tasks.filter(t => !t.done && t.date < today).length;
  const weekly = (plan?.weeks || []).map(w => {
    const end = D.addDays(w.weekStart, 7);
    const ts = tasks.filter(t => t.date >= w.weekStart && t.date < end);
    const ls = logs.filter(l => l.date >= w.weekStart && l.date < end);
    return {
      weekStart: w.weekStart, index: w.index,
      plannedMin: ts.reduce((a, t) => a + t.minutes, 0),
      doneMin: ts.filter(t => t.done).reduce((a, t) => a + t.minutes, 0),
      loggedMin: ls.reduce((a, l) => a + (Number(l.minutes) || 0), 0),
      isCurrent: today >= w.weekStart && today < end
    };
  });
  return {
    total: tasks.length, doneCount: done.length, pendingCount: tasks.length - done.length,
    pct: tasks.length ? Math.round((done.length / tasks.length) * 100) : 0,
    pctMinutes: plannedMin ? Math.round((doneMin / plannedMin) * 100) : 0,
    plannedMin, doneMin, loggedMin, overdue, weekly
  };
}

/** Filtra tarefas: all | pending | done | week (semana atual). */
export function filterTasks(tasks, filter, today = D.todayISO()) {
  if (filter === "pending") return tasks.filter(t => !t.done);
  if (filter === "done") return tasks.filter(t => t.done);
  if (filter === "week") {
    const wk = D.mondayOf(today), end = D.addDays(wk, 7);
    return tasks.filter(t => t.date >= wk && t.date < end);
  }
  return tasks;
}
