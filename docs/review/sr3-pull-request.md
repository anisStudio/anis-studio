# 01-SR2: sigurnost javnih upita i privatne LRC fotografije

Portfolio Storage dopuštao je izmjene svim prijavljenim korisnicima, a javni prekidači odjela nisu dosljedno sprječavali serverske upise. Promjena ograničava portfolio mutacije na administratore i provodi postojeće prekidače za Ani's LRC, Ani's Interijere i Ani's Web Atelier. Postojeći poslovni zapisi i ON vrijednosti ostaju sačuvani.

LRC obrazac sada stvarno šalje do pet privatnih referentnih fotografija uz upit (JPG/PNG/WebP, do 10 MB svaka). Prijenos prethodi atomskom spremanju upita i metapodataka. Greška zadržava tekst i odabir; retry ključ sprječava duplikate nakon izgubljene potvrde. Administrator fotografije otvara preko kratkotrajnih potpisanih poveznica. Pripremljeno je servisno čišćenje napuštenih prijenosa.

Obrasci više ne prijavljuju lažan uspjeh bez konfiguriranog backend sustava. Interijeri prilozi koriste postojeći upload token i ukupni limit deset datoteka. Dodani su razumljiva 404 stranica, sinkronizacija HTML jezika i upravljanje fokusom u LRC modalu. Ciljane nadogradnje ovisnosti uklanjaju prijavljene ranjivosti; odobreni vizualni identitet, cijene i webshop nisu mijenjani.

## Provjera

- TypeScript, build sa sintetičkom Supabase konfiguracijom i ESLint: prošlo.
- Postojeće relevantne regresije: 26 skupina; SQL: 208 tvrdnji i dva konkurentna scenarija.
- Browser regresije: 44/44; zasebno provjeren prekid trećeg photo uploada i izgubljena potvrda uz očuvanje pet odabira.
- Stvarni lokalni Supabase Storage HTTP: 46/46, uključujući privatnost, multipart, admin signed URL, max 5/10 MB, idempotenciju, čišćenje i zaštitu rollbacka.
- Runtime provjere obrazaca: 24 tvrdnje; servisno čišćenje odbija javne pozive.
- Npm audit ukupno i produkcija: 0 na pregledanom lockfileu.

## Integracija i migracije

Ovaj PR sam po sebi ne daje odobrenje za produkcijsku primjenu. Ne mergeati prije dogovorenog redoslijeda:

1. Prvo objaviti mali kompatibilni Interijeri patch iz docs/review/interiors-upload-compat.patch uz stari LRC obrazac.
2. Primijeniti nove migracije redom: 20261128212909_sr2_portfolio_storage_admin.sql → 20261128212911_sr2_department_intake_guards.sql → 20261129175532_lrc_inquiry_private_photos.sql. Ne pokretati legacy setup skripte i ne mijenjati tri ON prekidača.
3. Objaviti završni frontend; objaviti cleanup-lrc-inquiry-photos i pripremiti dnevni servisni poziv kroz Cron/Vault.
4. Provjeriti privatnih pet fotografija od klijenta do admina, kontakt, Interijeri, Web Atelier i postojeće podatke s posebno odobrenim sintetičkim unosima.

Prednost pri povratu ima mali popravak unaprijed. Zadržati prihvaćene privatne fotografije i kompatibilne Interijeri putanje. SR2-only emergency rollback namjerno se zaustavlja ako je instalirana treća migracija; ne koristiti CASCADE.

HTTP status nepoznate SPA rute i dalje je 200 zbog postojećeg Vercel catchalla. Stvarna e-mail dostava nije testirana. Lokalni vizualni portal koristi sintetičke podatke. Produkcija nije mijenjana tijekom pripreme.

## Odobrena produkcijska integracija

Vlasnica je zasebno izričito odobrila merge, migracije, produkcijsku objavu, dnevno čišćenje i kontroliranu provjeru sintetičkim podacima bez e-mailova i rezervacija. PR #8 je prethodno objavljen; tri glavne migracije su primijenjene. Dodatna maintenance migracija 20261129210030_lrc_photo_cleanup_schedule.sql postavlja dnevni Cron/Vault poziv. Edge handler koristi token ograničen na cleanup endpoint, generiran u Vaultu bez dohvata postojećih API tajni. verify_jwt=false prati vlastitu autorizaciju handlera; javni pozivi vraćaju 403. Prvi poziv preko pg_net prošao je; prihvaćene fotografije nikad nisu kandidati automatskog čišćenja. Završna objava ovog PR-a i produkcijska provjera slijede nakon uspješnog previewa ažuriranog commita.

### Završna zaštita dnevnog poziva

Migracija 20261129210855_lrc_cleanup_network_privileges.sql zadržava trajni token isključivo u Vaultu: dnevni zahtjev nosi samo HMAC potpis vezan uz cleanup i vremensku oznaku, valjan najviše dvije minute. Svježi potpis prolazi, pogrešan ili istekao se odbija. Supabase upravlja zadanim SQL grantovima svoje net sheme, pa se ne oslanjamo na njihovo oduzimanje; net nije izložen javnom PostgREST API-ju. U redu zahtjeva nema trajnog ključa, a potpis ne daje pristup podacima ili drugim servisima. Trenutačno su primijenjene tri glavne i dvije maintenance migracije.
