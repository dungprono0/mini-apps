// Fee rules for Vietnamese workers going abroad under contract. Pure functions, no network.
// Sources read on 2026-12-21 (articles are cited in every finding):
//  LAW  = Law 69/2020/QH14, Articles 7, 23, 25
//  CIR  = Circular 21/2021/TT-BLDTBXH, Appendix XI as replaced by Circular 09/2026/TT-BNV (in force 2026-06-30)
//  AMD  = Law 22/2026/QH16 (in force 2027-03-01): Article 18 rewritten, Article 23 caps left unchanged
export const CIRCULAR_FROM = "2026-06-30";
export const AMENDMENT_FROM = "2027-03-01";

const LAW = "Law 69/2020/QH14", CIR = "Circular 09/2026/TT-BNV, Appendix XI", AMD = "Law 22/2026/QH16";
// rate = months of contract wage per 12 months worked; max = months of wage when the contract is 36 months or longer.
export const JOBS = {
  general: { en: "Any other job or country", vi: "Công việc / nước khác", rate: 1, max: 3, src: `${LAW}, Art. 23(4)(a)` },
  sea_transport: { en: "Officer or crew on a sea transport ship", vi: "Sĩ quan, thuyền viên tàu vận tải biển", rate: 1.5, max: 3, src: `${LAW}, Art. 23(4)(a)` },
  jp_titp3: { en: "Japan: technical intern no. 3, same agency and supervising body", vi: "Nhật Bản: thực tập sinh kỹ năng số 3 (không đổi công ty và tổ chức quản lý)", rate: 0, max: 0, src: `${CIR}, 1(a)` },
  jp_ssw: { en: "Japan: specified skilled worker who finished technical intern no. 2 or 3", vi: "Nhật Bản: kỹ năng đặc định, đã xong thực tập số 2 hoặc 3", rate: 0, max: 0, src: `${CIR}, 1(b)` },
  jp_engineer: { en: "Japan: engineer / specialist programme", vi: "Nhật Bản: chương trình kỹ sư, chuyên gia", rate: 0.7, max: 2, src: `${CIR}, 1(c)` },
  tw_nurse: { en: "Taiwan: carer or nurse in a hospital or care home", vi: "Đài Loan: hộ lý, y tá tại bệnh viện, viện dưỡng lão", rate: 0.7, max: 2, src: `${CIR}, 2(a)` },
  tw_home: { en: "Taiwan: home carer, domestic work, farming or near-shore fishing", vi: "Đài Loan: khán hộ công gia đình, giúp việc, nông nghiệp, tàu cá gần bờ", rate: 0.4, max: 1, src: `${CIR}, 2(b)` },
  kr_fishing: { en: "South Korea: near-shore fishing crew", vi: "Hàn Quốc: thuyền viên tàu cá gần bờ", rate: 0.7, max: 2, src: `${CIR}, 3` },
  sea_domestic: { en: "Southeast Asia: domestic work", vi: "Đông Nam Á: giúp việc gia đình", rate: 0, max: 0, src: `${CIR}, 4` },
  wa_domestic: { en: "West Asia (Middle East): domestic work", vi: "Tây Á (Trung Đông): giúp việc gia đình", rate: 0, max: 0, src: `${CIR}, 5` },
  au_farm: { en: "Australia: farm work", vi: "Úc: lao động nông nghiệp", rate: 0, max: 0, src: `${CIR}, 6` },
};

const num = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
const refuse = (field, reason) => ({ ok: false, field, reason });
const validDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

/** Highest service fee the agency may collect from the worker, in the wage's own currency. */
export function serviceFeeCap({ job, wage, months }) {
  if (!Object.hasOwn(JOBS, job)) return refuse("job", "Choose a job from the list.");
  if (!num(wage) || wage <= 0) return refuse("wage", "Enter the monthly wage written in the contract.");
  if (!Number.isInteger(months) || months < 1 || months > 120) return refuse("months", "Enter the contract length in whole months, 1 to 120.");
  const j = JOBS[job];
  const wageMonths = months >= 36 ? j.max : (j.rate * months) / 12;
  return { ok: true, cap: Math.floor(wage * wageMonths + 1e-6), wageMonths: Math.round(wageMonths * 1000) / 1000, prorated: j.rate > 0 && months < 36 && months % 12 !== 0, source: j.src };
}

/**
 * Check an agency's demand. Every amount uses the same currency as the wage.
 * Unknown yes/no facts are null and become a question to ask, never a guess.
 */
export function checkOffer(input) {
  const o = { serviceFee: 0, brokerFee: 0, trainingFee: 0, deposit: 0, foreignPaid: 0, supplyApproved: null, contractSigned: null, selected: null, depositInOwnAccount: null, holdsPapers: null, ...input };
  const cap = serviceFeeCap(o);
  if (!cap.ok) return cap;
  for (const f of ["serviceFee", "brokerFee", "trainingFee", "deposit", "foreignPaid"]) if (!num(o[f])) return refuse(f, "Enter an amount of 0 or more.");
  if (!validDate(o.payDate)) return refuse("payDate", "Enter the date they want the money, as YYYY-MM-DD.");
  if (o.payDate < CIRCULAR_FROM) return refuse("payDate", `This tool covers payments from ${CIRCULAR_FROM} on. Earlier rules differ.`);

  const findings = [];
  const add = (level, code, amount, source) => findings.push({ level, code, amount, source });
  if (o.serviceFee > 0) {
    if (o.serviceFee > cap.cap) add("stop", cap.cap === 0 ? "fee_zero" : "fee_over", o.serviceFee - cap.cap, cap.source);
    else add("ok", "fee_within", cap.cap, cap.source);
    if (o.supplyApproved === false || o.contractSigned === false) add("stop", "fee_early", o.serviceFee, `${LAW}, Art. 23(2)(c)`);
    else if (o.supplyApproved === null || o.contractSigned === null) add("ask", "fee_timing", 0, `${LAW}, Art. 23(2)(c)`);
    if (o.foreignPaid > 0) add("ask", "foreign_paid", o.foreignPaid, `${LAW}, Art. 23(2)(d)`);
  }
  if (o.brokerFee > 0) add("stop", "broker", o.brokerFee, `${LAW}, Art. 7(8)`);
  if (o.trainingFee > 0) {
    if (o.payDate >= AMENDMENT_FROM) {
      if (o.selected === false || o.contractSigned === false) add("stop", "training_early", o.trainingFee, `${AMD}, Art. 1(8) (new Art. 18(3)); exception in Art. 3(3)`);
      else if (o.selected === null || o.contractSigned === null) add("ask", "training_timing", 0, `${AMD}, Art. 1(8) (new Art. 18(3))`);
      else add("ok", "training_after", o.trainingFee, `${AMD}, Art. 1(8) (new Art. 18(3))`);
    } else add("ask", "training_before_2027", o.trainingFee, `${AMD}, Art. 2: new rule starts ${AMENDMENT_FROM}`);
  }
  if (o.deposit > 0) {
    if (o.depositInOwnAccount === false) add("stop", "deposit_account", o.deposit, `${LAW}, Art. 25(2)`);
    else if (o.depositInOwnAccount === null) add("ask", "deposit_unknown", 0, `${LAW}, Art. 25(2)`);
    add("ask", "deposit_cap", o.deposit, `${LAW}, Art. 25(5)`);
  }
  if (o.holdsPapers === true) add("stop", "papers", 0, `${LAW}, Art. 7(10)`);
  add("ask", "licence", 0, `${LAW}, Art. 7(5)`);
  const level = findings.some((f) => f.level === "stop") ? "stop" : findings.some((f) => f.level === "ask" && f.code !== "licence") ? "ask" : "ok";
  const total = o.serviceFee + o.brokerFee + o.trainingFee + o.deposit;
  return { ok: true, level, total, cap: cap.cap, wageMonths: cap.wageMonths, prorated: cap.prorated, capSource: cap.source, findings };
}

/** Part of the service fee owed back after an early return that was not the worker's fault. Interest is extra. */
export function refundEstimate({ serviceFee, months, monthsWorked, workerAtFault }) {
  if (!num(serviceFee) || serviceFee <= 0) return refuse("serviceFee", "Enter the service fee that was paid.");
  if (!Number.isInteger(months) || months < 1 || months > 120) return refuse("months", "Enter the contract length in whole months, 1 to 120.");
  if (!num(monthsWorked) || monthsWorked > months) return refuse("monthsWorked", "Months worked must be between 0 and the contract length.");
  if (typeof workerAtFault !== "boolean") return refuse("workerAtFault", "Say whether the early return was the worker's fault.");
  const source = `${LAW}, Art. 23(3)`;
  if (workerAtFault) return { ok: true, refund: 0, applies: false, source };
  return { ok: true, refund: Math.floor((serviceFee * (months - monthsWorked)) / months + 1e-6), applies: true, source };
}
