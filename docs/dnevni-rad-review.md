# Dnevni rad — pregled prije objave

> Povijesni pregled prije objave. Novije produkcijsko stanje i preostali osobni korak: [produkcijska isporuka](dnevni-rad-produkcijska-isporuka.md).

Datum: 1. prosinca 2026., Europe/Zagreb. Osnova main: db76c54. Grana: codex/dnevni-rad. Rad je odvojen od izvornog WIP checkouta.

## Stvarno stanje i pripremljene promjene

Produkcija je pregledana samo čitanjem. VR sklopka je false; 0 VR projekata i 0 scena. Tri stara get_public_vr_* RPC-a i javna /vr/:projectId ruta još postoje u produkciji. Zato se ne tvrdi da je produkcijski javni VR već zatvoren. Nove migracije nisu primijenjene. Stara migracija za javnu mjesečnu poveznicu nije preuzeta ni pokrenuta; PR #10 ne spajati u javnom obliku.

Pripremljeno u ovoj grani:

- Uklonjena javna React VR stranica, njezini podatkovni helperi i hosting allowlista; i poznati UUID sada ide na 404 pravilo. Javni obrazac za stolare nema VR opcije ni uz zastarjelu true sklopku. Nema promjena cijena ili poslovnih redaka.
- Interni popis projekata, scene i termini ostaju u zaštićenoj administraciji, neovisno o javnoj sklopki.
- Tri stara RPC-a gube EXECUTE za PUBLIC, anon i authenticated te prelaze na SECURITY INVOKER. Restriktivni RLS dodatno čuva projekte, datoteke, scene i termine. Anon nema SELECT na privatnim projektima i datotekama ni ovlasti nad scenama i terminima. REST i GraphQL koriste iste grants/RLS; pregled produkcijskih viewova nije našao VR view koji bi to zaobišao.
- CHECK onemogućuje javni VR prekidač; ako je netko promijenio false preduvjet, migracija atomskom greškom staje. Trigger odbija VR polja u javnom intakeu, uključujući SECURITY DEFINER RPC put. Nema DELETE-a ni prepisivanja poslovnih redaka.
- TOTP upis, potvrda, prijavni izazov, uklanjanje uz potvrdu i izazov tijekom password recoveryja. QR i kodovi ostaju samo u komponentnoj memoriji vlasničina preglednika, bez logiranja ili spremanja u aplikacijske tablice.
- is_admin provjerava postojeću admin_users allowlistu te AAL2 za račune s potvrđenim faktorom. Nepotvrđeni faktor i račun bez faktora zadržavaju postojeći pristup. Provjera se ponavlja nakon promjene tokena. Nema obveznog upisa za sve račune.
- Privatni slikovni proxy dodatno prosljeđuje korisnikov JWT u is_admin, pa servisna provjera allowliste ne gubi AAL zahtjev.
- Nove lozinke u obrascima traže 14 znakova. Potvrda stare lozinke koristi odvojenu privremenu sesiju i lokalnu odjavu; aktivna AAL2 sesija se ne spušta. Stvarna lozinka nije promijenjena, Auth konfiguracija minimalne duljine nije primijenjena.
- Uske nadogradnje react-router-dom 7.18.7 i transitivnog cross-spawn 7.1.2; aktualni npm audit prijavljuje 0 ranjivosti.

## Migracije za zaseban pregled

1. supabase/migrations/20261201164155_dnevni_vr_admin_only.sql
2. supabase/migrations/20261201164158_dnevni_admin_totp_opt_in.sql

Redoslijed nakon vlasničina pregleda: potvrditi da nema drugog produkcijskog pisca i ponovno provjeriti false VR sklopku, ovlasti i stanje migracija; objaviti provjereni frontend i Edge slikovni proxy; provjeriti da su MFA upis i izazov dostupni prije primjene opt-in AAL migracije; primijeniti točno pregledane migracije; ponoviti read-only HTTP/REST/GraphQL provjere. Ne pokretati neselektivni db push starih pending migracija. Ne objavljivati ovu granu samo na temelju starih odobrenja drugih PR-ova.

VR migracija može biti primijenjena prije UI-a radi ranijeg zatvaranja podataka; stari javni prikaz tada prikazuje nedostupnost. AAL migraciju primijeniti tek uz dostupan novi MFA UI. Prije i poslije provjeriti samo agregate i definicije, bez testnih produkcijskih poslovnih upisa.

Sigurni povrat kod problema: zadržati VR ovlasti i sklopku zatvorenima. Ako frontend treba rollback nakon vlasničina TOTP upisa, zadržati verziju s MFA izazovom ili popraviti izazov; ne vraćati široki is_admin i ne uklanjati faktor bez provjere identiteta. Migracije se ne ponavljaju kao idempotentne skripte.

## Postupno uključivanje i oporavak

Produkcijski read-only pregled pokazao je 0 administratora s potvrđenim TOTP faktorom. Ovaj rad ne upisuje faktor i ne prikazuje stvarni QR, seed, lozinku ili kod agentu.

1. Nakon odobrene objave vlasnica osobno provjerava postojeću prijavu, priprema novu jedinstvenu lozinku u upravitelju lozinki i siguran oporavak autentifikatora. Lozinku ne slati u chat. Promjena se obavlja u Admin → Postavke.
2. Projektni vlasnik zasebno pregleda Auth postavku minimalne duljine 14; ne uključivati plaćeni leaked-password check. Tu postavku ovaj rad nije promijenio.
3. Vlasnica osobno odabire Dodaj autentifikator, skenira QR i unosi kod. Obvezni AAL2 za taj račun počinje tek nakon uspješne potvrde faktora. Prije odjave provjeriti rezervnu kopiju i po potrebi drugi autentifikator. Aplikacija ne izdaje vlastite recovery kodove.
4. Provjeriti novu prijavu i kod u zasebnom privatnom prozoru dok postojeća sesija ostaje otvorena; zatim provjeriti interni projekt i postavke. Agent ne promatra QR ni kodove.
5. Izgubljeni uređaj: koristiti sigurnosnu kopiju ili drugi potvrđeni faktor. Ako nijedan nije dostupan, projektni vlasnik mora izvan aplikacije provjeriti identitet i kroz Supabase Auth administraciju ukloniti samo izgubljeni faktor točnog korisnika, uz revokaciju izgubljenih sesija. Službeni server-only admin.mfa.deleteFactor nije javna ruta aplikacije; servisni ključ ne stavljati u klijent ili chat. Ponovno upisati faktor prije redovitog rada. Reset lozinke sam ne uklanja MFA i prolazi kroz MFA izazov.

Basic TOTP je besplatan. Zaštita kompromitiranih lozinki je zasebna funkcija Pro plana ili višeg; njeno upozorenje nije prikriveno niti zamijenjeno tvrdnjom da je MFA isto. Nije uveden trošak niti vanjsko slanje lozinki/hash prefiksa.

## Pošta i rezervacije

Poslovni Gmail potvrđen je zasebnom konekcijom; osobni račun nije korišten. Svih 726 primljenih poruka izvan Spama/Trasha dobilo je aditivne organizacijske oznake nakon provjere uzorka. Početna provjera svake poruke potvrdila je očuvanje izvornih oznaka i pročitanosti. Dodatno je pregledano 26 od 27 poruka označenih Za pregled, uključujući odgovore u nitima; jednu ponudu suradnje vlasnica je izričito odgodila. Jedanaest pregledanih poruka dobilo je još odgovarajuću kategoriju. Oznaka Za pregled ostaje na svih 27 poruka jer nije dopušteno uklanjanje starih oznaka; taj broj nije broj hitnih neodgovorenih zahtjeva. Nisu tražene promjene pročitanosti, brisanje, arhiviranje, Spam/Trash premještanje, uklanjanje oznaka, slanje ni prosljeđivanje. Nisu uvedeni automatski filtri. Pojedinosti samo u agregatima: dnevni-rad-mail-plan.md. SMTP i stvarna dostava ostaju odgođeni.

Produkcijski read-only pregled: Ani’s LRC, Ani’s Interijeri i Ani’s Web Atelier su javno uključeni; LRC forma uključena. Rezervacije: zajednički kapacitet 1, automatski tjedni termini uključeni, horizont 90 dana, trajanje 30 minuta. Nijedna sklopka nije promijenjena.

Izolirani booking SQL: 45 tvrdnji te dva konkurentna testa (zauzimanje termina i mjesečni kapacitet), svaki s točno jednim uspjehom i jednim odbijanjem. Edge test koristi presretnuti Resend payload, provjerava primatelja i sadržaj; mrežna dostava i poslovni sandučić nisu time potvrđeni. Nema stvarnih rezervacija ili testnih poslovnih upisa na produkciju.

## Prethodni SR2/SR3/SR4 nalazi

- Integrirane privatne LRC fotografije do 5, očuvanje obrasca na pogrešci i PR #7/#8 ostaju na osnovi main. Čišćenje je već završeno; nije ponavljano.
- PR #9 404 ponašanje ostaje; VR ulaz je sada dodatno uklonjen iz dozvoljenih ruta.
- SR4 stari zaključak o dopuštenim javnim VR poveznicama opozvan je novom uputom; ovaj PR ga zatvara.
- INFO RLS bez policyja za allowlistu, grantove i brojače ostaje namjeran. Nije dodan permisivni RLS radi zelenog audita. Managed pg_net i plaćeni leaked-password nalaz nisu tiho mijenjani. Nazivi GraphQL objekata nisu dokaz čitljivosti privatnih redaka.
- Sigurnosni advisor nad produkcijom ostaje pregled prije primjene, ne dokaz da su ove neprimijenjene migracije već popravile produkciju.

## Službeni izvori

- https://supabase.com/docs/guides/auth/auth-mfa/totp
- https://supabase.com/docs/guides/auth/auth-mfa
- https://supabase.com/docs/guides/auth/password-security
- https://supabase.com/docs/reference/javascript/auth-admin-deletefactor
- https://supabase.com/pricing
- https://github.com/advisories/GHSA-ghv9-86vm-4v8m
- https://github.com/remix-run/react-router/security/advisories/GHSA-2rq8-3rm6-2w8f

## Završna validacija

- Build/TypeScript, ESLint, admin-auth, admin-password i smart-booking unit provjere: prolaze.
- Routing: 40 React obrazaca, 200 valjanih varijanti i 15 404 putanja, postojeći demo slugovi i službeni cjenik. Vite browser prikaz 404 nije dokaz Vercel HTTP statusa; stvarni hosting provjeriti nakon odobrene objave.
- Novi dnevni SQL: 32 tvrdnje nad sintetičkim postojećim VR retcima, uključujući odbijanje anon/neadmin pristupa, zadržavanje admin rada, guard intakea, očuvanje podataka i AAL matricu. Ovo je PostgreSQL dokaz grants/RLS; nije predstavljen kao novi produkcijski REST/GraphQL test nakon primjene.
- Novi dnevni browser: 12 scenarija uz potpuno presretnuti API, uključujući MFA izazov prije privatnih podataka, pogrešan kod, upis/uklanjanje, AAL2 promjenu lozinke, pogrešnu staru lozinku i recovery. Dodatno je ispravljen odabir nepotvrđenog autentifikatora nakon ponovnog učitavanja: uklanjanje odabranog faktora ne zahvaća drugi potvrđeni faktor, a promjena odabira poništava pristanak na uklanjanje. Nema stvarnog faktora ili prijave vlasnice.
- Stvarni izolirani PostgREST 16.6 i pg_graphql na PostgreSQL 17.12: 50 tvrdnji REST/GraphQL/RPC i upisne AAL matrice, uz atomsko odbijanje krivog preduvjeta i ponovljene migracije. Svježe sintetičke baze, interna Docker mreža bez objavljenih portova, automatsko uklanjanje samo vlastitih testnih resursa. Nema produkcijskih upisa. Pokretanje: npm run dnevni:api:test; potrebni Docker i već lokalno dostupne slike navedene u skripti.
- Edge slikovni proxy: 3 runtime scenarija (odbijen interni pristup, dopušten autorizirani pregled, sačuvana javna slika).
- Booking SQL: 45 tvrdnji + utrka za termin + utrka za mjesečni kapacitet. Edge e-mail payload potpuno presretnut.
- SR2/SR3: 44 browser scenarija, 24 runtime provjere obrazaca, 208 SQL tvrdnji, ponavljanje migracija s atomskim odbijanjem, rollback rehearsal te konkurentni rate limit i ograničenje datoteka. Cleanup handler testiran samo s mockom, bez ponavljanja stvarnog čišćenja.
- Stara switch-matrix fixture više ne bira slijepo relativne datume koji mogu pasti na Božić; koristi stvarni closure predicate za otvorene buduće radne dane. Poslovna pravila praznika ostaju testirana zasebno.
- npm audit i npm audit --omit=dev: 0 poznatih ranjivosti nakon uskih nadogradnji.
- Postojeće neblokirajuće build napomene: PostCSS from-option te prazan vendor-supabase chunk u lokalnom buildu bez produkcijskih varijabli.

Lokalni screenshotovi (sintetičke fixture, bez stvarnog QR-a) nalaze se u ignoriranoj .sr3-local/dnevni-rad mapi: public-vr-404.png, admin-vr.png, admin-mfa-before-enrollment.png. Nisu javni PR privici. Izvorni nalog ostaje sačuvan kao početna lokalna datoteka i nije uključen u PR.

Produkcija tijekom dnevnog rada: 0 mutacija poslovnih redaka, 0 migracija, 0 objava, 0 e-mailova, 0 upisanih faktora. Oba SQL fajla predstavljaju pripremu za pregled, ne primijenjeno stanje.

## Granica preview provjere i objedinjeni nastavak

Vercel je prethodni preview izgradio uspješno. Zaštićeni preview pri izravnoj HTTP provjeri vraća preusmjeravanje na Vercel SSO, a lokalni CLI nema prijavu. Stoga stvarni HTTP 404 tog previewa nije potvrđen. Zaštita nije oslabljena niti je stvorena nova share poveznica. Sljedeća provjera traži vlasničinu Vercel prijavu.

Objedinjeni popis završnih odobrenja, osobnih koraka i preostalih provjera nalazi se u dnevni-rad-zavrsni-pregled.md. To je pregled pripremljenog rada; nije odobrenje produkcijske objave.
