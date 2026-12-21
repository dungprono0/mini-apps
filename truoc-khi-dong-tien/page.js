import { JOBS, checkOffer, refundEstimate, serviceFeeCap } from "./rules.js";
import { TEXT } from "./text.js";

const AMOUNTS = ["serviceFee", "brokerFee", "trainingFee", "deposit", "foreignPaid"];
const FACTS = ["supplyApproved", "contractSigned", "selected", "depositInOwnAccount", "holdsPapers"];
export const CURRENCIES = ["VND", "USD", "JPY", "TWD", "KRW", "AUD", "MYR", "SAR"];
const EXAMPLE = { job: "tw_home", wage: 20000, currency: "TWD", months: 36, serviceFee: 60000, brokerFee: 30000, trainingFee: 0, deposit: 0, foreignPaid: 0, supplyApproved: null, contractSigned: false, selected: true, depositInOwnAccount: null, holdsPapers: false };
const LOCALE = { en: "en-US", vi: "vi-VN" };

/** The page's one state and every operation on it. The form and the assistant both use these methods. */
export class Page {
  constructor(today = new Date().toISOString().slice(0, 10)) {
    this.lang = "en"; this.listeners = [];
    this.offer = { job: "general", wage: 0, currency: "VND", months: 36, payDate: today, serviceFee: 0, brokerFee: 0, trainingFee: 0, deposit: 0, foreignPaid: 0, supplyApproved: null, contractSigned: null, selected: null, depositInOwnAccount: null, holdsPapers: null };
  }
  t() { return TEXT[this.lang]; }
  money(n) { return `${new Intl.NumberFormat(LOCALE[this.lang]).format(n)} ${this.offer.currency}`; }
  notify() { for (const fn of this.listeners) fn(); }
  setLang(lang) { if (Object.hasOwn(TEXT, lang)) { this.lang = lang; this.notify(); } }
  describe(f) { return this.t().f[f.code].replace("{a}", this.money(f.amount)); }

  /** Change some offer fields. Refuses the whole change when one value is invalid. */
  fill(patch) {
    const next = { ...this.offer };
    for (const [k, v] of Object.entries(patch)) {
      if (!Object.hasOwn(next, k)) return { ok: false, field: k, reason: "Unknown field." };
      if (AMOUNTS.includes(k) && !(Number.isFinite(v) && v >= 0)) return { ok: false, field: k, reason: "Enter an amount of 0 or more." };
      if (FACTS.includes(k) && ![true, false, null].includes(v)) return { ok: false, field: k, reason: "Use yes, no or not sure." };
      if (k === "currency" && !CURRENCIES.includes(v)) return { ok: false, field: k, reason: "Choose a currency from the list." };
      if (k === "job" && !Object.hasOwn(JOBS, v)) return { ok: false, field: k, reason: "Choose a job from the list." };
      next[k] = v;
    }
    this.offer = next; this.notify();
    return { ok: true, ...this.report() };
  }
  /** The form's values with the verdict, in the words the page shows. */
  report() {
    const r = checkOffer(this.offer);
    if (!r.ok) return { offer: { ...this.offer }, verdict: null, missing: { field: r.field, reason: r.reason } };
    return { offer: { ...this.offer }, verdict: this.t().level[r.level], level: r.level, legal_limit_service_fee: this.money(r.cap), limit_in_months_of_wage: r.wageMonths, prorated: r.prorated, limit_source: r.capSource, findings: r.findings.map((f) => ({ level: f.level, text: this.describe(f), source: f.source })) };
  }
  rules() {
    return { jobs: Object.entries(JOBS).map(([id, j]) => ({ id, name: j[this.lang], months_of_wage_per_12_months: j.rate, max_months_when_36_or_longer: j.max, source: j.src })), notes: [this.t().f.broker.split(".")[0] + ". Law 69/2020/QH14, Art. 7(8).", this.t().f.fee_early, this.t().f.training_early, this.t().f.papers, this.t().srcNote] };
  }
  refund(args) { const r = refundEstimate(args); return r.ok ? { ...r, text: r.applies ? this.t().refundOut.replace("{a}", this.money(r.refund)) : this.t().refundNo } : r; }
  /** Questions for the agency, built only from what the check found. */
  message() {
    const m = this.t().msg, r = checkOffer(this.offer), q = [m.licence, m.receipt];
    if (r.ok) {
      const has = (c) => r.findings.some((f) => f.code === c);
      if (has("fee_over")) q.push(m.fee_over.replace("{a}", this.money(r.cap)));
      if (has("fee_zero")) q.push(m.fee_zero);
      if (has("fee_early") || has("fee_timing")) q.push(m.fee_early);
      if (has("broker")) q.push(m.broker);
      if (r.findings.some((f) => f.code.startsWith("training_"))) q.push(m.training);
      if (has("deposit_cap")) q.push(m.deposit);
      if (has("papers")) q.push(m.papers);
    }
    return { ok: true, message: `${m.hi}\n${q.map((x, i) => `${i + 1}. ${x}`).join("\n")}` };
  }
}
export class App { static page = new Page(); }

/* ---------- browser wiring ---------- */
const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

function wire() {
  const p = App.page, form = $("#offer");
  $("#job").append(...Object.keys(JOBS).map((id) => el("option", { value: id })));
  $("#currency").append(...CURRENCIES.map((c) => el("option", { value: c, textContent: c })));
  for (const f of FACTS) {
    const box = el("fieldset", { className: "fact" }, el("legend", { id: `l-${f}` }));
    for (const [v, k] of [["true", "yes"], ["false", "no"], ["null", "unknown"]]) {
      const lab = el("label", {}, el("input", { type: "radio", name: f, value: v }), el("span"));
      lab.lastChild.dataset.t = k; box.append(lab);
    }
    $("#facts").append(box);
  }
  const NUM = ["wage", "months", ...AMOUNTS];
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", (e) => {
    const { name, value } = e.target;
    if (NUM.includes(name)) { const n = value === "" ? 0 : Number(value); if (Number.isFinite(n) && n >= 0) { p.offer = { ...p.offer, [name]: n }; render(e.target); } }
    else if (FACTS.includes(name)) p.fill({ [name]: JSON.parse(value) });
    else if (name) p.fill({ [name]: value });
  });
  $("#lang").addEventListener("click", () => p.setLang(p.lang === "en" ? "vi" : "en"));
  $("#demo").addEventListener("click", () => p.fill({ ...EXAMPLE }));
  $("#copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("#msg").value); $("#copy").textContent = p.t().copied; } catch { $("#msg").select(); }
  });
  $("#refund").addEventListener("input", showRefund);
  $("#refund").addEventListener("submit", (e) => e.preventDefault());

  function showRefund() {
    const f = new FormData($("#refund")), out = $("#refund-out");
    if (!f.get("rp")) { out.textContent = ""; return; }
    const r = p.refund({ serviceFee: Number(f.get("rp")), months: Number(f.get("rt")), monthsWorked: Number(f.get("rw")), workerAtFault: f.get("rf") === "true" });
    out.textContent = r.ok ? r.text : r.reason;
  }
  function render(skip) {
    const t = p.t(); document.documentElement.lang = p.lang; document.title = t.title;
    for (const n of document.querySelectorAll("[data-t]")) n.textContent = t[n.dataset.t];
    for (const f of FACTS) { $(`#l-${f}`).textContent = t[f]; for (const r of form.elements[f]) r.checked = r.value === String(p.offer[f]); }
    for (const o of $("#job").options) o.textContent = JOBS[o.value][p.lang];
    for (const k of ["job", "currency", "payDate", ...NUM]) { const c = form.elements[k]; if (c !== skip) c.value = NUM.includes(k) && p.offer[k] === 0 ? (k === "wage" ? "" : "0") : p.offer[k]; }
    const r = p.report(), res = $("#result");
    res.dataset.level = r.level || "none";
    $("#verdict").textContent = r.verdict || t.level.ask;
    $("#cap").textContent = r.verdict ? t.capLine.replace("{a}", r.legal_limit_service_fee) : r.missing.reason;
    if (!r.verdict && p.lang === "vi") $("#cap").textContent = `Hãy kiểm tra lại ô: ${t[r.missing.field] || r.missing.field}.`;
    $("#capsub").textContent = r.verdict ? `${t.capSub.replace("{m}", r.limit_in_months_of_wage)}. ${r.limit_source}.${r.prorated ? " " + t.pro : ""}` : "";
    $("#findings").replaceChildren(...(r.findings || []).map((f) => el("li", { className: f.level }, el("p", { textContent: f.text }), el("small", { textContent: f.source }))));
    $("#msg").value = p.message().message; $("#copy").textContent = t.copy; showRefund();
  }
  p.listeners.push(() => render());
  if ((navigator.language || "").startsWith("vi")) p.lang = "vi";
  render();
}
if (typeof document !== "undefined" && document.querySelector) wire();
