# 01-SR2 – ANI'S STUDIO | Izvješće za 00 – MASTER PLAN

**Naknadna dorada:** uklanjanje LRC odabira fotografija iz izvornog SR2 izvješća zamijenjeno je stvarnim privatnim prijenosom do pet fotografija na zahtjev vlasnice. Važeći završni opis: **docs/01-sr3-lrc-fotografije.md** i ažurirani SR3 plan.

**Projekt:** AI Akademija – Ani's Studio
**Rad:** 28.–29. studenoga 2026., Europe/Zagreb
**Status:** lokalni popravci i regresije dovršeni; produkcijska integracija nije provedena.

Sanacija je pripremljena u `C:\anis-01sr2-sanacija`, na grani `feature/01sr2-security-hardening`, iz provjerenog GitHub main commita `9f0d7565244c1392e472d8161c0390b7bcd6e4dc`. Lokalna grana main u drugom worktreeu nije korištena kao pretpostavljena aktualna osnova.

Prolaze 34 testne skupine: 26 postojećih regresijskih skripti/provjera, pet postojećih SQL regresija i tri nove SR2 skupine. TypeScript, produkcijski build, ESLint i oba npm audita prolaze. U završnom ESLintu nema pogrešaka ni upozorenja; audit ukupnih i produkcijskih ovisnosti prijavljuje nula ranjivosti.

Na produkciji su čitanjem potvrđeni uključeni Ani's LRC, Ani's Interijeri i Ani's Web Atelier. Nisu mijenjani prekidači, poslovni podaci, RLS, Storage, Auth ili hosting postavke. SR2 migracija na produkciji nema. Nema commita, pusha, mergea ni deploymenta.

## A. Izvedene promjene

### Sigurnosne migracije

1. `supabase/migrations/20261128212909_sr2_portfolio_storage_admin.sql`
   - Postojeći portfolio INSERT, UPDATE i DELETE zahtijevaju `public.is_admin()`.
   - Dodatna restriktivna pravila sprečavaju zaobilaženje drugim permisivnim pravilom, uključujući anonimne upise i promjene bucketa.
   - Javni bucket i namjerni javni prikaz fotografija ostaju sačuvani.
2. `supabase/migrations/20261128212911_sr2_department_intake_guards.sql`
   - Provodi postojeće prekidače iz `public.settings(id=1)` prije upisa, i za privilegirane RPC/Edge putove.
   - Obuhvaća `lrc_inquiries`, `clients`, `carpenters`, `projects`, `project_files`, `web_atelier_inquiries`, `department_reservations` i `vr_appointments`.
   - Uvodi provjeru ulaznih LRC/kontaktnih podataka, ograničenja slanja, upload tokena i broja priloga.
   - Čitanje već javnih postavki omogućuje i prijavljenim neadministratorima; ne daje im izmjenu postavki.
   - Zaključava `search_path` funkcije `review_request_templates_set_updated_at`.

Obje datoteke su stvorene naredbom Supabase CLI `migration new`. Izvršene su u jednokratnim lokalnim PostgreSQL 17 kontejnerima. Ne mijenjaju postojeće poslovne retke niti vrijednosti prekidača.

### Obrasci i datoteke

- `src/lib/contactInquiries.ts` i `src/lib/lrcInquiries.ts`: uklonjena lažna potvrda bez Supabase konfiguracije i ispis sadržaja upita. Pogreška baze vraća razumljivu poruku bez prikaza osobnih podataka iz serverske pogreške.
- `src/components/ContactSection.tsx` i `src/components/LRCInquiryForm.tsx`: prikaz pogreške i očuvanje unosa pri neuspjehu. Uklonjeno zapisivanje pogrešaka slanja u konzolu tih obrazaca.
- LRC odabir fotografija uklonjen je jer nije imao stvaran prijenos niti prikladan privatni mehanizam vezivanja uz LRC upit. Obrazac jasno navodi da šalje tekst bez fotografija, a fotografije se mogu dostaviti naknadno u odgovoru na e-mail.
- `src/lib/interiors.ts`: uklonjeni lažni uspješni razvojni rezultati za stvaranje klijenta, stolara, projekta i priloga te preskakanje uploada. Putanja priloga sada uključuje postojeći kratkotrajni upload token: `projectId/uploadToken/fileName`.
- `src/lib/interiorsInspirationFiles.ts`, `InteriorsClientForm.tsx` i `InteriorsCarpenterForm.tsx`: zajednički limit deset datoteka provjerava se prije spremanja klijenta/projekta. Prevelik odabir ostaje korisniku za ispravak.
- `src/hooks/useSettings.ts`: spremanje bez baze više ne vraća lažan uspjeh.

### Rute, jezik i pristupačnost

- `src/pages/NotFoundPage.tsx` i `src/App.tsx`: razumljiva HR/EN 404 stranica s povratkom na naslovnicu i oznakom `noindex`. Postojeće rute zadržane su.
- `src/App.tsx`: HTML `lang` prati odabrani jezik i osvježavanje; nevaljana spremljena vrijednost jezika zamjenjuje se hrvatskim. `index.html` već je imao ispravan početni `lang="hr"`.
- `src/components/LrcPresentationCards.tsx`: početni fokus u modalu, kruženje Tab/Shift+Tab, povrat fokusa iz pozadine, Escape, povrat na otvarač i stabilan callback zatvaranja. Mobilni modal provjeren je na 390 × 844 px.

### Ovisnosti i kvaliteta

- `package.json` i `package-lock.json`: ciljane nadogradnje unutar postojećih glavnih verzija; React Router DOM 7.18.2, Vite 7.3.7, typescript-eslint 8.73.0, zakrpan tranzitivni `ws` 8.23.1 i `esbuild` 0.28.2. Nema prisilne nadogradnje glavnih aplikacijskih biblioteka.
- Nekorišteni `i18next` i `react-i18next` uklonjeni su. Aplikacija koristi vlastiti postojeći jezični sustav; pretragom nisu pronađeni njihovi uvozi. Time je izbjegnuta nepotrebna migracija na novu glavnu verziju i18nexta.
- Dodan je razvojni Playwright alat za ponovljive lokalne provjere, bez nove poslovne usluge.
- `scripts/test-web-atelier-demos.ts` provjerava stvarni izvor `webAtelierDemoCovers.ts`; aplikacija nije prilagođavana zastarjelom testu.
- Uklonjeni su neiskorišteni catch parametri u CheckoutSuccess/LoginModal/RegisterModal, nepotrebni catch blokovi i neiskorišteni parametri prototipa AuthProvider te `any`/apply konstrukcija u analitici. GA red i dalje prima objekt Arguments.
- AdminSettings efekt prati postavke, a AdminInteriorsProjectDetailPage koristi referencu na projekt za učitavanje predloška po ID-u, bez resetiranja korisničkog nacrta pri svakoj promjeni objekta projekta.
- `eslint.config.js` izričito dopušta postojeće imenovane izvoze kontekstnih hookova i kataloških funkcija iz nekoliko miješanih modula. Pravilo Fast Refresh nije globalno isključeno; te iznimke nisu prepisivanje arhitekture tih modula.

Novi testovi i pomoćne provjere nalaze se u `scripts/test-sr2-*.mjs`, `scripts/trace-sr2-postcss.mjs` i `scripts/sql/sr2*.sql`. Konačan popis izmijenjenih i novih datoteka naveden je u Git prilogu na kraju.

## B. Sigurnosni rezultati

### Storage

Stvarna početna produkcijska pravila potvrđena su čitanjem `pg_policies`: portfolio izmjene dopuštale su svim prijavljenim korisnicima rad bez `is_admin()`. Lokalna migracija to zatvara. Testovi dokazuju zabranu INSERT/UPDATE/DELETE za anonimnog korisnika i neadministratora te dopušten rad administratora, čak i uz dodatno široko permisivno testno pravilo.

Bucket `portfolio-images` ostaje javan, s postojećim limitom 10 MiB i JPEG/PNG/WebP vrstama. Bucket `project-files` ostaje privatan, s postojećim limitom 20 MiB i postojećim vrstama datoteka. Migracije ne mijenjaju te postavke. Javni URL javnog bucketa i ovlasti izmjene odvojeni su prema [Supabase Storage dokumentaciji](https://supabase.com/docs/guides/storage/security/access-control).

Za javni upload projektne datoteke potreban je važeći token istog projekta, status inquiry i uključen odjel Interijeri. Broj objekata ograničen je na deset. Neispravan, tuđi/krivotvoreni ili istekli token ne dopušta upload. Metadata zapis mora se odnositi na stvarno postojeći objekt i ne smije dvaput vezati isti objekt. Administratorski pristup starim datotekama ostaje sačuvan.

Ove tvrdnje o novim pravilima potvrđene su stvarnim PostgreSQL RLS operacijama. HTTP prijenos binarnih datoteka kroz puni Supabase Storage servis nije dio izvršenih testova; lokalni Storage SQL okvir oponaša njegovu tabličnu strukturu, a ne cijeli servis.

### Prekidači i autorizacija

Jedini izvor istine ostaje `settings.lrc_public_visible`, `interiors_public_visible` i `web_atelier_public_visible`. Nije uveden paralelni sustav prekidača. Triggeri provjeravaju stanje i za SECURITY DEFINER RPC i serverski upis rezervacije; service-role put ne dobiva iznimku za javno stvaranje zahtjeva. Provjereni administrator zadržava administrativne ovlasti.

Provjera se izvodi prije INSERT-a. Postojeći zapisi i njihov administrativni pregled/izmjena ne blokiraju se isključenjem odjela. Zaključavanje retka postavki usklađuje prihvat novog upita s istodobnim spremanjem prekidača. Postojeći dodatni prekidač `is_lrc_form_enabled` također se provodi za nove LRC upite.

| Ani's LRC | Ani's Interijeri | Ani's Web Atelier | Rezultat SQL matrice |
|---|---|---|---|
| OFF | OFF | OFF | Prošao |
| ON | OFF | OFF | Prošao |
| OFF | ON | OFF | Prošao |
| ON | ON | OFF | Prošao |
| OFF | OFF | ON | Prošao |
| ON | OFF | ON | Prošao |
| OFF | ON | ON | Prošao |
| ON | ON | ON | Prošao |

Matrica uključuje anonimnog i prijavljenog neadministratora, LRC i odjelne kontakte, RPC klijenata/stolara i novih projekata s već postojećim identitetima, privilegirani Web Atelier upis i serverski booking za svaki odjel.

**Pretpostavka:** opći kontakt bez odabranog odjela ostaje dostupan neovisno o prekidačima. Kontakt povezan s odjelom nosi izričit `source` i provjerava taj odjel. Odjel se ne zaključuje automatski iz slobodnog teksta poruke. Ovo odgovara zahtjevu da se odjelni kontakti blokiraju, bez zatvaranja općeg kontakta.

### Zlouporaba javnih slanja

- LRC/kontakt imaju serverske granice duljine polja, provjeru e-maila, jezika i dopuštenog izvora. Novi status i vrijeme postavlja server.
- LRC/kontakt, klijenti, stolari i projekti imaju atomske brojače: najviše pet pokušaja prihvaćenog upisa po e-mailu u 15 minuta i 200 po tablici u satu. Brojači su u privatnoj shemi, bez javnog čitanja/izmjene.
- Dvanaest konkurentnih upisa istog sintetičkog e-maila daje točno pet prihvaćenih i sedam odbijenih.
- Uz devet postojećih datoteka, dva paralelna uploada daju točno jedan prihvat i jedno odbijanje.
- Postojeća Web Atelier i booking zaštita Turnstileom, ograničenjima i idempotencijom zadržana je.

**Ograničenje:** e-mail se može promijeniti i ovi brojači nisu potpuna zaštita od distribuiranog bota. Globalna granica može ograničiti legitimni promet pri napadu. Za dodatnu zaštitu LRC/kontakta pripremiti javni Edge ulaz s provjerom CAPTCHA-e i pouzdanim IP limitom, pa zatvoriti izravan javni INSERT. To traži aktivaciju serverske infrastrukture i nije uvedeno na produkciju. Postojeći MIME popis sadrži i SVG/arhive/octet-stream radi postojećih poslovnih priloga; nije uvedeno skeniranje sadržaja ili arhiva.

### Ovisnosti i Advisor

Audit je smanjen s 22 prijavljena paketa na nula ukupno i nula u produkcijskim ovisnostima. SSR/RSC upozorenja Routera nisu sva primjenjiva na ovu SPA aplikaciju; relevantni klijentski i razvojni rizici ipak su uklonjeni kompatibilnim nadogradnjama. `ws` je tranzitivan, a brojne ostale zakrpe pripadaju alatima za razvoj.

Produkcijski Advisor ostaje nepromijenjen. Potvrđeno upozorenje za promjenjivi search_path riješeno je pripremljenom migracijom. Ostali nalazi i poveznice spremljeni su u `docs/sr2-evidence/production-advisors.json`: pet privatnih RLS tablica bez politika, GraphQL vidljivost metapodataka, pozivljivost privilegiranih funkcija, isključena zaštita od kompromitiranih lozinki te performansni nalazi. Vidljivost metapodatka ili pozivljivost funkcije sama po sebi nije dokaz da su poslovni retci dostupni; ne treba slijepo ukidati grantove potrebne postojećim RPC/RLS putovima.

## C. Funkcionalni rezultati

| Područje | Potvrđeno lokalno | Granica provjere |
|---|---|---|
| Ani's LRC | Ruta, katalog, modal, tekstualni upit, uspjeh/odbijanje, očuvanje unosa, uklonjen lažni prilog | Browser koristi sintetički API; pravila zasebno prolaze SQL |
| Ani's Interijeri | Javne i klijentske/stolarske rute, postojeći i novi identiteti, projektni RPC, token i metadata priloga | Nije izveden puni Storage HTTP upload |
| Ani's Web Atelier | Javna ruta, tri demo stranice, konfigurator, promjena koraka i očuvanje odabira nakon refresh-a | Novi stvarni upit/produkcijska CAPTCHA nisu slani |
| Administracija | Pristup sintetičkog admina, zabrana anon/nonadmin pristupa, istek sesije, tri prekidača i refresh, odjava i refresh | Nije korištena stvarna produkcijska prijava niti klijentski zapisi |
| Kalendar i rezervacije | Admin ruta; SQL booking za sva tri odjela; postojeće provjere kapaciteta i konkurentnosti | Nema stvarnih rezervacija niti e-mail dostave |
| Kontakt | Stvarne funkcije u runtime testu, browser potvrda prihvata sintetičkog zahtjeva i odjelna SQL pravila | Nije slana produkcijska poruka |
| Izgled | Desktop 1440 × 1000 i mobitel 390 × 844, LIGHT/DARK, bez horizontalnog prelijevanja na glavnim odjelima | Google Fonts i vanjski zahtjevi blokirani su u browser testu; nije mjereno potpuno podudaranje piksela s produkcijom |

Lokalni Vite poslužen je na 127.0.0.1:4178 za browser testove i ugašen nakon njih. Konfiguracija je pokazivala isključivo na sintetički localhost API. Browser mock nije dokaz stvarne e-mail ili produkcijske API integracije.

## D. Testovi i dokazi

| Provjera | Konačan rezultat | Dokaz u docs/sr2-evidence |
|---|---|---|
| Čista instalacija iz lockfilea | Prošla | npm ci završio bez ranjivosti |
| TypeScript | Prošao | typescript.log, final-checks.json |
| Produkcijski build | Prošao, uključuje Supabase kod s lokalnom testnom konfiguracijom | build.log |
| ESLint | 0 pogrešaka, 0 upozorenja | eslint.log |
| Validacija cijena | Prošla | pricing-validation.log |
| Postojeće JS/TS regresije i sync shared provjera | 26/26 prošlo | existing-tests.json |
| Nove runtime provjere obrazaca | 24 tvrdnje prošle | forms.log |
| Nova SR2 SQL regresija | 208 tvrdnji prošlo | sql-regression.log |
| Nova konkurentnost | 2 scenarija prošla | sql-concurrency.json |
| Postojeća SQL ponuda/projekata | 217 tvrdnji + 3 konkurentna scenarija prošla | existing-sql-tests.json |
| Postojeći SQL tracking/materijali | 55 tvrdnji + konkurentno opozivanje prošlo | existing-sql-tests.json |
| Postojeći SQL komunikacije/financije/dostupnost | 78 tvrdnji + konkurentna rezervacija prošla | existing-sql-tests.json |
| Postojeći SQL potvrde uplata | 82 tvrdnje prošle | existing-sql-tests.json |
| Postojeći SQL booking/kalendar | 45 tvrdnji + 2 konkurentna scenarija prošla | existing-sql-tests.json |
| Browser | 44/44 scenarija prošlo | browser-results.json |
| npm audit | 0 ranjivosti | audit.json |
| npm audit --omit=dev | 0 ranjivosti | audit-production.json |
| Git diff --check | Prošao | Završna Git provjera |

Ukupno: 34/34 izvršene testne skupine prošle su; nema konačno neuspjelih skupina. SQL skupine sadrže 685 osnovnih tvrdnji i devet zasebnih konkurentnih scenarija. Raniji zastarjeli demo test je popravljen; privremene pogreške tijekom proširenja novih testova/triggera ispravljene su i konačne provjere ponovljene.

Preskočene su sljedeće integracijske provjere:

1. Stvarna produkcijska prijava, dashboard sa stvarnim podacima i spremanje ON/OFF postavki: zahtijevaju produkcijsku sesiju ili izmjenu aktivnih postavki. Zamijenjene su sintetičkim UI i stvarnim lokalnim SQL provjerama.
2. Puni Supabase Storage HTTP prijenos i isporuka javnih/signed URL-ova s novim pravilima: izvršen je PostgreSQL RLS test, bez pokretanja punog Storage servisa. Prije objave potreban je integracijski test sa sintetičkim datotekama u izoliranom punom stacku/stagingu.
3. Produkcijsko slanje upita, rezervacija i priloga te stvarna CAPTCHA: nisu stvarani stvarni poslovni zahtjevi. Postojeće Edge provjere koriste simulirane vanjske odgovore.
4. Stvarna e-mail dostava nakon rezervacije: izričito izvan opsega zahtjeva.
5. Stvarni Vercel preview/produkcijski HTTP odgovor nove verzije: deployment nije odobren niti proveden.

Snimke desktop-light.png, desktop-dark.png, mobile-light.png i mobile-dark.png vizualno su pregledane. Dokazi ne sadrže stvarne klijentske podatke.

## E. Preostali problemi

| Prioritet | Uzrok i posljedica | Zašto ostaje / potrebno za završetak |
|---|---|---|
| P1 – produkcijska zaštita još nije aktivna | Produkcija i dalje koristi početna portfolio pravila i nema SR2 intake triggere | Korisnikov STOP prije migracije/objave. Potrebni su pregled, integracijski Storage test i izričito odobrena kontrolirana primjena |
| P1 – granica integracijske verifikacije | Lokalni Storage SQL okvir ne provjerava Storage HTTP autorizaciju, stvarni prijenos, signed URL i ograničenja na razini servisa | Ne označavati punu produkcijsku spremnost samo na temelju mocka. Izvesti test triju uloga u punom izoliranom stacku/stagingu |
| P2 – stvarni HTTP 404 | Catch-all u vercel.json prepisuje zahtjeve u index.html; nova stranica prikazuje 404, ali inicijalni HTTP ostaje 200 | Potvrđeno i lokalnim browser testom. Pravi status zahtijeva serversko prepoznavanje poznatih ruta/parametara ili odobrenu routing promjenu. Uklanjanje catch-all pravila bez zamjene pokvarilo bi izravno otvaranje SPA ruta. Vercel konfiguracija nije mijenjana |
| P2 – dodatna zaštita LRC/kontakta | Promjenjiv e-mail nije pouzdan identitet za distribuiranog bota; postoje izravni javni upisi | Dodati CAPTCHA/IP Edge gateway i tek potom zatvoriti izravni INSERT. Trenutni serverski limiti smanjuju opseg zlouporabe, ali nisu potpuna zaštita |
| P2 – zaštita lozinki | Supabase Advisor prijavljuje isključenu zaštitu od kompromitiranih lozinki | Produkcijska Auth postavka zahtijeva zasebno odobrenje i provjeru dostupnosti na planu. [Upute](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) |
| P2 – Web Atelier SEO naslijeđe | Glavna Web Atelier stranica još ima statički noIndex i opis o neaktivnom lansiranju, unatoč javnom prekidaču ON | Javna funkcionalnost radi. Indeksiranje i javni opis treba uskladiti kroz odobrenu SEO provjeru; nisu potajno mijenjani kriteriji indeksiranja |
| P3 – PostCSS upozorenje | Tailwind 3 i Autoprefixer interno pozivaju postcss.parse bez from; Vite ispisuje upozorenje | Izvor je zabilježen u postcss-parse-traces.log. Build i prikaz prolaze. Nisu krpani node_modules niti rađena velika Tailwind migracija zbog upozorenja |
| P3 – velike fotografije | Nekoliko PNG/WebP resursa ima približno 1,9–2,7 MB | Nisu smanjivane panorame niti mijenjana kvaliteta odobrenih slika. Potrebna vizualno odobrena optimizacija; nema potvrđenog novog funkcionalnog kvara |
| P3 – ostali Advisor nalazi | 25 neindeksiranih stranih ključeva, 24 potencijalno nekorištena indeksa i jedno upozorenje o permisivnim pravilima; uz sigurnosne metapodatkovne/RPC nalaze | Mjeriti stvarne upite i pregledati ovlasti pojedinačno; ne uklanjati indekse ili RPC ovlasti naslijepo. [Indeksi](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys), [RLS pravila](https://supabase.com/docs/guides/database/database-linter?lint=0006_multiple_permissive_policies) |

`hero-sky-light.png` i `hero-sky-dark.png` postoje na aktualnoj osnovi; nije potvrđena neispravna referenca. Browserslist/caniuse-lite osvježen je na 1.0.30001829; nakon čiste instalacije završni build nema upozorenje o zastarjelim podacima.

Prototip korisničkog AuthProvider-a i postojeći kod košarice nisu pretvoreni u stvarni webshop. Taj prototip nije izvor administratorskih ovlasti: administratora provjerava zaseban Supabase AdminAuthProvider s is_admin(). LRC webshop nije aktiviran niti razvijan.

## F. Produkcijska spremnost i postupak integracije

1. **Je li lokalna sanacija dovršena?** Da za provedene popravke koda i lokalne regresije. Puni Storage HTTP i produkcijski tokovi navedeni u D ostaju neprovjereni; ovo nije bezuvjetna potvrda produkcijske spremnosti.
2. **Jesu li migracije spremne za kontroliranu primjenu?** Pripremljene su, transakcijske i prošle lokalni PostgreSQL test. Prije primjene ponoviti inventar pravila i usporedbu sheme te integracijski test punog Storage servisa. Nepostojeći očekivani objekti prekidaju migraciju umjesto tihog preskakanja.
3. **Postoje li blokirajući problemi?** Nema konačnog lokalnog build/test/lint pada. Produkcijske P1 rupe ostaju dok se odobrene promjene ne primijene; nedostajuća puna integracijska provjera priječi automatsku objavu.
4. **Što prije pusha i objave?** Pregledati diff i ovaj izvještaj; potvrditi aktualni main i produkcijski inventar; odobriti commit/push/integraciju; pripremiti povrat; zasebno odobriti deployment i migracije. Nijedna od tih radnji nije izvršena.
5. **Kako provjeriti da web nije pokvaren?** U izoliranom punom stacku/stagingu provjeriti tri Storage uloge, token upload i javne slike. Na odobrenom previewu ponoviti 34 skupine, 44 UI scenarija, glavne rute i refresh, konfigurator, kalendar, tri neovisna prekidača, mobilni prikaz i obje teme. Stvarne e-mailove i klijentske podatke zadržati izvan testa.

Redoslijed nakon odobrenja: prvo integracijska provjera, zatim frontend koji šalje token u putanji, potom intake migracija. Novi frontend kompatibilan je sa starim bucket-only pravilom; obrnuti redoslijed može privremeno blokirati priloge iz starog frontenda. Portfolio migracija može se odobriti odvojeno. Stare otvorene kartice pri prijelazu mogu dobiti jasno prijavljenu grešku priloga i trebaju osvježavanje.

Povrat ne smije slijepo vratiti stari frontend uz nova token pravila. Zadržati kompatibilnu upload funkciju ili odobriti ciljani povrat; vraćanje starih otvorenih pravila ponovno otvara potvrđene rizike. Ne mijenjati tri aktivne vrijednosti prekidača radi testa na produkciji.

Poznate SPA rute i sadašnji catch-all sačuvani su prema postojećoj [Vercel konfiguraciji prepisivanja](https://vercel.com/docs/routing/rewrites). HTTP 404 plan zahtijeva zaseban pregled svih javnih, parametriziranih, administratorskih i razvojnih ruta.

## Git stanje pri predaji

Nema staginga, commita, pusha, mergea ni deploymenta. Glavna radna grana i dijagnostički worktree nisu mijenjani. Izvorni `supabase/.temp/` nije diran.

Grana: `feature/01sr2-security-hardening`
HEAD: `9f0d7565244c1392e472d8161c0390b7bcd6e4dc`

Rezultat `git status --short`:

```text
M eslint.config.js
 M package-lock.json
 M package.json
 M scripts/test-web-atelier-demos.ts
 M src/App.tsx
 M src/components/CheckoutSuccess.tsx
 M src/components/ContactSection.tsx
 M src/components/InteriorsCarpenterForm.tsx
 M src/components/InteriorsClientForm.tsx
 M src/components/LRCInquiryForm.tsx
 M src/components/LoginModal.tsx
 M src/components/LrcPresentationCards.tsx
 M src/components/RegisterModal.tsx
 M src/hooks/useSettings.ts
 M src/lib/analytics.ts
 M src/lib/contactInquiries.ts
 M src/lib/interiors.ts
 M src/lib/interiorsInspirationFiles.ts
 M src/lib/lrcInquiries.ts
 M src/pages/AdminInteriorsProjectDetailPage.tsx
 M src/pages/AdminSettingsPage.tsx
 M src/providers/AuthProvider.tsx
?? docs/01-sr2-sanacija-izvjesce.md
?? docs/sr2-evidence/
?? scripts/sql/sr2-storage.bootstrap.sql
?? scripts/sql/sr2.scenarios.sql
?? scripts/test-sr2-browser.mjs
?? scripts/test-sr2-existing-sql.mjs
?? scripts/test-sr2-existing.mjs
?? scripts/test-sr2-final.mjs
?? scripts/test-sr2-forms.mjs
?? scripts/test-sr2-sql.mjs
?? scripts/trace-sr2-postcss.mjs
?? src/pages/NotFoundPage.tsx
?? supabase/migrations/20261128212909_sr2_portfolio_storage_admin.sql
?? supabase/migrations/20261128212911_sr2_department_intake_guards.sql
```

Izvorni worktree: `wip/i8e-4a-visual`, HEAD `a27301283aa00b2d4c248fbb6944ff033c768b83`. Njegov zatečeni status ostaje:

```text
?? supabase/.temp/
```
