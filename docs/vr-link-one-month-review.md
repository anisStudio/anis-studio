# VR poveznice — jedan kalendarski mjesec

Pripremljeno 1. prosinca 2026. na grani codex/vr-link-one-month, osnova db76c54aa884edfcc2d69968725919af705578c6. Lokalni pregled koristi iskljucivo sinteticni projekt i lokalni API; produkcija nije mijenjana.

U administraciji Interijeri > detalji VR projekta novi blok "VR poveznica za klijenta" prikazuje adresu, ukljucivanje/obnovu i datum isteka u vremenu Europe/Zagreb. Pristup nije ukljucen automatski pri slanju upita. Admin ga ukljucuje kada je spreman podijeliti pregled. Rok je jedan kalendarski mjesec od ukljucivanja ili obnove, ne od nastanka upita i ne fiksnih 30 dana. Primjer: 1. prosinca -> 1. sijecnja; kraj mjeseca i ljetno racunanje vremena testirani su. Obnova zadrzava istu adresu te ponovno omogucuje pristup i osobama koje je vec imaju. Kopiranje samo po sebi ne produljuje rok.

Nova migracija 20261201012653_vr_public_link_one_month.sql dodaje nullable projects.vr_public_link_expires_at, admin-only SECURITY INVOKER funkciju admin_renew_vr_public_link(uuid) i provjeru roka u sva tri postojeca javna VR RPC-a. Zadrzava njihove povratne tipove i polja bez privatnih podataka. Obnova ne prima proizvoljan rok s klijenta; UPDATE je ogranicen na jedan project ID s wants_vr=true i postojeci admin RLS. Nema novog cron posla, brisanja, sirokog UPDATE-a ni promjene placenog plana.

Stupac NULL znaci da dijeljenje nije ukljuceno. Nema backfilla poslovnih redaka. Read-only pregled produkcije pokazao je 3 projekta, 0 VR projekata, 0 VR scena i 0 VR termina, pa ova promjena prema provjerenom stanju ne zatvara postojece VR sadrzaje. Prije produkcijske primjene treba ponovno potvrditi taj preduvjet; ako se u medjuvremenu pojavi VR sadrzaj, prvo pregledati njegov prijelazni rok.

Nakon isteka javni RPC-i ne vracaju projekt, scene ni termine, cak ni kad se scena/termin trazi izravno poznatim ID-em. Klijent vidi poruku da poveznica nije dostupna ili je istekla i uputu da se javi studiju. Ne brisu se projekt ni njegove scene. Model postojece UUID poveznice ostaje; ne uvodi se zaseban tajni token. Rok stiti pristup kroz Ani's Studio API. Vec preuzete podatke ili izravne vanjske SimLab/WebXR/video adrese ne moze opozvati; te platforme trebaju vlastita pravila pristupa. Vec ucitana stranica moze zadrzati ranije primljeni sadrzaj do ponovnog dohvata.

Provjere:
- npm run vr:expiry:test: 24 SQL provjere stvarne migracije u privremenom Postgres 17 kontejneru bez mreze i portova. Anon/nonadmin zabrana obnove, admin izdavanje i obnova, tocno mjesec dana, NULL/istek, svi javni RPC-i, odsutnost PII, nepovezani projekt i kalendarski rubni slucajevi prolaze. Kontejner je uklonjen nakon testa.
- npm run build i npm run lint prolaze. Postojeca PostCSS from-option napomena i prazan vendor-supabase chunk odnose se na lokalni build bez Supabase varijabli.
- npm run routing:test prolazi: 41 obrazac/205 varijanti, bez promjene vercel.json.
- Stvarni in-app preglednik i lokalni sinteticni API: neukljucena poveznica s onemogucenim kopiranjem; ukljucivanje s datumom; aktivan klijentski prikaz; istekla poruka bez VR sadrzaja; onemoguceno kopiranje istekle poveznice; vidljiva greska neuspjele obnove; uspjesan ponovni pokusaj i ponovo dostupan klijentski prikaz. Nisu stvarani ili mijenjani produkcijski testni zapisi. Kopiranje u sistemski medjuspremnik nije posebno izvrsavano u ovom pregledu.

Status: pripremljeno za pregled prije pusha, objave i primjene migracije prema ranijem zahtjevu vlasnice. Nema produkcijskog upisa ni primijenjene migracije. Nakon odobrenja prvo primijeniti pregledanu migraciju uz istu filename verziju, zatim objaviti frontend i provjeriti produkciju bez stvaranja novih poslovnih testnih zapisa.

Supabase Pro odnosi se na dodatnu zastitu kompromitiranih lozinki, prema https://supabase.com/docs/guides/auth/password-security. Ova VR implementacija ne zahtijeva nadogradnju plana.
