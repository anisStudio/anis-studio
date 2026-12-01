# Dnevni rad — završni pregled i preostali koraci

> Povijesni pregled prije objave. Novije produkcijsko stanje i preostali osobni korak: [produkcijska isporuka](dnevni-rad-produkcijska-isporuka.md).

Datum: 1. prosinca 2026., Europe/Zagreb. Radna grana: codex/dnevni-rad. Pregled: https://github.com/anisStudio/anis-studio/pull/11 (draft).

## Dovršeno samostalno

- VR je u pripremljenom kodu uklonjen iz javnih stranica, obrazaca, React rute i Vercel allowliste. Interna administracija projekata, scena i termina ostaje. Cijene i poslovni podaci nisu mijenjani.
- Pripremljeno je zatvaranje javnih RPC/REST/GraphQL pristupa te zaštita od ponovnog uključivanja javne VR sklopke. Stara migracija mjesečne javne poveznice nije uključena. PR #10 u javnom obliku ne spajati.
- Pripremljeni su TOTP upis, izazov, uklanjanje pojedinog autentifikatora, recovery i serverska provjera admin allowliste/AAL2 nakon potvrde faktora. Ispravljen je i oporavak od nedovršenog upisa nakon ponovnog učitavanja. Uklanjanje jednog faktora čuva drugi potvrđeni faktor.
- Nova lozinka u obrascima traži najmanje 14 znakova. Potvrda stare lozinke čuva aktivnu AAL2 sesiju. Slika/proxy također provjerava korisnikov admin/AAL pristup.
- Poslovna pošta: 726 primljenih poruka organizirano je aditivnim oznakama. Dodatno je pregledano 26 nejasnih poruka; jednu ponudu suradnje vlasnica je odgodila. Još 11 poruka dobilo je dodatnu kategoriju. Nema brisanja, arhiviranja ili slanja. Osobni Gmail nije korišten. Detalji u dnevni-rad-mail-plan.md.
- Rezervacije provjerene izolirano, uključujući istodobno zauzimanje termina i mjesečnog kapaciteta. E-mail tok provjeren presretanjem lokalnog payload-a, bez dostave stvarnim osobama.
- Sigurnosne ovisnosti ažurirane usko; oba npm audita bez poznatih ranjivosti. Izvorni WIP checkout i početni lokalni nalog nisu mijenjani. Nije uveden novi trošak.

## Provjere i njihove granice

| Provjera | Rezultat |
| --- | --- |
| Build/TypeScript, ESLint, admin-auth/password | prolaze |
| Routing | 40 obrazaca, 200 valjanih varijanti, 15 nepoznatih putanja |
| Izolirani stvarni PostgREST/pg_graphql | 50 tvrdnji; anon/neadmin zabrane, admin i AAL matrica, RPC odbijanja, upisi scena i atomsko odbijanje migracije |
| Sigurnosni SQL | 32 tvrdnje |
| MFA i VR browser uz presretnuti API | 12 scenarija; bez pravog QR-a, faktora ili vlasničine prijave |
| Edge slikovni proxy | 3 runtime scenarija |
| Booking SQL i konkurentnost | 45 tvrdnji; u obje utrke točno jedan uspjeh i jedno odbijanje |
| Postojeći SR2/SR3 regresijski paket | 44 browser, 24 form i 208 SQL provjera, migracijske/konkurentne provjere |
| Stvarna e-mail dostava sa stranice | nije konfigurirana ni potvrđena |
| Stvarni HTTP 404 zaštićenog previewa | čeka Vercel prijavu; trenutno SSO preusmjeravanje |

Novi API test koristi svježe sintetičke baze u internoj Docker mreži bez objavljenih portova i ne koristi produkcijske tajne. Lokalni dokazi nisu predstavljeni kao provjera već primijenjenog produkcijskog stanja.

## Što je pushano, a što nije objavljeno

Kod, testovi i pregled predaju se na postojeću granu i draft PR #11. Vercel preview build automatski slijedi push; to nije produkcijska objava. Točan završni commit i status previewa navedeni su u završnoj poruci zadatka.

Produkcija je pregledana samo čitanjem: VR sklopka false; 0 VR projekata, scena i termina; 0 potvrđenih admin MFA faktora. Javna ruta i tri stara javna RPC-a još postoje u produkciji. Dakle strogi produkcijski admin-only još nije isporučen.

Pripremljene, NE primijenjene migracije:

1. supabase/migrations/20261201164155_dnevni_vr_admin_only.sql
2. supabase/migrations/20261201164158_dnevni_admin_totp_opt_in.sql

Nema mergea, produkcijskog deploymenta, primijenjenih migracija, promjene stvarne lozinke, upisa faktora ili produkcijskih poslovnih testnih redaka.

## Jedan objedinjeni završni prolaz s vlasnicom

1. **Prijava za pregled:** vlasnica se prijavljuje u Vercel za pregled zaštićenog previewa. Nije potrebno slati lozinku ili kod u chat. Agent zatim može dovršiti provjeru stvarnog HTTP statusa i vlasnica pregledati vidljive promjene. Nema slabljenja zaštite ili stvaranja share poveznice.
2. **Konkretno odobrenje:** nakon pregleda odobriti konačan sadržaj PR #11, produkcijski frontend, Edge slikovni proxy i točno dvije gore navedene migracije. Zasebno uključiti u odluku Auth minimalnu duljinu lozinke 14; trenutačno je pripremljena u UI-u, serverska postavka nije promijenjena. Obvezni upis MFA za sve nije dio promjene.
3. **Objava koju obavlja agent nakon odobrenja:** ponovno provjeriti da nema drugog produkcijskog pisca, stanje migracija i false VR sklopku. Primijeniti samo pregledane migracije, bez neselektivnog db push. VR ovlasti mogu se zatvoriti prije frontenda; opt-in AAL migraciju primijeniti tek kada je novi MFA UI dostupan. Objaviti pregledani frontend i Edge proxy te provjeriti stvarni HTTP/REST/GraphQL pristup bez poslovnih testnih upisa.
4. **Osobni sigurnosni koraci:** vlasnica sama mijenja lozinku, skenira QR i unosi TOTP. Pripremiti sigurnosnu kopiju ili drugi autentifikator, ostaviti postojeću sesiju otvorenom i provjeriti novu prijavu u privatnom prozoru. Agent ne promatra QR, seed, lozinke ni kodove. MFA postaje uvjet za taj račun nakon potvrde faktora. Postupak oporavka opisan je u dnevni-rad-review.md.
5. **Završna potvrda:** agent provjerava isporučenu verziju, migracijsku povijest i zatvoren javni VR pristup te odvojeno izvještava što je objavljeno, primijenjeno i osobno aktivirano. Ne tvrditi da je MFA aktivirana prije stvarnog upisa.

Ove stavke još nisu izvršene i nisu nova odobrenja. Objedinjene su kako se prijave i odluke mogu odraditi u jednom završnom prolazu.

## Što ostaje nakon toga

- Po potrebi vlasničina provjera aktualnog stanja usluga vezanih uz šest povijesnih obavijesti o naplati/načinu plaćanja. To nisu potvrđeni sadašnji dugovi. Poslovne odluke o starim ponudama ostaju vlasnici; odgođenu ponudu suradnje sada ne obrađujemo.
- Povezivanje dostave sa stranice: zasebno izabrati i pregledati konkretnu besplatnu konfiguraciju i pošiljatelja, pa tek uz dopuštenje obaviti stvarni test dostave. Sama Gmail konekcija u chatu ne konfigurira SMTP stranice.
- Plaćeni leaked-password check ostaje odvojen od besplatnog TOTP-a. Upozorenje nije prikriveno niti je uvedena pretplata. Ponovno javno izdavanje VR poveznica nije dio nastavka.
