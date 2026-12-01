# Roadmap

## Betalningstid
- [x] Snabbval och fritext per avtal, gemensam dokumenttext, PDF och aktivitetslogg; åtta tester och inloggad kontroll på dator/telefon godkända. PDF-text och lokal versionshistorik verifierade med molnskrivningar blockerade; inga kundavtal ändrade.

## Pipeline
- [x] Dölj signerade avtal efter 30 dagar endast i Pipeline; status och planering orörda, fyra tester godkända.

## Avtalsnumrering
- [x] Fortsätt efter högsta nummer i vald serie och skydda serien från äldre avtal.
- [x] Återställde Alexsanders serie till ALS_A0119; verifierade ALS_A0120 i Inställningar och nytt avtal inloggat, sex tester godkända. Tidigare arbetsutkast återställt utan nya registerposter.

## Historisk avtalsimport – godkänd stegplan
- [x] Steg 1: bakåtkompatibla serviceadresser och källmetadata.
- [x] Steg 2: fyra kalkylformat bevarade; pristyp, källposition, objektkontroller och PDF-adressgränser införda. Verifierat inloggad filinläsning med Herbert, CO_BE166 och två verkliga Excelkalkyler utan att spara några avtalsändringar.
- [x] Steg 3: separata dokument utan sammanslagning på avtalsnummer/mapp/ändringsdatum; explicit avtals- och adressval, historiska källrelationer, nya facilityId och skydd av befintlig fleradresskalkyl. 65 tester godkända; Herbert, skannad kopia och Excel verifierade inloggat på dator/telefon utan att spara kundändringar. Källhänvisningar sparas, inte originalfiler; full prisgranskning och verkliga kundmappar återstår i steg 4–5.
- [x] Steg 4: prisgranskning (dokumentpris, kalkylpris, avvikelse, uttryckligt val, loggat); fleradressavtal behåller priser. Prisval och lokal sparning verifierade inloggat med Herbert i steg 5.
- [x] Steg 5, tillgängligt provmaterial: 11 verkliga filer provade inloggat; Herbert 6 objekt/8 062 kr per år och CO_BE166 9 objekt/9 200 kr per år. Isolerad sparning, prisval, oförändrade originalversioner och 798 poster verifierade, dator/telefon utan sidöverflöde. 81 tester godkända. Resultat och begränsningar i import-qa.md.
- [ ] Steg 5, slutligt klartecken för massimport: kompletta kundmappar med verkliga fleradressavtal och äldre/nyare kalkyler behöver laddas upp; fleradresspriser är fortsatt skyddade, inte godkända för import.

## Öppet
- [x] Läs äldre FU-kalkyler från Excel och PDF i kundmappsimporten; FU_1_och_21.xlsx verifierad i inloggad importvy (1 takskjutport, 2 besök, 2 000 kr/år); 16 tester godkända. Inget kundavtal ändrat eftersom filen saknar kunduppgifter.
- [x] Admin: ladda upp PDF-bilagor för nya avtal; uppdatera endast prislistan för utvalda äldre avtal som nya versioner. Verifierat uppladdning, urval, oförändrad historik och PDF-export.
- [x] Glasstil i vänstermenyn och större sammanfattning uppe till höger med objekt, tid och pris per år; verifierat ändrade värden, omladdning och telefonbredd utan kalkyländring.
- [x] Gemensamt designsystem: rött/blått/svart/vitt, typografi, avstånd, former och kontrollstilar; tillämpa i hela appen utan kalkyl- eller dokumentändringar.
- [x] Avtals-PDF byggs av originalfilerna (försättsblad, avtal, prislista) — endast befintliga fält fylls i; ordning: Fsb, sida 1–2, Bilaga 1, signatursida, Prislista
- [x] Redigerbart försättsblad i egen flik: behåll slogan och loggor, fast rubrik "Förebyggande Underhållsavtal", redigerbara kunduppgifter
- [x] Masterplan steg 1: stabil grund — granskad 2026-10-01
- [x] Masterplan steg 2: affärsregler — beslutade och genomförda 2026-10-03 (pris per servicebesök, besök/år per objekt 1–12, utjämning per besök, ett avtal per adress, valbara priser i Bilaga 1)
- [ ] Steg 3–9 (kundregister, objektregister, avtal, export, UI, moln, roller) — i tur och ordning
- [ ] SharePoint-koppling (eget Microsoft-konto per användare, via telefonerna): öppna connect_client-kortet för microsoft_sharepoint — PÅGÅR
- [x] Bygg hela avtalsflödet (avtal FU_Avtal_-25_Q4 + försättsblad Fsb_Q2-22 mottagna) — kund → objekt → pris → förhandsgranskning → PDF
- [x] Kalkyl-ändringar enligt mallen: rabatt bara på arbetskostnad, pris per tillfälle, utjämning +/- per tillfälle, 5-årstotal
- [x] Export: avtal som PDF + kalkyl som Excel laddas ner till telefonens "Mina filer" — ingen SharePoint-koppling i appen (beslutat 2026-09-29)
- [x] Kalender åt båda håll: Outlook → app (publicerad ICS-länk), app → Outlook (prenumerationslänk per konto)
- [ ] Avsändarnamn "UK Portservice Avtal" på konto-/lösenordsmejl — väntar på egen e-postdomän
- [ ] Moln-lagring (Lovable Cloud) + kundmappar med versioner v1/v2/v3
- [ ] Publicering så appen kan installeras på Android-startskärmen

- [x] Mejlets ämne: "Avtalsförslag <avtalsnr>"

- [x] Nedladdningsmarkering + varning om avtalet redan laddats ner
- [x] Obligatoriska signaturfält + ort och datum i signerings-PDF
- [x] Mapp-import av PDF-avtal med sållning (klara / granska / ej avtal)

## Klart
- [x] Bilaga 1: objektlista och sammanfattning på samma sida, anpassad radhöjd, ingen ensam sammanfattning.
- [x] Tydligare visuellt lyft av översikten, kompaktare mobilnyckeltal och mörkgrön toppmeny utan att flytta sparknappar eller ändra kalkyl.
- [x] Objekt-fält: Tillverkningsnummer, Fabrikat, Besiktningsnummer
- [x] Manuellt slutpris-fält (justeringsfält enligt kalkylmallen väntar på bygget ovan)
- [x] Ifyllda fält i avtals-PDF:en med Arial

- [x] Inloggningar per konto (e-post + lösenord) med synk mellan enheter
- [x] Expresskalkyl (blixtikon) med 10 % rabatt timpris/material, "Öppna som fullt avtal"
- [x] Huvudflik "Avtal" med underflikar (Kund, Försättsblad, Objekt, Pris, Granskning)
- [x] Text under ikonerna i huvudmenyn
- [x] Objekt med 1 besök/år väljer Besök 1 eller Besök 2; egen utjämning per besök under Pris.
