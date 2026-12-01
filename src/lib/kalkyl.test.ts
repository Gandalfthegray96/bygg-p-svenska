import { expect, test } from "bun:test";
import { calculate, emptyAvtal, indexera, newRow } from "./kalkyl";

test("indexreglering 2,5 % räknar upp timpeng och framkörning", () => {
  const n = indexera(emptyAvtal(), 2.5);
  expect(n.hourRate).toBe(999.38);
  expect(n.tripFee).toBe(763.63);
});

test("indexreglering räknar upp utjämningen", () => {
  expect(indexera({ ...emptyAvtal(), adjust: "100" }, 10).adjust).toBe("110");
});

// H&M LIH_C0178: två kalkyler (FU 1 och FU 2) med olika objekt per besök.
const hm = () => {
  const row = (name: string, qty: number, minutes: number, visits: number, besokNr?: number) => ({ ...newRow(), name, qty, minutes, visits, ...(besokNr ? { besokNr } : {}) });
  return {
    ...emptyAvtal(), hourRate: 940, tripFee: 595, discount: 20, adjust: "-0,33",
    rows: [row("Takskjutport", 13, 20, 2), row("Vädertätning", 13, 10, 2), row("Lastbrygga", 10, 29, 2), row("Vikport", 3, 20, 2), row("Brandport", 20, 20, 2),
      row("Automation port", 10, 45, 1, 1), row("Snabbrullport", 2, 20, 1, 2)],
  };
};

test("objekt med 1 besök/år räknas på det valda besöket", () => {
  const c = calculate(hm());
  expect(c.visits.map((v) => v.minutes)).toEqual([1590, 1180]);
  expect(c.visits[0]!.perVisit).toBeCloseTo(22307.67, 2);
  expect(c.visits[1]!.perVisit).toBeCloseTo(16574.0, 2);
  expect(c.perYear).toBeCloseTo(38881.67, 2);
});

test("objekt med 1 besök/år utan valt besök hamnar på besök 1", () => {
  const a = hm();
  delete a.rows[6]!.besokNr;
  expect(calculate(a).visits.map((v) => v.minutes)).toEqual([1630, 1140]);
});

test("egen utjämning på ett besök ändrar bara det besöket", () => {
  const base = calculate(hm());
  const c = calculate({ ...hm(), adjustBesok: { "2": "100" } });
  expect(c.visits[0]!.perVisit).toBeCloseTo(base.visits[0]!.perVisit, 6);
  expect(c.visits[1]!.perVisit).toBeCloseTo(base.visits[1]!.perVisit + 100.33, 6);
});

test("tom egen utjämning använder den gemensamma", () => {
  expect(calculate({ ...hm(), adjustBesok: { "1": " " } }).perYear).toBeCloseTo(38881.67, 2);
});

test("indexreglering räknar upp besökets egna utjämning", () => {
  expect(indexera({ ...emptyAvtal(), adjustBesok: { "2": "100" } }, 10).adjustBesok).toEqual({ "2": "110" });
});
