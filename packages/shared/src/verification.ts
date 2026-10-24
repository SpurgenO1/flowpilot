import { APH_REQUIREMENTS, aphFileMatches, type AphDocument } from "./aph";
import type { DocType } from "./enums";

/*
  What an officer must confirm before a document counts as verified. The web
  app shows these as a checklist and the API refuses a verification that does
  not tick every one, so "verified" always means someone read the file against
  the Approval Process Handbook, not just clicked a button.
*/

const EVERY_DOCUMENT = [
  "I opened the file and read every page; it is legible and nothing is missing",
  "It belongs to this institution: the name and address match the application",
];

const BY_TYPE: Record<DocType, string[]> = {
  AFFIDAVIT: [
    "On ₹100 non-judicial stamp paper or e-stamp paper",
    "Sworn before a First Class Judicial Magistrate, Notary or Oath Commissioner, with seal and signature",
    "Signed by the Chairman or Secretary of the Trust / Society / Company",
    "Digitally signed (DSC)",
    "What it states matches the application (what is applied for, dates and numbers)",
  ],
  FIRE_NOC: [
    "Issued by the state Fire and Rescue department",
    "The premises named on it is this institution's campus",
    "The validity date entered below matches the certificate",
  ],
  BUILDING_COMPLETION: [
    "Issued by the competent authority for this state (Annexure-14), with seal, signature and reference number",
    "Covers the buildings the institution uses",
  ],
  LEASE_DEED: [
    "Registered with the Sub-Registrar: registration number and date are on it",
    "In the name of the Trust / Society / Company that applied",
    "Survey numbers and land area match the application",
    "If leased: for at least 30 years, with enough years left to cover the longest course (Clause 6.17(a))",
  ],
  AUDITED_ACCOUNTS: [
    "Signed and stamped by a Chartered Accountant, with membership number or UDIN",
    "For the right financial year, in the name of the Trust / Society / Company",
  ],
  EVIDENCE: ["It shows exactly what the deficiency or undertaking asked for", "It is dated after the deficiency or undertaking was raised"],
  EVC_REPORT: ["Signed by every member of the Expert Visit Committee", "Records the visit date and a recommendation"],
  OTHER: [],
};

/** Extra checks for particular handbook documents, by their key in aph.ts. */
const BY_APH_DOCUMENT: Record<string, string[]> = {
  resolution: ["In Format-3, on the Trust / Society / Company letterhead", "Signed by the Chairman or Secretary", "Names the exact request made in this application"],
  nocUniversity: ["Issued by the affiliating University / Board in Format-2, signed by the Registrar or Director", "Names this institution and the exact change requested"],
  buildingPlan: ["Approved by the competent authority: approval number and seal are on it", "Prepared and signed by an architect registered with the Council of Architecture"],
  bankCertificate: ["On bank letterhead, signed by the branch manager", "Funds are in the applicant's name and meet the Table 1.2 minimum"],
  terReceipt: ["Transaction ID and date are on it", "The amount matches the TER charge for this application type"],
  satelliteMap: ["Latitude and longitude are marked at the entrance of the main building"],
  registration: ["Registration number and date are on it", "Members, objectives, Memorandum of Association and rules are included and attested"],
  companyBundle: ["Section 8 certificate of incorporation is included", "The MoA says the company is not for profit and any surplus goes to the institution", "PAN and TAN are included"],
  advocate: ["On the advocate's letterhead with Bar Council enrolment number", "Says the land title is clear and in the applicant's name"],
  landUse: ["Issued by the competent authority", "Allows educational use for the whole land area"],
  dpr: ["Covers the programmes, intake, buildings, finances and timeline proposed"],
  highTension: ["States that no high-tension line crosses the campus, or includes the electricity board's safety certificate"],
  minorityCertificate: ["Issued by the competent authority and valid on the date of application"],
  bog: ["Composition follows Annexure-17: at least 11 members, including the AICTE nominee for PGDM institutions"],
  structural: ["Issued by a registered structural engineer", "Dated within the last 5 years"],
  syllabus: ["Endorsed by the Registrar or Director of the affiliating University"],
  landTranslation: ["Notarised", "Matches the original land documents line for line"],
  affidavit7: ["Signed by both the lessor and the lessee", "Says the lease is irrevocable for 30 years"],
  affidavit8: ["Names the course and the intake applied for"],
  decisionLetter: ["Reference number and date match the appeal"],
  complianceProof: ["There is proof for each deficiency being contested"],
  photoIds: ["Self-attested", "Names match the representatives named in the appeal"],
  authorisation: ["Signed by the Chairman or Secretary and names both representatives"],
  compliance: ["Answers every deficiency behind the penal action"],
};

const HANDBOOK_DOCUMENTS: AphDocument[] = APH_REQUIREMENTS.flatMap((r) => r.documents);

/** The handbook document a file was uploaded for, if it came through the handbook form. */
export const handbookDocumentFor = (fileName: string) => HANDBOOK_DOCUMENTS.find((d) => aphFileMatches(d, fileName));

export function verificationChecksFor(doc: { docType: DocType; fileName: string }): string[] {
  const aph = handbookDocumentFor(doc.fileName);
  return [...new Set([...EVERY_DOCUMENT, ...BY_TYPE[doc.docType], ...(aph ? (BY_APH_DOCUMENT[aph.key] ?? []) : [])])];
}
