# Ispravni HTTP 404 odgovori — priprema za pregled

Datum: 1. prosinca 2026.
Osnova: produkcijski commit c588773e9e043604f3f9b25be2fc9db6ad0adf5d.
Grana: codex/fix-http-404, izdvojeni worktree C:\anis-404-status.

Sveobuhvatni rewrite na index.html zamijenjen je pravilima koja najprije posluzuju postojece datoteke, zatim poznate aplikacijske rute. Nepoznate adrese dobivaju index.html s HTTP 404, X-Robots-Tag: noindex i Cache-Control: no-store. To cuva postojeci hrvatski/engleski React prikaz greske i gumb za povratak. Nije mijenjan dizajn stranice. Sacuvano je trajno preusmjeravanje sluzbenog cjenika (308). Za tri postojeca demo koncepta zadrzan je pristup; nepoznati demo nazivi dobivaju 404. Razvojne /dev rute nisu produkcijske stranice.

Dodana je naredba npm run routing:test. Test cita stvarne JSX rute iz src/App.tsx i provjerava 41 produkcijski obrazac kroz 205 varijanti adresa, 13 nepoznatih adresa, sve poznate demo nazive, sluzbeni cjenik i prioritet statickih datoteka. Pri dodavanju novih ruta treba uskladiti vercel.json; test upozorava ako postojeca aplikacijska ruta padne na 404.

Provjere:
- npm run routing:test: prolazi.
- npm run build: prolazi; postojeca PostCSS from-option napomena i prazan vendor-supabase chunk u lokalnom buildu bez Supabase varijabli.
- npm run lint: prolazi.
- git diff --check: prolazi.
- Lokalna simulacija hosting pravila nad dist: 30 GET/HEAD provjera, ucitavanje JS-a i favicona prolaze. Ovo nije dokaz produkcijskog Vercel odgovora.
- Stvarni in-app preglednik: prikazana poruka 404, ispravan naslov dokumenta i uspjesan klik Na naslovnicu. Pregled ponovno ostavljen na /nema-ove-stranice.

Pregled: http://127.0.0.1:4184/nema-ove-stranice (lokalni server).
Lokalni pregled ne koristi produkcijske Supabase postavke; navigacija prikazuje rezervne zadane odjele. To nije promjena produkcijske vidljivosti odjela.

Ogranicenja: usmjeravanje prepoznaje putanje, ne provjerava postojanje poslovnog zapisa za dinamicke admin ID-eve ili tokene. Njihovu valjanost i pristup i dalje provjerava postojeca aplikacija. Navigacija unutar vec ucitane SPA aplikacije ne stvara novi dokumentni HTTP odgovor; 404 se odnosi na izravni GET/HEAD ili osvjezavanje nepoznate adrese.

Status pripreme: vlasnica je nakon lokalnog pregleda izricito odobrila push i objavu. Slijedi provjera stvarnih HTTP odgovora na Vercel previewju prije spajanja u main, zatim provjera domene anislrc.hr. Ova izmjena ne zahtijeva migracije. Nema pristupa poslovnim podacima ni promjene baze u ovoj doradi.

Reference: https://vercel.com/docs/build-output-api/configuration i https://vercel.com/docs/project-configuration/vercel-json.

Dnevni rad: javna /vr/:projectId ruta uklonjena je iz Reacta i hosting allowliste; sve /vr adrese sada pripadaju 404 pravilu. Interni VR ostaje na zasticenoj admin ruti projekta.
