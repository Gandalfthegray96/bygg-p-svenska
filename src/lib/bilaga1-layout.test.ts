import { expect, test } from "bun:test";
import { bilaga1Layout, bilaga1Pages, B1_RH, B1_FS, B1_MIN_RH } from "./bilaga1-layout";

test("12 objekt med sammanfattning ryms på en sida i normal storlek", () => {
  const l = bilaga1Layout(12, 2, 5);
  expect(l.enSida).toBe(true);
  expect(l.rh).toBe(B1_RH);
  expect(l.fs).toBe(B1_FS);
  expect(bilaga1Pages(12, 2, 5).sumPage).toBe(1);
});

test("längre objektlistor krymps så att allt hamnar på samma sida", () => {
  for (const n of [18, 22, 26, 28]) {
    const p = bilaga1Pages(n, 2, 5);
    expect(bilaga1Layout(n, 2, 5).rh >= B1_MIN_RH).toBe(true);
    expect(p.sumPage).toBe(1);
    expect(Math.max(...p.rowPages)).toBe(1);
  }
});

test("mycket stora listor delas, men sammanfattningen står aldrig ensam", () => {
  for (const n of [29, 30, 35, 40, 60, 61, 62, 63, 64, 65, 66, 100]) {
    const p = bilaga1Pages(n, 2, 5);
    expect(p.rowPages.filter((s) => s === p.sumPage).length >= 3).toBe(true);
  }
});
