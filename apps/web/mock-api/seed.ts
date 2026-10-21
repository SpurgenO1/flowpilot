import { DAY_MS, type DecisionOutcome, type EvcRecommendation } from "@flowpilot/shared";
import { DEFAULT_APPLICATION_TYPES, DEFAULT_ROUTES, DEFAULT_SCORE_SETTINGS, DEFAULT_SLA_RULES } from "@flowpilot/workflow-config";
import { submitEvidence, uploadDocument, verifyDocument, verifyUndertaking } from "./compliance";
import { writeAudit } from "./core";
import { emptyDb, nextId, type Db, type UserRow } from "./db";
import { completeVisit, scheduleVisit } from "./evc";
import { regionalOfficer } from "./notifications";
import { runDeadlineJob } from "./sla";
import * as workflow from "./workflow";

/*
  Demo seed (prisma/seed in the real API). Follows the blueprint's demo plan:
  3 regions, 12 institutions (green / amber / red), 42 applications across all
  four routes and every stage, 6 undertakings, 8 lease documents, one account
  per role. History is replayed through the engines with the clock set to
  each past day, so stage history, audit chain, escalations and notifications
  are all real. Everything is fictional.
*/

export const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? "FlowPilot@2026";

const REGIONS = [
  { key: "SR", name: "Southern", office: "Chennai" },
  { key: "WR", name: "Western", office: "Mumbai" },
  { key: "NR", name: "Northern", office: "Kanpur" },
] as const;

const INSTITUTIONS = [
  { key: "kaveri", name: "Kaveri College of Engineering", city: "Tiruchirappalli", state: "Tamil Nadu", region: "SR", late: 3, nodal: "Dr. P. Arulmozhi" },
  { key: "vaigai", name: "Vaigai Institute of Technology", city: "Madurai", state: "Tamil Nadu", region: "SR", late: 0, nodal: "Dr. S. Meenakshi" },
  { key: "nilgiri", name: "Nilgiri College of Engineering & Technology", city: "Coimbatore", state: "Tamil Nadu", region: "SR", late: 1, nodal: "Prof. J. Ravichandran" },
  { key: "palar", name: "Palar Valley Polytechnic", city: "Vellore", state: "Tamil Nadu", region: "SR", late: 5, nodal: "Mr. K. Elangovan" },
  { key: "konkan", name: "Konkan Coast College of Engineering", city: "Ratnagiri", state: "Maharashtra", region: "WR", late: 2, nodal: "Dr. A. Sawant" },
  { key: "sabarmati", name: "Sabarmati Polytechnic", city: "Ahmedabad", state: "Gujarat", region: "WR", late: 6, nodal: "Mr. H. Parikh" },
  { key: "mandovi", name: "Mandovi Institute of Management", city: "Panaji", state: "Goa", region: "WR", late: 5, nodal: "Dr. R. Fernandes" },
  { key: "godavari", name: "Godavari Valley Institute of Technology", city: "Nashik", state: "Maharashtra", region: "WR", late: 9, nodal: "Prof. S. Kulkarni" },
  { key: "ganga", name: "Ganga-Yamuna College of Engineering", city: "Prayagraj", state: "Uttar Pradesh", region: "NR", late: 1, nodal: "Dr. V. Tripathi" },
  { key: "awadh", name: "Awadh Institute of Hotel Management", city: "Lucknow", state: "Uttar Pradesh", region: "NR", late: 0, nodal: "Ms. N. Rizvi" },
  { key: "doab", name: "Doab College of Engineering", city: "Kanpur", state: "Uttar Pradesh", region: "NR", late: 2, nodal: "Dr. R. K. Saxena" },
  { key: "rohilkhand", name: "Rohilkhand Institute of Pharmacy", city: "Bareilly", state: "Uttar Pradesh", region: "NR", late: 11, nodal: "Mr. A. Qureshi" },
] as const;

type InstKey = (typeof INSTITUTIONS)[number]["key"];

const STAFF: { name: string; email: string; role: UserRow["role"]; title: string; region?: string; demo?: boolean }[] = [
  { name: "Ananya Iyer", email: "ananya.iyer@aicte.demo", role: "SCRUTINY_OFFICER", title: "Assistant Director", region: "SR", demo: true },
  { name: "R. Venkatesh", email: "r.venkatesh@aicte.demo", role: "SCRUTINY_OFFICER", title: "Deputy Director", region: "SR" },
  { name: "Dr. S. Raghavan", email: "rd.southern@aicte.demo", role: "REGIONAL_OFFICER", title: "Regional Director, Southern", region: "SR", demo: true },
  { name: "Priya Deshmukh", email: "priya.deshmukh@aicte.demo", role: "SCRUTINY_OFFICER", title: "Assistant Director", region: "WR" },
  { name: "Suresh Naik", email: "suresh.naik@aicte.demo", role: "SCRUTINY_OFFICER", title: "Assistant Director", region: "WR" },
  { name: "Dr. Sameer Patil", email: "rd.western@aicte.demo", role: "REGIONAL_OFFICER", title: "Regional Director, Western", region: "WR" },
  { name: "Mohd. Faizan", email: "mohd.faizan@aicte.demo", role: "SCRUTINY_OFFICER", title: "Assistant Director", region: "NR" },
  { name: "Neha Verma", email: "neha.verma@aicte.demo", role: "SCRUTINY_OFFICER", title: "Deputy Director", region: "NR" },
  { name: "Dr. Alok Mishra", email: "rd.northern@aicte.demo", role: "REGIONAL_OFFICER", title: "Regional Director, Northern", region: "NR" },
  { name: "Dr. K. Subramanian", email: "k.subramanian@evc.demo", role: "EVC_MEMBER", title: "Professor of Civil Engineering", demo: true },
  { name: "Prof. L. Mary", email: "l.mary@evc.demo", role: "EVC_MEMBER", title: "Professor of Computer Science" },
  { name: "Er. V. Pandian", email: "v.pandian@evc.demo", role: "EVC_MEMBER", title: "Industry nominee" },
  { name: "Dr. M. Shetty", email: "m.shetty@evc.demo", role: "EVC_MEMBER", title: "Professor of Architecture" },
  { name: "Prof. A. Khan", email: "a.khan@evc.demo", role: "EVC_MEMBER", title: "Professor of Pharmacy" },
  { name: "Er. P. Yadav", email: "p.yadav@evc.demo", role: "EVC_MEMBER", title: "Industry nominee" },
  { name: "Prof. Rekha Menon", email: "rekha.menon@aicte.demo", role: "COMMITTEE_MEMBER", title: "Member, Standing Appellate Committee", demo: true },
  { name: "Dr. Meera Kulkarni", email: "head.rb@aicte.demo", role: "BUREAU_HEAD", title: "Head, Regulation Bureau", demo: true },
  { name: "Vikram Sethi", email: "admin@aicte.demo", role: "ADMIN", title: "Workflow Administrator", demo: true },
];

const PANEL = {
  SR: ["Dr. K. Subramanian", "Prof. L. Mary", "Er. V. Pandian"],
  WR: ["Dr. M. Shetty", "Prof. A. Khan", "Er. P. Yadav"],
  NR: ["Prof. A. Khan", "Er. P. Yadav", "Prof. L. Mary"],
  NR_DEMO: ["Dr. K. Subramanian", "Er. P. Yadav", "Prof. L. Mary"],
};

/* Day numbers count from the submission day. dueIn counts from today (negative = in the past). */
type Step =
  | { do: "advance"; day: number; remarks?: string }
  | { do: "return"; day: number; reason: string }
  | { do: "resubmit"; day: number }
  | { do: "schedule"; day: number; visit: number; panel: string[] }
  | { do: "report"; day: number; rec: EvcRecommendation; summary: string }
  | { do: "decide"; day: number; outcome: DecisionOutcome; reason: string; undertaking?: { text: string; dueIn: number } }
  | { do: "withdraw"; day: number };

interface Spec {
  inst: InstKey;
  type: string;
  ago: number;
  programme: string;
  intake?: [number, number];
  assign?: string;
  steps?: Step[];
}

const ok = "Infrastructure, faculty and labs match the application.";

const APPS: Spec[] = [
  // ── Southern ──
  { inst: "kaveri", type: "Increase in Intake", ago: 27, programme: "B.E. Mechanical Engineering", intake: [120, 180], assign: "Ananya Iyer" },
  { inst: "kaveri", type: "Extension of Approval", ago: 300, programme: "All approved programmes, 2025–26", steps: [
    { do: "advance", day: 10, remarks: "Scrutiny clear" },
    { do: "decide", day: 14, outcome: "CONDITIONALLY_APPROVED", reason: "Approved for 2025–26. The Fire NOC on file lapses during the year; renewing it is a condition of approval.", undertaking: { text: "Renew the Fire NOC before it lapses", dueIn: -12 } },
  ] },
  { inst: "vaigai", type: "Change of Site", ago: 21, programme: "Relocation of campus to Thirumangalam", steps: [{ do: "advance", day: 8, remarks: "Site documents in order" }] },
  { inst: "vaigai", type: "Extension of Approval", ago: 200, programme: "All approved programmes, 2025–26", steps: [
    { do: "advance", day: 9 },
    { do: "decide", day: 13, outcome: "CONDITIONALLY_APPROVED", reason: "Approved, subject to constituting a statutory grievance cell.", undertaking: { text: "Constitute a women's grievance redressal cell", dueIn: -40 } },
  ] },
  { inst: "nilgiri", type: "Extension of Approval", ago: 18, programme: "All approved programmes, 2026–27", assign: "R. Venkatesh" },
  { inst: "nilgiri", type: "Additional Course", ago: 15, programme: "M.Tech Data Science", steps: [{ do: "schedule", day: 5, visit: 19, panel: PANEL.SR }] },
  { inst: "palar", type: "Change of Site", ago: 9, programme: "New campus at Katpadi", assign: "Ananya Iyer" },
  { inst: "palar", type: "Additional Course", ago: 26, programme: "Diploma in Mechatronics", steps: [
    { do: "schedule", day: 6, visit: 20, panel: PANEL.SR },
    { do: "report", day: 24, rec: "RECOMMEND", summary: `Visited labs and workshops for the new diploma. ${ok}` },
  ] },
  { inst: "nilgiri", type: "Appeal after Deficiency", ago: 40, programme: "B.E. Electronics (restoration of 60 seats)", steps: [
    { do: "schedule", day: 4, visit: 12, panel: PANEL.SR },
    { do: "report", day: 15, rec: "RECOMMEND_WITH_CONDITIONS", summary: "Deficiencies largely fixed; the electronics lab still needs two oscilloscope benches." },
    { do: "advance", day: 17, remarks: "EVC report received" },
  ] },
  { inst: "vaigai", type: "Additional Course", ago: 60, programme: "B.Tech Artificial Intelligence & Data Science", steps: [
    { do: "schedule", day: 5, visit: 14, panel: PANEL.SR },
    { do: "report", day: 17, rec: "RECOMMEND", summary: `New AI lab with 60 workstations seen. ${ok}` },
    { do: "advance", day: 20 },
    { do: "decide", day: 24, outcome: "APPROVED", reason: "Infrastructure verified by the EVC; approved for 60 seats." },
  ] },
  { inst: "palar", type: "Extension of Approval", ago: 12, programme: "All approved programmes, 2026–27", assign: "Ananya Iyer", steps: [
    { do: "return", day: 6, reason: "The affidavit (Appendix 13) is not notarised. Upload a notarised copy on ₹100 stamp paper." },
  ] },
  { inst: "vaigai", type: "Change of Name", ago: 19, programme: "Vaigai Institute of Technology & Science", steps: [{ do: "advance", day: 10 }] },
  // keep the two Southern scrutiny officers equally loaded, so demo step 1 lands on Ananya's desk
  { inst: "nilgiri", type: "Change of Name", ago: 8, programme: "Nilgiri Institute of Technology", assign: "R. Venkatesh" },
  { inst: "vaigai", type: "Closure of Course", ago: 4, programme: "Diploma in Printing Technology", assign: "R. Venkatesh" },

  // ── Western ──
  { inst: "konkan", type: "Increase in Intake", ago: 5, programme: "B.E. Civil Engineering", intake: [60, 120] },
  { inst: "konkan", type: "Extension of Approval", ago: 150, programme: "All approved programmes, 2025–26", steps: [
    { do: "advance", day: 8 },
    { do: "decide", day: 12, outcome: "CONDITIONALLY_APPROVED", reason: "Approved. Faculty strength is below the cadre ratio; recruitment is a condition.", undertaking: { text: "Recruit faculty to the 1:20 cadre ratio", dueIn: 5 } },
  ] },
  { inst: "sabarmati", type: "Extension of Approval", ago: 11, programme: "All approved programmes, 2026–27" },
  { inst: "sabarmati", type: "Change of Site", ago: 220, programme: "Shift to the Gandhinagar campus", steps: [
    { do: "advance", day: 9 },
    { do: "schedule", day: 11, visit: 20, panel: PANEL.WR },
    { do: "report", day: 23, rec: "RECOMMEND_WITH_CONDITIONS", summary: "Campus ready except access ramps in two academic blocks." },
    { do: "advance", day: 25 },
    { do: "decide", day: 29, outcome: "CONDITIONALLY_APPROVED", reason: "Approved for the new site. Access ramps are pending; completing them is a condition.", undertaking: { text: "Build barrier-free access ramps in all academic blocks", dueIn: -4 } },
  ] },
  { inst: "mandovi", type: "New Institution", ago: 30, programme: "PGDM (proposed new institute)", steps: [
    { do: "advance", day: 12 },
    { do: "schedule", day: 15, visit: 24, panel: PANEL.WR },
    { do: "report", day: 27, rec: "RECOMMEND", summary: `Building, library and classrooms ready. ${ok}` },
  ] },
  { inst: "mandovi", type: "Additional Course", ago: 3, programme: "MBA Hospitality Management" },
  { inst: "godavari", type: "Restoration of Intake", ago: 33, programme: "B.E. Mechanical (restore 60 seats)", steps: [
    { do: "schedule", day: 3, visit: 10, panel: PANEL.WR },
    { do: "report", day: 13, rec: "RECOMMEND", summary: "Faculty vacancies filled since the last cycle." },
    { do: "advance", day: 15 },
  ] },
  { inst: "godavari", type: "Extension of Approval", ago: 160, programme: "All approved programmes, 2025–26", steps: [
    { do: "return", day: 4, reason: "The faculty list does not match the salary statements. Upload the corrected list with bank statements." },
    { do: "resubmit", day: 8 },
    { do: "advance", day: 13 },
    { do: "decide", day: 18, outcome: "CONDITIONALLY_APPROVED", reason: "Approved. The library is short of titles for the new intake; augmentation is a condition.", undertaking: { text: "Add 1,000 library titles for the new intake", dueIn: 9 } },
  ] },
  { inst: "konkan", type: "Change of Name", ago: 22, programme: "Konkan Coast Institute of Technology", steps: [{ do: "advance", day: 9 }] },
  { inst: "sabarmati", type: "Additional Course", ago: 14, programme: "Diploma in Automobile Engineering" },
  { inst: "mandovi", type: "Extension of Approval", ago: 90, programme: "All approved programmes, 2026–27", steps: [
    { do: "advance", day: 7 },
    { do: "decide", day: 10, outcome: "APPROVED", reason: "All documents in order." },
  ] },
  { inst: "godavari", type: "Increase in Intake", ago: 16, programme: "B.E. Computer Engineering", intake: [120, 180], steps: [
    { do: "return", day: 10, reason: "The building completion certificate covers only Block A. Upload certificates for Blocks B and C." },
    { do: "resubmit", day: 13 },
  ] },

  // ── Northern ──
  { inst: "ganga", type: "Increase in Intake", ago: 25, programme: "B.Tech Electrical Engineering", intake: [180, 240], steps: [{ do: "advance", day: 14 }] },
  { inst: "ganga", type: "Extension of Approval", ago: 170, programme: "All approved programmes, 2025–26", steps: [
    { do: "advance", day: 9 },
    { do: "decide", day: 13, outcome: "APPROVED", reason: "Approved." },
  ] },
  { inst: "awadh", type: "Change of Name", ago: 7, programme: "Awadh Institute of Hotel Management & Catering Technology" },
  { inst: "awadh", type: "Extension of Approval", ago: 260, programme: "All approved programmes, 2025–26", steps: [
    { do: "advance", day: 8 },
    { do: "decide", day: 12, outcome: "CONDITIONALLY_APPROVED", reason: "Approved. Audited accounts for FY 2025–26 must be filed.", undertaking: { text: "File audited accounts for FY 2025–26", dueIn: -20 } },
  ] },
  { inst: "doab", type: "New Institution", ago: 50, programme: "B.Tech (proposed new institute, 4 branches)", steps: [
    { do: "advance", day: 13 },
    { do: "schedule", day: 16, visit: 26, panel: PANEL.NR },
    { do: "report", day: 30, rec: "RECOMMEND", summary: `Campus complete; hostels under construction but not required for year one. ${ok}` },
    { do: "advance", day: 33 },
  ] },
  { inst: "doab", type: "Additional Course", ago: 20, programme: "M.Tech Structural Engineering", steps: [{ do: "schedule", day: 6, visit: 25, panel: PANEL.NR_DEMO }] },
  { inst: "rohilkhand", type: "Appeal after Deficiency", ago: 12, programme: "B.Pharm (restore 40 seats)" },
  { inst: "rohilkhand", type: "Extension of Approval", ago: 16, programme: "All approved programmes, 2026–27" },
  { inst: "ganga", type: "Closure of Course", ago: 40, programme: "Diploma in Textile Technology", steps: [
    { do: "advance", day: 10 },
    { do: "decide", day: 15, outcome: "APPROVED", reason: "Closure approved; no students on roll." },
  ] },
  { inst: "awadh", type: "Additional Course", ago: 28, programme: "B.Sc. Culinary Arts", steps: [
    { do: "schedule", day: 8, visit: 18, panel: PANEL.NR },
    { do: "report", day: 21, rec: "RECOMMEND", summary: `Training kitchens and bakery lab inspected. ${ok}` },
    { do: "advance", day: 23 },
  ] },
  { inst: "doab", type: "Extension of Approval", ago: 30, programme: "All approved programmes, 2026–27", steps: [{ do: "withdraw", day: 6 }] },
  { inst: "rohilkhand", type: "Restoration of Intake", ago: 70, programme: "D.Pharm (restore 60 seats)", steps: [
    { do: "schedule", day: 5, visit: 15, panel: PANEL.NR },
    { do: "report", day: 18, rec: "NOT_RECOMMENDED", summary: "Pharmacognosy lab still not equipped; faculty shortfall of four." },
    { do: "advance", day: 20 },
    { do: "advance", day: 38, remarks: "Committee upheld the EVC findings" },
    { do: "decide", day: 45, outcome: "REJECTED", reason: "The EVC and the committee both found the deficiencies unresolved. Restoration is not granted this cycle." },
  ] },
  { inst: "nilgiri", type: "Increase in Intake", ago: 31, programme: "B.E. Computer Science", intake: [60, 120], steps: [
    { do: "advance", day: 12 },
    { do: "schedule", day: 14, visit: 33, panel: PANEL.SR },
  ] },
  { inst: "konkan", type: "Restoration of Intake", ago: 25, programme: "B.E. Mechanical (restore 30 seats)", steps: [
    { do: "schedule", day: 4, visit: 11, panel: PANEL.WR },
    { do: "report", day: 14, rec: "RECOMMEND", summary: "Workshop machinery replaced as required." },
    { do: "advance", day: 16 },
  ] },
  { inst: "mandovi", type: "Change of Site", ago: 2, programme: "Second campus at Margao" },
  { inst: "kaveri", type: "Additional Course", ago: 6, programme: "M.E. Thermal Engineering" },
];

/* Leases: one expired, two expiring within 30 days, the rest valid (validIn counts from today). */
const LEASES: { inst: InstKey; uploadedAgo: number; validIn: number }[] = [
  { inst: "kaveri", uploadedAgo: 380, validIn: 23 },
  { inst: "vaigai", uploadedAgo: 410, validIn: 2600 },
  { inst: "nilgiri", uploadedAgo: 350, validIn: 900 },
  { inst: "palar", uploadedAgo: 300, validIn: 5300 },
  { inst: "sabarmati", uploadedAgo: 420, validIn: -9 },
  { inst: "mandovi", uploadedAgo: 390, validIn: 17 },
  { inst: "ganga", uploadedAgo: 360, validIn: 3300 },
  { inst: "doab", uploadedAgo: 330, validIn: 1500 },
];

/* Evidence on undertakings (days ago). */
const EVIDENCE: { inst: InstKey; uploadedAgo: number; verifiedAgo?: number; file: string }[] = [
  { inst: "vaigai", uploadedAgo: 50, verifiedAgo: 47, file: "grievance_cell_constitution_order.pdf" },
  { inst: "awadh", uploadedAgo: 30, verifiedAgo: 26, file: "audited_accounts_2025_26.pdf" },
  { inst: "konkan", uploadedAgo: 3, file: "faculty_appointment_letters_batch2.pdf" },
];

export function seed(): Db {
  const db = emptyDb();
  const anchor = Date.now();
  const at = (daysAgo: number, minute = 0) => anchor - daysAgo * DAY_MS - 3 * 3_600_000 + minute * 60_000;
  const isoDay = (daysFromToday: number) => new Date(anchor + daysFromToday * DAY_MS).toISOString().slice(0, 10);

  db.clockOverride = at(400);

  /* configuration */
  db.scoreSettings = DEFAULT_SCORE_SETTINGS.map((s) => ({ ...s }));
  db.slaRules = DEFAULT_SLA_RULES.map((r) => ({ ...r, id: nextId(db, "sla") }));
  for (const r of DEFAULT_ROUTES) {
    db.routeTemplates.push({ id: nextId(db, "route"), code: r.code, name: r.name, version: 1, isActive: true, stages: r.stages, updatedAt: new Date(db.clockOverride).toISOString() });
  }
  for (const t of DEFAULT_APPLICATION_TYPES) {
    db.applicationTypes.push({ id: nextId(db, "type"), name: t.name, routeTemplateId: db.routeTemplates.find((r) => r.code === t.route)!.id });
  }

  /* people */
  const regionId: Record<string, string> = {};
  for (const r of REGIONS) {
    const id = nextId(db, "reg");
    regionId[r.key] = id;
    db.regions.push({ id, name: r.name, code: r.key, office: r.office });
  }
  const instId: Record<string, string> = {};
  INSTITUTIONS.forEach((i, n) => {
    const id = nextId(db, "inst");
    instId[i.key] = id;
    db.institutions.push({ id, aicteId: `1-${4152 + n * 37}${6378 + n * 211}`, name: i.name, city: i.city, state: i.state, regionId: regionId[i.region], lateSubmissions12m: i.late });
  });
  for (const s of STAFF) {
    db.users.push({ id: nextId(db, "usr"), name: s.name, email: s.email, password: DEMO_PASSWORD, role: s.role, title: s.title, regionId: s.region ? regionId[s.region] : null, institutionId: null, isActive: true, isDemo: !!s.demo });
  }
  for (const i of INSTITUTIONS) {
    db.users.push({ id: nextId(db, "usr"), name: i.nodal, email: `nodal@${i.key}.demo`, password: DEMO_PASSWORD, role: "INSTITUTION", title: `Nodal officer, ${i.name}`, regionId: null, institutionId: instId[i.key], isActive: true, isDemo: i.key === "kaveri" });
  }
  writeAudit(db, { actor: null, action: "SYSTEM_SEEDED", entityType: "CLOCK", entityId: "seed", after: { regions: db.regions.length, institutions: db.institutions.length, routes: db.routeTemplates.length } });

  const byName = (name: string) => db.users.find((u) => u.name === name)!;
  const nodal = (key: InstKey) => db.users.find((u) => u.role === "INSTITUTION" && u.institutionId === instId[key])!;
  const head = db.users.find((u) => u.role === "BUREAU_HEAD")!;
  const region = (key: InstKey) => INSTITUTIONS.find((i) => i.key === key)!.region;

  /* timeline of events, replayed in order */
  const events: { t: number; run: () => void }[] = [];
  const pushEvent = (t: number, run: () => void) => events.push({ t, run });

  for (const l of LEASES) {
    const until = isoDay(l.validIn);
    let docId = "";
    pushEvent(at(l.uploadedAgo), () => {
      docId = uploadDocument(db, nodal(l.inst), { docType: "LEASE_DEED" }, { name: `land_lease_deed_valid_${until}.pdf`, bytes: new TextEncoder().encode(`Lease deed ${l.inst} valid till ${until}`) }).id;
    });
    pushEvent(at(l.uploadedAgo - 2), () => verifyDocument(db, regionalOfficer(db, regionId[region(l.inst)])!, docId, { fields: [] }));
  }

  APPS.forEach((spec, n) => {
    let appId = "";
    const t0 = (day: number, minute = 0) => at(spec.ago - day, 10 + n + minute);
    const app = () => db.applications.find((a) => a.id === appId)!;
    const type = () => db.applicationTypes.find((x) => x.name === spec.type)!;
    pushEvent(t0(0), () => {
      appId = workflow.submit(db, nodal(spec.inst), {
        applicationTypeId: type().id,
        programme: spec.programme,
        currentIntake: spec.intake?.[0],
        proposedIntake: spec.intake?.[1],
      }).id;
      if (spec.assign && app().assignedTo !== byName(spec.assign).id) {
        workflow.reassign(db, app(), regionalOfficer(db, regionId[region(spec.inst)])!, byName(spec.assign).id);
      }
    });
    for (const s of spec.steps ?? []) {
      pushEvent(t0(s.day, 1), () => {
        const a = app();
        const assignee = db.users.find((u) => u.id === a.assignedTo)!;
        switch (s.do) {
          case "advance":
            return workflow.advance(db, a, assignee, s.remarks);
          case "return":
            return workflow.returnForDeficiency(db, a, assignee, s.reason);
          case "resubmit":
            return workflow.resubmit(db, a, nodal(spec.inst));
          case "schedule":
            return scheduleVisit(db, regionalOfficer(db, a.regionId)!, a.id, { scheduledOn: new Date(t0(s.visit)).toISOString().slice(0, 10), members: s.panel });
          case "report": {
            const visit = [...db.evcVisits].reverse().find((v) => v.applicationId === a.id)!;
            return completeVisit(db, byName(visit.members[0]), visit.id, { summary: s.summary, recommendation: s.rec });
          }
          case "decide":
            return workflow.decide(db, a, head, {
              outcome: s.outcome,
              reason: s.reason,
              undertakings: s.undertaking ? [{ conditionText: s.undertaking.text, dueDate: isoDay(s.undertaking.dueIn) }] : [],
            });
          case "withdraw":
            return workflow.withdraw(db, a, nodal(spec.inst));
        }
      });
    }
  });

  for (const e of EVIDENCE) {
    let docId = "";
    pushEvent(at(e.uploadedAgo), () => {
      const u = db.undertakings.find((x) => x.institutionId === instId[e.inst])!;
      docId = uploadDocument(db, nodal(e.inst), { docType: "EVIDENCE", undertakingId: u.id }, { name: e.file, bytes: new TextEncoder().encode(`${e.file} ${u.conditionText}`) }).id;
      submitEvidence(db, nodal(e.inst), u.id, docId);
    });
    if (e.verifiedAgo !== undefined) {
      pushEvent(at(e.verifiedAgo), () => {
        const u = db.undertakings.find((x) => x.institutionId === instId[e.inst])!;
        const officer = db.users.find((x) => x.role === "SCRUTINY_OFFICER" && x.regionId === regionId[region(e.inst)])!;
        verifyUndertaking(db, officer, u.id, { decision: "VERIFIED" });
      });
    }
  }

  /* the worker's daily deadline job over the last 30 days */
  for (let d = 30; d >= 1; d--) pushEvent(at(d, -60), () => runDeadlineJob(db));

  events.sort((a, b) => a.t - b.t);
  for (const e of events) {
    db.clockOverride = e.t;
    e.run();
  }
  db.clockOverride = null;
  runDeadlineJob(db);
  return db;
}
