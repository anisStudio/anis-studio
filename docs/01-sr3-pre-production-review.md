# 01-SR3 – PRE-PRODUCTION REVIEW

**Projekt:** Ani's Studio
**Datum:** 29. studenoga 2026., Europe/Zagreb
**Zaključak:** **SPREMNO UZ NAVEDENA OGRANIČENJA**
**Vizualno odobrenje vlasnice:** sve vidljive izmjene, uključujući doradu pet LRC fotografija, prihvaćene porukom „ok idemo dalje” 29. studenoga 2026. Nakon pregleda vlasnica je zasebnom porukom „moze, odobravam idemo dalje” odobrila commit, push razvojne grane i otvaranje draft PR-a. Merge, produkcijske migracije i produkcijska objava nisu dio tog odobrenja. Tehnički pregled ne daje odobrenje za commit, push, PR, migracije ili deployment.

**Dopuna nakon pregleda vlasnice:** LRC odabir do pet fotografija vraćen je sa stvarnim privatnim prijenosom i prikazom u administraciji. Vidi **docs/01-sr3-lrc-fotografije.md** za završno ponašanje, testove i čišćenje. Upute o naknadnom slanju fotografija e-mailom zamijenjene su ovom doradom.

Lokalni popravci iz SR2 sačuvani su i pregledani. Preostala Storage HTTP provjera sada je izvedena sa stvarnim Supabase Storage servisom i prolazi svih 46 scenarija. Ponovno prolaze TypeScript, build, ESLint, 26 regresija, 44 browser scenarija, 208 SQL tvrdnji i konkurentni scenariji. Oba audita imaju nula ranjivosti. Nije pronađena nova regresija aplikacijskog koda; u SR3 nije mijenjan dizajn, cijene, sadržaj odjela ili webshop.

Produkcijska provjera samo čitanjem potvrđuje da su Ani's LRC, Ani's Interijeri i Ani's Web Atelier i dalje ON te da SR2 migracija na produkciji nema. Produkcijska sigurnost nije proglašena riješenom: pripremljena zaštita još nije primijenjena.

## 1. Pregled stranice prije odobrenja

Otvoriti **http://127.0.0.1:4180** na ovom laptopu. Pregled je pokrenut i ostavljen dostupan vlasnici.

Može se odabrati nova verzija, izvorni aplikacijski kod prije SR2 ili usporedni prikaz. Za usporedbu tema i jezika potrebno je postaviti isti odabir u oba okvira. Oba prikaza koriste iste zakrpane ovisnosti i iste sintetičke podatke; lijevi prikaz nije zasebna instalacija ranjivih starih paketa niti kopija produkcijske baze.

| Što pregledati | Gdje i kako | Očekivana izmjena |
|---|---|---|
| LRC upit | Izbornik „Ani's LRC — upit”; zatim usporedni prikaz | Odabir do 5 JPG/PNG/WebP fotografija, pregled i uklanjanje; do 10 MB svaka; šalju se uz upit i prikazuju privatno u administraciji |
| Pogreška slanja | „Simuliraj grešku slanja”, pa sintetički LRC ili kontaktni upit | Nema potvrde uspjeha; poruka objašnjava neuspjeh, a uneseni tekst ostaje |
| Uspješna poruka | „Simuliraj prihvat”, pa isti testni obrazac | Samo simulacija korisničke poruke, bez stvarnog upita ili e-maila |
| Detalji LRC proizvoda | Katalog → „Pogledaj detalje”; Tab, Shift+Tab i Escape | Fokus ulazi u modal, ostaje u njemu i nakon zatvaranja vraća se na otvarač |
| Nova 404 stranica | Izbornik „Nova 404 stranica” | HR/EN objašnjenje i povratak na naslovnicu; inicijalni HTTP status još je 200 |
| Jezik | HR/EN pa osvježavanje | Odabir i HTML lang ostaju usklađeni |
| Interijeri prilozi | Klijentski i stolarski obrazac | Najviše deset odabranih priloga po upitu; stvarni prijenos nije dio vizualnog portala |
| Administracija | Izbornik „Administracija — prekidači” i ostale admin rute | Testni račun; tri neovisna prekidača mijenjaju samo privremene lokalne postavke |
| Naslovnica i obje teme | Naslovnica; tematski gumb; mobilni prikaz | Nije uveden novi dizajn. Sigurnosne promjene trebaju očuvati odobreni izgled |

Portal je izričito označen kao lokalni pregled. Nema produkcijskog ključa, prosljeđivanja upita na produkcijski backend, slanja e-maila ni trajnog spremanja poslovnih podataka. LRC/kontakt su simulirani; LRC fotografije ostaju samo u memoriji lokalnog procesa. Ostali projekti, rezervacije i datoteke u portalu odbijaju se jasnom testnom pogreškom. Portfelj i administrativni podaci nisu produkcijski zapisi.

Vlasnica nakon pregleda u chatu navodi odobrene promjene ili tražene dorade. Odobrenje izgleda treba odvojiti od odobrenja produkcijskih radnji iz odjeljka 9.

Ako je pregled nakon ponovnog pokretanja računala ugašen, lokalni helper je `node --experimental-strip-types scripts/sr3-preview.mjs`. Ovisi o lokalnoj datoteci `.sr3-local/pregled.html` i namjerno nije dio predloženog produkcijskog commita. Portovi 4180, 5176, 5177 i 54339 vezani su samo na 127.0.0.1.

## 2. Git stanje i datoteke

- Worktree: `C:\anis-01sr2-sanacija`.
- Grana: `feature/01sr2-security-hardening`.
- HEAD i aktualni GitHub main: `9f0d7565244c1392e472d8161c0390b7bcd6e4dc`.
- Commit odnos: 0 novih commitova prema provjerenom mainu; svi popravci još su lokalne izmjene. Nema potrebe za rebaseom ili usklađivanjem s novijim mainom u trenutku pregleda.
- Svi putovi iz SR2 Git popisa postoje; nema obrisanih datoteka, staginga ili gubitka lokalnih izmjena.
- Glavni worktree `wip/i8e-4a-visual`, dijagnostički worktree i `supabase/.temp/` nisu mijenjani.

U SR3 dodani su stvarni Storage HTTP test, provjera ponovnog izvršavanja migracija, lokalni rollback nacrt i pregled prije/poslije. U package.json dodane su samo SR3 testne naredbe. U .gitignore izdvojeni su lokalni cache i generirani dokazi, a ESLint izričito zanemaruje samo generirani `.sr3-local` direktorij. Početni lint pad na kopijama biblioteka u tom cacheu uklonjen je tom ciljanom iznimkom; aplikacijske datoteke ostaju pod istim lint pravilima.

Točan predloženi sadržaj budućeg commita nalazi se u **docs/sr3-commit-files.txt**. To je popis za pregled, nije izvršena staging naredba. Uključuje aplikacijske popravke, lockfile, tri migracije, bitne regresijske testove, ovaj izvještaj i rollback nacrt.

Iz budućeg commita izdvojiti i ostaviti lokalno:

- `.sr3-local/`, uključujući Vite cache, snimku portala i privremene provjere;
- `docs/sr2-evidence/` i `docs/sr3-evidence/`: generirani JSON rezultati, logovi i snimke;
- `scripts/sr3-preview.mjs`: privremeni vizualni portal;
- `scripts/test-sr2-existing.mjs`, `scripts/test-sr2-existing-sql.mjs` i `scripts/test-sr2-final.mjs`: lokalni orkestratori, uključujući put do Windows npm instalacije;
- `scripts/trace-sr2-postcss.mjs`: dijagnostika upozorenja;
- već ignorirane node_modules, dist, .env i Supabase cache datoteke.

Ništa od navedenog nije obrisano. Generirani dokazi dostupni su lokalno; smisleni izvori testova ostaju u predloženom commitu i mogu ponovno proizvesti dokaze.

## 3. Pregled migracija

### 20261128212909_sr2_portfolio_storage_admin.sql

Svrha je zatvoriti potvrđene portfolio ovlasti svih prijavljenih korisnika. Migracija mijenja tri postojeća pravila za INSERT/UPDATE/DELETE da zahtijevaju public.is_admin() i dodaje šest restriktivnih pravila za authenticated/anon uloge. UPDATE provjerava postojeći i novi red, pa nije dovoljan permisivan alternativni put za preimenovanje ili premještanje objekta u/iz portfolio bucketa.

Nema DROP-a, brisanja fotografija, promjene javnosti bucketa, veličine, MIME popisa ili SELECT pravila. Javni prikaz ostaje namjerno dopušten. Administratorske ovlasti potvrđuje postojeća tablica administratora putem is_admin(), a ne korisnički izmjenjivi metadata ili samo status prijave.

### 20261128212911_sr2_department_intake_guards.sql

Operacije:

1. Stvara privatnu shemu sr2_private i tablicu privremenih ograničenja slanja; uključuje RLS i oduzima javno čitanje/izmjenu.
2. Stvara četiri ograničene SECURITY DEFINER funkcije s praznim search_path i kvalificiranim referencama: provjeru odjela, brojač, trigger javnog upisa i provjeru upload tokena.
3. Dodaje osam BEFORE INSERT triggera na lrc_inquiries, clients, carpenters, projects, project_files, web_atelier_inquiries, department_reservations i vr_appointments.
4. Proširuje čitanje namjerno javnog retka postavki i dopušteno slanje upita i na prijavljene neadministratore, bez prava čitanja tuđih upita.
5. Povezuje javni Storage INSERT projektne datoteke s valjanim tokenom, inquiry projektom, uključenim odjelom i granicom deset objekata. Daje samo nužno izvršavanje tog boolean helpera; ostali helperi nisu javno pozivljivi.
6. Zaključava search_path postojeće funkcije review_request_templates_set_updated_at.

Ne mijenja vrijednosti prekidača ni postojeće poslovne retke. DELETE unutar nove consume funkcije uklanja samo istekle brojače iz nove privatne tablice. Mutiranje statusa/vremena u triggeru odnosi se na novi zapis. Postojeće odobrene administrativne ovlasti ostaju; nema opće service-role iznimke za stvaranje javnih zahtjeva kada je odjel OFF.

### 20261129175532_lrc_inquiry_private_photos.sql

Stvara novi privatni bucket i administratorsku tablicu fotografija, privatne vremenski ograničene upload dozvole te dvije javne funkcije za početak i atomsko dovršavanje upita. Najviše pet fotografija provjerava se i na poslužitelju; stvarni Storage objekti moraju postojati uz odgovarajuću veličinu i MIME. Javni korisnik ne može listati, čitati, potpisivati, zamjenjivati ili brisati fotografije. Retry ključ sprječava duplikate nakon izgubljene potvrde. Dvije servisne funkcije omogućuju čišćenje samo isteklih nedovršenih prijenosa. Ne mijenja postavke ili postojeće upite. Nova dnevna maintenance funkcija pripremljena je lokalno, nije objavljena ni raspoređena.

### Ponovno izvršavanje i transakcije

Migracije su transakcijske, ali **nisu idempotentne**. Ponovna ručna primjena nailazi na postojeće policy/shema objekte i pada. Lokalno je dokazano da se cijeli takav pokušaj vraća bez djelomične promjene instaliranih pravila, triggera i postavki. Migracijsku povijest treba koristiti za jednokratnu primjenu. Nakon prekida veze najprije provjeriti povijest i stvarni inventar; ne pokretati cijeli SQL naslijepo ponovno.

**Na produkciji se ne smiju pokretati legacy setup ili testne bootstrap skripte.** Primjerice, supabase/settings_table.sql sadrži početno postavljanje LRC/Web Atelier vidljivosti na OFF. Ta je skripta korištena samo za prazne lokalne fixture baze, nije dio planirane produkcijske primjene. Produkcijski plan obuhvaća samo tri nove imenovane migracije u kronološkom redoslijedu.

## 4. Sigurnosni rezultati

Prethodni SQL-only Storage test zamijenjen je dodatnom provjerom stvarnog protokola: službeni `public.ecr.aws/supabase/storage-api:v1.98.8` i PostgreSQL 17 pokrenuti su u dva nova jednokratna kontejnera na zasebnoj mreži. Storage je sam stvorio stvarnu Storage shemu; nije korištena emulirana tablica objects iz SR2 testa. JWT ključevi i lozinka generirani su samo za taj test. Nije korišten produkcijski URL, ključ, račun, baza, postojeći Docker volumen ili poslovni podatak.

| Slučaj | Rezultat |
|---|---|
| Anonimni INSERT/UPDATE/UPSERT/DELETE portfolija | Zabranjena stvarna izmjena; fotografija nakon pokušaja brisanja i dalje postoji |
| Prijavljeni neadministrator INSERT/UPDATE/UPSERT/DELETE | Zabranjena stvarna izmjena |
| Administrator upload, zamjena i brisanje | Dopušteno kroz HTTP |
| Javni GET fotografije bez vjerodajnica | HTTP 200 i točno isti bajtovi slike |
| Privatni upload s valjanim tokenom i zapis metadata | Prošlo |
| Privatni javni URL i anon/nonadmin download | Pristup odbijen |
| Administratorov privatni download i potpisana poveznica | Prošlo; vraćeni odgovarajući bajtovi |
| Krivotvoreni token | Upload odbijen |
| HTML MIME i datoteka iznad 20 MiB | Stvarni servis odbija s InvalidMimeType / EntityTooLarge |
| Interijeri OFF | Novi HTTP upload odbijen; administrator i dalje čita postojeću datoteku |
| LRC i Web Atelier OFF, Interijeri ON | Legitimni Interijeri upload prolazi |
| Postojeći zapis i tri uključena odjela nakon migracije | Hash zapisa i ON vrijednosti sačuvani |

Ukupno 46/46 Storage HTTP scenarija prolazi. Kod DELETE-a zabrana može značiti uspješan HTTP odgovor bez promijenjenih redaka, zato test provjerava i da je fotografija ostala dostupna, a ne samo HTTP status.

Dodatno prolaze 208 SQL tvrdnji za sva tri odjela i svih osam kombinacija, uključujući stare klijentske/stolarske identitete i serverski booking. Konkurentni testovi potvrđuju pet prihvata od dvanaest paralelnih slanja te samo jedan prihvat od dva paralelna uploada uz devet postojećih priloga.

Ovaj test koristi stvarni Storage servis i autorizaciju zahtjeva, ali nije produkcijski Auth test s pravim računima niti potpuna kopija produkcijskog okruženja. Ne potvrđuje stvarnu e-mail dostavu.

## 5. Funkcionalnost i završne provjere

| Provjera | Status SR3 | Napomena |
|---|---|---|
| TypeScript | Prošao ponovno | Aplikacijski kod nije mijenjan u SR3 |
| Produkcijski build | Prošao ponovno | Lokalna testna konfiguracija uključuje Supabase kod; nije objavljen |
| ESLint | Prošao ponovno, 0 pogrešaka/upozorenja | Isključeni su samo generirani lokalni cachevi |
| Validacija cijena | Prošla ponovno | Cijene nisu mijenjane |
| Postojeće JS/TS regresije | 26/26 prošlo ponovno | Uključuju katalog, odabrane radove, konfigurator, booking, auth i sync shared |
| Runtime forme | 24 tvrdnje prošle ponovno | Bez lažnog uspjeha ili ispisa sadržaja upita |
| Browser | 44/44 prošlo ponovno | Rute i refresh, LIGHT/DARK, LRC modal/fotografije/upit, Interijeri, Web Atelier, kontakt, konfigurator, admin i tri prekidača |
| SR2 SQL | 208 tvrdnji + 2 konkurentna scenarija prošlo ponovno | Sve kombinacije odjela |
| SR3 migracijski pregled | Prošao | Dva odbijena ponovna izvršavanja bez djelomične promjene; rollback proba s tri dodatne SQL tvrdnje |
| Storage HTTP | 46/46 prošlo | Stvarni servis, bez mocka HTTP odgovora |
| Vizualni portal | Prošao | Potvrđena razlika starog/novog LRC priloga i pristup sintetičkoj administraciji |
| npm audit | 0 ranjivosti | Ponovljen |
| npm audit --omit=dev | 0 ranjivosti | Ponovljen |
| Git diff --check | Prošao | Nema obrisanih ili staged datoteka |
| Pet postojećih velikih SQL skupina | Zadržan valjan SR2 prolaz | 477 tvrdnji i sedam konkurentnih scenarija; njihov kod/migracije nisu mijenjani pa nisu nepotrebno ponavljane |

Nema konačno neuspješne provjere. Početni setup Storage testa i lint nad novim generiranim cacheom bili su problemi lokalnog testnog okvira; ispravljeni su i odgovarajuće provjere ponovljene. Nije bilo potrebe za novom funkcionalnom sanacijom aplikacije.

Dokazi su lokalno u docs/sr3-evidence/: storage-http.json, storage-service-errors.json, migration-review.json, preview-check.json, final-checks.json, eslint.log, git-review.json i production-404-headers.txt. Browser i ostale obnovljene regresije proizvode rezultate i u docs/sr2-evidence/.

## 6. HTTP 404, ograničenja i rizik

Korisnička 404 stranica radi lokalno, na oba jezika, uključujući izravno otvaranje i refresh. Read-only HEAD zahtjev na https://anislrc.hr/__sr3_nepostojeca_ruta__ potvrđuje **HTTP 200**, Server Vercel, sadržaj index.html. vercel.json ostaje nepromijenjen s catch-all prepisivanjem.

Vercel podržava pravi odgovor 404. U ovom projektu to traži eksplicitno razdvajanje poznatih SPA ruta od nepoznatih, primjerice provjerenom routing listom ili serverskim handlerom. Sama React stranica ne može promijeniti već poslan početni HTTP status. Zamjena catch-all pravila bez cjelovitog testiranja parametriziranih, administracijskih, VR/tracking i statičkih putova riskira refresh postojećih stranica. Zato nije uvedena usputna hosting promjena. [Vercel dokumentacija](https://vercel.com/docs/project-configuration/vercel-json) i [404 odgovori](https://vercel.com/docs/routing/custom-404-pages).

| Rizik | Procjena / uvjet |
|---|---|
| Produkcijske P1 rupe još postoje do primjene | Lokalni prolaz ne znači da je produkcija već sanirana; odobriti i provesti kontrolirani plan |
| Vizualne izmjene nisu još odobrene | Vlasnica prvo pregledava portal i navodi dorade; nema automatskog pusha nakon tehničkog pregleda |
| Prijelaz starog frontenda na token upload | Nova aplikacija mora biti objavljena prije intake migracije; stare otvorene kartice mogu trebati refresh i mogu dobiti odbijen prilog |
| Pravi HTTP 404 još nije uveden | Poznato SEO/status ograničenje; ne blokira lokalni prikaz ni provedbu sigurnosnih pravila |
| Stvarna produkcijska prijava i CAPTCHA | Nisu slani pravi zahtjevi/rezervacije niti korištene stvarne vjerodajnice; kontrolirati na odobrenom previewu uz testne račune |
| E-mail nakon rezervacija | Izričito nije testiran ni slan |
| Jača bot zaštita i ostali Advisor nalazi | Ostaju prema SR2 izvještaju; novi limiti nisu puna zaštita od distribuiranog napada |
| PostCSS upozorenje, slike i Web Atelier SEO | Poznati nalazi SR2 ostaju; nema masovne promjene Tailwinda, panorama ili indeksiranja |

## 7. Priprema commita i PR-a

**Predloženi commit message:**

```text
fix: harden public inquiries and portfolio storage
```

**Predloženi PR naslov:**

```text
01-SR2: zaštita javnih upita i portfolio Storagea
```

**Pripremljeni PR opis:**

Portfolio izmjene ranije su bile dostupne svakom prijavljenom korisniku, a javni prekidači odjela nisu dosljedno blokirali serverske upise. Promjena ograničava portfolio mutacije na administratore i provodi postojeće prekidače pri novim upisima, uključujući privilegirane RPC/Edge putove. Postojeći podaci, administratorski pregled i tri produkcijske ON vrijednosti ostaju sačuvani.

Obrasci više ne potvrđuju slanje bez sustava koji prihvati upit. LRC upit sada stvarno šalje do pet privatnih referentnih fotografija. Obrazac zadržava sve unose pri grešci, a atomsko dovršavanje s retry ključem sprječava djelomičan upit i duplikate. Fotografije su administratoru dostupne kroz kratkotrajne potpisane poveznice. Privatni Interijeri prilozi koriste postojeći kratkotrajni token i provjerene limite. Dodani su razumljiva 404 stranica, HTML lang sinkronizacija i modalni fokus. Ciljane kompatibilne nadogradnje uklanjaju prijavljene ranjivosti bez velikih promjena glavnih aplikacijskih biblioteka.

Validacija: TypeScript, build, ESLint bez upozorenja, 26 regresija, 44 browser scenarija, 208 SQL tvrdnji i konkurentnost, 46 stvarnih Storage HTTP scenarija, oba audita 0. Dostupan je test ponovnog izvršavanja i probni rollback. Pet neizmijenjenih velikih SQL skupina zadržava prolaz SR2. HTTP status nepoznatih SPA ruta ostaje 200. Nema produkcijskih promjena u ovom pregledu.

Migracije: 20261128212909_sr2_portfolio_storage_admin.sql, 20261128212911_sr2_department_intake_guards.sql i 20261129175532_lrc_inquiry_private_photos.sql. Kompatibilna Interijeri upload putanja ide prije intake migracije; završni LRC frontend tek nakon treće migracije. Rollback datoteka u supabase/review je nacrt za odobrenu izvanrednu situaciju, nije forward migracija.

**PR nije otvoren. Commit i staging nisu napravljeni.**

## 8. Redoslijed integracije, produkcijske provjere i povratak

Nakon zasebnih odobrenja:

1. Vlasnica pregleda portal, odobri vidljive promjene i eventualne dorade. Posebno odabir pet LRC fotografija i granica deset priloga trebaju biti prihvaćeni kao završno ponašanje.
2. Ponovno provjeriti aktualni main, točan diff/manifest, migracijsku povijest, inventar pravila i dostupnost povrata baze. Ako se main promijeni, procijeniti konflikte; bez automatskog reset/rebase postupka.
3. Nakon odobrenja commita/pusha/PR-a integrirati kroz dogovoreni Git postupak. Push ili merge može aktivirati postojeći Vercel CI; prije toga provjeriti automatsku objavu i ne pretpostavljati da je push bez produkcijskog učinka.
4. Na odobrenom previewu provjeriti stvarno okruženje, rute, obje teme i probne račune; bez stvarnih klijentskih upita ili e-mailova.
5. Nakon posebnog odobrenja objaviti mali kompatibilni frontend patch **docs/review/interiors-upload-compat.patch**: mijenja samo Interijeri upload putanju u projectId/uploadToken/fileName. Izvorni LRC obrazac ostaje do završnog izdanja. Ovaj patch radi s postojećom bazom; ne objavljivati prijelaznu verziju s uklonjenim LRC fotografijama.
6. Nakon potvrde kompatibilne putanje primijeniti tri nove migracije kronološki: portfolio → intake → LRC fotografije. Ne pokretati legacy setup, ne preskakati migracijsku povijest i ne mijenjati ON vrijednosti. Prije treće migracije završni LRC frontend ne može slati fotografije.
7. Objaviti završni odobreni frontend. Objaviti maintenance funkciju cleanup-lrc-inquiry-photos i rasporediti dnevni POST s servisnim Authorization ključem iz Vaulta; ključ ne smije biti u frontendu ili repozitoriju. Raspored i funkcija nisu sada aktivirani. Prvo probno čišćenje smije obuhvatiti samo odobrene sintetičke istekle prijenose.
8. Provjeriti tri ON vrijednosti i očuvanje starih podataka, javni portfolio, zabranjene anon/nonadmin mutacije, privatni LRC prijenos svih pet fotografija, administratorski pregled, grešku i retry bez duplikata. Potvrditi Interijeri priloge, Web Atelier, rute/refresh i obje teme. E-mail ostaje izvan testa.

**Povrat:** nakon treće migracije SR2-only rollback se namjerno zaustavlja prije izmjena. Fotografije, metapodaci i privatne dozvole ne smiju se uklanjati CASCADE naredbom. Kod povrata frontenda zadržati kompatibilnu Interijeri putanju i privatne prihvaćene fotografije; prednost ima mali popravak unaprijed uz očuvanje sigurnosnih pravila. Frontend se može vratiti prije intake migracije. Nakon nje ne vraćati stari frontend bez kompatibilne upload funkcije ili izričito odobrenog povratka intake pravila.

Datoteka **supabase/review/sr2_intake_emergency_rollback.sql** je lokalno provjeren nacrt za hitnu situaciju. Uklanja osam novih intake triggera, nova privatna pravila/funkcije i privremene brojače te vraća tri prethodna policy role/check stanja i search_path. Ne mijenja poslovne retke ili vrijednosti prekidača; ne dira portfolio zaštitu. Nema CASCADE brisanja. Proba je izvršena u lokalnoj transakciji, zatim ROLLBACK-om vraćena na instaliranu zaštitu, uz usporedbu otiska stanja.

Taj nacrt ponovno otvara stare javne intake ovlasti i zato nije automatski ili bezrizičan povrat. Za stvarnu primjenu treba izričito odobrenje, svježi inventar i kontrolirano evidentiranje u migracijskoj povijesti. Portfolio zaštitu ne vraćati na „svi prijavljeni mogu mijenjati” samo radi povratka aplikacije.

## 9. Radnje koje zahtijevaju odobrenje vlasnice

- Prihvat ili dorada vidljivih izmjena nakon lokalnog pregleda.
- Commit, push, otvaranje PR-a i merge; svaku radnju provesti tek kada je odobrena, uz provjeru mogućeg automatskog deploymenta.
- Produkcijski deployment aplikacije.
- Zasebna kontrolirana primjena portfolio, intake i LRC foto migracije na točnom Supabase projektu.
- Bilo kakav produkcijski rollback, testni poslovni upis, promjena Auth/Vercel postavki ili dodatna infrastruktura.

Ništa od navedenog nije provedeno. Webshop, online naplata i stvarna e-mail dostava nisu aktivirani.

**Konačni zaključak: SPREMNO UZ NAVEDENA OGRANIČENJA. Vizualni pregled odobren; prije Git/produkcijskih radnji potrebna je potvrda dogovorenog opsega; nema automatskog nastavka na push ili objavu.**

## Git status prije dopune fotografija (povijesni zapis)

Grana: `feature/01sr2-security-hardening`
HEAD: `9f0d7565244c1392e472d8161c0390b7bcd6e4dc`
Staging: prazan. Obrisane datoteke: nema.

```text
M .gitignore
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
?? docs/01-sr3-pre-production-review.md
?? docs/sr3-commit-files.txt
?? scripts/sql/sr2-storage.bootstrap.sql
?? scripts/sql/sr2.scenarios.sql
?? scripts/sr3-preview.mjs
?? scripts/test-sr2-browser.mjs
?? scripts/test-sr2-existing-sql.mjs
?? scripts/test-sr2-existing.mjs
?? scripts/test-sr2-final.mjs
?? scripts/test-sr2-forms.mjs
?? scripts/test-sr2-sql.mjs
?? scripts/test-sr3-storage-http.mjs
?? scripts/trace-sr2-postcss.mjs
?? src/pages/NotFoundPage.tsx
?? supabase/migrations/20261128212909_sr2_portfolio_storage_admin.sql
?? supabase/migrations/20261128212911_sr2_department_intake_guards.sql
?? supabase/review/sr2_intake_emergency_rollback.sql
```

## Nastavak nakon vizualnog odobrenja

29. studenoga 2026.: GitHub main ponovno provjeren preko GitHub konektora: `9f0d7565244c1392e472d8161c0390b7bcd6e4dc`, jednak lokalnom HEAD-u. Nema potrebe za rebaseom. Manifest je provjeren; privremeni portal, generirani dokazi i lokalni orkestratori ostaju izvan paketa. GitHub/Vercel poveznica projekta potvrđena je samo čitanjem: `anisStudio/anis-studio`, projekt `anis-studio`, tim `Anamarija's projects`. Sama poveznica ne dokazuje da je automatska objava isključena; push može pokrenuti preview. Pripremljen je konkretan PR tekst u `docs/review/sr3-pull-request.md`. Nema staginga, commita, pusha, PR-a, mergea ili deploymenta.

## Odobreni Git korak

Vlasnica je izričito odobrila commit odabranog manifesta, push grane `feature/01sr2-security-hardening` i draft PR prema mainu, uz mogući automatski Vercel preview. Neposredno prije tog koraka udaljeni main ponovno je potvrđen na `9f0d7565244c1392e472d8161c0390b7bcd6e4dc`; istoimena udaljena razvojna grana još ne postoji. Paket sadrži 45 imenovanih datoteka; lokalni portal, generirani dokazi i lokalni orkestratori nisu dio paketa. Stvarni commit SHA, URL PR-a i rezultat automatskog previewa bit će prijavljeni nakon izvršenja. Nema odobrenja za merge, produkcijske migracije ili produkcijsku objavu.
