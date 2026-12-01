# Dnevni rad — produkcijska isporuka

Status provjeren nakon izričitog vlasničina odobrenja 1. prosinca 2026. (Europe/Zagreb).

- PR #11 spojen: https://github.com/anisStudio/anis-studio/pull/11 . Pregledana glava 69b2ce8; produkcijski merge e5dc0b6f88ec53608af441369bf16e4eaadda919.
- Vercel dpl_B9LtRvQAkKtADcRx3P33C9a42VYz, target production, READY. Javna domena https://anislrc.hr/ vraća HTTP 200; /admin/settings HTTP 200; poznati /vr/UUID HTTP 404; nepoznata ruta HTTP 404. To su stvarni HTTP statusi, bez SSO preusmjeravanja.
- Supabase lrc-product-image: ACTIVE, verzija 2; zadržana postojeća postavka verify_jwt=false jer funkcija sama provjerava privatnog čitatelja i služi dopuštene javne slike. Korisnički JWT prolazi kroz is_admin/AAL.
- Pregledani SQL primijenjen preko MCP-a. Alat dodjeljuje vrijeme primjene kao verziju: dnevni_vr_admin_only = 20261201225516; dnevni_admin_totp_opt_in = 20261201225710. Izvorne pregledane datoteke imaju oznake 20261201164155 i 20261201164158; sadržaj SQL-a nije mijenjan. Lokalne datoteke i testne reference usklađene su s tim stvarnim verzijama, bez promjene SQL sadržaja ili ponovne primjene. Ne pokretati SQL ponovo niti neselektivni db push starih pending migracija.
- Produkcijski read-only pregled: false VR sklopka, 4 restriktivna policyja, validiran CHECK, tri RPC-a bez anon/authenticated EXECUTE i bez SECURITY DEFINER-a, AAL2 guard prisutan. Stari public-link migration nije primijenjen.
- HTTP provjera publishable ključem: četiri privatna REST ulaza i tri umirovljena RPC-a vraćaju 401; GraphQL vraća 200 s odbijenim privatnim kolekcijama. Bez privatnih redaka u odgovoru. Sintetički neadmin AAL2 u read-only transakciji dobiva is_admin=false i 0 redaka u sva četiri privatna skupa. Postojeći administrator bez faktora zadržava is_admin=true.
- VR poslovni brojevi ostaju 0/0/0. Nema novih poslovnih testnih redaka, slanja e-pošte ili ponavljanja čišćenja.

## Osobna aktivacija i završni status — 2. prosinca 2026.

1. Serverski Auth minimum nove lozinke 14 spremljen je u Supabase dashboardu i vizualno potvrđen nakon ponovnog otvaranja. UI minimum 14 je objavljen. Ostale Auth sklopke nisu mijenjane.
2. Vlasnica je osobno dovršila upis autentifikatora. Produkcijski agregat potvrđuje 1 potvrđeni admin TOTP faktor. Read-only simulacija claims za taj račun: AAL1 is_admin=false; AAL2 is_admin=true. Ovo dokazuje serversko pravilo, ne novu stvarnu prijavu. Lozinka, QR, seed i kodovi nisu pregledani ni spremljeni; promjena same lozinke nije zasebno dokazana čitanjem tajni.
3. Vlasnica je 2. prosinca 2026., nakon upute za provjeru nove prijave u privatnom prozoru, potvrdila: „prijava radi”. Osobna provjera prijave s novom lozinkom i MFA kodom time je potvrđena s njezine strane. Agent nije čitao lozinku ili kod.
4. Evidencijske verzije migracija usklađene su u repozitoriju s MCP poviješću. SQL nije mijenjan ni ponovno pokretan. Izvještaji dnevni-rad-review.md i dnevni-rad-zavrsni-pregled.md ostaju povijesni pregled prije objave; ovaj dokument daje novije stanje.

Poslovna pošta ostaje organizirana samo aditivnim oznakama. SMTP i stvarna dostava sa stranice nisu dio ove objave i ostaju zaseban budući korak. Nema novih plaćenih usluga.

Evidencijski nastavak: https://github.com/anisStudio/anis-studio/pull/12 . Usklađeni su samo nazivi već primijenjenih migracija, testne reference i izvještaji; nema nove SQL primjene ili promjene ponašanja aplikacije. Provjera identičnog SQL sadržaja, 32 SQL tvrdnje i 50 izoliranih REST/GraphQL tvrdnji prolaze i nakon preimenovanja.
