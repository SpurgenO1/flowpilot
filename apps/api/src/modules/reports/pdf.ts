import PDFDocument from "pdfkit";
import { fmtDate } from "../../common/dates";

/*
  PDF rendering with pdfkit's built-in Helvetica, so the container needs no
  font files. Helvetica only has Latin-1 glyphs: arrows and similar marks are
  swapped for plain text before drawing.
*/

type Cell = string | number | null | undefined;

const INK = "#1f1d1a";
const INK_2 = "#55504a";
const RULE = "#cfc8bc";
const SHADE = "#f4f0e8";
const ACCENT = "#7a2e1d";

export const pdfSafe = (v: Cell) =>
  v === null || v === undefined
    ? ""
    : String(v)
        .replace(/→/g, "->")
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff–—•·]/g, "");

function collect(doc: PDFKit.PDFDocument) {
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  return new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

function letterhead(doc: PDFKit.PDFDocument, title: string, subtitle: string) {
  const left = doc.page.margins.left;
  doc.font("Helvetica-Bold").fontSize(8).fillColor(ACCENT).text("FLOWPILOT  ·  AICTE APPROVAL PROCESS", left, doc.page.margins.top, { characterSpacing: 1 });
  doc.moveDown(0.4);
  doc.font("Helvetica-Bold").fontSize(16).fillColor(INK).text(pdfSafe(title));
  doc.font("Helvetica").fontSize(9).fillColor(INK_2).text(pdfSafe(subtitle));
  doc.moveDown(0.6);
  const y = doc.y;
  doc.moveTo(left, y).lineTo(doc.page.width - doc.page.margins.right, y).lineWidth(0.8).strokeColor(INK).stroke();
  doc.moveDown(0.8);
}

function pageNumbers(doc: PDFKit.PDFDocument, footer: string) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc
      .font("Helvetica")
      .fontSize(7)
      .fillColor(INK_2)
      .text(`${pdfSafe(footer)}   ·   page ${i + 1} of ${range.count}`, doc.page.margins.left, doc.page.height - 28, {
        width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
        align: "right",
      });
    doc.page.margins.bottom = bottom;
  }
}

/** A consolidated report: letterhead, one table, page numbers. Wide tables go landscape. */
export function renderTablePdf(opts: { title: string; subtitle: string; columns: string[]; rows: Cell[][]; footer: string; empty?: string }) {
  const layout = opts.columns.length > 6 ? "landscape" : "portrait";
  const doc = new PDFDocument({ size: "A4", layout, margin: 40, bufferPages: true, info: { Title: opts.title, Author: "FlowPilot" } });
  const done = collect(doc);
  letterhead(doc, opts.title, opts.subtitle);

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const weights = opts.columns.map((c, i) => {
    const lens = opts.rows.slice(0, 200).map((r) => pdfSafe(r[i]).length);
    const avg = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0;
    return Math.max(c.length * 0.8, Math.min(36, avg), 4);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (w / total) * width);
  const pad = 4;
  const bottom = () => doc.page.height - doc.page.margins.bottom - 14;

  const header = () => {
    let x = left;
    const y = doc.y;
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(INK_2);
    const h = Math.max(...opts.columns.map((c, i) => doc.heightOfString(c.toUpperCase(), { width: widths[i] - pad * 2 }))) + pad * 2;
    opts.columns.forEach((c, i) => {
      doc.text(c.toUpperCase(), x + pad, y + pad, { width: widths[i] - pad * 2 });
      x += widths[i];
    });
    doc.moveTo(left, y + h).lineTo(left + width, y + h).lineWidth(0.6).strokeColor(INK).stroke();
    doc.y = y + h + 1;
  };

  header();
  if (!opts.rows.length) {
    doc.font("Helvetica-Oblique").fontSize(9).fillColor(INK_2).text(opts.empty ?? "Nothing to report.", left, doc.y + 8);
  }
  opts.rows.forEach((row, r) => {
    doc.font("Helvetica").fontSize(8);
    const texts = opts.columns.map((_, i) => pdfSafe(row[i]));
    const h = Math.max(...texts.map((t, i) => doc.heightOfString(t || " ", { width: widths[i] - pad * 2 }))) + pad * 2;
    if (doc.y + h > bottom()) {
      doc.addPage();
      doc.y = doc.page.margins.top;
      header();
      doc.font("Helvetica").fontSize(8);
    }
    const y = doc.y;
    if (r % 2 === 1) doc.rect(left, y, width, h).fill(SHADE);
    let x = left;
    doc.fillColor(INK);
    texts.forEach((t, i) => {
      doc.text(t, x + pad, y + pad, { width: widths[i] - pad * 2 });
      x += widths[i];
    });
    doc.moveTo(left, y + h).lineTo(left + width, y + h).lineWidth(0.3).strokeColor(RULE).stroke();
    doc.y = y + h;
  });

  pageNumbers(doc, opts.footer);
  doc.end();
  return done;
}

/** A one-page document (seed data: lease deeds, evidence letters) so every stored file opens as a real PDF. */
export function renderPlainPdf(title: string, lines: string[]) {
  const doc = new PDFDocument({ size: "A4", margin: 64, info: { Title: title } });
  const done = collect(doc);
  doc.font("Helvetica-Bold").fontSize(15).fillColor(INK).text(pdfSafe(title), { align: "center" });
  doc.moveDown(1.2);
  doc.font("Helvetica").fontSize(11).fillColor(INK);
  for (const line of lines) doc.text(pdfSafe(line), { lineGap: 3 }).moveDown(0.5);
  doc.moveDown(2);
  doc.font("Helvetica-Oblique").fontSize(8).fillColor(INK_2).text("Specimen document generated for the FlowPilot demo. Not a real record.");
  doc.end();
  return done;
}

/** The EVC panel's visit report, stored in MinIO as the EVC_REPORT document. */
export function renderEvcReportPdf(r: {
  appNo: string;
  institution: string;
  applicationType: string;
  region: string;
  scheduledOn: string | null;
  members: string[];
  filedBy: string;
  filedAt: string;
  recommendation: string;
  summary: string;
}) {
  const doc = new PDFDocument({ size: "A4", margin: 56, bufferPages: true, info: { Title: `EVC report ${r.appNo}`, Author: r.filedBy } });
  const done = collect(doc);
  letterhead(doc, `Expert Visit Committee report`, `${r.appNo}  ·  ${r.institution}`);

  const rows: [string, string][] = [
    ["Application", r.appNo],
    ["Institution", r.institution],
    ["Application type", r.applicationType],
    ["Region", r.region],
    ["Visit on", r.scheduledOn ? fmtDate(r.scheduledOn) : "-"],
    ["Panel", r.members.join(", ")],
    ["Filed by", `${r.filedBy}, ${fmtDate(r.filedAt)}`],
  ];
  const left = doc.page.margins.left;
  for (const [k, v] of rows) {
    const y = doc.y;
    doc.font("Helvetica-Bold").fontSize(9).fillColor(INK_2).text(k.toUpperCase(), left, y, { width: 120 });
    doc.font("Helvetica").fontSize(10).fillColor(INK).text(pdfSafe(v), left + 130, y, { width: doc.page.width - left - doc.page.margins.right - 130 });
    doc.moveDown(0.35);
  }
  doc.moveDown(0.8);
  doc.font("Helvetica-Bold").fontSize(9).fillColor(INK_2).text("RECOMMENDATION", left);
  doc.font("Helvetica-Bold").fontSize(13).fillColor(ACCENT).text(pdfSafe(r.recommendation.replace(/_/g, " ")));
  doc.moveDown(0.8);
  doc.font("Helvetica-Bold").fontSize(9).fillColor(INK_2).text("FINDINGS");
  doc.moveDown(0.2);
  doc.font("Helvetica").fontSize(10.5).fillColor(INK).text(pdfSafe(r.summary), { lineGap: 3, align: "left" });
  doc.moveDown(2);
  doc.font("Helvetica-Oblique").fontSize(8).fillColor(INK_2).text("Filed through FlowPilot. The SHA-256 of this file is recorded in the audit trail.");

  pageNumbers(doc, `EVC report ${r.appNo}`);
  doc.end();
  return done;
}
