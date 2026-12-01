import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode, type CSSProperties } from "react";
import { AVTALSFORMER, formOf } from "@/lib/avtalsform";
import { CoverPreview, Preview } from "@/components/avtal/Preview";
import { type Avtal, type Customer, type ObjRow, calculate, emptyAvtal, fmtKr, fmtNum, newRow, normalizeAvtal, OBJEKT_TYPER } from "@/lib/kalkyl";
import { Tidslinje } from "@/components/Aktivitet";
import { loadLastNr, nextFromRegister, saveLastNr } from "@/lib/avtalsnr";
import { addNote, deleteNote, avtalNrOwner, type CustomerFolder, type Status, deleteVersion, loadDraft, loadStore, markDownloaded, saveDraft, saveVersion, setVersionStatus } from "@/lib/avtal-store";
import { KanbanSquare, Archive, BarChart3, FilePlus2, UserPlus, CalendarDays, ClipboardList, House, Building2, ChevronDown, ChevronUp, Coins, Copy, Eye, FileCheck2, FileSpreadsheet, FileText, FolderOpen, Settings, Zap, Mail, Plus, RotateCcw, Save, ScrollText, Search, Trash2, User, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { loadKontakt } from "@/lib/kontakt";
import { downloadExcel, fileBase } from "@/lib/excel";
import { buildAvtalPdf } from "@/lib/pdf-avtal";
import { saveFile } from "@/lib/save-file";
import { supabase } from "@/integrations/supabase/client";
import { refreshShared } from "@/lib/cloud-sync";
import { Hem, type Filter as HemFilter } from "@/components/Hem";
import { FOLLOW_UP_DAYS, staleFor } from "@/lib/uppfoljning";
import { Pipeline } from "@/components/Pipeline";
import { Kalender } from "@/components/Kalender";
import { Planering } from "@/components/Planering";
import { Anvandare } from "@/components/Anvandare";
import { Express } from "@/components/Express";
import { Indexering } from "@/components/Indexering";
import { getMyRole } from "@/lib/users.functions";
import { Chat } from "@/components/Chat";
import { Installningar } from "@/components/Installningar";
import { fetchAttachments } from "@/lib/bilagor";
import { Klausuler } from "@/components/avtal/Klausuler";
import { AvtalVillkor } from "@/components/avtal/AvtalVillkor";
import { BETALNINGSDAGAR, betalningstid } from "@/lib/betalningsvillkor";

function PdfPreview({ a }: { a: Avtal }) {
  const [pages, setPages] = useState<string[]>([]);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(async () => {
      try {
        const bytes = await buildAvtalPdf(a);
        const pdfjs = await import("pdfjs-dist");
        const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
        const out: string[] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const vp = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement("canvas");
          canvas.width = vp.width;
          canvas.height = vp.height;
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp }).promise;
          out.push(canvas.toDataURL("image/jpeg", 0.85));
        }
        if (alive) { setPages(out); setErr(false); }
      } catch (e) { console.error(e); if (alive) setErr(true); }
    }, 400);
    return () => { alive = false; clearTimeout(t); };
  }, [a]);
  if (err) return <p className="text-sm text-destructive">Kunde inte visa avtalet.</p>;
  if (!pages.length) return <p className="text-sm text-muted-foreground">Skapar avtalet …</p>;
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      {pages.map((src, i) => (
        <img key={i} src={src} alt={`Avtal sida ${i + 1}`} className="w-full rounded-md border border-border shadow-sm" />
      ))}
    </div>
  );
}


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "UK Portservice Avtal" },
      { name: "description", content: "Gör hela avtalet för förebyggande underhåll: kund, objekt, pris, försättsblad och avtal som PDF och kalkyl som Excel." },
      { property: "og:title", content: "UK Portservice Avtal" },
      { property: "og:description", content: "Kund, objekt, pris och färdigt avtal som PDF och Excel – direkt i telefonen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icon-512.png" },
    ],
  }),
  component: App,
});

type Tab = "hem" | "lista" | "pipeline" | "express" | "kalender" | "planering" | "kund" | "forsatt" | "objekt" | "pris" | "villkor" | "avtal" | "sparade" | "anvandare";
const TABS: { id: Tab; label: string; icon: typeof User }[] = [
  { id: "hem", label: "Översikt", icon: House },
  { id: "lista", label: "Avtalsöversikt", icon: FolderOpen },
  { id: "pipeline", label: "Säljpipeline", icon: KanbanSquare },
  { id: "kund", label: "Kund", icon: User },
  { id: "forsatt", label: "Försättsblad", icon: FileText },
  { id: "objekt", label: "Objekt", icon: Building2 },
  { id: "pris", label: "Pris", icon: Coins },
  { id: "villkor", label: "Villkor", icon: ScrollText },
  { id: "avtal", label: "Granskning", icon: FileCheck2 },
  { id: "express", label: "Express", icon: Zap },
  { id: "sparade", label: "Sparade", icon: Archive },
  { id: "kalender", label: "Kalender", icon: CalendarDays },
  { id: "planering", label: "Planering", icon: ClipboardList },
  { id: "anvandare", label: "Användare", icon: Users },
];

const AVTAL_SUB: Tab[] = ["kund", "forsatt", "objekt", "pris", "villkor", "avtal"];
const MAIN: { id: Tab; label: string; icon: typeof User }[] = [
  { id: "hem", label: "Hem", icon: House },
  { id: "pipeline", label: "Pipeline", icon: KanbanSquare },
  { id: "express", label: "Express", icon: Zap },
  { id: "lista", label: "Avtal", icon: FolderOpen },
  { id: "kund", label: "Nytt avtal", icon: FilePlus2 },
  { id: "kalender", label: "Kalender", icon: CalendarDays },
  { id: "planering", label: "Planering", icon: ClipboardList },
  { id: "anvandare", label: "Användare", icon: Users },
];
const isMainActive = (main: Tab, tab: Tab) => (main === "kund" ? AVTAL_SUB.includes(tab) : main === tab);

const inputCls = "ds-input";
const btnPrimary = "bg-primary text-primary-foreground hover:bg-primary/90";
const btnOutline = "border border-border bg-card text-info hover:bg-accent hover:text-info";

function defaultMailText(erRef: string) {
  return [
    `Hej${erRef ? " " + erRef : ""}!`,
    "",
    "Tack för att ni valt UK Portservice!",
    "",
    "Här kommer ert avtalsförslag för förebyggande underhåll. Avtalsförslaget finns bifogat i detta mejl.",
    "",
    "Återkom gärna om ni har frågor eller vill justera något.",
  ].join("\n");
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="ds-section">
      <h2 className="ds-section-title">{title}</h2>
      {children}
    </section>
  );
}

function TextField({ label, value, onChange, type = "text", placeholder }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={inputCls} />
    </label>
  );
}

function NumField({ label, value, onChange, min = 0, max }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    setText((t) => (t === "" || Number(t) === value ? t : String(value)));
  }, [value]);
  const clamp = (n: number) => { if (max !== undefined) n = Math.min(max, n); return Math.max(min, n); };
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <input
        type="number" min={min} max={max} inputMode="decimal" value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          if (t === "") return;
          const n = Number(t);
          if (!Number.isNaN(n) && n >= min) onChange(clamp(n));
        }}
        onBlur={() => {
          const n = Number(text);
          const v = text === "" || Number.isNaN(n) ? min : clamp(n);
          setText(String(v));
          onChange(v);
        }}
        className={inputCls}
      />
    </label>
  );
}

const STATUS: Record<Status, { label: string; cls: string }> = {
  offert: { label: "Att skapa offert", cls: "bg-accent text-accent-foreground" },
  utkast: { label: "Utkast", cls: "bg-muted text-muted-foreground" },
  skickat: { label: "Skickat", cls: "bg-info/15 text-info" },
  forhandling: { label: "Förhandling", cls: "bg-primary/20 text-foreground" },
  signerat: { label: "Signerat", cls: "bg-success/15 text-success" },
  forlorat: { label: "Förlorat", cls: "bg-destructive/15 text-destructive" },
};

function ConfirmDialog({ open, onCancel, onConfirm }: { open: boolean; onCancel: () => void; onConfirm: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-sm" onClick={onCancel}>
      <div role="dialog" aria-modal="true" className="ds-dialog w-full max-w-sm rounded-lg border border-border bg-card p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg bg-destructive/10 text-destructive"><RotateCcw size={22} /></div>
        <h2 className="font-display text-lg font-bold text-foreground">Vill du verkligen börja om?</h2>
        <p className="mt-1 text-sm text-muted-foreground">Allt du fyllt i rensas. Osparade ändringar försvinner, men sparade versioner ligger kvar.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button variant="ghost" className={`${btnOutline} py-2.5`} onClick={onCancel}>Avbryt</Button>
          <Button variant="ghost" className="rounded-md bg-destructive px-4 py-2.5 text-sm font-semibold text-destructive-foreground" onClick={onConfirm}>Ja, börja om</Button>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [a, setA] = useState<Avtal>(emptyAvtal);
  const [hydrated, setHydrated] = useState(false);
  const [tab, setTab] = useState<Tab>("hem");
  const [listFilter, setListFilter] = useState<HemFilter>("alla");
  const inAvtal = AVTAL_SUB.includes(tab);
  const PAGE: Partial<Record<Tab, [string, string]>> = { hem: ["Översikt", "Nyckeltal och sammanställning"], lista: ["Avtalsöversikt", "Alla pågående, skickade och signerade avtal"], pipeline: ["Säljpipeline", "Förfrågningar och offerter"], express: ["Express", "Snabbkalkyl"], kalender: ["Kalender", "Planering"], planering: ["Planering", "Signerade avtal per filial, kvartal och vecka"], sparade: ["Sparade avtal", "Versioner"], anvandare: ["Användare", "Konton och aktivitet"] };
  const fetchRole = getMyRole;
  const [isAdmin, setIsAdmin] = useState(false);
  const [settings, setSettings] = useState(false);
  const MENU = MAIN.filter((t) => t.id !== "anvandare" || isAdmin);
  const [me, setMe] = useState<{ role: string | null; name: string }>({ role: null, name: "" });
  useEffect(() => {
    fetchRole().then(async (r) => {
      setIsAdmin(r.role === "admin");
      const { data: u } = await supabase.auth.getUser();
      const { data: p } = u.user ? await supabase.from("profiles").select("name").eq("id", u.user.id).maybeSingle() : { data: null };
      setMe({ role: r.role, name: p?.name ?? "" });
    }).catch(() => setIsAdmin(false));
  }, []);
  const [store, setStore] = useState<Record<string, CustomerFolder>>({});
  const [currentVersion, setCurrentVersion] = useState<number | undefined>();
  const [toast, setToast] = useState("");
  const [confirmNew, setConfirmNew] = useState(false);
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [currentId, setCurrentId] = useState<string | undefined>();
  const stale = useMemo(() => staleFor(store, me), [store, me]);
  useEffect(() => {
    if (!stale.length || typeof Notification === "undefined" || sessionStorage.getItem("uppf-notis")) return;
    const show = () => { sessionStorage.setItem("uppf-notis", "1"); new Notification("Avtal att följa upp", { body: `${stale.length} avtal har legat under Skickat i över ${FOLLOW_UP_DAYS} dagar – dags för uppföljning!`, icon: "/icon-192.png", tag: "uppfoljning" }); };
    if (Notification.permission === "granted") show();
    else if (Notification.permission === "default") Notification.requestPermission().then((p) => { if (p === "granted") show(); });
  }, [stale.length]);
  const badge = (id: Tab) => (id === "hem" || id === "pipeline") && stale.length > 0
    ? <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground">{stale.length}</span> : null;
  const startNew = async () => { try { const n = emptyAvtal(); n.attachments = await fetchAttachments(); n.customer.avtalNr = nextFromRegister(loadLastNr(), Object.values(loadStore()).map((f) => f.versions.at(-1)?.data.customer.avtalNr ?? "")); { const k = loadKontakt(); if (k.namn) n.customer.varRef = k.namn; } setA(n); setCurrentVersion(undefined); setCurrentId(undefined); setTab("kund"); setConfirmNew(false); setToast("Nytt tomt avtal"); } catch { setToast("Kunde inte hämta bilagor. Försök igen."); } };

  useEffect(() => {
    const d = loadDraft();
    if (d) setA(d);
    setStore(loadStore());
    setHydrated(true);
    void fetchAttachments().catch(() => {});
  }, []);
  // Realtidssynk: kollegors ändringar i avtalsregistret slår igenom direkt.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => { clearTimeout(t); t = setTimeout(async () => { if (await refreshShared()) setStore(loadStore()); }, 400); };
    const ch = supabase.channel(`avtal-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "avtal_register" }, refresh)
      .subscribe();
    const onVis = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearTimeout(t); supabase.removeChannel(ch); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  useEffect(() => { if (hydrated) saveDraft(a); }, [a, hydrated]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2500); return () => clearTimeout(t); }, [toast]);

  const k = useMemo(() => calculate(a), [a]);
  const c = a.customer;
  const setC = (patch: Partial<Customer>) => setA((p) => ({ ...p, customer: { ...p.customer, ...patch } }));
  const updateRow = (id: string, patch: Partial<ObjRow>) => setA((p) => ({ ...p, rows: p.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));

  const onSave = () => {
    const owner = avtalNrOwner(store, c.avtalNr, currentId);
    if (owner) { setToast(`Avtalsnumret används redan av ${owner}, välj ett annat`); return; }
    const r = saveVersion(a, currentId);
    const saved = loadStore()[r.id]?.versions.at(-1)?.data;
    if (saved) setA(normalizeAvtal(saved));
    setCurrentId(r.id);
    setCurrentVersion(r.version);
    saveLastNr(c.avtalNr);
    setStore(loadStore());
    setToast(`Sparat som v${r.version} under ${c.bestallare || "Namnlös kund"}`);
  };

  // Säkerställer sparad version och varnar om den redan laddats ner (markering i avtalsminnet).
  const ensureSaved = () => {
    if (currentId && currentVersion) return { id: currentId, v: currentVersion };
    const r = saveVersion(a, currentId); setCurrentId(r.id); setCurrentVersion(r.version);
    const saved = loadStore()[r.id]?.versions.at(-1)?.data;
    if (saved) setA(normalizeAvtal(saved));
    return { id: r.id, v: r.version };
  };
  const downloadOk = (id: string, v: number) => {
    const at = loadStore()[id]?.versions.find((x) => x.version === v)?.downloadedAt;
    if (!at) return true;
    const when = new Date(at).toLocaleString("sv-SE", { dateStyle: "medium", timeStyle: "short" });
    return window.confirm(`Avtalet (v${v}) laddades redan ner ${when}.\nVill du ladda ner det igen?`);
  };

  const onPdf = async () => {
    const { id, v } = ensureSaved();
    if (!downloadOk(id, v)) return;
    try {
      const saved = loadStore()[id]?.versions.find((x) => x.version === v)?.data;
      const bytes = await buildAvtalPdf({ ...a, attachments: a.attachments ?? saved?.attachments ?? {} });
      await saveFile(new Blob([bytes as BlobPart], { type: "application/pdf" }), `Avtal_${fileBase(a, v)}.pdf`, "application/pdf", ".pdf");
      markDownloaded(id, v, "PDF");
      setStore(loadStore());
    } catch {
      setToast("Kunde inte skapa PDF:en");
    }
  };

  // Mejlat avtal får automatiskt status "Skickat" (sparas som version om det inte finns någon).
  const markSent = () => {
    let id = currentId;
    let v = currentVersion;
    if (!id || !v) { const r = saveVersion(a, currentId); id = r.id; v = r.version; setCurrentId(id); setCurrentVersion(v); }
    setVersionStatus(id, v, "skickat");
    setStore(loadStore());
  };

  const openMail = async () => {
    markSent();
    const subject = `Avtalsförslag ${c.avtalNr}`.trim();
    const body = (c.mejlText ?? "").trim() || defaultMailText(c.erRef);
    // Telefon/surfplatta: dela-menyn med PDF:en bifogad. Dator: vanligt mailto.
    const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (touch && nav.share) {
      try {
        const bytes = await buildAvtalPdf(a);
        const file = new File([bytes as BlobPart], `Avtal_${fileBase(a, currentVersion)}.pdf`, { type: "application/pdf" });
        if (nav.canShare?.({ files: [file] })) {
          await nav.share({ files: [file], title: subject, text: body });
          return;
        }
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    window.location.href = `mailto:${encodeURIComponent(c.epost)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setToast("Mejlprogrammet öppnas – glöm inte bifoga avtalet (PDF)");
  };


  return (
    <div className="min-h-screen">
      <div className="no-print flex min-h-screen bg-background">
        {/* Sidomeny */}
        <nav aria-label="Avtalssteg" className="ds-glass-nav sticky top-0 z-20 hidden h-screen w-14 sm:flex shrink-0 flex-col items-center gap-2 py-5 sm:top-0 sm:h-screen sm:w-[84px]">
          <img src="/icon-512.png" alt="UK Portservice" className="mb-4 h-10 w-10 shrink-0 object-contain" />
          {MENU.map((t) => {
            const Icon = t.icon;
            const active = isMainActive(t.id, tab);
            return (
              <Button variant="glassNavigation"
                key={t.id}
                onClick={() => setTab(t.id)}
                title={t.label}
                aria-current={active ? "page" : undefined}
                className="relative h-auto w-16 shrink-0 flex-col gap-1 px-1 py-1.5 [&_svg]:size-5"
              >
                {badge(t.id)}
                <Icon size={19} strokeWidth={active ? 2.3 : 1.9} />
                <span className="text-[10.5px] font-medium leading-none">{t.label}</span>
              </Button>
            );
          })}
          <Button variant="glassNavigation"
            onClick={() => setSettings(true)}
            title="Inställningar"
            aria-label="Inställningar"
            className="mt-auto h-auto w-16 shrink-0 flex-col gap-1 px-1 py-1.5 [&_svg]:size-5"
          >
            <Settings size={19} />
            <span className="text-[10.5px] font-medium leading-none">Inställn.</span>
          </Button>
        </nav>

        {/* Innehåll */}
        <div className="flex min-w-0 flex-1 flex-col bg-background">
          <header className="sticky top-0 z-10 border-b border-border bg-background/80 backdrop-blur-xl">
            <div className="w-full mx-auto max-w-7xl 2xl:max-w-[1760px] px-4 py-3 sm:px-8 sm:py-6">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 sm:gap-y-4">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-xs text-muted-foreground"><img src="/icon-512.png" alt="" className="h-6 w-6 object-contain sm:hidden" /><span>UK Portservice{inAvtal ? <> · Avtal{c.avtalNr ? ` / ${c.avtalNr}` : ""}{currentVersion ? ` · v${currentVersion}` : ""}</> : " · Avtal"}</span></p>
                  <h1 className="mt-2 break-words font-display text-2xl font-semibold text-foreground sm:text-3xl">{inAvtal ? (c.bestallare || "Skapa nytt avtal") : PAGE[tab]?.[0]}</h1>
                </div>
                <dl aria-label="Avtalssammanfattning" className={`${!inAvtal ? "hidden" : "grid"} w-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)] gap-3 border-t border-border pt-2 tabular-nums sm:w-auto sm:grid-cols-[auto_auto_auto] sm:gap-8 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0`}>
                  <div><dt className="text-xs font-semibold text-muted-foreground">Objekt</dt><dd className="mt-1 font-display text-base font-semibold text-foreground sm:text-lg">{fmtNum(k.totalQty)} st</dd></div>
                  <div><dt className="text-xs font-semibold text-muted-foreground">Servicetid</dt><dd className="mt-1 font-display text-base font-semibold text-foreground sm:text-lg">{fmtNum(k.totalMinutes / 60)} h</dd></div>
                  <div><dt className="text-xs font-semibold text-muted-foreground">Pris/år</dt><dd className="mt-1 break-words font-display text-base font-semibold text-info sm:text-lg">{fmtKr(k.perYear)}</dd></div>
                </dl>
              </div>
              {!inAvtal && tab !== "anvandare" && (
                <div className="mt-3 grid grid-cols-[1fr_1fr_auto] items-center gap-2 sm:mt-4 sm:flex sm:justify-end">
                  <Button variant="ghost" onClick={() => setTab("pipeline")} className="h-9 gap-1.5 px-2 text-xs sm:text-sm"><UserPlus size={16} />Ny kund</Button>
                  <Button variant="ghost" onClick={() => { setListFilter("alla"); setTab("lista"); }} className="h-9 gap-1.5 px-2 text-xs sm:text-sm"><BarChart3 size={16} />Rapporter</Button>
                  <Button onClick={() => setConfirmNew(true)} className="h-9 gap-1.5 px-3 text-xs sm:text-sm"><Plus size={16} />Nytt avtal</Button>
                </div>
              )}
              <div className={`${inAvtal ? "flex" : "hidden"} mt-2 items-center justify-end gap-3 sm:mt-4`}>
                <div className="flex shrink-0 items-center gap-2">
                  <Button variant="ghost" onClick={() => setTab("avtal")} className="hidden h-9 gap-1.5 px-3 text-sm text-muted-foreground hover:text-foreground md:inline-flex"><Eye size={16} />Förhandsgranska</Button>
                  <Button variant="ghost" onClick={onSave} className="hidden h-9 gap-1.5 border border-border bg-card px-3 text-sm text-foreground hover:bg-muted sm:inline-flex"><Save size={16} />Spara</Button>
                  <Button variant="ghost" onClick={onPdf} className="hidden h-9 gap-1.5 border border-border bg-card px-3 text-sm text-foreground hover:bg-muted sm:inline-flex"><FileText size={16} />PDF</Button>
                  <Button variant="ghost" onClick={() => downloadExcel(a, currentVersion)} className="hidden h-9 gap-1.5 border border-border bg-card px-3 text-sm text-foreground hover:bg-muted sm:inline-flex"><FileSpreadsheet size={16} />Excel</Button>
                  <Button variant="ghost" onClick={openMail} className={`hidden h-9 gap-1.5 px-3 text-sm font-semibold sm:inline-flex ${btnPrimary}`}><Mail size={16} />Mejla</Button>
                  <Button variant="ghost" onClick={() => setConfirmNew(true)} aria-label="Nytt avtal" title="Nytt avtal"
                    className="h-9 w-9 border border-border bg-card p-0 text-foreground hover:bg-muted"><Plus size={18} /></Button>
                </div>
              </div>
            </div>
            <nav aria-label="Meny" className="ds-mobile-menu flex gap-1 overflow-x-auto border-t px-2 py-2 sm:hidden">
              {MENU.map((t) => {
                const Icon = t.icon;
                const active = isMainActive(t.id, tab);
                return (
                  <Button variant="ghost" key={t.id} onClick={() => setTab(t.id)} aria-current={active ? "page" : undefined}
                    className={`relative h-9 shrink-0 gap-1.5 px-3 text-xs font-medium ${active ? "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground" : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"}`}>
                    {badge(t.id)}<Icon size={15} />{t.label}
                  </Button>
                );
              })}
              <Button variant="ghost" onClick={() => setSettings(true)} aria-label="Inställningar" className="h-9 shrink-0 gap-1.5 px-3 text-xs text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"><Settings size={15} />Inställn.</Button>
            </nav>
          </header>

          <main className={`mx-auto w-full max-w-7xl 2xl:max-w-[1760px] flex-1 space-y-5 px-4 py-5 ${inAvtal ? "pb-24" : "pb-8"} sm:px-8 sm:py-8 sm:pb-10`}>
            {(tab === "hem" || tab === "lista") && (
              <Hem key={tab + listFilter} view={tab === "hem" ? "oversikt" : "lista"} initialFilter={tab === "lista" ? listFilter : "alla"} onGoList={(f) => { setListFilter(f); setTab("lista"); }} store={store} me={me} onNew={() => setConfirmNew(true)} onChanged={() => setStore(loadStore())}
                onOpen={(id, name, v) => { setA(normalizeAvtal(v.data)); setCurrentId(id); setCurrentVersion(v.version); setTab("kund"); setToast(`Öppnade ${name} v${v.version}`); }} />
            )}
            {tab === "pipeline" && (
              <Pipeline store={store} onChanged={() => setStore(loadStore())}
                onOpen={(id, name, v) => { setA(normalizeAvtal(v.data)); setCurrentId(id); setCurrentVersion(v.version); setTab("kund"); setToast(`Öppnade ${name} v${v.version}`); }} />
            )}
            {AVTAL_SUB.includes(tab) && (
              <nav aria-label="Avtalets delar" className="-mt-1 flex gap-1 overflow-x-auto rounded-xl border border-border bg-muted/50 p-1">
                {AVTAL_SUB.map((id) => {
                  const t = TABS.find((x) => x.id === id)!;
                  const Icon = t.icon;
                  const active = tab === id;
                  return (
                    <button key={id} type="button" onClick={() => setTab(id)} aria-current={active ? "page" : undefined}
                      className={`flex shrink-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${active ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                      <Icon size={15} />{t.label}
                    </button>
                  );
                })}
              </nav>
            )}
            {tab === "express" && (
              <Express onOpenFull={(x) => { setA(x); setCurrentVersion(undefined); setCurrentId(undefined); setOpenId(""); setTab("kund"); setToast("Expresskalkylen öppnad som nytt avtal – fyll i kunduppgifterna"); }} />
            )}
            <Installningar open={settings} onClose={() => setSettings(false)} isAdmin={isAdmin} onToast={setToast} onOpenUsers={() => setTab("anvandare")} onNameChange={(n) => setMe((m) => ({ ...m, name: n }))} store={store} onAttachmentsChanged={() => { void refreshShared().then(() => { const s = loadStore(); setStore(s); const v = currentId ? s[currentId]?.versions.at(-1) : undefined; if (v) { setA(normalizeAvtal(v.data)); setCurrentVersion(v.version); } }); }} />
            {tab === "anvandare" && isAdmin && <Anvandare onToast={setToast} isAdmin={isAdmin} />}
            {tab === "planering" && <Planering store={store} onChanged={() => setStore(loadStore())} />}
            {tab === "kalender" && <Kalender defaultTitle={c.bestallare ? `Servicebesök ${c.bestallare}` : ""} defaultPlace={c.anlAdress} />}

            {tab === "kund" && (
              <>
                <Card title="Avtal">
                  <div className="grid grid-cols-3 gap-2">
                    <TextField label="Avtal nr" value={c.avtalNr} onChange={(v) => setC({ avtalNr: v })} />
                    <TextField label="Datum" type="date" value={c.datum} onChange={(v) => setC({ datum: v })} />
                    <TextField label="Rev." value={c.rev} onChange={(v) => setC({ rev: v })} />
                  </div>
                </Card>
                <Card title="Avtal mellan parter">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <TextField label="Beställare" value={c.bestallare} onChange={(v) => setC({ bestallare: v })} placeholder="T.ex. AB Exempel" />
                    <TextField label="Org.nr" value={c.orgNr} onChange={(v) => setC({ orgNr: v })} />
                    <TextField label="Vår referens" value={c.varRef} onChange={(v) => setC({ varRef: v })} />
                  </div>
                </Card>
                <Card title="Kund- & fakturauppgifter">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <TextField label="Er referens" value={c.erRef} onChange={(v) => setC({ erRef: v })} />
                    <TextField label="Befattning" value={c.befattning} onChange={(v) => setC({ befattning: v })} />
                    <TextField label="Telefon" type="tel" value={c.telefon} onChange={(v) => setC({ telefon: v })} />
                    <TextField label="E-post (mejlas hit)" type="email" value={c.epost} onChange={(v) => setC({ epost: v })} />
                    <TextField label="Adress" value={c.adress} onChange={(v) => setC({ adress: v })} />
                    <TextField label="Postnummer/Ort" value={c.postort} onChange={(v) => setC({ postort: v })} />
                    <TextField label="Märkning faktura" value={c.markning} onChange={(v) => setC({ markning: v })} />
                    <TextField label="E-post faktura" type="email" value={c.epostFaktura} onChange={(v) => setC({ epostFaktura: v })} />
                  </div>
                </Card>
                <Card title="Mejltext till kund">
                  <textarea
                    className="min-h-40 w-full rounded-md border border-input bg-card p-2 text-sm text-foreground"
                    value={c.mejlText ?? defaultMailText(c.erRef)}
                    onChange={(e) => setC({ mejlText: e.target.value })}
                  />
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span>Inga priser eller signatur – din egen signatur läggs till av mejlprogrammet.</span>
                    <Button variant="ghost" type="button" className="text-info underline" onClick={() => setC({ mejlText: undefined })}>Återställ</Button>
                  </div>
                </Card>
                <Card title="Anläggning">
                  <div className="grid grid-cols-1 gap-2">
                    <TextField label="Objekt" value={c.anlObjekt} onChange={(v) => setC({ anlObjekt: v })} />
                    <TextField label="Adress" value={c.anlAdress} onChange={(v) => setC({ anlAdress: v })} />
                    <TextField label="Kontaktperson" value={c.kontaktperson} onChange={(v) => setC({ kontaktperson: v })} />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">Antal objekt ({k.totalQty}) och servicebesök/år ({k.maxVisits}) fylls i automatiskt.</p>
                </Card>
                {currentId && store[currentId] && (
                  <Card title="Aktivitetslogg">
                    <Tidslinje items={(store[currentId].log ?? []).map((x) => ({ ...x, postId: currentId }))}
                      onAdd={(t) => { addNote(currentId, t); setStore(loadStore()); }}
                      onDelete={(pid, id) => { deleteNote(pid, id); setStore(loadStore()); }} />
                  </Card>
                )}
              </>
            )}

            {tab === "forsatt" && (
              <>
                <Card title="Försättsblad">
                  <div className="space-y-2">
                    <TextField label="Kundnamn" value={c.bestallare} onChange={(v) => setC({ bestallare: v })} placeholder="T.ex. AB Exempel" />
                    <TextField label="Adress" value={c.anlAdress} onChange={(v) => setC({ anlAdress: v })} placeholder="T.ex. Portgatan 1, Göteborg" />
                    <TextField label="Objekt" value={c.anlObjekt} onChange={(v) => setC({ anlObjekt: v })} placeholder="T.ex. Portar vid lastbrygga" />
                    <TextField label="Beskrivning" value={c.coverTitle} onChange={(v) => setC({ coverTitle: v })} placeholder="T.ex. Service av portar" />
                    <TextField label="Offertnummer" value={c.avtalNr} onChange={(v) => setC({ avtalNr: v })} />
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">Slogan, loggor och rubriken ”Förebyggande Underhållsavtal” följer originalet och ändras inte.</p>
                </Card>
                <div className="-mx-4 overflow-x-auto">
                  <div className="origin-top-left" style={{ zoom: "var(--doc-zoom, 0.45)" } as CSSProperties}>
                    <div className="doc-root"><CoverPreview a={a} /></div>
                  </div>
                </div>
              </>
            )}

            {tab === "objekt" && (
              <section className="ds-panel">
                <h2 className="font-display text-[15px] font-semibold text-foreground">Objekt</h2>
                <p className="mb-4 text-xs text-muted-foreground">Lägg till portar och utrustning som ingår i avtalet.</p>
                <div className="grid grid-cols-2 items-start gap-2 sm:grid-cols-3 lg:grid-cols-4">
                  {a.rows.map((row, i) => {
                    const isOpen = (openId ?? a.rows[a.rows.length - 1]?.id) === row.id;
                    const rowPrice = Math.round((k.unitPrices[i] ?? 0) * row.qty * 100) / 100;
                    if (!isOpen) return (
                      <div key={row.id} className="rounded-xl border border-border bg-card p-3 shadow-[var(--shadow-glass)] transition hover:border-ring/40 hover:shadow-[var(--shadow-panel)]">
                        <button type="button" onClick={() => setOpenId(row.id)} aria-expanded={false} aria-label={`Redigera ${row.name || "objekt"}`}
                          className="flex w-full flex-col items-start gap-1.5 text-left">
                          <span className="flex w-full items-center justify-between">
                            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-muted text-xs font-semibold text-muted-foreground">{i + 1}</span>
                            <ChevronDown size={16} className="text-muted-foreground" />
                          </span>
                          <span className="block w-full truncate text-sm font-semibold text-foreground">{row.name || "Namnlöst objekt"}{row.qty > 1 && <span className="font-normal text-muted-foreground"> × {row.qty}</span>}</span>
                          <span className="block text-xs tabular-nums text-muted-foreground">{row.minutes} min/besök · {row.visits} besök/år{row.visits === 1 && k.maxVisits > 1 ? ` · Besök ${row.besokNr && row.besokNr <= k.maxVisits ? row.besokNr : 1}` : ""}</span>
                          <span className="rounded-md bg-accent px-2.5 py-1 text-sm font-semibold tabular-nums text-accent-foreground">{fmtKr(rowPrice)}</span>
                        </button>
                      </div>
                    );
                    return (
                    <div key={row.id} className="objekt-open col-span-full rounded-xl border border-border bg-card p-3 shadow-[var(--shadow-glass)]">
                      <div className="flex items-center gap-2">
                        <button type="button" onClick={() => setOpenId("")} aria-expanded aria-label="Fäll ihop objekt"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground hover:bg-accent"><ChevronUp size={14} /></button>
                        <div className="relative min-w-0 flex-1">
                          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                          <input value={row.name} list="objekt-typer" onChange={(e) => updateRow(row.id, { name: e.target.value })} placeholder="Välj eller skriv, t.ex. Takskjutport" className={`${inputCls} pl-9 font-medium`} />
                        </div>
                        <span className="hidden shrink-0 rounded-md bg-accent px-2.5 py-1.5 text-sm font-semibold tabular-nums text-accent-foreground sm:block">{fmtKr(Math.round((k.unitPrices[i] ?? 0) * 100) / 100)}/år</span>
                        <Button variant="ghost" onClick={() => setA((p) => { const idx = p.rows.findIndex((r) => r.id === row.id); const rows = [...p.rows]; rows.splice(idx + 1, 0, { ...row, id: newRow().id }); return { ...p, rows }; })}
                          aria-label={`Kopiera ${row.name || "objekt"}`} title="Kopiera objekt"
                          className="h-9 w-9 shrink-0 p-0 text-muted-foreground hover:bg-muted hover:text-foreground"><Copy size={16} /></Button>
                        {a.rows.length > 1 && (
                          <Button variant="ghost" onClick={() => setA((p) => ({ ...p, rows: p.rows.filter((r) => r.id !== row.id) }))} aria-label={`Ta bort ${row.name || "objekt"}`}
                            className="h-9 w-9 shrink-0 p-0 text-muted-foreground hover:bg-muted hover:text-destructive"><Trash2 size={16} /></Button>
                        )}
                      </div>
                      <div className="objekt-body">
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        <NumField label="Antal" value={row.qty} onChange={(n) => updateRow(row.id, { qty: n })} />
                        <NumField label="Servicetid/st (min)" value={row.minutes} onChange={(n) => updateRow(row.id, { minutes: n })} />
                        <NumField label="Besök per år" value={row.visits} min={1} max={12} onChange={(n) => updateRow(row.id, { visits: n })} />
                      </div>
                      {row.visits === 1 && k.maxVisits > 1 && (
                        <div className="mt-2" role="group" aria-label="Utförs vid besök">
                          <span className="mb-1 block text-xs font-medium text-muted-foreground">Utförs vid</span>
                          <div className="flex flex-wrap gap-2">
                            {Array.from({ length: k.maxVisits }, (_, n) => n + 1).map((n) => {
                              const on = (row.besokNr && row.besokNr <= k.maxVisits ? row.besokNr : 1) === n;
                              return <Button key={n} type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} onClick={() => updateRow(row.id, { besokNr: n })}>Besök {n}</Button>;
                            })}
                          </div>
                        </div>
                      )}
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <TextField label="Tillverkningsnummer" value={row.mfgNo} onChange={(v) => updateRow(row.id, { mfgNo: v })} />
                        <TextField label="Fabrikat" value={row.make} onChange={(v) => updateRow(row.id, { make: v })} />
                        <TextField label="Besiktningsnummer" value={row.inspNo} onChange={(v) => updateRow(row.id, { inspNo: v })} />
                      </div>
                      <label className="mt-2 block">
                        <span className="mb-1 block text-xs font-medium text-muted-foreground">Notering (intern – visas inte för kund)</span>
                        <textarea value={row.note} rows={2} onChange={(e) => updateRow(row.id, { note: e.target.value })} placeholder="T.ex. sitter mot godsmottagningen" className={inputCls} />
                      </label>
                      <p className="mt-2 text-xs text-muted-foreground sm:hidden">Styckespris: {fmtKr(Math.round((k.unitPrices[i] ?? 0) * 100) / 100)} per år</p>
                      </div>
                    </div>
                  ); })}
                </div>
                <datalist id="objekt-typer">{OBJEKT_TYPER.map((t) => <option key={t} value={t} />)}</datalist>
                <button type="button" onClick={() => { const r = newRow(); setOpenId(r.id); setA((p) => ({ ...p, rows: [...p.rows, r] })); }}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent py-2.5 text-sm font-medium text-accent-foreground transition hover:bg-accent/70">
                  <Plus size={16} /> Lägg till objekt
                </button>
                <dl className="mt-3 ml-auto max-w-sm divide-y divide-border overflow-hidden rounded-xl border border-border bg-card text-sm">
                  <div className="flex justify-between px-4 py-2.5"><dt className="text-muted-foreground">Antal objekt</dt><dd className="tabular-nums text-foreground">{k.totalQty}</dd></div>
                  <div className="flex justify-between px-4 py-2.5"><dt className="text-muted-foreground">Servicebesök per år</dt><dd className="tabular-nums text-foreground">{k.maxVisits}</dd></div>
                  <div className="flex justify-between px-4 py-3"><dt className="font-semibold text-foreground">Totalt per år</dt><dd className="font-semibold tabular-nums text-foreground">{fmtKr(k.perYear)}</dd></div>
                </dl>
              </section>
            )}

            {tab === "villkor" && (
              <Card title="Avtalets villkor">
                <Klausuler a={a} setA={setA} />
              </Card>
            )}

            {tab === "pris" && (
              <>
                <Card title="Rabatt & utjämning">
                  <div className="grid grid-cols-2 gap-2">
                    <NumField label="Rabatt på timpris (%)" value={a.discount} onChange={(n) => setA((p) => ({ ...p, discount: Math.min(100, n) }))} />
                    <TextField label="Utjämning per besök (kr)" value={a.adjust} placeholder="T.ex. 150 eller -893" onChange={(v) => setA((p) => ({ ...p, adjust: v }))} />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">Rabatten gäller bara arbetet, inte framkörningen. Skriv ett minus framför för att dra av, t.ex. -893 eller -1,50. Utjämningen läggs på varje servicebesök.</p>
                  {k.visits.length > 1 && (
                    <>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {k.visits.map((v) => (
                          <TextField key={v.k} label={`Utjämning besök ${v.k} (kr)`} value={a.adjustBesok?.[String(v.k)] ?? ""} placeholder={a.adjust.trim() || "Samma som ovan"}
                            onChange={(val) => setA((p) => ({ ...p, adjustBesok: { ...(p.adjustBesok ?? {}), [String(v.k)]: val } }))} />
                        ))}
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">Fyll i om ett besök ska ha en egen utjämning. Tomt fält använder utjämningen ovan.</p>
                    </>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <NumField label="Prislista: rabatt timpriser (%)" value={a.rabattTim} onChange={(n) => setA((p) => ({ ...p, rabattTim: Math.min(100, n) }))} />
                    <NumField label="Prislista: rabatt material (%)" value={a.rabattMaterial} onChange={(n) => setA((p) => ({ ...p, rabattMaterial: Math.min(100, n) }))} />
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">Visas i avtalets prislista (Bilaga 2) för löpande arbeten och material.</p>
                  <div className="mt-4 space-y-2">
                    <label htmlFor="betalningstid" className="text-sm font-medium">Betalningstid (Bilaga 2)</label>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Betalningstid snabbval">
                      {BETALNINGSDAGAR.map((dagar) => (
                        <Button key={dagar} type="button" size="sm" variant={betalningstid(a) === `${dagar} dagar netto` ? "default" : "outline"} aria-pressed={betalningstid(a) === `${dagar} dagar netto`} onClick={() => setA((p) => ({ ...p, betalningstid: `${dagar} dagar netto` }))}>
                          {dagar} dagar
                        </Button>
                      ))}
                    </div>
                    <input id="betalningstid" className="ds-input w-full" value={a.betalningstid ?? betalningstid(a)} placeholder="30 dagar netto" onChange={(e) => setA((p) => ({ ...p, betalningstid: e.target.value }))} />
                  </div>
                </Card>
                <Card title="Egen PDF för detta avtal">
                  <AvtalVillkor a={a} setA={setA} />
                </Card>
                <Card title="Sammanställning per servicebesök">
                  {k.visits.length === 0 && <p className="text-sm text-muted-foreground">Ange servicetid för objekten för att se priset.</p>}
                  <div className="space-y-3">
                    {k.visits.map((v) => (
                      <div key={v.k} className="rounded-lg border border-border bg-card p-3 shadow-sm">
                        <div className="flex items-baseline justify-between">
                          <h3 className="font-semibold text-foreground">{k.visits.length > 1 ? `Servicebesök ${v.k}` : "Servicebesök"}</h3>
                          <p className="text-lg font-bold tabular-nums text-foreground">{fmtKr(v.perVisit)}</p>
                        </div>
                        <dl className="mt-2 space-y-1 text-sm">
                          {[
                            ["Total servicetid", `${fmtNum(v.hours)} h (${v.minutes} min)`],
                            [`Framkörning (${v.trips} × ${fmtKr(a.tripFee)})`, fmtKr(v.travel)],
                            ["Arbete brutto", fmtKr(v.laborGross)],
                            ...(a.discount > 0 ? [[`Rabatt ${fmtNum(a.discount)} %`, `−${fmtKr(v.laborGross - v.laborNet)}`]] : []),
                            ...(v.adjust !== 0 ? [["Utjämning", (v.adjust > 0 ? "+" : "−") + fmtKr(Math.abs(v.adjust))]] : []),
                          ].map(([l, val]) => (
                            <div key={l} className="flex items-baseline justify-between"><dt className="text-muted-foreground">{l}</dt><dd className="font-medium text-foreground">{val}</dd></div>
                          ))}
                        </dl>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 rounded-xl border-t-4 border-primary bg-muted p-4 text-center">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Per år exkl. moms</p>
                    <p className="mt-1 font-display text-3xl font-bold tabular-nums text-foreground">{fmtKr(k.perYear)}</p>
                    <p className="mt-2 text-sm text-muted-foreground">5 år: <b className="text-foreground">{fmtKr(k.total5)}</b></p>
                  </div>
                </Card>
                <Card title="Avtalsform">
                  <div className="grid gap-2" role="radiogroup" aria-label="Avtalsform">
                    {AVTALSFORMER.map((f) => (
                      <label key={f.id} className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2.5 text-sm ${formOf(a) === f.id ? "border-primary bg-accent" : "border-border"}`}>
                        <input type="radio" name="avtalsform" checked={formOf(a) === f.id} onChange={() => setA((p) => ({ ...p, avtalsform: f.id, ...(f.id === "garanti" ? { show: { ...p.show, total5: true } } : {}), ...(f.id === "lopande" && formOf(p) !== "lopande" ? { rabattTim: 10 } : {}) }))} className="mt-0.5 h-4 w-4 accent-primary" />
                        <span><span className="block font-medium text-foreground">{f.label}</span><span className="text-xs text-muted-foreground">{f.hint}</span></span>
                      </label>
                    ))}
                  </div>
                  {formOf(a) === "lopande" && <p className="mt-2 text-xs text-muted-foreground">Besöken planeras som vanligt men debiteras löpande med {fmtNum(a.rabattTim)} % rabatt på timpriset (ändras under Prislista).</p>}
                </Card>
                <Card title="Priser i avtalet (Bilaga 1)">
                  <div className="space-y-2 text-sm">
                    {([["visit", "Per servicebesök"], ["year", "Per år"], ["total5", "Hela 5-årsperioden (används vid försäljning av port)"]] as const).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2">
                        <input type="checkbox" checked={a.show[key]} onChange={(e) => setA((p) => ({ ...p, show: { ...p.show, [key]: e.target.checked } as Avtal["show"] }))} className="h-4 w-4 accent-primary" />
                        <span className="text-foreground">{label}</span>
                      </label>
                    ))}
                  </div>
                </Card>
                <Card title="Prisuppgifter">
                  <div className="grid grid-cols-3 gap-2">
                    <NumField label="Timpeng (kr/h)" value={a.hourRate} onChange={(n) => setA((p) => ({ ...p, hourRate: n }))} />
                    <NumField label="Framkörning (kr)" value={a.tripFee} onChange={(n) => setA((p) => ({ ...p, tripFee: n }))} />
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-muted-foreground">Framkörning per 8 h</span>
                      <input value={1} readOnly className={`${inputCls} bg-muted`} />
                    </label>
                  </div>
                </Card>
                <Card title="Årlig indexreglering">
                  <Indexering a={a} onApply={(next, pct) => {
                    setA(next);
                    if (currentId) { addNote(currentId, `Indexreglering +${String(pct).replace(".", ",")} % (spara ny version för att behålla)`); setStore(loadStore()); }
                  }} />
                </Card>
              </>
            )}

            {tab === "avtal" && <PdfPreview a={a} />}

            {tab === "sparade" && (
              <Card title="Sparade avtal">
                <div className="relative mb-4">
                  <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Sök kund eller avtalsnummer" className={`${inputCls} pl-9`} />
                </div>
                {Object.keys(store).length === 0 && <p className="text-sm text-muted-foreground">Inga sparade avtal ännu. Tryck "Spara version" nedan.</p>}
                <div className="space-y-4">
                  {Object.values(store)
                    .map((f) => { const q = search.trim().toLowerCase(); return q && !f.name.toLowerCase().includes(q) ? { ...f, versions: f.versions.filter((v) => (v.data.customer.avtalNr || "").toLowerCase().includes(q)) } : f; })
                    .filter((f) => f.versions.length > 0)
                    .sort((x, y) => x.name.localeCompare(y.name, "sv")).map((f) => (
                    <div key={f.id}>
                      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground"><FolderOpen size={16} className="text-info" /> {f.name}</h3>
                      <ul className="space-y-1">
                        {[...f.versions].reverse().map((v) => (
                          <li key={v.version} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-sm">
                            <span className="font-semibold text-foreground">v{v.version}</span>
                            <span className="flex-1 truncate text-muted-foreground">
                              {new Date(v.savedAt).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" })} · {fmtKr(calculate(normalizeAvtal(v.data)).perYear)} per år
                            </span>
                            <select value={v.status ?? "utkast"} aria-label="Status"
                              onChange={(e) => { setVersionStatus(f.id, v.version, e.target.value as Status); setStore(loadStore()); }}
                              className={`ds-badge outline-none ${STATUS[v.status ?? "utkast"].cls}`}>
                              {(Object.keys(STATUS) as Status[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
                            </select>
                            <Button variant="ghost" className="rounded-md bg-secondary px-2 py-1 text-xs font-medium text-info"
                              onClick={() => { setA(normalizeAvtal(v.data)); setCurrentId(f.id); setCurrentVersion(v.version); setTab("kund"); setToast(`Öppnade ${f.name} v${v.version}`); }}>Öppna</Button>
                            <Button variant="ghost" className="rounded-lg p-1.5 text-muted-foreground hover:text-destructive" aria-label="Ta bort version"
                              onClick={() => { if (confirm(`Ta bort ${f.name} v${v.version}?`)) { deleteVersion(f.id, v.version); setStore(loadStore()); } }}><X size={14} /></Button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
                <Button variant="ghost" className={`mt-4 w-full ${btnOutline}`} onClick={() => setConfirmNew(true)}>
                  <RotateCcw size={16} /> Nytt avtal
                </Button>
              </Card>
            )}
          </main>

          {/* Fast åtgärdsrad */}
          {inAvtal && <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-border bg-card px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] sm:hidden">
            <div className="mx-auto grid max-w-2xl grid-cols-4 gap-2">
              <Button variant="ghost" onClick={onSave} className={`${btnOutline} h-auto min-h-11 flex-col gap-0.5 px-1 py-1.5 text-xs`}><Save size={18} />Spara</Button>
              <Button variant="ghost" onClick={onPdf} className={`${btnOutline} h-auto min-h-11 flex-col gap-0.5 px-1 py-1.5 text-xs`}><FileText size={18} />PDF</Button>
              <Button variant="ghost" onClick={() => downloadExcel(a, currentVersion)} className={`${btnOutline} h-auto min-h-11 flex-col gap-0.5 px-1 py-1.5 text-xs`}><FileSpreadsheet size={18} />Excel</Button>
              <Button variant="ghost" onClick={openMail} className={`${btnPrimary} h-auto min-h-11 flex-col gap-0.5 px-1 py-1.5 text-xs`}><Mail size={18} />Mejla</Button>
            </div>
          </div>}
        </div>

        <ConfirmDialog open={confirmNew} onCancel={() => setConfirmNew(false)} onConfirm={startNew} />
        <Chat store={store} onOpenAvtal={(id) => {
          const f = store[id]; const v = f?.versions[f.versions.length - 1];
          if (!f || !v) return;
          setA(normalizeAvtal(v.data)); setCurrentId(id); setCurrentVersion(v.version); setTab("kund"); setToast(`Öppnade ${f.name} v${v.version}`);
        }} />
        {toast && <div className="fixed inset-x-4 bottom-20 z-20 mx-auto max-w-sm rounded-lg bg-foreground px-4 py-2 text-center text-sm text-background">{toast}</div>}
      </div>

      <div className="hidden print-only">
        <Preview a={a} />
      </div>
    </div>
  );
}
