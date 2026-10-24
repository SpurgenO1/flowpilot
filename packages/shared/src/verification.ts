import { APH_REQUIREMENTS, aphFileMatches, type AphDocument } from "./aph";
import type { DocType } from "./enums";
import { DOC_TYPE_LABEL } from "./labels";
import type { OcrResult } from "./schemas/compliance";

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

/** Below this confidence an OCR reading is in doubt and the officer must check that value by hand. */
export const OCR_DOUBT_BELOW = 0.85;

/** Issuers' verification portals an officer may rely on when a certificate's QR code links to them. */
export const APPROVED_PORTALS = ["gov.in", "nic.in", "aicte-india.org", "aicte.gov.in", "ugc.ac.in"];

export interface QrLink {
  url: string;
  host: string;
  approved: boolean;
}

/** The web links among a document's QR codes, marked approved when they point to an issuer's official portal. */
export function qrLinks(ocr: OcrResult | null | undefined): QrLink[] {
  return (ocr?.qr ?? []).flatMap((text) => {
    try {
      const u = new URL(text.trim());
      if (u.protocol !== "https:" && u.protocol !== "http:") return [];
      const host = u.hostname.toLowerCase();
      return [{ url: u.href, host, approved: APPROVED_PORTALS.some((d) => host === d || host.endsWith(`.${d}`)) }];
    } catch {
      return [];
    }
  });
}

/** Whatever the OCR was unsure of becomes something the officer checks by hand. */
function ocrChecks(docType: DocType, ocr: OcrResult): string[] {
  if (ocr.engine === "MOCK") return ["The OCR could not read this file, so I typed every detail below from the document itself"];
  const checks: string[] = [];
  if (ocr.docTypeGuess !== docType)
    checks.push(`The OCR thinks this reads like a ${DOC_TYPE_LABEL[ocr.docTypeGuess].toLowerCase()}; I confirmed it really is the ${DOC_TYPE_LABEL[docType].toLowerCase()}`);
  for (const f of ocr.fields.filter((f) => f.confidence < OCR_DOUBT_BELOW))
    checks.push(`The OCR was unsure of “${f.label}” (${Math.round(f.confidence * 100)}%); I compared it with the document and corrected it if needed`);
  return checks;
}

/** Is it genuine? The issuer's portal through its QR code, then the digital signature, then a manual check. */
function authenticityCheck(ocr: OcrResult | null): string {
  const portal = qrLinks(ocr).find((l) => l.approved);
  if (portal) return `I opened the QR code's link on ${portal.host} and the record there matches this document`;
  if (ocr?.signature) return `The digital signature${ocr.signature.signer ? ` of ${ocr.signature.signer}` : ""} shows as valid when the PDF is opened in a PDF reader`;
  return "No approved-portal QR code or digital signature, so I checked it is genuine by hand: seal, signature and reference number, or confirmed with the issuer";
}

/** Added once a document has been sent for inspection: it can only be settled by what was seen on site. */
export const INSPECTED_CHECK = "It was checked in person at an inspection, and what was found on site matches the document";

export function verificationChecksFor(doc: { docType: DocType; fileName: string; ocr?: OcrResult | null; referred?: boolean }): string[] {
  const aph = handbookDocumentFor(doc.fileName);
  const ocr = doc.ocr ?? null;
  return [
    ...new Set([
      ...EVERY_DOCUMENT,
      ...BY_TYPE[doc.docType],
      ...(aph ? (BY_APH_DOCUMENT[aph.key] ?? []) : []),
      ...(ocr ? ocrChecks(doc.docType, ocr) : []),
      ...(doc.docType === "EVC_REPORT" ? [] : [authenticityCheck(ocr)]),
      ...(doc.referred ? [INSPECTED_CHECK] : []),
    ]),
  ];
}
