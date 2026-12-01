<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Avtalsflödet: beräkning i src/lib/kalkyl.ts, dokumentet i src/components/avtal/Preview.tsx (PDF via webbläsarens utskrift), Excel via xlsx i src/lib/excel.ts, versioner i localStorage (src/lib/avtal-store.ts) — enkelt offline tills molnet aktiveras.
- Kalkylmodell: calculate() räknar pris per servicebesök — besök k omfattar objekt med ≥ k besök/år (besök/år per objekt, 1–12), och ett objekt med 1 besök/år kan via besokNr läggas på ett valt besök (rowInVisit är enda källan till vilka objekt ett besök omfattar); framkörning per påbörjad 8 h per besök (ett avtal = en adress), rabatt bara på arbete, utjämning på varje besök med valfri egen utjämning per besök (adjustFor). UI, PDF, mejl och Excel använder samma calculate().
- The cover is rendered by the shared CoverPreview component in both its editor tab and the printable agreement so both views always match.
- Planning week cards use shrinkable grid tracks and wrapping customer/address details so mobile rows never force horizontal overflow.

- All app UI uses semantic tokens and shared Button variants with the ds-* visual vocabulary in src/styles.css; keep original document/Excel styles isolated to prevent brand changes altering customer originals.
- Overview finance hierarchy uses scoped ds-overview-* classes; mobile main navigation remains in the header and agreement actions at the bottom to avoid fixed-position overlap.
- Sidebar glass styling uses the shared glassNavigation Button variant and semantic glass tokens; the header summary reads calculate() results to keep navigation and totals consistent without changing calculation rules.
- Account sync: local stores stay the synchronous source in the UI; personal keys mirror to `user_data`, while the agreement register is company-shared in `avtal_register` (one row per agreement post — the row's name column holds the post id, customer name lives inside the folder json; legacy rows keep the customer name as id; diff-pushed; read by any role, written by admin/säljare) via src/lib/cloud-sync.ts; AppGate pulls before rendering — offline-first code untouched, per-post rows limit overwrite conflicts. The same customer may have several agreement posts, and saving is blocked when the avtalsnr already belongs to another post.
- User roles (admin/saljare/tekniker) live in `public.user_roles`, checked via `has_role()`; account admin runs in the browser (src/lib/users.functions.ts) with RLS enforcing admin-only access — works on Vercel without server env vars or a service key.
- Outlook calendar subscription is served by the database function `kalender_ics` (public RPC URL with publishable key) so it works regardless of where the app is hosted.
- Customer card and activity log live inside each agreement post's folder json (log, contacts) in the shared register — no extra tables; status changes in setVersionStatus write the log automatically so every path that changes status is covered.
- Background notifications use Web Push: device subscriptions in `push_subscriptions`, sent server-side by src/lib/push.functions.ts (needs VAPID_PRIVATE_JWK env), shown by public/sw.js — so they arrive even when the app is closed.
- Update popup reads public/changelog.json (newest first) at runtime so an open old version shows the new release notes; add an entry there with each release.
- PDF attachments use immutable private Storage files and per-version references; shared defaults apply to new agreements only. Admin price-list updates append versions, leaving all historical versions and other attachments unchanged.
- Folder PDF/Excel import only enriches existing agreement posts; legacy FU tables are parsed by src/lib/kalkyl-import.ts, requiring explicit agreement selection when no customer matches — avoids duplicates and guessing a customer for standalone calculations.
- Folder drops capture all filesystem entries synchronously and read them through src/lib/import-files.ts with native method receivers intact — prevents expired drag data and Illegal invocation errors.
- Import parsers use import-evidence.ts for explicit price units, source positions and independent quantity/price checks; conflicting prices remain unresolved and never modify calculate().
- Import document relationships use import-links.ts: never merge by agreement number, directory or modification time; confirm each target/facility, preserve source references, and keep multi-facility prices/rows unchanged until reviewed.
- Price-changing imports must also require an explicit decision in fyllImport, not just the UI, so alternate callers cannot bypass price review; document-only imports preserve existing adjustments.
- Agreement numbering uses the highest number in the explicitly selected personal series and the loaded shared register; automatic saves may only advance that series, so editing historical or colleague agreements cannot replace it.
- Pipeline expiry is display-only via pipeline-visibility.ts, using the signing activity timestamp (legacy fallback: first version in the current signed run), so subsequent edits do not restart the window or affect planning/status.
- Payment terms use betalningsvillkor.ts across editor, print and audit; PDF replaces only explicitly edited terms on a located readable row and refuses export on failure, preserving immutable originals and avoiding silent mismatches.
- Bilaga 1 page layout (row height, font size, page splits) is computed by bilaga1-layout.ts for both the PDF and the print view; it only scales presentation and never touches calculate(), so the object list and cost summary stay together.
