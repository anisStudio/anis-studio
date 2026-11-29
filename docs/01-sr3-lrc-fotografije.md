# SR3 dopuna: privatne referentne fotografije za Ani's LRC

Datum: 29. studenoga 2026., Europe/Zagreb. Rad je lokalno u `C:\anis-01sr2-sanacija`. Nema staginga, commita, pusha, objave, produkcijske migracije ili produkcijskih testnih upisa.

Vlasnica je prihvatila ostale izmjene i zatražila da LRC upit zadrži odabir do pet fotografija koje se šalju uz upit. Prethodno uklanjanje odabira i uputa o naknadnom slanju fotografija e-mailom zamijenjeni su ovom implementacijom.

## Završno ponašanje

- `/lrc/upit`: opcionalni odabir do 5 JPG, PNG ili WebP fotografija, do 10 MB svaka. Dodavanje u više odabira, pregled, broj odabranih fotografija i uklanjanje. HR/EN tekst. Nema obveze naknadnog slanja fotografija e-mailom.
- Tijekom slanja polja su zaključana, prikazuje se redni broj fotografije. Greška zadržava tekst i svih pet odabranih File objekata. Obrazac se prazni tek nakon potvrde poslužitelja; odabir nije pohranjen nakon zatvaranja/ponovnog učitavanja stranice.
- Upit bez fotografija koristi postojeći put. Fotografije koriste privatni staging: poslužitelj dodjeljuje najviše pet nepromjenjivih putanja na jedan sat. Početak ne stvara poslovni upit.
- Nakon stvarnog prijenosa svih datoteka jedna transakcija stvara upit, pet metapodataka i potvrdu. Provjerava stvarne Storage objekte, veličine, MIME, postavke odjela i postojeća ograničenja slanja. Nepotpuno slanje ne objavljuje upit s nedostajućim fotografijama.
- Retry koristi isti slučajni ključ i SHA-256 otisak sadržaja. Ako je potvrda izgubljena nakon spremanja, ponavljanje vraća isti upit bez duplikata. Promjena teksta ili fotografija koristi novi ključ. Istekli odabir ostaje u obrascu, a novi pokušaj dobiva novu dozvolu.
- `/admin/lrc-inquiries`: uz proizvod/opis nalazi se „Prikaži fotografije”. Samo administrator čita metapodatke i otvara slike putem petominutnih potpisanih poveznica. Nakon četiri minute prikaz traži ponovno učitavanje poveznica. Stari upiti bez fotografija ostaju dostupni.
- Novi bucket `lrc-inquiry-photos` nije javan. Anonimni i prijavljeni neadministratorski korisnici nemaju SELECT, potpisivanje, UPDATE ni DELETE. Upload dopušta samo točne putanje iz aktivne dozvole; šesta putanja ne postoji. Administratorska provjera koristi postojeći `public.is_admin()`.
- Dodatne staging granice: 5 pokušaja po e-mailu u 15 minuta i 40 ukupno na sat. Idempotentni ponovni pokušaji ne troše novu staging dozvolu. Završni upit prolazi i ranije SR2 granice.

## Datoteke

- `src/components/LRCInquiryForm.tsx`: korisnički odabir, pregledi, očuvanje unosa, tijek slanja.
- `src/lib/lrcInquiryPhotos.ts`: validacija, provjera potpisa formata u pregledniku, SHA-256, privatni upload, siguran retry i administratorske poveznice.
- `src/components/LrcInquiryPhotos.tsx`, `src/pages/AdminLrcInquiriesPage.tsx`: privatni administratorski prikaz.
- `supabase/migrations/20261129175532_lrc_inquiry_private_photos.sql`: bucket, dvije privatne/administratorske tablice, početak/dovršavanje, policy i servisno čišćenje. Ovisi o drugoj SR2 migraciji.
- `supabase/functions/cleanup-lrc-inquiry-photos/index.ts`: pripremljeno servisno čišćenje napuštenih prijenosa.
- `scripts/test-sr3-storage-http.mjs`, `scripts/test-sr3-lrc-cleanup.mjs`, ažurirani `scripts/test-sr2-browser.mjs`: ponovljivi testovi.
- `docs/review/interiors-upload-compat.patch`: mali konkretan prvi korak buduće integracije; provjeren protiv izvornog HEAD-a.

## Čišćenje nedovršenih prijenosa

Privatne fotografije neuspjelih ili napuštenih slanja uklanjaju se tek 24 sata nakon isteka jednosatne dozvole. Servis prvo uklanja fizičke objekte preko Storage API-ja, zatim poziva funkciju za uklanjanje prazne istekle dozvole. Ako brisanje ne uspije, dozvola ostaje za sljedeći pokušaj. Prihvaćeni upiti i njihove fotografije nikada nisu kandidati tog čišćenja.

Funkcija prihvaća samo POST s točnim servisnim Authorization ključem. Ključ dolazi iz Edge okruženja; ne smije se postaviti u `VITE_*`, javni konfiguracijski zapis ili repozitorij. Pri budućoj odobrenoj integraciji treba objaviti ovu funkciju i zakazati dnevni poziv kroz Supabase Cron/Vault, sa servisnim ključem u Vaultu. Ni funkcija ni raspored nisu sada aktivirani. Nakon prvog odobrenog probnog poziva provjeriti status i broj očišćenih dozvola. Svaki poziv obrađuje najviše 100 dozvola.

## Lokalni dokazi

Stvarni Storage HTTP test koristi novi PostgreSQL 17 i službeni Supabase Storage 1.98.8 u jednokratnim kontejnerima, nasumične lokalne ključeve i sintetičke podatke. Ne koristi postojeće lokalne Supabase baze ni produkciju. Provjerava stvarne bajtove fotografija, multipart upload kakav šalje SDK, najviše pet putanja, granicu 10 MB, nedostajuće objekte, OFF, idempotentno dovršavanje, privatnost, administratorski signed URL, istek i servisno čišćenje. Svih 46 scenarija prolazi nakon završne provjere, uključujući prethodne portfolio i Interijeri scenarije.

Zasebni lokalni Playwright pregled potvrđuje odbijanje šest fotografija i HTML-a, pet pregleda/uklanjanje, prekid trećeg uploada, izgubljenu potvrdu nakon spremanja, tri pokušaja s istim ključem, očuvanje svih unosa, čišćenje tek nakon uspjeha te jedan admin upit s pet stvarno učitanih thumbnailova. Taj pregled koristi memorijski simulator bez produkcijskog backend pristupa. Lokalna skripta `scripts/test-sr3-lrc-photo-browser.mjs` ovisi o privremenom portalu i nije u predloženom commitu; nije zamjena za stvarni Storage test. Rezultati su u ignoriranoj mapi `docs/sr3-evidence/`.

Regresijski browser skup: 44/44. TypeScript, ESLint i build provjereni su i s lokalnom Supabase konfiguracijom kako upload kod ne bi bio uklonjen tijekom builda. Provjera čišćenja potvrđuje odbijanje javnog poziva, zadržavanje dozvole kada Storage brisanje ne uspije i završavanje samo uspješno očišćene dozvole. Postojeći kontakt/LRC fail-closed testovi ostaju primjenjivi.

## Redoslijed buduće integracije

Tek nakon zasebnih odobrenja za Git i produkcijske radnje:

1. Kompatibilni Interijeri patch s trodijelnom upload putanjom objaviti prvi, uz stari LRC obrazac. Ne objavljivati prijelaznu verziju s porukom o naknadnim fotografijama e-mailom.
2. Primijeniti tri nove migracije redom: portfolio → intake → privatne LRC fotografije. Legacy setup i testne bootstrap skripte nisu dio primjene. Sačuvati sva tri ON prekidača.
3. Objaviti završni frontend s odobrenim LRC fotografijama; objaviti i rasporediti servisno čišćenje. Potvrditi pet privatnih fotografija od preglednika do admina s unaprijed odobrenim sintetičkim podacima.
4. Kod povrata sačuvati privatni bucket, prihvaćene fotografije, metapodatke i kompatibilne Interijeri putanje. Stari SR2-only rollback sada izričito odbija rad ako je LRC foto migracija instalirana. Ne koristiti CASCADE; prednost ima mali popravak unaprijed.

Lokalni vizualni portal: `http://127.0.0.1:4180`. Novi obrazac izravno: `http://127.0.0.1:5176/lrc/upit`. Oba služe pregledu; sve primljene LRC fotografije ostaju samo u memoriji lokalnog procesa i nestaju pri njegovu gašenju. „Simuliraj grešku” namjerno vraća pogrešku; „Simuliraj prihvat” omogućuje pregled cijelog uspješnog tijeka bez stvarnog slanja.

## Produkcijska dopuna nakon izričitog odobrenja

Kompatibilni PR #8 objavljen je prije tri glavne migracije. One su zatim primijenjene na projekt cpvofgaknmgnmusypoev uz očuvanje lokalnih verzija migracija i bez seeda. Za odobrenu aktivaciju čišćenja dodana je zasebna migracija 20261129210030_lrc_photo_cleanup_schedule.sql. Omogućuje pg_cron/pg_net i raspoređuje dnevni poziv u 03:20 UTC. URL ciljnog okruženja nalazi se u Vaultu. Token nastaje izravno u bazi i može autorizirati samo cleanup endpoint; postojeći produkcijski API ključevi nisu dohvaćeni niti kopirani. Servisni ključ koristi se samo iz unaprijed postojećeg Edge runtime okruženja za izvršavanje čišćenja.

Edge gateway za ovaj namjenski endpoint koristi verify_jwt=false jer handler sam provjerava poseban Vault token ili postojeći servisni Bearer ključ. Bez njih poziv vraća 403. Funkciju validate_lrc_photo_cleanup_token može izvršavati samo service_role; anon/authenticated ne mogu pozvati taj validator ni dohvatiti Vault token preko aplikacijskog API-ja. Lokalni runtime test proširen je za pogrešan i valjan namjenski token. Pripremljeni raniji opis servisnog ključa u Vaultu ovime je zamijenjen usko ograničenim tokenom.

### Završna zaštita dnevnog poziva

Migracija 20261129210855_lrc_cleanup_network_privileges.sql zadržava trajni token isključivo u Vaultu: dnevni zahtjev nosi samo HMAC potpis vezan uz cleanup i vremensku oznaku, valjan najviše dvije minute. Svježi potpis prolazi, pogrešan ili istekao se odbija. Supabase upravlja zadanim SQL grantovima svoje net sheme, pa se ne oslanjamo na njihovo oduzimanje; net nije izložen javnom PostgREST API-ju. U redu zahtjeva nema trajnog ključa, a potpis ne daje pristup podacima ili drugim servisima. Trenutačno su primijenjene tri glavne i dvije maintenance migracije.
