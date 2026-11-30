// Sidlayout för Bilaga 1 (objektlista + kostnad). Påverkar bara hur bladet ritas – aldrig kalkylen.
// Raderna krymps steglöst så att objektlistan och sammanfattningen ryms på ett blad; först när
// texten skulle bli oläslig delas listan, och då följer alltid minst tre objektrader med sammanfattningen.
export const B1_TOP = 615, B1_BOTTOM = 125, B1_RH = 19.5, B1_FS = 11, B1_MIN_RH = 12.5, B1_SPLIT_RH = 15;
export const B1_KEEP_ROWS = 3;

export type Bilaga1Layout = { rh: number; fs: number; sumH: number; enSida: boolean };

/** rows = objektrader, headLines = kundrader under rubriken, sumRows = rader i sammanfattningen. */
export function bilaga1Layout(rows: number, headLines: number, sumRows: number): Bilaga1Layout {
  const avail = B1_TOP - B1_BOTTOM;
  const head = 1.6 + headLines + 1 + 1; // rubrik, kundrader, luft, tabellhuvud
  const sum = sumRows + 0.5;            // sammanfattning + luft före prisraderna
  const units = head + rows + sum;
  // Ryms inte listan på ett blad ens med minsta radhöjd delas den i stället, med bekvämare rader.
  const rh = units * B1_MIN_RH > avail ? B1_SPLIT_RH : Math.min(B1_RH, avail / units);
  return { rh, fs: Math.min(B1_FS, rh - 5), sumH: sum * rh, enSida: units * rh <= avail + 0.001 };
}

/** Sidnummer (1-baserat) för varje objektrad samt för sammanfattningen. */
export function bilaga1Pages(rows: number, headLines: number, sumRows: number): { rowPages: number[]; sumPage: number } {
  const { rh, sumH } = bilaga1Layout(rows, headLines, sumRows);
  let page = 1, y = B1_TOP - (1.6 + headLines + 1 + 1) * rh, onPage = 0;
  const rowPages: number[] = [];
  const next = () => { page++; y = B1_TOP - rh; onPage = 0; }; // tabellhuvudet upprepas
  for (let i = 0; i < rows; i++) {
    const left = rows - i;
    if (y - rh < B1_BOTTOM - 0.001) next();
    else if (onPage > 0 && left <= B1_KEEP_ROWS && y - left * rh - sumH < B1_BOTTOM - 0.001) next();
    rowPages.push(page); y -= rh; onPage++;
  }
  if (y - sumH < B1_BOTTOM - 0.001) next();
  return { rowPages, sumPage: page };
}

// Utskriftsvyn (webbläsarens utskrift): samma princip med typsnitt och cellmarginal som krymper.
const PRINT_AVAIL = 450, PRINT_FS = 9, PRINT_PAD = 3;
export function bilaga1Print(rows: number, sumRows: number): { fs: number; pad: number; gap: number } {
  const n = rows + sumRows + 2.2; // tabellhuvud + luft mellan tabellerna
  const h = Math.min(PRINT_FS * 1.35 + PRINT_PAD * 2 + 1, PRINT_AVAIL / n);
  const fs = Math.max(6, Math.min(PRINT_FS, (h - 2) / 1.35 * 0.82));
  const pad = Math.max(0.3, Math.min(PRINT_PAD, (h - 1 - fs * 1.35) / 2));
  return { fs: Math.round(fs * 10) / 10, pad: Math.round(pad * 10) / 10, gap: h < 17 ? 3 : 8 };
}
