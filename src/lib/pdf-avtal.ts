// Bygger avtalet av era ORIGINAL-PDF:er (public/pdf/). Endast befintliga formulärfält fylls i —
// layout och text i originalen ändras aldrig. Bilaga 1 (Kostnad) är det enda bladet som skapas.
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb, type PDFForm, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { type Avtal, calculate, rabattText } from "@/lib/kalkyl";
import { KLAUSULER, klausulText, sidaAndrad } from "./klausuler";
import { attachmentBytes } from "./bilagor";
import { betalningsrad } from "./betalningsvillkor";
import { bilaga1Layout, B1_BOTTOM, B1_KEEP_ROWS, B1_TOP } from "./bilaga1-layout";

// Arial-kompatibelt typsnitt (Liberation Sans, samma mått som Arial) för ifyllda fält
let arialBytes: ArrayBuffer | undefined;
async function arial(doc: PDFDocument) {
  arialBytes ??= await (await fetch("/pdf/arial.ttf")).arrayBuffer();
  doc.registerFontkit(fontkit);
  return doc.embedFont(arialBytes, { subset: true });
}

const load = async (p: string) => PDFDocument.load(await (await fetch(p)).arrayBuffer());

function fill(form: PDFForm, values: Record<string, string>) {
  for (const [name, v] of Object.entries(values)) {
    try { form.getTextField(name).setText(v ?? ""); } catch { /* fält saknas */ }
  }
}

// Bilaga 1 – ritas som utskriftsfliken ("Utskrift") i er Excel-kalkylmall:
// sidhuvud med logga, kund/offertnr/projekt, tabell Objekt/Antal, totalt antal,
// servicetillfällen per år och kostnader. Tillv.nr/fabrikat visas inte här.
export async function bilaga1(a: Avtal): Promise<PDFDocument> {
  const c = a.customer;
  const k = calculate(a);
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const boldIt = await doc.embedFont(StandardFonts.HelveticaBoldOblique);
  // Sidhuvud (banner) och sidfot hämtas från originalavtalets sida så att Bilaga 1 matchar övriga sidor.
  const mall = await load("/pdf/avtal.pdf");
  const W = 595.28, H = 841.89;
  const banner = await doc.embedPage(mall.getPage(2), { left: 0, right: W, bottom: 687, top: H });
  const footer = await doc.embedPage(mall.getPage(2), { left: 0, right: W, bottom: 50, top: 101 });
  const dark = rgb(0.23, 0.23, 0.23), white = rgb(1, 1, 1), black = rgb(0, 0, 0);
  const wA = 330, wB = 110, x0 = (W - wA - wB) / 2, xB = x0 + wA;
  // Raderna i sammanfattningen bestäms först, så att bladets radhöjd kan anpassas till innehållet.
  const lopande = a.avtalsform === "lopande";
  const lines: [string, number][] = [];
  if (!lopande) {
    if (a.show.visit) for (const v of k.visits) lines.push([k.visits.length > 1 ? `Kostnad servicetillfälle ${v.k} (exkl. moms):` : "Kostnad per servicetillfälle (exkl. moms):", v.perVisit]);
    if (a.show.year) lines.push(["Kostnad per år (exkl. moms):", k.perYear]);
    if (a.show.total5) lines.push(["Kostnad 5 år garantiservice (exkl. moms):", k.total5]);
  }
  const headLines = [c.bestallare, c.coverTitle].filter(Boolean);
  const { rh, fs, sumH } = bilaga1Layout(a.rows.length, headLines.length, 2 + (lopande ? 1 : lines.length));

  let page = doc.addPage([W, H]);
  let y = 0, sida = 0;
  const newPage = () => {
    page = doc.addPage([W, H]);
    sida++;
    page.drawPage(banner, { x: 0, y: 687 });
    page.drawPage(footer, { x: 0, y: 50 });
    // Titelrad som på avtalssidorna: AVTAL + Avtal nr / Datum / Sida / Rev.
    page.drawText("AVTAL", { x: 40, y: 652, size: 13, font: bold, color: black });
    const lab = (s: string, rx: number, yy: number) => page.drawText(s, { x: rx - bold.widthOfTextAtSize(s, 8), y: yy, size: 8, font: bold });
    const val = (s: string, x: number, yy: number) => page.drawText(s || "", { x, y: yy, size: 8, font });
    lab("Avtal nr:", 335, 659); val(c.avtalNr, 345, 659);
    page.drawLine({ start: { x: 343, y: 655 }, end: { x: 415, y: 655 }, thickness: 0.6 });
    lab("Datum:", 335, 647); val(c.datum, 345, 647);
    lab("Sida:", 487, 659); val(sida > 1 ? `Bilaga 1 (${sida})` : "Bilaga 1", 497, 659);
    lab("Rev.", 487, 647); val(c.rev, 497, 647);
    y = B1_TOP;
  };
  doc.removePage(0); newPage();

  const fit = (s: string, f: typeof font, w: number) => { let x = s; while (x && f.widthOfTextAtSize(x, fs) > w) x = x.slice(0, -1); return x; };
  const txt = (s: string, x: number, w: number, align: "left" | "center" | "right", f = font, color = black) => {
    const v = fit(s, f, w - 6), tw = f.widthOfTextAtSize(v, fs);
    const tx = align === "left" ? x + 3 : align === "right" ? x + w - 3 - tw : x + (w - tw) / 2;
    page.drawText(v, { x: tx, y: y - rh + (rh - fs * 0.72) / 2, size: fs, font: f, color });
  };
  const cell = (x: number, w: number, fill?: typeof dark) =>
    page.drawRectangle({ x, y: y - rh, width: w, height: rh, ...(fill ? { color: fill } : {}), borderColor: black, borderWidth: 0.6 });

  const tableHead = () => { cell(x0, wA, dark); cell(xB, wB, dark); txt("Objekt", x0, wA, "left", bold, white); txt("Antal", xB, wB, "center", bold, white); y -= rh; };
  page.drawText("Bilaga 1. Kostnad", { x: x0, y: y - 14, size: 12, font: bold }); y -= rh * 1.6;
  for (const l of headLines) { txt(l, x0, wA + wB, "left", bold); y -= rh; }
  y -= rh;
  tableHead();
  let onPage = 0;
  const nextPage = () => { newPage(); tableHead(); onPage = 0; };
  a.rows.forEach((r, i) => {
    const left = a.rows.length - i;
    if (y - rh < B1_BOTTOM - 0.001) nextPage();
    // De sista objektraderna följer med sammanfattningen så att den aldrig hamnar ensam på ett blad.
    else if (onPage > 0 && left <= B1_KEEP_ROWS && y - left * rh - sumH < B1_BOTTOM - 0.001) nextPage();
    cell(x0, wA); cell(xB, wB); txt(r.name || "", x0, wA, "left"); txt(String(r.qty), xB, wB, "center"); y -= rh; onPage++;
  });
  if (y - sumH < B1_BOTTOM - 0.001) nextPage();
  cell(x0, wA, dark); cell(xB, wB); txt("Totalt antal objekt:", x0, wA, "right", bold, white); txt(String(k.totalQty), xB, wB, "center", boldIt); y -= rh;
  cell(x0, wA, dark); cell(xB, wB); txt("Antal servicetillfällen per år:", x0, wA, "right", bold, white); txt(String(k.maxVisits), xB, wB, "center"); y -= rh * 1.5;

  const kr = (n: number) => new Intl.NumberFormat("sv-SE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) + " kr";
  if (lopande) { txt(`Faktureras löpande enligt prislista med ${a.rabattTim} % avtalsrabatt på timpriset.`, x0, wA + wB, "left", bold); return doc; }
  for (const [l, v] of lines) { cell(x0, wA, dark); cell(xB, wB); txt(l, x0, wA, "right", bold, white); txt(kr(v), xB, wB, "right"); y -= rh; }
  return doc;
}

// Avtalsspecifika ändringar under originalets rubriker: endast om något ändrats ritas sidans
// textyta om (sidhuvud, sidfot och signaturtabell behålls från originalet). Rinner texten över
// läggs ett fortsättningsblad med samma sidhuvud/sidfot direkt efter sidan.
async function skrivKlausuler(doc: PDFDocument, idx: number, sida: 2 | 3, a: Avtal): Promise<number> {
  const font = await arial(doc);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595.28, x0 = 36, maxW = W - 72, top = 612, bottom = sida === 2 ? 128 : 290;
  // Sida 3 bär signaturtabellen och kan inte få fortsättningsblad – texten krymps i stället vid behov.
  const hojd = (fs: number) => {
    let h = 0;
    for (const k of KLAUSULER.filter((x) => x.sida === sida)) {
      h += fs * 1.21;
      for (const para of klausulText(a.klausuler, k).split(/\n\s*\n/)) {
        if (!para.trim()) continue;
        for (const rad of para.split(/\r?\n/)) {
          let cur = "", n = 0;
          for (const w of rad.split(/\s+/).filter(Boolean)) { const t = cur ? `${cur} ${w}` : w; if (font.widthOfTextAtSize(t, fs) > maxW && cur) { n++; cur = w; } else cur = t; }
          h += (n + (cur ? 1 : 0)) * fs * 1.21;
        }
        h += fs * 0.97;
      }
      h += fs * 1.45;
    }
    return h;
  };
  let fs = 8.5;
  if (sida === 3) while (fs > 5.5 && hojd(fs) > top - bottom) fs -= 0.25;
  const lh = fs * 1.21;
  const orig = doc.getPage(idx);
  orig.drawRectangle({ x: 30, y: bottom - 5, width: W - 60, height: top - bottom + 10, color: rgb(1, 1, 1) });
  const banner = await doc.embedPage(orig, { left: 0, right: W, bottom: 687, top: 841.89 });
  const footer = await doc.embedPage(orig, { left: 0, right: W, bottom: 50, top: 110 });
  let page = orig, y = top - 7, extra = 0, lim = bottom;
  const ny = () => {
    extra++;
    page = doc.insertPage(idx + extra, [W, 841.89]);
    page.drawPage(banner, { x: 0, y: 687 }); page.drawPage(footer, { x: 0, y: 50 });
    y = top - 7; lim = 128;
  };
  const line = (t: string, f = font) => { if (y < lim) ny(); page.drawText(t, { x: x0, y, size: fs, font: f }); y -= lh; };
  for (const k of KLAUSULER.filter((x) => x.sida === sida)) {
    if (y - lh * 2 < lim) ny();
    line(k.rubrik, bold);
    for (const para of klausulText(a.klausuler, k).split(/\n\s*\n/)) {
      if (!para.trim()) continue;
      for (const rad of para.split(/\r?\n/)) {
        let cur = "";
        for (const w of rad.split(/\s+/).filter(Boolean)) {
          const t = cur ? `${cur} ${w}` : w;
          if (font.widthOfTextAtSize(t, fs) > maxW && cur) { line(cur); cur = w; } else cur = t;
        }
        if (cur) line(cur);
      }
      y -= lh * 0.8;
    }
    y -= lh * 1.2;
  }
  return extra;
}

async function hittaRabattRad(bytes: Uint8Array): Promise<{ x: number; y: number; size: number } | null> {
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
    const doc = await pdfjs.getDocument({ data: bytes }).promise;
    const tc = await (await doc.getPage(1)).getTextContent();
    for (const it of tc.items as { str?: string; transform?: number[] }[]) {
      if (it.str?.includes("Avtalskunder erhåller") && it.transform) {
        return { x: it.transform[4] ?? 0, y: it.transform[5] ?? 0, size: Math.abs(it.transform[3] ?? 12) || 12 };
      }
    }
  } catch { /* hittas inte – rör inte prislistan */ }
  return null;
}

/** Explicit overrides only: historical/custom PDFs remain unchanged unless edited. */
async function skrivBetalningstid(pris: PDFDocument, a: Avtal) {
  if (!a.betalningstid?.trim()) return;
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const source = await pdfjs.getDocument({ data: await pris.save() }).promise;
  try {
    for (let i = 1; i <= source.numPages; i++) {
      const tc = await (await source.getPage(i)).getTextContent();
      const items = tc.items.filter((it): it is import("pdfjs-dist/types/src/display/api").TextItem => "str" in it);
      const label = items.find((it) => /betalningstid\s*:/i.test(it.str));
      if (!label) continue;
      const x = label.transform[4] ?? 0, y = label.transform[5] ?? 0;
      const row = items.filter((it) => Math.abs((it.transform[5] ?? 0) - y) < 2 && (it.transform[4] ?? 0) >= x);
      const page = pris.getPage(i - 1);
      const font = await arial(pris);
      const text = betalningsrad(a);
      const originalSize = Math.abs(label.transform[3] ?? 10) || 10;
      const width = page.getWidth() - x - 24;
      const size = Math.min(originalSize, originalSize * width / Math.max(1, font.widthOfTextAtSize(text, originalSize)));
      if (size < 6) throw new Error("Betalningsvillkoret är för långt för prislistans textrad. Korta texten före PDF-export.");
      const right = Math.max(x + width, ...row.map((it) => (it.transform[4] ?? 0) + it.width));
      page.drawRectangle({ x: x - 1, y: y - 2, width: right - x + 2, height: originalSize + 3, color: rgb(1, 1, 1) });
      page.drawText(text, { x, y, size, font, color: rgb(0, 0, 0) });
      return;
    }
    throw new Error("Betalningstid kunde inte hittas i den valda prislistan. Välj en prislista med en läsbar Betalningstid-rad före PDF-export.");
  } finally {
    await source.destroy();
  }
}

export async function buildAvtalPdf(a: Avtal, opts: { signTags?: boolean } = {}): Promise<Uint8Array> {
  const c = a.customer;
  const k = calculate(a);
  const att = a.attachments ?? {};
  const [fsb, fu, pris, b1] = await Promise.all([
    att.cover ? PDFDocument.load(await attachmentBytes(att.cover)) : load("/pdf/forsattsblad.pdf"),
    att.contract ? PDFDocument.load(await attachmentBytes(att.contract)) : load("/pdf/avtal.pdf"),
    a.attachments?.price ? PDFDocument.load(await attachmentBytes(a.attachments.price)) : load("/pdf/prislista.pdf"),
    a.attachments?.cost ? PDFDocument.load(await attachmentBytes(a.attachments.cost)) : bilaga1(a),
  ]);

  const ff = fsb.getForm();
  fill(ff, { Kund: c.bestallare, "Kund 2": c.anlAdress, Projekt: c.coverTitle, Objekt: c.anlObjekt, "Dokument beteckning": c.avtalNr });
  try { ff.getDropdown("Typ av dokument").select("Förebyggande Underhållsavtal"); } catch { /* */ }
  ff.updateFieldAppearances(await arial(fsb));
  ff.flatten();

  const fa = fu.getForm();
  fill(fa, {
    "Avtal nr": c.avtalNr, Datum: c.datum, Rev: c.rev, Rev_2: c.rev, Rev_3: c.rev,
    Entreprenör: "UK Portservice AB", "Orgnr Entr": "55 65 50 - 8339",
    Beställare: c.bestallare, "Orgnr Best": c.orgNr, "Vår Referens": c.varRef,
    "Er Referens": c.erRef, Adress: c.adress, Telefon: c.telefon, PostnummerOrt: c.postort,
    Epost: c.epost, "Märkning Faktura": c.markning, Befattning: c.befattning, "Epost Faktura": c.epostFaktura,
    Objekt: c.anlObjekt, "Adress Obj": c.anlAdress, Kontaktperson: c.kontaktperson,
    "Antal objekt": String(k.totalQty), Servicebesökår: String(k.maxVisits),
    // Signatursidan: vänster = kundens namnförtydligande (Er referens),
    // höger = UK Portservice (Vår referens) med ort och dagens datum
    "Namnförtydligande": c.erRef, "Namnförtydligande UK": c.varRef,
    "Ort & Datum": `Västra Frölunda ${new Date().toISOString().slice(0, 10)}`,
  });
  fa.updateFieldAppearances(await arial(fu));
  fa.flatten();
  // Ändrade rubriker i standardavtalet (inte i egen uppladdad PDF)
  if (!att.contract && fu.getPageCount() === 3) {
    if (sidaAndrad(a.klausuler, 3)) await skrivKlausuler(fu, 2, 3, a);
    if (sidaAndrad(a.klausuler, 2)) await skrivKlausuler(fu, 1, 2, a);
  }
  // Prislistan: ersätt rabattraden (originalet säger 10 %/10 %) med avtalets egna procentsatser.
  // Gäller även uppladdade prislistor med samma layout som originalet.
  if (Number(a.rabattTim) !== 10 || Number(a.rabattMaterial) !== 10) {
    // Leta upp rabattraden där den faktiskt står (prislistor kan ha olika antal rader).
    const pos = await hittaRabattRad(await pris.save());
    if (pos) {
      const pp = pris.getPage(0);
      const pb = await pris.embedFont(StandardFonts.HelveticaBold);
      const w = pp.getWidth();
      pp.drawRectangle({ x: pos.x - 2, y: pos.y - 3, width: w - pos.x - 20, height: pos.size + 4, color: rgb(1, 1, 1) });
      pp.drawText(rabattText(a), { x: pos.x, y: pos.y, size: pos.size, font: pb, color: rgb(0, 0, 0) });
    }
  }

  await skrivBetalningstid(pris, a);
  const out = await PDFDocument.create();
  const add = async (src: PDFDocument, idx: number[]) => (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
  await add(fsb, fsb.getPageIndices());   // Försättsblad
  // Huvudavtal: alla sidor utom sista (signatursidan), sedan särskilda villkor + Bilaga 1, sist signatursidan.
  const fuN = fu.getPageCount();
  await add(fu, fu.getPageIndices().slice(0, Math.max(0, fuN - 1)));
  await add(b1, b1.getPageIndices());     // Bilaga 1 – före signering
  await add(fu, [fuN - 1]);               // Signatursida
  await add(pris, pris.getPageIndices()); // Bilaga 2 – Prislista, sist
  if (opts.signTags && !att.contract) await signFields(out, out.getPage(fsb.getPageCount() + fuN - 1 + b1.getPageCount()), c.postort);
  else {
    // Vanlig PDF: inga formulär/signaturfält kvar, så Acrobat Pro öppnar den direkt i "Redigera PDF"
    // utan formulär- eller signaturläge. Ingen kryptering/behörighetsspärr sätts.
    out.catalog.delete(PDFName.of("AcroForm"));
    for (const p of out.getPages()) {
      const annots = p.node.Annots();
      if (!annots) continue;
      const keep = annots.asArray().filter((r) => {
        const d = out.context.lookup(r);
        return !(d && "get" in d && (d as { get: (n: PDFName) => unknown }).get(PDFName.of("Subtype"))?.toString() === "/Widget");
      });
      p.node.set(PDFName.of("Annots"), out.context.obj(keep));
    }
  }
  return out.save({ useObjectStreams: false });
}

/** Obligatoriskt signaturfält (/Sig) – kunden måste signera; namnen följer Adobe Signs fältkonvention. */
function sigField(doc: PDFDocument, page: PDFPage, name: string, tip: string, x: number, y: number, w: number, h: number) {
  const ctx = doc.context;
  const field = ctx.obj({
    FT: "Sig", T: PDFString.of(name), TU: PDFString.of(tip), Ff: 2, Type: "Annot", Subtype: "Widget",
    Rect: [x, y, x + w, y + h], F: 4, P: page.ref,
    MK: { BC: [0.2, 0.2, 0.2], BG: [1, 1, 0.85] },
  });
  const ref = ctx.register(field);
  page.node.addAnnot(ref);
  doc.getForm().acroForm.addField(ref);
}

// Interaktiva fält på signatursidan: kundens ort & datum (obligatoriskt) och underskrift (obligatorisk),
// samt UK Portservices underskrift. Koordinater = linjerna i originalmallen.
async function signFields(doc: PDFDocument, page: PDFPage, postort: string) {
  const form = doc.getForm();
  const ort = form.createTextField("OrtDatum_es_:signer1");
  ort.setText(`${postort.replace(/^[\d\s]+/, "").trim()} ${new Date().toISOString().slice(0, 10)}`.trim());
  ort.enableRequired();
  ort.acroField.dict.set(PDFName.of("TU"), PDFString.of("Ort och datum (obligatoriskt)"));
  ort.addToPage(page, { x: 147.84, y: 213.48, width: 196.68, height: 17.52, borderWidth: 0.6, borderColor: rgb(0.2, 0.2, 0.2), backgroundColor: rgb(1, 1, 0.85) });
  ort.setFontSize(10);
  ort.updateAppearances(await doc.embedFont(StandardFonts.Helvetica));
  sigField(doc, page, "Sig1_es_:signer1:signature", "Beställarens underskrift (obligatorisk)", 147.84, 150.4, 196.68, 22);
  // Ingen signaturruta för UK Portservice – vi signerar inte själva i Adobe Sign.
}
