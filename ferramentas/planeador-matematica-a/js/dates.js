// Datas como texto "AAAA-MM-DD" e aritmética em UTC (sem problemas de
// mudança de hora). Usado pelo algoritmo e pela interface.

const MS_DAY = 86400000;

export function isISODate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function toUTC(s) { return Date.parse(s + "T00:00:00Z"); }

export function fromUTC(ms) { return new Date(ms).toISOString().slice(0, 10); }

export function addDays(s, n) { return fromUTC(toUTC(s) + n * MS_DAY); }

/** Dias de a até b (b - a). */
export function diffDays(a, b) { return Math.round((toUTC(b) - toUTC(a)) / MS_DAY); }

/** 0 = domingo … 6 = sábado. */
export function weekday(s) { return new Date(toUTC(s)).getUTCDay(); }

/** Segunda-feira da semana de s. */
export function mondayOf(s) {
  const wd = weekday(s);
  return addDays(s, wd === 0 ? -6 : 1 - wd);
}

/** Data local de hoje (fuso do utilizador) em AAAA-MM-DD. */
export function todayISO(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const WD_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const WD_LONG = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export const WEEKDAYS_UI = [
  { n: 1, short: "Seg", long: "Segunda-feira" },
  { n: 2, short: "Ter", long: "Terça-feira" },
  { n: 3, short: "Qua", long: "Quarta-feira" },
  { n: 4, short: "Qui", long: "Quinta-feira" },
  { n: 5, short: "Sex", long: "Sexta-feira" },
  { n: 6, short: "Sáb", long: "Sábado" },
  { n: 0, short: "Dom", long: "Domingo" }
];

export function fmtLong(s) {
  const [y, m, d] = s.split("-").map(Number);
  return `${WD_LONG[weekday(s)]}, ${d} de ${MONTHS[m - 1]} de ${y}`;
}

export function fmtShort(s) {
  const [, m, d] = s.split("-").map(Number);
  return `${WD_SHORT[weekday(s)]}, ${d} ${MONTHS_SHORT[m - 1]}`;
}

export function fmtDayMonth(s) {
  const [, m, d] = s.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]}`;
}

export function fmtNumeric(s) {
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
}

export function fmtMinutes(min) {
  min = Math.round(min);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
