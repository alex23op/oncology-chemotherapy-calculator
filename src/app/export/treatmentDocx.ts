// Fișa de tratament în Word (pasul 6), ca exportul actual (oncologie.html: CX), din același model
// ca fișa tipărită. Fișele zilelor 8/15 sunt secțiuni separate, deci pagini separate (05.12.2026).
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { localDay } from "@/core/text";
import { docxFileName, FOOTER_ALPHA, FOOTER_LIMITS, NO_PREMED, pageFoot, pageIdentity, sheetViews, WORD_EDITABLE, type SheetView } from "@/core/sheetView";

const FONT = "Arial";
const LINE = { style: BorderStyle.SINGLE, size: 4, color: "555555" };
const BORDERS = { top: LINE, bottom: LINE, left: LINE, right: LINE };

// Caracterele de control (în afară de tab și rând nou) fac fișierul Word invalid; se scot.
// eslint-disable-next-line no-control-regex
const clean = (s: string) => String(s ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const run = (text: string, o: { size?: number; bold?: boolean; italics?: boolean; color?: string } = {}) =>
  new TextRun({ text: clean(text), font: FONT, size: o.size ?? 18, bold: o.bold, italics: o.italics, color: o.color });

const para = (children: string | TextRun[], o: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number; keep?: boolean } = {}) =>
  new Paragraph({ children: typeof children === "string" ? [run(children)] : children, alignment: o.align, keepNext: o.keep || undefined, spacing: { before: o.before ?? 0, after: o.after ?? 0 } });

const heading = (text: string) =>
  new Paragraph({
    children: [run(text.toUpperCase(), { bold: true, size: 18 })],
    // titlul nu rămâne singur la sfârșitul paginii
    keepNext: true,
    spacing: { before: 200, after: 80 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "222222", space: 1 } },
  });

type CellContent = string | TextRun[][];
const cell = (content: CellContent, o: { w?: number; span?: number; rows?: number; head?: boolean; bold?: boolean; center?: boolean; keep?: boolean } = {}) =>
  new TableCell({
    borders: BORDERS,
    width: o.w ? { size: o.w, type: WidthType.PERCENTAGE } : undefined,
    columnSpan: o.span,
    rowSpan: o.rows,
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 50, bottom: 50, left: 80, right: 80 },
    shading: o.head ? { type: ShadingType.CLEAR, fill: "E8ECF1", color: "auto" } : undefined,
    children: (Array.isArray(content) ? content : [content]).map((r) =>
      para(typeof r === "string" ? [run(r, { bold: o.bold || o.head, size: o.head ? 16 : 18 })] : r, { align: o.center ? AlignmentType.CENTER : undefined, keep: o.keep }),
    ),
  });

const fixedTable = (percents: number[], width: number) => ({
  layout: TableLayoutType.FIXED,
  columnWidths: percents.map((p) => Math.round((width * p) / 100)),
  width: { size: width, type: WidthType.DXA },
});

function patientTable(v: SheetView) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: v.patientRows.map(
      (row) =>
        new TableRow({
          // alergiile: un rând întreg, îngroșat
          children: row.flatMap(([label, value]) => [cell(label, { head: true, w: 18 }), row.length === 1 ? cell(value || "", { w: 82, span: 3, bold: true }) : cell(value || "", { w: 32 })]),
        }),
    ),
  });
}

function premedTable(v: SheetView, width: number) {
  if (!v.premeds) return null;
  // tratament pe mai multe zile la rând: câte o coloană „Adm.” pentru fiecare zi, ca la tipărire (02.01.2027)
  const many = v.days.length > 1;
  const box = many ? 5 : 6;
  const boxes = many ? v.days.length : 1;
  const rest = (p: number) => Math.round((p * (100 - box * boxes)) / 94);
  const [wName, wDose, wRoute] = [rest(28), rest(24), 8];
  const wNote = 100 - box * boxes - wName - wDose - wRoute;
  const rows2 = many ? 2 : undefined;
  const span = 4 + boxes;
  const rows = [
    new TableRow({
      tableHeader: true,
      children: [
        cell("Adm.", { head: true, w: box * boxes, center: true, span: many ? boxes : undefined }),
        cell("Medicament", { head: true, w: wName, rows: rows2 }),
        cell("Doză", { head: true, w: wDose, center: true, rows: rows2 }),
        cell("Cale", { head: true, w: wRoute, center: true, rows: rows2 }),
        cell("Observații", { head: true, w: wNote, rows: rows2 }),
      ],
    }),
    ...(many ? [new TableRow({ tableHeader: true, children: v.days.map((d) => cell(`Z${d}`, { head: true, w: box, center: true })) })] : []),
    ...v.premeds.map((r) =>
      r.kind === "group"
        ? new TableRow({ children: [cell(r.text || "", { span, bold: true })] })
        : r.kind === "note"
          ? new TableRow({ children: [cell(r.text || "", { span })] })
          : new TableRow({
              children: [
                ...Array.from({ length: boxes }, () => cell("☐", { center: true, w: box })),
                cell(r.name || "", { w: wName }),
                cell([[run(r.dose || "", { bold: true })], ...(r.doseNote ? [[run(r.doseNote, { size: 15 })]] : [])], { w: wDose, center: true }),
                cell(r.route || "", { w: wRoute, center: true }),
                // o căsuță de observații pe PEV (09.12.2026)
                ...(r.noteSpan === 0 ? [] : [cell(r.note || "", { w: wNote, rows: r.noteSpan || 1 })]),
              ],
            }),
    ),
  ];
  return new Table({ ...fixedTable([...Array<number>(boxes).fill(box), wName, wDose, wRoute, wNote], width), rows });
}

/** Textul medicului pe rânduri, cu un început îngroșat. */
const textLines = (t: string, label = ""): TextRun[][] => t.split(/\r?\n/).map((x, i) => [...(label && !i ? [run(label, { bold: true })] : []), run(x)]);

function drugTable(v: SheetView, width: number) {
  const head = new TableRow({
    tableHeader: true,
    children: [
      cell("Nr.", { head: true, w: 4, center: true }),
      cell("Medicament", { head: true, w: 30 }),
      cell("Doză schemă", { head: true, w: 12, center: true }),
      cell("Doză finală", { head: true, w: 12, center: true }),
      cell("Solvent", { head: true, w: 14 }),
      cell("Durată", { head: true, w: 8, center: true }),
      cell("Adm.", { head: true, w: 5, center: true }),
      cell("Ora început / sfârșit", { head: true, w: 12, center: true }),
    ],
  });
  const rows = v.drugs.flatMap((d) => {
    const name: TextRun[][] = [[run(d.name, { bold: true })]];
    if (d.sub) name.push([run(d.sub, { size: 15 })]);
    if (d.warning) name.push([run(d.warning, { bold: true })]);
    if (d.notes) name.push([run(d.notes, { size: 15, italics: true })]);
    const line = new TableRow({
      cantSplit: true,
      children: [
        // medicamentul și observația lui rămân pe aceeași pagină
        cell(String(d.nr), { center: true, keep: !!d.observation }),
        cell(name, { keep: !!d.observation }),
        cell(d.schemeDose, { center: true }),
        cell([[run(d.finalDose, { bold: true })], ...(d.doseTotal ? [[run(d.doseTotal.text, d.doseTotal.pump ? { bold: true } : { size: 15 })]] : [])], { center: true }),
        cell(d.solvent),
        cell(d.duration, { center: true }),
        cell(d.days.length ? d.days.map((x) => [run(`Z${x}\u00a0☐`, { size: 16 })]) : "☐", { center: true }),
        cell(d.days.length ? d.days.map(() => [run("…… / ……", { size: 16 })]) : "…… / ……", { center: true }),
      ],
    });
    // observația medicului, pe un rând întreg sub medicament (30.12.2026)
    return d.observation ? [line, new TableRow({ cantSplit: true, children: [cell(""), cell(textLines(d.observation, "Observații: "), { span: 7 })] })] : [line];
  });
  return new Table({ ...fixedTable([4, 29, 12, 12, 14, 9, 6, 14], width), rows: [head, ...rows] });
}

function notesTable(text: string) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: (text ? [text, "", ""] : ["", "", ""]).map((t) => new TableRow({ height: { value: 380, rule: "atLeast" }, children: [cell(t ? textLines(t) : t)] })),
  });
}

function signTable() {
  const box = (role: string) =>
    new TableCell({
      borders: BORDERS,
      width: { size: 33, type: WidthType.PERCENTAGE },
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [para([run(role.toUpperCase(), { bold: true, size: 16 })]), para(" ", { before: 500 }), para([run("Semnătură și parafă", { size: 14, color: "555555" })])],
    });
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ cantSplit: true, children: [box("Medic"), box("Asistent medical"), box("Farmacist")] })] });
}

function sectionChildren(v: SheetView, width: number) {
  const pre = premedTable(v, width);
  return [
    new Paragraph({ children: [run("FIȘĂ DE TRATAMENT CHIMIOTERAPIC", { bold: true, size: 30 })], spacing: { after: 40 } }),
    new Paragraph({
      children: [run(v.regimenLine, { bold: true, size: 24 }), run(`      Ciclul ${v.cycle}${v.cycles ? ` din ${v.cycles}` : ""}`, { bold: true, size: 22 })],
      spacing: { after: 100 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: "111111", space: 4 } },
    }),
    heading("Date pacient"),
    patientTable(v),
    heading("Premedicație și îngrijiri suportive"),
    ...(pre ? [pre] : [para([run(NO_PREMED, { bold: true })])]),
    heading("Protocol chimioterapie"),
    drugTable(v, width),
    heading("Observații"),
    notesTable(v.clinicalNotes),
    heading("Certificare și validare"),
    signTable(),
    para(
      [
        run(`${v.generated ? `Generat ${v.generated} · ` : ""}${v.regimenName} · Ciclul ${v.cycle}${v.day > 1 ? ` · Ziua ${v.day}` : ""}. ${FOOTER_ALPHA} ${FOOTER_LIMITS}`, {
          size: 14,
          color: "555555",
        }),
      ],
      { align: AlignmentType.CENTER, before: 200 },
    ),
  ];
}

/** Datele pacientului pe fiecare pagină, ca la tipărire (B-04, 31.12.2026); numerele le calculează Word, pe secțiune. */
function pageMarks(v: SheetView, single: boolean) {
  const id = pageIdentity(v);
  const next = new Header({
    children: [
      new Paragraph({
        children: [run(id.who, { bold: true }), run(` · ${id.what}`)],
        spacing: { after: 120 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: "111111", space: 3 } },
      }),
    ],
  });
  const field = (f: (typeof PageNumber)[keyof typeof PageNumber]) => new TextRun({ font: FONT, size: 16, bold: true, children: [f] });
  const footer = () =>
    new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [
            run(`${pageFoot(v)} · `, { size: 16 }),
            run("pagina ", { size: 16, bold: true }),
            field(PageNumber.CURRENT),
            run(" din ", { size: 16, bold: true }),
            // la o singură fișă, numărul de pagini al documentului: îl arată și programele care nu numără pe secțiuni (LibreOffice)
            field(single ? PageNumber.TOTAL_PAGES : PageNumber.TOTAL_PAGES_IN_SECTION),
          ],
        }),
        // P-09 (decizia medicului, 02.01.2027): fișa din Word se poate modifica; numai în Word, pe fiecare pagină
        new Paragraph({ alignment: AlignmentType.RIGHT, children: [run(WORD_EDITABLE, { size: 14, color: "555555" })] }),
      ],
    });
  return { headers: { first: new Header({ children: [] }), default: next }, footers: { first: footer(), default: footer() } };
}

/** Construiește documentul Word (fără descărcare); folosit și de teste. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function buildTreatmentDocx(td: any): Document {
  const landscape = td.orientation === "landscape";
  const width = landscape ? 15238 : 10306;
  const views = sheetViews(td);
  return new Document({
    sections: views.map((v) => ({
      ...pageMarks(v, views.length === 1),
      properties: {
        titlePage: true,
        page: {
          pageNumbers: { start: 1 },
          size: { orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
          margin: { top: 700, bottom: 700, left: 800, right: 800 },
        },
      },
      children: sectionChildren(v, width),
    })),
  });
}

/** Generează și descarcă fișa în Word. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function downloadTreatmentDocx(td: any): Promise<void> {
  const today = localDay();
  const blob = await Packer.toBlob(buildTreatmentDocx(td));
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = docxFileName(td, today);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
