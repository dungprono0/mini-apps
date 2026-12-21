import test from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { registerActions } from "../site-actions.js"; import { ActionRegistry, validateData } from "../runtime/actions.js"; import { App } from "../page.js"; import { TEXT } from "../text.js";
const json = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
const defs = {}; registerActions({ register: (d) => { defs[d.name] = d; } });
test("actions, manifest and network agree", () => {
  const listed = json("agent-manifest.json").actions.agentTools, net = json("before_you_pay.network.json");
  assert.deepEqual(Object.keys(defs).sort(), [...listed].sort());
  const names = new Set(net.tools.map((t) => t.name)); for (const t of net.tools) for (const r of t.tools || []) assert.ok(names.has(r), r);
  const reg = new ActionRegistry(); for (const d of Object.values(defs)) reg.register({ base: "https://x.example/", network: "n" }, d);
});
test("the assistant and the form share one state", () => {
  const args = { job: "tw_home", wage: 20000, currency: "TWD", months: 36, payDate: "2027-01-10", serviceFee: 60000, brokerFee: 30000, contractSigned: "no" };
  validateData(defs.fill_offer.inputSchema, args); const r = defs.fill_offer.execute(args);
  assert.equal(r.level, "stop"); assert.equal(App.page.offer.contractSigned, false); assert.deepEqual(defs.get_offer_check.execute().findings, r.findings);
  assert.match(defs.draft_agency_message.execute().message, /broker money/);
});
test("refused input changes nothing", () => { const before = JSON.stringify(App.page.offer); assert.equal(App.page.fill({ wage: 5, deposit: -1 }).ok, false); assert.equal(JSON.stringify(App.page.offer), before); });
test("both languages have the same wording keys", () => { const keys = (o, p = "") => Object.entries(o).flatMap(([k, v]) => typeof v === "object" ? keys(v, `${p}${k}.`) : [p + k]).sort(); assert.deepEqual(keys(TEXT.en), keys(TEXT.vi)); });
test("nothing the site offers is irreversible", () => { for (const d of Object.values(defs)) assert.notEqual(d.effect, "irreversible"); });
