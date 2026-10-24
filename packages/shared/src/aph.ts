import type { DocType } from "./enums";

/*
  What the AICTE Approval Process Handbook 2024-27 asks of an applicant, as data.
  The "Apply to AICTE" form reads this to ask the right questions and list the
  documents for each application type and programme, and the case page reads it
  to show which of those documents are on file. Clause and table numbers refer
  to the handbook, so an officer can check any line against the source.
*/

export type AphLevel = "DIPLOMA" | "UG" | "PG";
export const APH_LEVEL_LABEL: Record<AphLevel, string> = { DIPLOMA: "Diploma", UG: "Under Graduate", PG: "Post Graduate" };

/** Per-level norms: Table 1.3 (intake), Table 1.4 (security deposit), Annexure-5 (faculty), Annexure-8 (duration, entry). */
export interface AphLevelNorms {
  divisionSize: string;
  maxCourses: number;
  maxIntake: number;
  securityDepositLakh: number;
  facultyRatio: string;
  duration: string;
  entry: string;
}

export interface AphProgramme {
  key: string;
  name: string;
  /** Table 1.2: minimum funds (₹ lakh) a new institution must show at scrutiny. */
  newInstitutionFundsLakh: number;
  levels: Partial<Record<AphLevel, AphLevelNorms>>;
  /** A few approved course names from Annexure-11, offered as suggestions. */
  courses: string[];
}

const BACHELOR_50 = "A Bachelor's degree with at least 50% marks (45% for reserved categories)";
const PLUS_TWO_45 = "Passed 10+2 with at least 45% marks (40% for reserved categories), or D.Voc in the same sector";

export const APH_PROGRAMMES: AphProgramme[] = [
  {
    key: "ENGINEERING",
    name: "Engineering and Technology",
    newInstitutionFundsLakh: 100,
    levels: {
      DIPLOMA: { divisionSize: "60 or 30", maxCourses: 6, maxIntake: 360, securityDepositLakh: 15, facultyRatio: "1:25", duration: "3 years", entry: "Passed 10th Std./SSC" },
      UG: {
        divisionSize: "60 or 30",
        maxCourses: 6,
        maxIntake: 360,
        securityDepositLakh: 35,
        facultyRatio: "1:20",
        duration: "4 years",
        entry: "Passed 10+2 with Physics/Mathematics/Chemistry or another Table 8.4 subject, 45% in those subjects (40% reserved), or D.Voc",
      },
      PG: { divisionSize: "30", maxCourses: 5, maxIntake: 150, securityDepositLakh: 15, facultyRatio: "1:15", duration: "2 years", entry: BACHELOR_50 },
    },
    courses: [
      "Computer Science and Engineering",
      "Civil Engineering",
      "Mechanical Engineering",
      "Electrical and Electronics Engineering",
      "Electronics and Communication Engineering",
      "Information Technology",
      "Artificial Intelligence (AI) and Data Science",
      "Chemical Engineering",
    ],
  },
  {
    key: "PLANNING",
    name: "Planning",
    newInstitutionFundsLakh: 50,
    levels: {
      UG: { divisionSize: "40", maxCourses: 3, maxIntake: 120, securityDepositLakh: 15, facultyRatio: "1:16", duration: "4 years", entry: "Passed 10+2 with Mathematics, 45% marks (40% reserved), or D.Voc" },
      PG: {
        divisionSize: "30",
        maxCourses: 1,
        maxIntake: 30,
        securityDepositLakh: 15,
        facultyRatio: "1:10",
        duration: "2 years",
        entry: "Bachelor's in Planning, Architecture or Civil Engineering, or a Master's in Geography, Economics or Social Sciences",
      },
    },
    courses: ["Planning", "Urban Planning", "Transportation Planning", "Environmental Planning"],
  },
  {
    key: "APPLIED_ARTS",
    name: "Applied Arts and Crafts",
    newInstitutionFundsLakh: 50,
    levels: {
      DIPLOMA: { divisionSize: "30", maxCourses: 3, maxIntake: 90, securityDepositLakh: 15, facultyRatio: "1:25", duration: "3 years", entry: "Passed 10th Std./SSC" },
      UG: { divisionSize: "30", maxCourses: 3, maxIntake: 90, securityDepositLakh: 15, facultyRatio: "1:15", duration: "4 years", entry: PLUS_TWO_45 },
      PG: { divisionSize: "30", maxCourses: 3, maxIntake: 90, securityDepositLakh: 15, facultyRatio: "1:15", duration: "2 years", entry: "Bachelor's in Fine Arts with 50% marks (45% reserved)" },
    },
    courses: ["Fine Arts", "Applied Arts", "Animation", "Textile Design"],
  },
  {
    key: "DESIGN",
    name: "Design",
    newInstitutionFundsLakh: 50,
    levels: {
      DIPLOMA: { divisionSize: "30", maxCourses: 3, maxIntake: 90, securityDepositLakh: 15, facultyRatio: "1:25", duration: "3 years", entry: "Passed 10th Std./SSC" },
      UG: { divisionSize: "30", maxCourses: 5, maxIntake: 150, securityDepositLakh: 15, facultyRatio: "1:15", duration: "4 years", entry: PLUS_TWO_45 },
      PG: { divisionSize: "15", maxCourses: 3, maxIntake: 45, securityDepositLakh: 15, facultyRatio: "1:15", duration: "2 years", entry: "A 4-year Bachelor's degree with 50% marks (45% reserved)" },
    },
    courses: ["Communication Design", "Fashion Design", "Industrial Design", "Interior Design"],
  },
  {
    key: "HMCT",
    name: "Hotel Management and Catering Technology",
    newInstitutionFundsLakh: 50,
    levels: {
      DIPLOMA: {
        divisionSize: "60",
        maxCourses: 3,
        maxIntake: 180,
        securityDepositLakh: 15,
        facultyRatio: "1:25",
        duration: "3 years after 10+2, or 5 years after 10th",
        entry: "Passed 10+2 (3-year course) or 10th Std. (5-year course)",
      },
      UG: { divisionSize: "60", maxCourses: 3, maxIntake: 180, securityDepositLakh: 15, facultyRatio: "1:20", duration: "4 years", entry: PLUS_TWO_45 },
      PG: { divisionSize: "30", maxCourses: 3, maxIntake: 90, securityDepositLakh: 15, facultyRatio: "1:12", duration: "2 years", entry: "A 4-year Bachelor's in Hotel Management with 50% marks (45% reserved)" },
    },
    courses: ["Hotel Management and Catering Technology", "Hospitality and Tourism Administration", "Culinary Arts"],
  },
  {
    key: "COMPUTER_APPLICATIONS",
    name: "Computer Applications",
    newInstitutionFundsLakh: 50,
    levels: {
      UG: { divisionSize: "60 or 30", maxCourses: 5, maxIntake: 300, securityDepositLakh: 5, facultyRatio: "1:25", duration: "3 or 4 years", entry: "Passed 10+2 as per the affiliating university, or a diploma in Commercial Practice" },
      PG: {
        divisionSize: "60",
        maxCourses: 5,
        maxIntake: 300,
        securityDepositLakh: 15,
        facultyRatio: "1:20",
        duration: "2 years",
        entry: "Any graduation with 50% marks (45% reserved), preferably with Mathematics at 10+2 or graduation",
      },
    },
    courses: ["BCA", "MCA"],
  },
  {
    key: "MANAGEMENT",
    name: "Management",
    newInstitutionFundsLakh: 50,
    levels: {
      UG: { divisionSize: "60 or 30", maxCourses: 5, maxIntake: 300, securityDepositLakh: 5, facultyRatio: "1:25", duration: "3 or 4 years", entry: "Passed 10+2 as per the affiliating university" },
      PG: { divisionSize: "60", maxCourses: 6, maxIntake: 360, securityDepositLakh: 15, facultyRatio: "1:20", duration: "2 years", entry: "A 3-year Bachelor's degree with 50% marks (45% reserved)" },
    },
    courses: ["BBA / BMS", "MBA (Marketing Management)", "PGDM (Business Analytics)", "MBA (Human Resource Management)"],
  },
];

export const aphProgramme = (key: string | undefined) => APH_PROGRAMMES.find((p) => p.key === key);

/* ── Questions and documents per application type ───────────────────── */

/** What a question or document rule can look at: the chosen programme, level and the answers so far. */
export interface AphContext {
  programme?: AphProgramme;
  level?: AphLevel;
  answers: Record<string, string>;
  /** Today on the API clock (yyyy-mm-dd), for time limits such as the 7-day appeal window. */
  today: string;
}

export interface AphQuestion {
  key: string;
  label: string;
  kind: "text" | "number" | "date" | "yesno" | "select" | "textarea";
  options?: string[];
  placeholder?: string;
  help?: string;
  ref?: string;
  required?: boolean;
  showIf?: (ctx: AphContext) => boolean;
  /** A handbook rule this answer would break, worded for the applicant. */
  warn?: (value: string, ctx: AphContext) => string | null;
}

export type AphFormat = "PDF" | "PHOTO";

export interface AphDocument {
  key: string;
  label: string;
  /** PDF only, or a PDF or a clear photo (PNG/JPG). */
  formats: AphFormat[];
  /** How FlowPilot stores it (and whether it tracks the document's validity). */
  docType: DocType;
  required: boolean;
  ref: string;
  note?: string;
  showIf?: (ctx: AphContext) => boolean;
}

export interface AphRequirement {
  key: string;
  /** Matched against the application type name, case-insensitively. */
  match: string[];
  ref: string;
  summary: string;
  /** Table 2.1 / 1.1 TER charges, as the applicant should expect them. */
  fee: string;
  questions: AphQuestion[];
  documents: AphDocument[];
  /** Kept ready for the Expert Visit Committee (Annexure-1 §1.2); not uploaded now. */
  atVisit?: string[];
}

const yes = (ctx: AphContext, key: string) => ctx.answers[key] === "Yes";
const isEngineering = (ctx: AphContext) => ctx.programme?.key === "ENGINEERING";
const PDF: AphFormat[] = ["PDF"];
const PDF_OR_PHOTO: AphFormat[] = ["PDF", "PHOTO"];

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Words a self-financing institution may not use in its name (Clause 1.5.4). */
const RESTRICTED_NAME = /\b(iit|iim|iisc|nit|iiser|iiit|iiest|aicte|ugc|government|india|indian|national|all india|commission)\b/i;

const nameWarn = (value: string) =>
  value && RESTRICTED_NAME.test(value)
    ? "Clause 1.5.4: a private institution may not use words such as India, Indian, National, Government, or an abbreviation like IIT/NIT/IIM in its name."
    : null;

/** Annexure-2 §2.1: what every existing institution uploads for Extension of Approval. */
const EXISTING_INSTITUTION_DOCS: AphDocument[] = [
  { key: "affidavit2", label: "Affidavit-2", formats: PDF, docType: "AFFIDAVIT", required: true, ref: "Annexure-2 §2.1(i)", note: "On ₹100 e-stamp paper, sworn before a magistrate, notary or oath commissioner, digitally signed (DSC)." },
  { key: "terReceipt", label: "TER charges payment receipt", formats: PDF_OR_PHOTO, docType: "OTHER", required: true, ref: "Annexure-2 §2.1(ii)" },
  { key: "occupancy", label: "Occupancy / Completion certificate", formats: PDF_OR_PHOTO, docType: "BUILDING_COMPLETION", required: true, ref: "Annexure-2 §2.1(iii)", note: "Or Building Licence / Form D, issued by the competent authority (Annexure-14)." },
  {
    key: "structural",
    label: "Structural stability certificate",
    formats: PDF,
    docType: "OTHER",
    required: true,
    ref: "Annexure-2 §2.1(iv), Clause 6.17(h)",
    note: "From a registered structural engineer; valid for 5 years.",
    showIf: (ctx) => yes(ctx, "buildingOver30"),
  },
  { key: "fireSafety", label: "Fire safety certificate", formats: PDF_OR_PHOTO, docType: "FIRE_NOC", required: true, ref: "Annexure-2 §2.1(v)", note: "Must be valid on the date of submission." },
  { key: "satelliteMap", label: "Satellite map with GPS coordinates", formats: PDF_OR_PHOTO, docType: "OTHER", required: true, ref: "Annexure-2 §2.1(vi)", note: "Latitude and longitude at the entrance of the main building marked on it." },
  { key: "auditedAccounts", label: "Audited statement of accounts", formats: PDF, docType: "AUDITED_ACCOUNTS", required: true, ref: "Annexure-2 §2.1(vii)", note: "Of the Trust / Society / Company, for the previous year." },
];

const NOC_UNIVERSITY: AphDocument = {
  key: "nocUniversity",
  label: "NOC from the affiliating University / Board",
  formats: PDF,
  docType: "OTHER",
  required: true,
  ref: "Format-2",
};

const RESOLUTION: AphDocument = {
  key: "resolution",
  label: "Resolution of the Trust / Society / Company",
  formats: PDF,
  docType: "OTHER",
  required: true,
  ref: "Format-3",
  note: "Signed by the Chairman or Secretary.",
};

const BUILDING_OVER_30: AphQuestion = {
  key: "buildingOver30",
  label: "Is the building more than 30 years old (counted from its completion certificate)?",
  kind: "yesno",
  required: true,
  ref: "Clause 6.17(h)",
  help: "If yes, a structural stability certificate is also needed.",
};

const CORE_BRANCHES: AphQuestion = {
  key: "threeCoreBranches",
  label: "Does the institution already offer at least three core branches?",
  kind: "yesno",
  required: true,
  ref: "Clause 2.6(c)",
  showIf: isEngineering,
  warn: (v) => (v === "No" ? "Clause 2.6(c): an increase in intake or a new course in Engineering needs at least three core branches already running." : null),
};

export const APH_REQUIREMENTS: AphRequirement[] = [
  {
    key: "EOA",
    match: ["extension of approval"],
    ref: "Chapter II, Clause 2.5 · Annexure-2 §2.1",
    summary: "Yearly approval based on self-disclosure. Approved on the documents you upload; an Expert Visit may be held at random.",
    fee: "₹0.20 lakh per division (₹0.40 lakh for PGDM/MBA); ₹0.05 lakh for Government institutions",
    questions: [
      { key: "academicYear", label: "Academic year applied for", kind: "text", placeholder: "e.g. 2025-26", required: true },
      { key: "approvedIntake", label: "Total approved intake this year", kind: "number", required: true },
      {
        key: "extendedEoa",
        label: "Does the institution meet a criterion for a 3-year Extension of Approval?",
        kind: "select",
        options: ["None", "Ranked in NIRF (8th edition)", "Ranked in QS Asia 2024", "30% of courses NBA-accredited", "NAAC score 3.01 or above", "Autonomous status", "Over 80% admissions for 5 years"],
        required: true,
        ref: "Clause 2.1(a)",
      },
      { key: "landLeased", label: "Is the land held on lease?", kind: "yesno", required: true, ref: "Clause 2.1(e)", help: "A lease must still have at least as many years to run as your longest course." },
      BUILDING_OVER_30,
      {
        key: "regularPrincipal",
        label: "Is a regular, qualified Principal / Director in place?",
        kind: "yesno",
        required: true,
        ref: "Clause 7.4(b)",
        warn: (v) => (v === "No" ? "Clause 7.4(b): an institution without a qualified Principal / Director for more than 12 months faces penal action." : null),
      },
    ],
    documents: [
      ...EXISTING_INSTITUTION_DOCS,
      { key: "leaseDeed", label: "Registered lease deed", formats: PDF, docType: "LEASE_DEED", required: true, ref: "Clause 2.1(e)", showIf: (ctx) => yes(ctx, "landLeased") },
    ],
  },
  {
    key: "NAME_CHANGE",
    match: ["change of name", "change in the name"],
    ref: "Chapter II, Clause 2.19 · Annexure-2 §2.10",
    summary: "Change in the name of the institution. Checked by the Scrutiny Committee only.",
    fee: "₹0.60 lakh; ₹0.10 lakh for Government institutions",
    questions: [
      { key: "currentName", label: "Current name of the institution", kind: "text", required: true },
      { key: "proposedName", label: "Proposed new name", kind: "text", required: true, ref: "Clauses 1.5.4, 1.5.5", warn: nameWarn },
      {
        key: "nameInUse",
        label: "Does another institution in the state already use this name?",
        kind: "yesno",
        required: true,
        ref: "Clause 1.5.5",
        warn: (v) => (v === "Yes" ? "Clause 1.5.5: add the name of the village, town or city to the institution's name." : null),
      },
    ],
    documents: [
      { ...NOC_UNIVERSITY, note: "Or a receipt with the university's official seal showing you submitted the request." },
      RESOLUTION,
      { key: "terReceipt", label: "TER charges payment receipt", formats: PDF_OR_PHOTO, docType: "OTHER", required: true, ref: "Table 2.1" },
    ],
  },
  {
    key: "COURSE_CLOSURE",
    match: ["closure of course", "closure of programme", "reduction in intake"],
    ref: "Chapter II, Clause 2.18 · Annexure-2 §2.9",
    summary: "Closing a course or programme, reducing intake, or merging courses. Checked by the Scrutiny Committee only.",
    fee: "₹0.60 lakh; ₹0.10 lakh for Government institutions",
    questions: [
      { key: "request", label: "What are you asking for?", kind: "select", options: ["Closure of the course", "Reduction in intake", "Merger of courses", "Change in the name of the course"], required: true },
      { key: "courseToClose", label: "Course(s) concerned", kind: "text", required: true },
      { key: "studentsEnrolled", label: "Students currently studying in the course", kind: "number", required: true, help: "The NOC must say how these students will finish their studies." },
      {
        key: "coreBranch",
        label: "Is it a core branch (e.g. Civil, Mechanical, Electrical, Computer Science)?",
        kind: "yesno",
        required: true,
        ref: "Clause 2.18(a)",
        showIf: isEngineering,
        warn: (v) => (v === "Yes" ? "Clause 2.18(a): core branches can only be reduced down to 30 seats, and closing one cannot be used to justify a new course or more intake." : null),
      },
    ],
    documents: [{ ...NOC_UNIVERSITY, note: "With the arrangements made for students already studying in the course." }, RESOLUTION],
  },
  {
    key: "NEW_INSTITUTION",
    match: ["new institution"],
    ref: "Chapter I · Annexure-1 §1.1",
    summary: "Approval to set up a new technical institution. Goes through Scrutiny / Re-Scrutiny, then an Expert Visit Committee.",
    fee: "₹10 lakh; ₹1 lakh for Government, women-only, PwBD, J&K, Ladakh or North-East institutions (Table 1.1)",
    questions: [
      { key: "proposedName", label: "Proposed name of the institution", kind: "text", required: true, ref: "Clause 1.5.4", warn: nameWarn },
      { key: "promoter", label: "Who is the promoter?", kind: "select", options: ["Society", "Trust", "Section 8 Company", "Central / State Government / UT", "PPP / BOT"], required: true, ref: "Clause 1.3.4" },
      {
        key: "foreignEquity",
        label: "Does the promoter have any foreign equity, directly or indirectly?",
        kind: "yesno",
        required: true,
        ref: "Clause 1.3.4",
        warn: (v) => (v === "Yes" ? "Clause 1.3.4: a company with foreign equity may not set up a technical institution (except where the Government allows it)." : null),
      },
      {
        key: "landHolding",
        label: "How is the land held?",
        kind: "select",
        options: ["Owned (sale / gift / settlement deed)", "Government land", "Leased for 30 years or more"],
        required: true,
        ref: "Clause 6.17(a)",
      },
      { key: "landArea", label: "Land area (acres)", kind: "number", required: true, ref: "Annexure-3 §3.1", help: "In at most three plots, no more than 2 km apart." },
      {
        key: "coursesProposed",
        label: "Number of courses proposed",
        kind: "number",
        required: true,
        ref: "Clause 1.7.1, Table 1.3",
        warn: (v, ctx) => {
          const n = Number(v);
          const norms = ctx.level && ctx.programme?.levels[ctx.level];
          if (isEngineering(ctx) && n > 0 && n < 4) return "Clause 1.7.1: a new Engineering institution starts with at least four courses: three core branches and one emerging area.";
          if (norms && n > norms.maxCourses) return `Table 1.3: at most ${norms.maxCourses} courses at this level.`;
          return null;
        },
      },
      {
        key: "totalIntake",
        label: "Total intake proposed",
        kind: "number",
        required: true,
        ref: "Table 1.3",
        warn: (v, ctx) => {
          const norms = ctx.level && ctx.programme?.levels[ctx.level];
          return norms && Number(v) > norms.maxIntake ? `Table 1.3: the maximum intake for a new institution at this level is ${norms.maxIntake}.` : null;
        },
      },
      {
        key: "fundsLakh",
        label: "Funds available for operations (₹ lakh, as FDRs or bank balance)",
        kind: "number",
        required: true,
        ref: "Clause 1.5.3, Table 1.2",
        warn: (v, ctx) =>
          ctx.programme && v && Number(v) < ctx.programme.newInstitutionFundsLakh
            ? `Table 1.2: ${ctx.programme.name} needs at least ₹${ctx.programme.newInstitutionFundsLakh} lakh in the promoter's name at scrutiny.`
            : null,
      },
      { key: "minority", label: "Is it a minority institution?", kind: "yesno", required: true },
      { key: "vernacularLand", label: "Are the land documents in a regional language?", kind: "yesno", required: true, help: "If yes, attach a notarised English translation." },
    ],
    documents: [
      { key: "buildingPlan", label: "Approved building plan", formats: PDF, docType: "OTHER", required: true, ref: "Annexure-1 §1.1(i), Certificate-2", note: "Prepared by a registered architect and approved by the competent authority (Annexure-14)." },
      { key: "affidavit2", label: "Affidavit-2", formats: PDF, docType: "AFFIDAVIT", required: true, ref: "Annexure-1 §1.1(ii)", note: "On ₹100 e-stamp paper, sworn and digitally signed." },
      RESOLUTION,
      { key: "occupancy", label: "Occupancy / Completion certificate", formats: PDF_OR_PHOTO, docType: "BUILDING_COMPLETION", required: true, ref: "Annexure-1 §1.1(iv)", note: "If the building is not finished, an affidavit to produce it on completion." },
      { key: "fireSafety", label: "Fire safety certificate", formats: PDF_OR_PHOTO, docType: "FIRE_NOC", required: true, ref: "Annexure-1 §1.1(v)" },
      { key: "bankCertificate", label: "Bank manager's certificate with FDRs / statement", formats: PDF, docType: "OTHER", required: true, ref: "Annexure-1 §1.1(vi), Certificate-3" },
      { key: "registration", label: "Registration of the Trust / Society / Company", formats: PDF, docType: "OTHER", required: true, ref: "Annexure-1 §1.1(viii)", note: "With members, objectives, Memorandum of Association and rules, attested." },
      {
        key: "companyBundle",
        label: "Company incorporation papers",
        formats: PDF,
        docType: "OTHER",
        required: true,
        ref: "Annexure-1 §1.5",
        note: "Certificate of incorporation, MoA and AoA (not-for-profit clause), PAN, TAN, details of directors.",
        showIf: (ctx) => ctx.answers.promoter === "Section 8 Company",
      },
      { key: "landDocuments", label: "Land documents in the applicant's name", formats: PDF, docType: "LEASE_DEED", required: true, ref: "Annexure-1 §1.1(xii)", note: "Registered sale, gift or settlement deed, or a registered lease of at least 30 years." },
      {
        key: "affidavit7",
        label: "Joint Affidavit-7 (irrevocable lease)",
        formats: PDF,
        docType: "AFFIDAVIT",
        required: true,
        ref: "Annexure-1, Affidavit-7",
        showIf: (ctx) => ctx.answers.landHolding === "Leased for 30 years or more",
      },
      { key: "landTranslation", label: "Notarised English translation of land documents", formats: PDF, docType: "OTHER", required: true, ref: "Annexure-1 §1.1", showIf: (ctx) => yes(ctx, "vernacularLand") },
      { key: "advocate", label: "Advocate's certificate on land and registration", formats: PDF, docType: "OTHER", required: true, ref: "Certificate-1" },
      { key: "landUse", label: "Land use / conversion certificate", formats: PDF_OR_PHOTO, docType: "OTHER", required: true, ref: "Clause 6.17(e)" },
      { key: "auditedAccounts", label: "Audited accounts for the last three years", formats: PDF, docType: "AUDITED_ACCOUNTS", required: false, ref: "Annexure-1 §1.1", note: "Where applicable." },
      { key: "dpr", label: "Detailed Project Report (DPR)", formats: PDF, docType: "OTHER", required: true, ref: "Annexure-1 §1.1" },
      { key: "highTension", label: "Undertaking on high-tension lines", formats: PDF, docType: "OTHER", required: true, ref: "Annexure-1 §1.1", note: "That none passes through the campus, or the electricity board's safety certificate." },
      { key: "minorityCertificate", label: "Minority status certificate", formats: PDF_OR_PHOTO, docType: "OTHER", required: true, ref: "Annexure-1 §1.1", showIf: (ctx) => yes(ctx, "minority") },
      {
        key: "bog",
        label: "Board of Governors composition",
        formats: PDF,
        docType: "OTHER",
        required: true,
        ref: "Annexure-1 §1.1(ix), Annexure-17",
        note: "For standalone PGDM institutions.",
        showIf: (ctx) => ctx.programme?.key === "MANAGEMENT" && ctx.level === "PG",
      },
    ],
    atVisit: [
      "Advertisement in a national daily for recruiting the Principal / Director and faculty",
      "Proof of internet bandwidth (Mbps)",
      "List of library book titles and volumes, with invoices for books and equipment",
      "Journal subscriptions as per Annexure-4",
      "Sanction of electrical load from the supply company",
      "Architect's certificate on sewage disposal, barrier-free access and approach roads",
      "A 30-minute video of the campus, uploaded with the link on the AICTE portal",
    ],
  },
  {
    key: "INTAKE_INCREASE",
    match: ["increase in intake"],
    ref: "Chapter II, Clause 2.6 · Annexure-2 §2.6",
    summary: "More seats in an existing course. Goes through Scrutiny, then an Expert Visit to check infrastructure and faculty for the larger intake.",
    fee: "₹1.25 lakh; ₹0.15 lakh for Government institutions",
    questions: [
      { key: "course", label: "Course whose intake is to increase", kind: "text", required: true },
      CORE_BRANCHES,
      {
        key: "inquiryPending",
        label: "Is any Central / State agency inquiry pending against the institution?",
        kind: "yesno",
        required: true,
        ref: "Clause 2.6(e)",
        warn: (v) => (v === "Yes" ? "Clause 2.6(e): no increase in intake is given while such an inquiry is pending." : null),
      },
      { key: "facultyReady", label: "Is faculty in place for the higher intake at the handbook's faculty:student ratio?", kind: "yesno", required: true, ref: "Clause 2.6(b), Annexure-5" },
      { key: "regionalLanguage", label: "Is this an extra division taught in an Indian / regional language?", kind: "yesno", required: false, ref: "Clause 2.6", help: "One supernumerary division of 30/60 seats is allowed." },
    ],
    documents: [
      { key: "affidavit8", label: "Affidavit-8", formats: PDF, docType: "AFFIDAVIT", required: true, ref: "Annexure-2 §2.6(i)", note: "On ₹100 e-stamp paper, sworn before a magistrate, notary or oath commissioner." },
      { ...RESOLUTION, ref: "Annexure-2 §2.6(iii), Format-3", note: "Allocating land, building and funds for the higher intake." },
      { key: "buildingPlan", label: "Building plan covering the extra built-up area", formats: PDF, docType: "OTHER", required: true, ref: "Clause 2.6(d)" },
      { ...NOC_UNIVERSITY, required: false, note: "Must be obtained before the academic session starts (Clause 2.6, Note 3)." },
    ],
    atVisit: ["Faculty appointed for the higher intake, with salary statements", "Laboratories, classrooms and equipment for the extra divisions"],
  },
  {
    key: "SITE_CHANGE",
    match: ["change of site", "change of location"],
    ref: "Chapter II, Clause 2.17 · Annexure-2 §2.3",
    summary: "Moving the whole institution to a new site. Needs the same land and building documents as a new institution, then an Expert Visit at the new site.",
    fee: "₹3.50 lakh; ₹0.25 lakh for Government institutions",
    questions: [
      { key: "currentSite", label: "Current address", kind: "textarea", required: true },
      { key: "newSite", label: "Proposed new site address", kind: "textarea", required: true },
      {
        key: "sameJurisdiction",
        label: "Is the new site within the jurisdiction of the current affiliating University / Board?",
        kind: "yesno",
        required: true,
        ref: "Clause 2.17(b)",
        warn: (v, ctx) =>
          v === "No" && !(ctx.programme?.key === "MANAGEMENT" && ctx.level === "PG")
            ? "Clause 2.17(b): a change of site is allowed only within the current university's jurisdiction (PGDM institutions excepted)."
            : null,
      },
      {
        key: "partialShift",
        label: "Are only some programmes moving?",
        kind: "yesno",
        required: true,
        ref: "Clause 2.17(i)",
        warn: (v) => (v === "Yes" ? "Clause 2.17(i): requests to shift only part of the programmes are not considered." : null),
      },
      { key: "newBuiltUp", label: "Built-up area at the new site (sq m)", kind: "number", required: true, ref: "Annexure-3 §3.2" },
    ],
    documents: [
      NOC_UNIVERSITY,
      RESOLUTION,
      { key: "affidavit2", label: "Affidavit-2", formats: PDF, docType: "AFFIDAVIT", required: true, ref: "Annexure-1 §1.1(ii)" },
      { key: "landDocuments", label: "Land documents for the new site", formats: PDF, docType: "LEASE_DEED", required: true, ref: "Annexure-1 §1.1(xii)" },
      { key: "buildingPlan", label: "Approved building plan for the new site", formats: PDF, docType: "OTHER", required: true, ref: "Annexure-1 §1.1(i)" },
      { key: "occupancy", label: "Occupancy / Completion certificate (new site)", formats: PDF_OR_PHOTO, docType: "BUILDING_COMPLETION", required: true, ref: "Annexure-1 §1.1(iv)" },
      { key: "fireSafety", label: "Fire safety certificate (new site)", formats: PDF_OR_PHOTO, docType: "FIRE_NOC", required: true, ref: "Annexure-1 §1.1(v)" },
      { key: "landUse", label: "Land use / conversion certificate (new site)", formats: PDF_OR_PHOTO, docType: "OTHER", required: true, ref: "Clause 6.17(e)" },
      { key: "advocate", label: "Advocate's certificate on the new land", formats: PDF, docType: "OTHER", required: true, ref: "Certificate-1" },
    ],
    atVisit: ["Complete infrastructure at the new site; equipment and library move only after approval (Clause 2.17(d))"],
  },
  {
    key: "ADDITIONAL_COURSE",
    match: ["additional course", "new course"],
    ref: "Chapter II, Clause 2.6 · Annexure-2 §2.6",
    summary: "Starting a new course in an existing programme. Checked at an Expert Visit for labs, faculty and built-up area.",
    fee: "₹1.25 lakh; ₹0.15 lakh for Government institutions",
    questions: [
      { key: "newCourse", label: "Name of the new course", kind: "text", required: true },
      { key: "newCourseIntake", label: "Intake proposed for the new course", kind: "number", required: true },
      CORE_BRANCHES,
      {
        key: "inAnnexure11",
        label: "Is the course name in the approved list (Annexure-11)?",
        kind: "yesno",
        required: true,
        ref: "Clause 6.7(a)",
        warn: (v) => (v === "No" ? "Clause 6.7(a): a course not in Annexure-11 needs AICTE's prior concurrence; send the syllabus to the Policy and Academic Planning Bureau before 30 November." : null),
      },
    ],
    documents: [
      { key: "affidavit8", label: "Affidavit-8", formats: PDF, docType: "AFFIDAVIT", required: true, ref: "Annexure-2 §2.6(i)" },
      { ...RESOLUTION, ref: "Annexure-2 §2.6(iii), Format-3", note: "Starting the course and allocating land, building and funds for it." },
      { ...NOC_UNIVERSITY, ref: "Format-2 (viii)", note: "For starting the new course." },
      {
        key: "syllabus",
        label: "Syllabus and curriculum endorsed by the University",
        formats: PDF,
        docType: "OTHER",
        required: true,
        ref: "Clause 6.7(a)",
        showIf: (ctx) => ctx.answers.inAnnexure11 === "No",
      },
    ],
    atVisit: ["Laboratories and equipment for the new course as per the university curriculum", "Faculty for the new course at the handbook ratio"],
  },
  {
    key: "RESTORATION",
    match: ["restoration"],
    ref: "Chapter II, Clause 2.16 · Clause 7.11 · Annexure-2 §2.1",
    summary: "Restoring intake cut by an earlier penal action or a break in approval. Scrutiny and an Expert Visit check that the deficiencies are fixed.",
    fee: "₹2.50 lakh; ₹0.50 lakh for Government institutions",
    questions: [
      { key: "penalAction", label: "Which action is being restored?", kind: "select", options: ["Reduction in intake", "No admission", "Break in Extension of Approval"], required: true, ref: "Clause 2.16" },
      { key: "penalYear", label: "Academic year in which the action was taken", kind: "text", placeholder: "e.g. 2024-25", required: true },
      { key: "restoreTo", label: "Intake to be restored to", kind: "number", required: true },
      { key: "deficienciesFixed", label: "How were the deficiencies fixed?", kind: "textarea", required: true },
      BUILDING_OVER_30,
    ],
    documents: [
      { key: "compliance", label: "Compliance report on the deficiencies", formats: PDF, docType: "EVIDENCE", required: true, ref: "Clause 7.11" },
      ...EXISTING_INSTITUTION_DOCS,
      RESOLUTION,
    ],
  },
  {
    key: "APPEAL",
    match: ["appeal"],
    ref: "Clause 1.11 · Clause 2.24",
    summary: "An appeal to the Standing Appellate Committee against a decision of the Executive Committee. Allowed once, within 7 days of the decision.",
    fee: "₹0.60 lakh for an additional Standing Hearing / Appellate Committee; ₹0.15 lakh for Government institutions",
    questions: [
      {
        key: "decisionDate",
        label: "Date of the Letter of Deficiency / decision",
        kind: "date",
        required: true,
        ref: "Clause 1.11(a), 2.24(a)",
        warn: (v, ctx) => (v && daysBetween(v, ctx.today) > 7 ? "Clauses 1.11(a) and 2.24(a): an appeal must be made within 7 days of the decision." : null),
      },
      { key: "decisionRef", label: "Reference number of the letter / speaking order", kind: "text", required: true },
      { key: "contested", label: "Deficiencies you are contesting, and how each is now fixed", kind: "textarea", required: true },
      { key: "representatives", label: "The two representatives who will appear", kind: "text", required: true, ref: "Clause 1.11(d)", placeholder: "Name, designation; name, designation" },
    ],
    documents: [
      { key: "decisionLetter", label: "Letter of Deficiency / speaking order", formats: PDF, docType: "OTHER", required: true, ref: "Clause 1.11(a)" },
      { key: "complianceProof", label: "Proof of compliance for each deficiency", formats: PDF_OR_PHOTO, docType: "EVIDENCE", required: true, ref: "Clause 1.11(c)" },
      { key: "photoIds", label: "Self-attested photo ID of both representatives", formats: PDF_OR_PHOTO, docType: "OTHER", required: true, ref: "Clause 1.11(d)" },
      { key: "authorisation", label: "Authorisation of the representatives by the Trust", formats: PDF, docType: "OTHER", required: true, ref: "Clause 1.11(d)" },
    ],
  },
];

/** A type the handbook map does not know yet (added by an admin) gets the general Annexure-2 list. */
const FALLBACK: AphRequirement = {
  key: "GENERAL",
  match: [],
  ref: "Chapter II · Annexure-2",
  summary: "Processed as per the Approval Process Handbook. Upload the general documents for an existing institution; the scrutiny officer may ask for more.",
  fee: "As per Table 2.1",
  questions: [BUILDING_OVER_30],
  documents: [...EXISTING_INSTITUTION_DOCS, RESOLUTION],
};

export function aphRequirementFor(typeName: string | undefined): AphRequirement {
  const name = (typeName ?? "").toLowerCase();
  return APH_REQUIREMENTS.find((r) => r.match.some((m) => name.includes(m))) ?? FALLBACK;
}

export const aphQuestionsFor = (req: AphRequirement, ctx: AphContext) => req.questions.filter((q) => !q.showIf || q.showIf(ctx));
export const aphDocumentsFor = (req: AphRequirement, ctx: AphContext) => req.documents.filter((d) => !d.showIf || d.showIf(ctx));

/** Uploads from the form are named "<label> - <original file name>", so the case page can tell which requirement a file meets. */
export const aphFileName = (doc: Pick<AphDocument, "label">, original: string) => `${doc.label.replace(/[\\/:*?"<>|]/g, "")} - ${original}`;
export const aphFileMatches = (doc: Pick<AphDocument, "label">, fileName: string) => fileName.startsWith(`${doc.label.replace(/[\\/:*?"<>|]/g, "")} - `);
