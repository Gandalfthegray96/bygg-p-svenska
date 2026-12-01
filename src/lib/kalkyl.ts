export type ObjRow = {
  id: string;
  name: string;
  qty: number;
  minutes: number;
  visits: number;
  mfgNo: string;
  make: string;
  inspNo: string;
  /** Intern notering — visas aldrig för kund */
  note: string;
  /** Serviceadress som objektet hör till (saknas = avtalets standardadress) */
  facilityId?: string;
  /** Vilket besök ett objekt med 1 besök/år utförs vid (saknas = besök 1) */
  besokNr?: number | undefined;
};

/** Serviceadress med egen identitet. Ett avtal kan omfatta flera. */
export type Facility = {
  id: string;
  name: string;
  address: string;
  postort?: string;
  kontaktperson?: string;
  telefon?: string;
  /** gemensam = ingår i avtalets kalkyl, separat = eget pris */
  pricingType: "gemensam" | "separat";
  customPricing?: { perVisit?: number | null; perYear?: number | null; adjust?: string };
};

export type EvidenceCheck = {
  check: string;
  passed: boolean;
  sourceValue: string | number;
  calculatedValue: string | number;
  sourceFile: string;
  location?: string;
};

export type ImportEvidence = {
  confidence: "hog" | "medel" | "lag";
  priceType: "direkt_avlast_ar" | "direkt_avlast_besok" | "direkt_avlast_total5" | "beraknat_fran_timmar" | "okant";
  checks: EvidenceCheck[];
  unresolvedIssues: string[];
};

export type LinkedDocument = {
  id: string;
  fileName: string;
  filePath: string;
  documentType: "huvudavtal" | "kalkyl" | "prisjustering" | "offert" | "protokoll" | "annat";
  facilityId?: string;
  datum?: string;
  perVisit?: number | null;
  perYear?: number | null;
  objektCount?: number;
  notes?: string;
};

export const DEFAULT_FACILITY_ID = "default";

export const OBJEKT_TYPER = [
  "Takskjutport", "Snabbrullport", "Rullport", "Vikport", "Lastbrygga", "Vädertätning", "Brandport",
  "Skjutgrind", "Slaggrind", "Bom", "Automatisk dörr", "Jalusi", "Dockning", "Lasthus",
] as const;

export type ShowPrices = { visit: boolean; year: boolean; total5: boolean };

export type Customer = {
  avtalNr: string;
  datum: string;
  rev: string;
  bestallare: string;
  orgNr: string;
  varRef: string;
  erRef: string;
  telefon: string;
  epost: string;
  befattning: string;
  adress: string;
  postort: string;
  markning: string;
  epostFaktura: string;
  /** Egen mejltext; tom = standardtext */
  mejlText?: string | undefined;
  anlObjekt: string;
  anlAdress: string;
  kontaktperson: string;
  coverTitle: string;
};

export type Avtal = {
  /** Pinned PDF attachments: missing keys retain the original/generated appendix. */
  attachments?: import("./bilagor-model").Attachments;
  customer: Customer;
  rows: ObjRow[];
  hourRate: number;
  tripFee: number;
  discount: number;
  /** Rabatt i prislistan (Bilaga 2) – påverkar inte avtalspriset */
  rabattTim: number;
  rabattMaterial: number;
  /** Avtalsspecifik betalningstid i Bilaga 2; saknas = originalvillkor. */
  betalningstid?: string;
  adjust: string;
  /** Egen utjämning för ett visst besök (besöksnummer → belopp); tomt = den gemensamma utjämningen */
  adjustBesok?: Record<string, string> | undefined;
  show: ShowPrices;
  /** fast = löpande FU-avtal (standard), garanti = 5-års garantiservice, lopande = löpande räkning */
  avtalsform?: "fast" | "garanti" | "lopande";
  /** Avtalsspecifika tillägg/avvikelser från standardvillkoren (säljaren skriver). */
  sarskildaVillkor?: string;
  /** Avtalsspecifik text per rubrik i originalavtalet (id → text). Saknas = standardtext. */
  klausuler?: Record<string, string>;
  /** Serviceadresser; saknas = en standardadress från kunduppgifterna */
  facilities?: Facility[];
  /** Hur importerade värden verifierades */
  importEvidence?: ImportEvidence;
  /** Källdokument kopplade till avtalet */
  documents?: LinkedDocument[];
};

export const YEARS = 5;
export const MAX_VISITS = 12;

export function newRow(): ObjRow {
  return { id: Math.random().toString(36).slice(2), name: "", qty: 1, minutes: 30, visits: 2, mfgNo: "", make: "", inspNo: "", note: "" };
}

export function clampVisits(n: unknown): number {
  const v = Math.round(Number(n) || 1);
  return Math.min(MAX_VISITS, Math.max(1, v));
}

export function emptyCustomer(): Customer {
  return {
    avtalNr: "", datum: new Date().toISOString().slice(0, 10), rev: "",
    bestallare: "", orgNr: "", varRef: "", erRef: "", telefon: "", epost: "", befattning: "",
    adress: "", postort: "", markning: "", epostFaktura: "",
    anlObjekt: "", anlAdress: "", kontaktperson: "", coverTitle: "Förebyggande underhåll",
  };
}

export function emptyAvtal(): Avtal {
  return {
    customer: emptyCustomer(),
    rows: [newRow()],
    hourRate: 975,
    tripFee: 745,
    discount: 0,
    rabattTim: 10,
    rabattMaterial: 10,
    adjust: "",
    show: { visit: true, year: true, total5: true },
  };
}

export function normalizeAvtal(a: Partial<Avtal> | null | undefined): Avtal {
  const base = emptyAvtal();
  if (!a) return base;
  return {
    ...base,
    ...a,
    customer: { ...base.customer, ...(a.customer ?? {}) },
    show: { ...base.show, ...(a.show ?? {}) },
    rows: Array.isArray(a.rows) && a.rows.length ? a.rows.map((r) => ({ ...newRow(), ...r, visits: clampVisits(r.visits) })) : base.rows,
  };
}

/** Ingår objektet i besök k? Objekt med 1 besök/år kan läggas på ett valt besök, annars gäller ≥ k besök/år. */
export function rowInVisit(r: Pick<ObjRow, "visits" | "besokNr">, k: number, maxVisits: number): boolean {
  const v = clampVisits(r.visits);
  const nr = Math.round(Number(r.besokNr) || 1);
  if (v === 1 && nr > 1 && nr <= maxVisits) return k === nr;
  return v >= k;
}

/** Utjämningen för besök k: besökets egna belopp om det är ifyllt, annars den gemensamma. */
export function adjustFor(a: Pick<Avtal, "adjust" | "adjustBesok">, k: number): number {
  const own = a.adjustBesok?.[String(k)];
  return own !== undefined && own.trim() !== "" ? parseAmount(own) : parseAmount(a.adjust);
}

/** Avtalets serviceadresser. Äldre avtal utan adresslista får en standardadress — sparad data ändras inte. */
export function facilitiesOf(a: Avtal): Facility[] {
  if (Array.isArray(a.facilities) && a.facilities.length) return a.facilities;
  return [{ id: DEFAULT_FACILITY_ID, name: a.customer.anlObjekt, address: a.customer.anlAdress, kontaktperson: a.customer.kontaktperson, pricingType: "gemensam" }];
}

/** Objektrader per serviceadress; rader utan (eller med okänd) adress hamnar på första adressen. */
export function rowsByFacility(a: Avtal): Record<string, ObjRow[]> {
  const fac = facilitiesOf(a);
  const ids = new Set(fac.map((f) => f.id));
  const out: Record<string, ObjRow[]> = Object.fromEntries(fac.map((f) => [f.id, [] as ObjRow[]]));
  const first = fac[0]?.id ?? DEFAULT_FACILITY_ID;
  for (const r of a.rows) (out[r.facilityId && ids.has(r.facilityId) ? r.facilityId : first] ??= []).push(r);
  return out;
}

/** Texten om avtalskundrabatt i prislistan, t.ex. "Avtalskunder erhåller 15% rabatt på ordinarie timpriser och 10% på material". */
export function rabattText(a: Pick<Avtal, "rabattTim" | "rabattMaterial">): string {
  const p = (n: number) => `${String(Number(n) || 0).replace(".", ",")}%`;
  const t = Number(a.rabattTim) || 0, m = Number(a.rabattMaterial) || 0;
  if (t > 0 && m > 0) return `Avtalskunder erhåller ${p(t)} rabatt på ordinarie timpriser och ${p(m)} på material`;
  if (t > 0) return `Avtalskunder erhåller ${p(t)} rabatt på ordinarie timpriser`;
  if (m > 0) return `Avtalskunder erhåller ${p(m)} rabatt på material`;
  return "Ordinarie timpriser och materialpriser gäller";
}

/** "150" → 150, "-893" → -893, "1 234,50" → 1234.5, "" → 0 */
export function parseAmount(s: string | number | null | undefined): number {
  const t = (s == null ? "" : String(s)).trim().replace(/\s/g, "").replace(/kr$/i, "").replace(",", ".").replace("−", "-");
  if (t === "" || t === "-" || t === "+") return 0;
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
}

/** Årlig indexreglering: räknar upp hela avtalspriset (timpeng, framkörning och utjämning) med fast procent. */
export function indexera(a: Avtal, pct: number): Avtal {
  const f = 1 + (Number(pct) || 0) / 100;
  const r = (n: number) => Math.round(n * f * 100 + 1e-6) / 100;
  const up = (s: string) => { const adj = parseAmount(s); return adj ? String(r(adj)).replace(".", ",") : s; };
  return {
    ...a, hourRate: r(a.hourRate), tripFee: r(a.tripFee), adjust: up(a.adjust),
    ...(a.adjustBesok ? { adjustBesok: Object.fromEntries(Object.entries(a.adjustBesok).map(([k, s]) => [k, up(s)])) } : {}),
  };
}

export type VisitCalc = {
  k: number;
  minutes: number;
  hours: number;
  trips: number;
  travel: number;
  laborGross: number;
  laborNet: number;
  /** Utjämningen som gäller just detta besök */
  adjust: number;
  perVisit: number;
};

/**
 * Central kalkyl: pris per servicebesök.
 * Besök k omfattar objekten med ≥ k besök/år; objekt med 1 besök/år kan läggas på ett valt besök.
 * Utjämningen kan anges gemensamt eller för ett enskilt besök. Pris per besök =
 * framkörning (per påbörjad 8 h) + arbete netto (rabatten gäller bara arbete) + utjämning.
 * Ett avtal gäller en adress, därför räknas framkörning per besök – inte per adress.
 */
export function calculate(a: Avtal) {
  const rowVisits = a.rows.map((r) => clampVisits(r.visits));
  const rowMins = a.rows.map((r) => Math.max(0, r.qty) * Math.max(0, r.minutes));
  const totalMinutes = rowMins.reduce((s, m) => s + m, 0);
  const totalQty = a.rows.reduce((s, r) => s + Math.max(0, r.qty), 0);
  const maxVisits = rowVisits.reduce((m, v) => Math.max(m, v), 1);
  const adjust = parseAmount(a.adjust);
  const inVisit = (i: number, k: number) => rowInVisit({ visits: rowVisits[i]!, besokNr: a.rows[i]!.besokNr }, k, maxVisits);

  const visits: VisitCalc[] = [];
  for (let k = 1; k <= maxVisits; k++) {
    const minutes = rowMins.reduce((s, m, i) => (inVisit(i, k) ? s + m : s), 0);
    if (minutes <= 0) continue;
    const trips = Math.ceil(minutes / 480);
    const travel = trips * a.tripFee;
    const laborGross = (minutes / 60) * a.hourRate;
    const laborNet = laborGross * (1 - a.discount / 100);
    visits.push({ k, minutes, hours: minutes / 60, trips, travel, laborGross, laborNet, adjust: adjustFor(a, k), perVisit: travel + laborNet + adjustFor(a, k) });
  }

  const perYear = visits.reduce((s, v) => s + v.perVisit, 0);
  const total5 = perYear * YEARS;

  // Styckpris per rad och år: radens andel av varje besök den ingår i, delat på antal
  const unitPrices = a.rows.map((r, i) => {
    if (r.qty <= 0) return 0;
    let sum = 0;
    for (const v of visits) {
      if (!inVisit(i, v.k)) continue;
      if (v.minutes > 0) sum += ((rowMins[i]! / v.minutes) * v.perVisit) / r.qty;
    }
    return sum;
  });

  return { rowMins, rowVisits, totalMinutes, totalQty, maxVisits, adjust, visits, perYear, total5, unitPrices };
}

export const fmtKr = (n: number) => {
  const dec = Number.isInteger(Math.round(n * 100) / 100) ? 0 : 2;
  return new Intl.NumberFormat("sv-SE", { minimumFractionDigits: dec, maximumFractionDigits: 2 }).format(n) + " kr";
};
export const fmtNum = (n: number) => new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 2 }).format(n);

/** Intern självkostnad (aldrig synlig för kund). */
export const SJALVKOSTNAD_TIMME = 508;
export const SJALVKOSTNAD_FRAMKORNING = 7 * 50; // 7 kr/km × 50 km snitt

/** Täckningsbidrag per år, byggt på calculate(). */
export function lonsamhet(a: Avtal, sk: { kostnadTimme: number; kostnadFramkorning: number } = { kostnadTimme: SJALVKOSTNAD_TIMME, kostnadFramkorning: SJALVKOSTNAD_FRAMKORNING }) {
  const c = calculate(a);
  const hours = c.visits.reduce((s, v) => s + v.hours, 0);
  const trips = c.visits.reduce((s, v) => s + v.trips, 0);
  const kostnad = hours * sk.kostnadTimme + trips * sk.kostnadFramkorning;
  const tb = c.perYear - kostnad;
  return { intakt: c.perYear, kostnad, tb, tg: c.perYear > 0 ? (tb / c.perYear) * 100 : 0, hours, trips, besok: c.visits.length, objekt: c.totalQty };
}
