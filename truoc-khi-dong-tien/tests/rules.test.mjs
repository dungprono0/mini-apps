import test from "node:test"; import assert from "node:assert/strict";
import { JOBS, serviceFeeCap, checkOffer, refundEstimate } from "../rules.js";
const base = { job: "general", wage: 1000, months: 36, payDate: "2027-01-10" };
const codes = (r) => r.findings.map((f) => `${f.level}:${f.code}`);
test("caps follow the law text", () => {
  const c = (job, months) => serviceFeeCap({ job, wage: 1000, months }).cap;
  assert.deepEqual([c("general", 12), c("general", 24), c("general", 36), c("general", 60)], [1000, 2000, 3000, 3000]);
  assert.deepEqual([c("sea_transport", 12), c("sea_transport", 36)], [1500, 3000]);
  assert.deepEqual([c("jp_engineer", 12), c("jp_engineer", 36), c("tw_nurse", 36), c("kr_fishing", 24)], [700, 2000, 2000, 1400]);
  assert.deepEqual([c("tw_home", 12), c("tw_home", 36)], [400, 1000]);
  for (const j of ["jp_titp3", "jp_ssw", "sea_domestic", "wa_domestic", "au_farm"]) assert.equal(c(j, 36), 0);
  assert.equal(Object.keys(JOBS).length, 11);
});
test("part years are prorated and flagged", () => { const r = serviceFeeCap({ job: "general", wage: 1200, months: 18 }); assert.equal(r.cap, 1800); assert.equal(r.prorated, true); assert.equal(serviceFeeCap({ job: "general", wage: 1, months: 24 }).prorated, false); });
test("fee at the cap is fine, one over is not", () => {
  const f = { ...base, supplyApproved: true, contractSigned: true };
  assert.equal(checkOffer({ ...f, serviceFee: 3000 }).level, "ok");
  const r = checkOffer({ ...f, serviceFee: 3001 }); assert.equal(r.level, "stop"); assert.equal(r.findings[0].amount, 1);
});
test("zero-fee jobs", () => assert.ok(codes(checkOffer({ ...base, job: "au_farm", serviceFee: 1 })).includes("stop:fee_zero")));
test("fee before signing", () => assert.ok(codes(checkOffer({ ...base, serviceFee: 10, supplyApproved: true, contractSigned: false })).includes("stop:fee_early")));
test("unknown facts become questions, never a pass", () => { const r = checkOffer({ ...base, serviceFee: 10 }); assert.equal(r.level, "ask"); assert.ok(codes(r).includes("ask:fee_timing")); });
test("broker money is always a stop", () => assert.ok(codes(checkOffer({ ...base, brokerFee: 5 })).includes("stop:broker")));
test("training fee changes on 1 March 2027", () => {
  const t = { ...base, trainingFee: 5, selected: false, contractSigned: false };
  assert.ok(codes(checkOffer({ ...t, payDate: "2027-02-28" })).includes("ask:training_before_2027"));
  assert.ok(codes(checkOffer({ ...t, payDate: "2027-03-01" })).includes("stop:training_early"));
  assert.ok(codes(checkOffer({ ...t, payDate: "2027-03-01", selected: true, contractSigned: true })).includes("ok:training_after"));
});
test("deposit and papers", () => { const r = codes(checkOffer({ ...base, deposit: 5, depositInOwnAccount: false, holdsPapers: true })); assert.ok(r.includes("stop:deposit_account") && r.includes("stop:papers")); });
test("bad input is refused", () => {
  for (const x of [{ job: "x" }, { job: "toString" }, { wage: 0 }, { wage: NaN }, { months: 1.5 }, { serviceFee: -1 }, { payDate: "2027-02-30" }, { payDate: "2026-06-29" }]) assert.equal(checkOffer({ ...base, ...x }).ok, false, JSON.stringify(x));
});
test("refund", () => {
  assert.equal(refundEstimate({ serviceFee: 3600, months: 36, monthsWorked: 12, workerAtFault: false }).refund, 2400);
  assert.equal(refundEstimate({ serviceFee: 3600, months: 36, monthsWorked: 12, workerAtFault: true }).refund, 0);
  assert.equal(refundEstimate({ serviceFee: 1, months: 12, monthsWorked: 13, workerAtFault: false }).ok, false);
});
