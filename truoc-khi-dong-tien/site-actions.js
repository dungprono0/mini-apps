// Gives the agents the page's own operations. Nothing here is irreversible: the page never pays, signs or sends.
import { App, CURRENCIES } from "./page.js";
import { JOBS } from "./rules.js";
const fact = (d) => ({ type: "string", enum: ["yes", "no", "unknown"], description: d });
const amount = (d) => ({ type: "number", minimum: 0, description: d });
const YES = { yes: true, no: false, unknown: null };
export function registerActions(actions) {
  actions.register({ name: "get_fee_rules", description: "Read the legal service-fee limit for every job group, the timing rules and their sources. Call it to answer general questions about what an agency may charge, or to find the right job id.", effect: "read", inputSchema: { type: "object", properties: {}, additionalProperties: false }, execute: () => App.page.rules() });
  actions.register({ name: "get_offer_check", description: "Read the offer now in the page's form and the verdict on it: legal limit, each problem found and its source. Call it again in each turn that needs it, since the visitor can also edit the form.", effect: "read", inputSchema: { type: "object", properties: {}, additionalProperties: false }, execute: () => App.page.report() });
  actions.register({
    name: "fill_offer", description: "Put what the visitor told you about the agency's demand into the page's form and return the verdict. Send only fields the visitor stated. All amounts must be in one currency; never convert currencies yourself. Leave yes/no facts out when the visitor did not say.", effect: "write",
    inputSchema: { type: "object", additionalProperties: false, properties: {
      job: { type: "string", enum: Object.keys(JOBS), description: "Job id from get_fee_rules. Use general when no listed group fits." },
      wage: { type: "number", minimum: 0, description: "Monthly wage in the contract." }, currency: { type: "string", enum: CURRENCIES, description: "Currency of every amount." },
      months: { type: "integer", minimum: 1, maximum: 120, description: "Contract length in months." }, payDate: { type: "string", format: "date", description: "Date they want the money, YYYY-MM-DD." },
      serviceFee: amount("Service fee demanded."), brokerFee: amount("Broker or introduction money demanded."), trainingFee: amount("Training or language fee demanded."), deposit: amount("Deposit demanded."), foreignPaid: amount("Service fee the foreign employer already paid."),
      supplyApproved: fact("Is the agency's labour supply contract approved by the ministry?"), contractSigned: fact("Has the visitor signed the contract that sends them abroad?"), selected: fact("Has the foreign employer selected the visitor?"), depositInOwnAccount: fact("Is the deposit held in a blocked bank account in the visitor's own name?"), holdsPapers: fact("Do they want land papers or other property as security?"),
    } },
    execute: (args) => { const p = { ...args }; for (const k of ["supplyApproved", "contractSigned", "selected", "depositInOwnAccount", "holdsPapers"]) if (k in p) p[k] = YES[p[k]]; return App.page.fill(p); },
  });
  actions.register({ name: "estimate_refund", description: "Estimate how much service fee must be returned after coming home before the contract ended.", effect: "read", inputSchema: { type: "object", additionalProperties: false, required: ["serviceFee", "months", "monthsWorked", "workerAtFault"], properties: { serviceFee: { type: "number", minimum: 0, description: "Service fee paid, in the form's currency." }, months: { type: "integer", minimum: 1, maximum: 120, description: "Contract length in months." }, monthsWorked: { type: "number", minimum: 0, maximum: 120, description: "Months worked." }, workerAtFault: { type: "boolean", description: "True only if the visitor said the return was their own fault." } } }, execute: (a) => App.page.refund(a) });
  actions.register({ name: "draft_agency_message", description: "Get the written questions to send the agency, built from the problems found in the form. The page never sends it; the visitor copies it.", effect: "read", inputSchema: { type: "object", properties: {}, additionalProperties: false }, execute: () => App.page.message() });
}
