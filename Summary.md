# Summary — Madhouse (Darts-App)

## Ziel
Eigene Darts-App für die täglichen Sessions im Geschäft, als Ersatz für Pro Darts. Android-Geräte, Spielerprofile
und Statistiken geräteübergreifend über Supabase. Einfach, übersichtlich, dark, mit Pub-Caller-Stimme und Easter Eggs.

## Stand (2026-12-08)
- v1 gebaut: X01, Cricket, Shanghai, Around the Clock, Elimination; Profile, Cloud-Sync, Statistiken, Stimme, PWA.
- Getestet: Spiellogik (`test/engine.test.mjs`), App-Ablauf mit DOM-Stub (`test/smoke.mjs`), SQL-Schema auf lokalem Postgres.
- Als native Android-App verpackt (Capacitor 9), signierte `Madhouse.apk` gebaut. Web-Dateien liegen jetzt in `www/`.
- Screens in Headless-Chromium gerendert und Layout geprüft (Skript liest `www/` direkt, kein Server). Neues Icon (`tools/icon.py install`): Nahaufnahme Doppel-1 mit Dart.
- **Noch offen: nie auf einem echten Gerät gelaufen** — Stimme und Installation auf Android prüfen.
- Supabase-Projekt verbunden (URL + publishable Key fest in `www/js/config.js`), Schema läuft; Verbindung per Lesezugriff geprüft, Schreibweg (Profil anlegen, Sync) noch nicht gegen die echte DB getestet.

### v1.4 (2026-12-08)
- Spieler werden nur noch unter *Players* angelegt; Setup hat „Add player“ (Liste der nicht gewählten), Reihenfolge per Pfeile, Random = Auslosung beim Start.
- Setup zeigt nur die wichtigsten Optionen, Rest unter *Advanced* (`OPTS`, 4. Feld = advanced).
- Ansage: nur Zahlen, Stimmung nach Punktzahl (<10, <40, <80, <140, darüber), Bust = Ton „dööö-dum“. Echte Caller-Stimme: mp3-Clips in `www/voice/` + Schlüssel in `voice/index.json` (noch leer → TTS).
- Checkout: bis zu zwei Wege (`checkout()` liefert Array).
- Elimination: Sticker mit der nötigen Zahl auf den Karten der Gegner; Option `when` = `visit` (nach 3 Darts) / `dart` (jeder Dart).
- Cricket: Zahlen horizontal, Spieler vertikal, kein Scrollen.
- Stats: mehrere Spieler wählbar → Vergleichstabelle + Radar (X01).
- Nach dem Spiel: Rematch / Game stats / Back to menu.
- Supabase-Felder in Settings unter *Advanced* eingeklappt.
- Zwei APKs: `Madhouse.apk` (leer) und `Madhouse-Team.apk` (`CONFIG.seed`, inzwischen entfernt). Team-Build: seed in `www/js/config.js` füllen, bauen, wieder leeren.

### v1.5 (2026-12-08)
- Kein Scrollen mehr: `#app` ist fix so hoch wie der Bildschirm, nur `main` (lange Listen/Stats) und im Notfall `.board` scrollen; Tasten etwas kleiner.
- Settings → *Players in game*: `tiles` oder `list` (`settings.layout`, `cards()` in app.js).
- Cricket aufsteigend (15 … 20, Bull) in Tabelle und Tastenfeld; neue Option *Hits to close* (1–3).
- Elimination: *Puppy protection* (Scores bis N können nicht eliminiert werden).
- Checkout-Wege jetzt auch bei Straight out, grösser und mit Label „Checkout“.

### v1.6 (2026-12-08)
- Listenansicht ist Standard; feste Spalten (Name | letzte Darts | Sticker | Score) mit dezenten Trennlinien.
- Cricket: kleinere Marks, Kopfzeile mit den Zahlen bleibt stehen (sticky), nur die Spielerzeilen scrollen; dezente Spaltenstreifen.
- Shanghai / Around the Clock: alle Tasten gleich hoch.
- Stimme: offen. Geräte-TTS reicht nicht; Plan = vorab generierte Clips in `www/voice/` (ElevenLabs Free oder echte Aufnahme).

### v1.7 (2026-12-09)
- Sync: in der Cloud gelöschte Resultate verschwinden auch lokal (Stats-Reset per SQL in Supabase wirkt auf allen Geräten).

### v1.8 (2026-12-09)
- Caller-Stimme: 176 Clips in `www/voice/` (ElevenLabs, Stimme „Darts Announcer“, Modell `eleven_v3` mit Stimmungs-Tags). Stufen: 0 / 1–19 / 20–39 / 40–59 / 60–79 / 80–99 / 100–139 / 140–179 / 180. `26` und `26b` werden zufällig gewählt.
- Überworfen: `voice/bust.mp3` (synthetisch, Oktavsprung abwärts mit Bass-Schlag) statt WebAudio.
- Unmögliche Scores (163, 166, 169, 172, 173, 175, 176, 178, 179) haben keinen Clip. Cricket-Marks, Around the Clock und „X eliminated“ laufen weiter über Geräte-TTS.

### v1.9 (2026-12-09)
- Cricket: *Hits to close* in den einfachen Settings; unter Advanced sechs Zahlen frei wählbar (`cfg.fields`, Bull ist immer dabei), „Random six“ füllt zufällig vor.
- Elimination zählt standardmässig von der Zielzahl auf 0 herunter (`cfg.count`: `down`/`up`, nur Anzeige – intern wird weiter hochgezählt).
- Vergleichsfarben neu (Cyan, Magenta, Grün, Orange, Violett, Weiss) plus Strichmuster im Radar.
- Fix: Stats-Seite wurde bei vielen Spielern zusammengequetscht (`main > * { flex-shrink: 0 }`).

### v1.10 (2026-12-09)
- Stimme komplett: Clips auch für Cricket (`marks1`–`marks9`), Around the Clock (`hits1`–`hits3`) und `eliminated` (ohne Namen, nach der Zahl abgespielt).
- Players-Seite: zwei Buttons *Create player* / *Load player* mit Pop-up; beim Erstellen Wahl zwischen *Cloud profile* (Passwort) und *This device only*. Fehler erscheinen im Pop-up.
- Cloud-Verbindung ist fest eingebaut (`CONFIG` überschreibt gespeicherte Werte), die Einstellung dafür ist entfernt.

### v1.11 (2026-12-09)
- Caller-Abschnitt aus den Settings entfernt; Stimme an/aus nur noch über das Lautsprecher-Symbol im Spiel.

### v1.12 (2026-12-09)
- Elimination: neue Ansage „Player eliminated!“ in zwei Aufnahmen (`eliminated`, `eliminatedb`, zufällig). Regel: gibt es zu einem Clip `<key>b`, wird zufällig gewählt.

### v1.13 (2026-12-09)
- Settings → *Cloud sync* On/Off (`settings.sync`). Off pausiert nur: Cloud-Spieler bleiben, Resultate stauen sich lokal (`synced` fehlt) und gehen beim Einschalten hoch. Solange aus: kein Laden/Erstellen von Cloud-Profilen.
- Players-Liste: Stempel „N not synced“ bei Cloud-Spielern mit noch nicht hochgeladenen Resultaten.

### v1.14 (2026-12-09)
- **Training** (Home → Training, `js/training.js`, in `MODES` gemischt, Flag `training`). `prepare(cfg, nPlayers)` legt alles Zufällige beim Start fest, damit `replay()` stabil bleibt.
  - *Doubles*: Set Key five (D1, D8, D10, D16, D20), All 21 oder My set (eigene Auswahl, bleibt gespeichert); Reihenfolge fix/zufällig; bis Treffer (Rennen) oder 3/6/9 Darts pro Doppel.
  - *50 Checkout*: Rest 50, erster Dart aufs Bull, danach Double out. 5/10/20 Versuche, max. 3/6/9 Darts; Rest standardmässig versteckt (Kopfrechnen).
  - *Checkout Quiz*: ohne Darts. Startscore + simulierter Wurf → „What is left?“, danach „Best finish?“ mit je drei Antworten; Zeit pro Antwort wird gemessen. Jeder Spieler hat eigene Fragen.
- Stats: Zeitraum 7 / 30 / 90 Tage / All time (gilt für die ganze Seite). Trainings haben eigene Kennzahlen (Doubles: Quote pro Doppel, schwächstes zuerst) und zählen nicht in „All games“.
- Easter Egg „Doppel-Training“ startet jetzt das Doubles-Training.

### v1.15 (2026-12-09)
- Fünf weitere Trainings. `finish(o)` in `training.js` ist die gemeinsame Engine für alle Finish-Drills (50 Checkout, Checkout, 121).
  - *Checkout*: zufällige Finishes aus 2–40 / 41–80 / 81–120 / 121–170, Double out, 3/6/9 Darts pro Versuch.
  - *121*: 121 in 9 Darts (6/12 wählbar); geschafft → +1, verfehlt → −1 (nie unter 121). Kennzahl: höchstes Finish.
  - *Score*: 5/10/20 Aufnahmen nur scoren; Average und 100+.
  - *Bob's 27*: Start 27, je 3 Darts auf D1–D20 + Bull; Treffer + Doppelwert, keine Treffer − Doppelwert; bei ≤ 0 raus (abschaltbar).
  - *Target*: eine Zahl (20/19/18/17/Bull), zählt Marks oder nur Trebles.
- `MODES[x].player(cfg, i)` bekommt neu den Spieler-Index.

### v1.16 (2026-12-09)
- Training *Numbers* (ohne Darts, gleiche Engine wie das Checkout Quiz, Flag `quiz`): „What is T17 worth?“ und umgekehrt „Which double scores 36?“, je drei Antworten. Einstellbar: Doubles / Trebles / beide, Fragerichtung, 10/20/30 Fragen.

### v1.17 (2026-12-09)
- **Warm-up** (Home, neben Training): Einwerfen (Score, 3/5/10 Aufnahmen) → 50 Checkout (5/10 Versuche). `MODES.warmup.steps(cfg)` liefert die Schritte; `db.game.chain` hält die restlichen, `finish()` startet den nächsten. Resultate tragen `stats.warm`; Schlussbild zeigt heutige Werte neben „usual“ (Schnitt früherer Warm-ups).

### v1.18 (2026-12-09)
- Players: Tippen auf einen Spieler öffnet ein Fenster mit *Add password* (nur lokale), *Reset statistics* und *Remove from this device*. Reset löscht bei Cloud-Profilen über die neue SQL-Funktion `reset_results(p_id, p_token)` (in `supabase/schema.sql`, muss einmal im Supabase SQL Editor ausgeführt werden); andere Geräte räumen beim nächsten Sync auf.

### v1.19 (2026-12-09)
- Elimination (Listen-Layout): echte Tabelle mit Spaltenköpfen Player / Last visit / To kill / Left, gestreifte Spalten; aktive Zeile nur noch mit Akzentbalken links + farbigem Namen, kein Glow mehr über den Spalten. `reset_results` ist in Supabase ausgeführt.

### v1.20 (2026-12-09)
- Cricket: Spalten stärker gestreift + Trennlinien; aktive Zeile ist nur noch ein Rahmen mit hervorgehobenem Namen statt einer Füllung, damit die Spalten durchgehend lesbar bleiben. (v1.19 war ein Missverständnis – gemeint war Cricket; die Elimination-Tabelle bleibt vorerst.)

### v1.21 (2026-12-09)
- Elimination: Standard ist neu *Eliminate: Every dart* (vorher nach 3 Darts).

### v1.22 (2026-12-09) – Vorbereitung Play Store
- Players → *Load player* → unscheinbarer Link *Load a group* (wechselt das Pop-up, v1.23): Zeilen `Name,Passwort` (auch `;` oder Tab). Lädt nur bestehende Cloud-Profile, legt nie neue an; nicht gefundene werden in der Fehlermeldung aufgelistet, der Rest wird geladen.
- Team-APK und `seed` entfernt (ersetzt durch den Import; keine Passwörter mehr im Code).
- Spieler-Fenster: *Delete cloud profile* (SQL-Funktion `delete_player`). Öffentliche Seiten in `docs/` für GitHub Pages: `privacy.html`, `delete.html` (Konto löschen ohne App). In `privacy.html` noch `CONTACT_NAME` / `CONTACT_EMAIL` ersetzen; danach `SITE` in `www/js/config.js` setzen.
- Update-Hinweis: Tabelle `app_config` (`min_build`, `latest_build`, `message`). App-Build (`BUILD` in config.js = `versionCode`) < `min_build` → blockierendes Fenster mit Play-Store-Link; < `latest_build` → Hinweis-Toast.
- Signatur: Passwörter in `android/keystore.properties`, Keystore + Properties in `.gitignore` (nie committen, separat sichern). Play-Store-Datei: `npm run aab` → `android/app/build/outputs/bundle/release/app-release.aab`.

### v1.24 (2026-12-09)
- `SITE` = `https://sgeisser1.github.io/madhouse-darts/` (GitHub Pages aus `docs/`); Settings zeigt unten den Link *Privacy policy*. Signatur-Backup liegt bei Stephan (nicht im Repo).

### v1.25 (2026-12-10)
- X01: unter dem Namen steht pro Spieler die Anzahl geworfener Darts im laufenden Leg (`st.legDarts`).

### Automatisierung (2026-12-10)
- Eine Versionsnummer: `BUILD` in `www/js/config.js`; `build.gradle` liest sie als `versionCode`, `versionName` = `1.<BUILD-1>`.
- `.github/workflows/release.yml`: bei Push auf `main` → Tests, signierter Build, GitHub-Release `build-N` mit `Madhouse.apk`/`.aab`; mit Play-Secret zusätzlich Upload in den internen Test (`tools/play-upload.mjs`, ohne Fremd-Action).
- `.github/workflows/database.yml`: führt `supabase/schema.sql` aus, wenn sich `supabase/` ändert (Datei muss beliebig oft ausführbar bleiben).
- Secrets (GitHub → Settings → Secrets and variables → Actions): `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_PASSWORD`, `PLAY_SERVICE_ACCOUNT_JSON`, `SUPABASE_DB_URL` (Session-Pooler-Adresse). Ohne Secret wird der jeweilige Schritt übersprungen.

## Entscheidungen
- **Zwei Designs**: „Retro neon“ (Standard, Wunsch Stephan nach Neon-Referenzbildern; Schriften Tilt Neon + Monoton) und „Classic“ (Design v2, bleibt als Reserve). Umschalten unter Settings → Design; technisch `data-theme` am `<html>`, Neon-Regeln am Ende von `style.css`. Icon ebenfalls in beiden Stilen: `python3 tools/icon.py install [neon|board|classic]` (neon = Schriftzug MAD/HOUSE als Leuchtreklame, von Stephan gewählt; board und classic = Dartboard-Nahaufnahme, Reserve).
- **Heatmap** (Stats → X01): zählt nur reine Scoring-Darts aus X01, d.h. geworfen bei Rest > 170. Darunter wird gestellt oder aufs Doppel gezielt, das würde das Bild verfälschen (Vorgabe Stephan). Pro Spiel gespeichert als `stats.board`; Checkout-Felder separat als `stats.fin` („Favourite finishes“). Spiele vor Version 1.3 haben diese Daten nicht.
- **Design v2** (Wunsch Stephan: farbiger, übersichtlicher, „episch“): Schrift Barlow Condensed (gebündelt in `www/fonts`), Farbrollen fix: Amber = Marke/am Zug/Start, Blau = Double, Violett = Triple, Rot = Undo/Quit, Grün = gewonnen/geschlossen. Eingabefeld zeigt nur, was der Modus braucht (Cricket: 15–20 + Bull; Shanghai/Around the Clock: nur Single/Double/Triple der Zielzahl).
- **Name: Madhouse** (Spitzname für Doppel-1; von Stephan gewählt, vorher Arbeitstitel „Oche“). App-Kennung `app.madhouse.darts`.
- **APK statt PWA** (Wunsch Stephan, alles gratis): Vanilla-JS-Web-App in `www/`, per Capacitor als APK verpackt, Sideload ohne Play Store. Kein Hosting nötig.
- **Signatur**: fester Schlüssel `android/madhouse.keystore` (Passwort in `android/keystore.properties`, beides nicht im Git), damit Updates über die installierte App gehen. Nur für Sideload gedacht.
- **Native Plugins** über `Capacitor.nativePromise` (kein Bundler): TextToSpeech (WebView hat keine Sprachausgabe), KeepAwake.
- **Event Sourcing**: Ein Spiel ist nur die Liste der Darts; der Zustand wird per `replay()` berechnet. Undo = letzten Dart entfernen.
- **Local-first**: Alles in localStorage, Sync zu Supabase wenn konfiguriert. Spiel läuft auch offline.
- **Supabase ohne SDK**: direkte REST-Aufrufe. Schreiben nur über SQL-Funktionen (`register_player`, `login_player`, `save_results`), Passwort bcrypt-gehasht, Token pro Spieler. Tabelle `results` ist öffentlich lesbar.
- **Eingabe pro Dart** (nicht pro Aufnahme): nötig für Checkout-Quote, Doppel-Versuche, Cricket.
- **Zufällige Reihenfolge**: Fisher-Yates mit `crypto.getRandomValues` und Rejection Sampling (kein Modulo-Bias).
- **Elimination**: hochzählen bis Zielzahl; wer am Ende der Aufnahme exakt den Stand eines Gegners trifft, setzt ihn auf 0. Die nötigen Zahlen stehen immer über dem Eingabefeld.
- **Stimme**: Web Speech API mit en-GB-Stimme, Tonhöhe/Tempo je nach Score. Qualität hängt von der TTS-Engine des Geräts ab.

## Struktur
- alles unter `www/` · `js/engine.js` Spielregeln, Checkout-Vorschläge, Shuffle · `js/app.js` Screens und Aktionen · `js/store.js` Speicher + Sync
- `js/training.js` Trainings · `js/voice.js` Caller · `js/stats.js` Auswertungen + Charts · `js/config.js` Supabase-Zugang · `supabase/schema.sql` Datenbank

## Easter Eggs
- 9+ Darts aufs Doppel ohne Checkout → Vorschlag: weiterleiden, Doppel-Training oder abbrechen.
- 26 → „Bed and breakfast“; dreimal 26 in Folge → „Full English“. 69 → „Nice.“ 180 / Shanghai → Vollbild-Flash.
- Rest 2 bei Double out → „Welcome to the madhouse“.
- Spielstart nach 23 Uhr; Spielernamen Phil/Luke/Barney/MvG; fünf Niederlagen in Folge in den Stats.

## Key Takeaways
- Neue Spielmodi: Eintrag in `MODES` (engine.js) + `OPTS`, `BOARD`, `HINT`, `KEYS` (app.js) + `DETAIL`/`METRIC` (stats.js).
- Nach Änderungen in `www/`: `npm run apk`. Build-Umgebung hier: Android SDK von `dl.google.com` (Host musste in der Cloud-Umgebung freigegeben werden).

- CI-Diagnose: Schlägt "Release" fehl, schreibt der Schritt "Report failure" das Log-Ende als Annotation; lesbar per `gh api repos/sgeisser1/madhouse-darts/check-runs/<id>/annotations` (id aus `commits/<sha>/check-runs`).
- Icons/Splash-PNGs (`android/app/src/main/res`, `www/icons`) fehlten im Repo und sind nachgetragen; Release-Lauf ist grün, Release `build-26` existiert.

## v1.26 (2026-12-10)
- Drittes Design "Neon light" (`[data-theme=lite]`, Settings → Design): Neonfarben auf festen Flächen, Glow nur bei Titel und aktivem Spieler. Dart-Chips gefüllt (Double cyan, Triple pink), Checkout in eigener grün umrandeter Box, Cricket: geschlossene Felder grün hinterlegt, aktive Zeile mit gelbem Namensfeld, von allen geschlossene Zahlen durchgestrichen. Standard bleibt "Retro neon".

## v1.27 (2026-12-10)
- "Neon light" ist Standard, Cricket-Standard ist Cut-throat; bestehende Installationen werden einmalig umgestellt (`settings.v = 2` in `store.js`).
- Pad: unterste Zeile `0 | Double | Triple | Undo (klein, nur Icon)`, auch bei Cricket (25 dort über die ganze Breite). Statt Miss gibt es neben 26 (20·5·1) neu 29 (19·7·3), beide über `ACT.combo`.
- Elimination: Checkout-Wege im Hinweisfeld wie bei X01; bei "Every dart" wird "eliminated" sofort beim Wurf angesagt (`throwDarts` vergleicht die Deaths vor/nach jedem Dart), am Ende der Aufnahme nicht nochmals.

## v1.28 (2026-12-10)
- Pad: 26 links, 29 rechts; die 0 (Miss) ist in "Neon light" grau wie ein Miss-Chip.

## v1.29 (2026-12-11)
- Führung: grüne Krone neben dem Namen des Führenden in allen Modi (`LEAD`/`leader()` in `app.js`; bei Gleichstand keine Krone; verglichen wird der aktuelle Stand, nicht bei gleicher Anzahl Aufnahmen).
- Viertes Design "Minimal" (`[data-theme=mono]`): schwarz/weiss, Systemschrift statt Condensed, Werfer als invertierte weisse Zeile, je ein heller Ton für Double/Triple/geschlossen.
- Statistik: Engine speichert pro Zahl `stats.num = {zahl: [treffer, darts]}` (Shanghai, Around the Clock, Cricket), Ring-Zähler `h1/h2/h3`, Cricket-Runden (`r5/r7/r9/blank/best`), Elimination `turns/board/busts`. Neue Kacheln und Diagramme pro Modus über `CHARTS` in `stats.js`; nach dem Spiel Tabelle pro Zahl und Spieler (`numTable`). Alte Resultate haben diese Daten nicht.

## v1.30 (2026-12-11)
- "Minimal" ist Standard (einmalige Umstellung bestehender Installationen, `settings.v = 3`).
- Führender: statt Krone sind Name und Punktzahl grün (Klasse `lead`; dunkelgrün auf gefülltem Werfer-Feld).
- Shanghai-Diagramm "Darts in per round" nach Zahl sortiert (1–7), `fieldRates` Option `sort: false`.

## v1.31 (2026-12-11)
- Stats-Tab: beim Spielervergleich zusätzlich Tabelle pro Zahl (`numCompare`: Shanghai, Cricket, Around the Clock). Diagramme ohne Daten zeigen einen Hinweis statt nichts ("counted from games played with build 30 or newer").

## v1.32 (2026-12-11)
- Neues App-Icon im Minimal-Stil: schwarzer Grund, weisser Double-Ring, Bull, das Feld der 1 in Mint hervorgehoben (Double 1 = Madhouse). Quelle `www/icons/icon.svg`; Launcher-Icons, Web-Icons und Splash daraus neu gerendert, Hintergrund #000000.

## v1.33 (2026-12-11)
- App-Icon neu (Wahl des Nutzers nach mehreren Runden, Variante "T7"): drei Darts von hinten, zwei in gedämpftem Grün, der weisse vorne; jeder Flight ist ein M. Quelle `www/icons/icon.svg`.

## v1.34 (2026-12-11)
- Cricket board: darts thrown per player under the name (dart icon + count, from `p.st.darts`); points per number inside the cell (`p.got[n]`, red = taken in cut-throat, green = scored in standard).
- Cricket pad: Miss as big as the bull, left of it; bottom row Double | Triple | small undo (12-column grid, `.pad.wide`).
- Fix: active Double/Triple was unreadable in the Minimal design.

## v1.35 (2026-12-11)
- Cricket stats: table "By hits to close" (1/2/3 hits, from `stats.cfg.hits`): games, wins, fastest/average win in darts, most points scored (standard), dealt and taken (cut-throat). Points use new counters `st.got`/`st.gave` (build 36+); darts work for old games too. "Darts thrown" tile added.

## v1.36 (2026-12-11)
- Cricket "By hits to close" table also in the player comparison (one table per category, one column per player).
- Both neon designs (Neon light, Retro neon) removed incl. fonts; only Minimal and Classic remain, old settings fall back to Minimal.
- "Mad" in the title tinted in the icon green (`#7fb894`); docs pages (privacy, delete, index) restyled black/white to match Minimal.

## v1.37 (2026-12-12)
- New tab "Records" (`records()` in stats.js, `RECORDS` list): per category the best game of each player on the device, top three with gold/silver/bronze. Categories: highest visit, highest checkout (double out), fewest darts per X01 start, best game average, most 180s, fastest Cricket win (3 hits), best MPR, Shanghai score, fastest Around the Clock, most eliminations, 121 finish, Bob's 27. Empty categories are hidden.

## v1.38 (2026-12-15)
- Long press on Miss/0 (450 ms, all modes): the rest of the visit is filled with misses.
- Around the Clock: "skip ahead" on by default (one-time migration `settings.v = 4`); Advanced → "Highest number" (`cfg.top`, 1–20, default 20).
- X01: visit total next to the last darts; pad row is now `25 | Miss (wide) | 26 | 29`, bottom `Double | Triple | undo`.
- Stats comparison (Shanghai, Around the Clock, Cricket): thin bars per number in the players' colours with the value, below the table; ATC bars sorted by number.

## v1.39 (2026-12-15)
- X01: visit total centred under the last three darts (variant A).
- Stats comparison bars: separator line between numbers, values right-aligned in the player's colour (variant A).

## v1.40 (2026-12-15)
- X01: last three darts always on one line (smaller chips, wider column), total centred below; a bust shows "bust".
- X01/Elimination pad row: `Miss | 26 | 29 | 25`; Settings → "Quick buttons": 26 and 29 each on or off (`settings.c26`, `settings.c29`, default on); the row re-balances (one button: Miss 4 | combo 3 | 25 3; none: Miss | 25).

## v1.42 (2026-12-17)
- Caller: up to 5 takes per call, picked at random, never the same take twice in a row. Files `<key>.mp3`, `<key>-2.mp3` … `<key>-5.mp3`; `voice/index.json` is now `{key: takes}` (old array format still read). `26b`/`eliminatedb` renamed to `-2`.
- Tone: low scores sometimes "hmm hmm" / throat clearing; from 100 on he goes nuts (screaming, laughing maniacally). For that the old take 1 of 100–180, gameshot, shanghai, marks7–9 and hits3 must be deleted before the run.
- Shanghai judged by marks in the round (`ev.marks` from the engine), not the raw score: 2–3 marks → `up<n>`, 4+ → `hype<n>` (extra clips, 3 takes each).

## v1.43 (2026-12-17)
- Second voice **Narrator** (Settings → Voice: Darts caller / Narrator, `settings.caller`): hushed nature-documentary narrator, an own voice from ElevenLabs Voice Design (style, no clone of a real person). Clips in `www/voice/narrator/`; a missing narrator clip falls back to the caller's.
- Humour: both voices have pools of remarks without numbers per score band (`r0`–`r8`, `rbust`, `rwin`), most lines for the low bands (narrator 40–45, caller ~30), plus `rfun`: anecdotes that fit any score (office, film crew, fake facts), used for a quarter of the remarks below 100. After the score a remark is played at random: narrator ~85 %, caller ~45 % below 40, 25 % mid, 50 % from 100.
- Caller = cheeky pub referee (mocks, goes nuts from 100). Narrator = deadly serious nature doc: animal comparisons, fake facts, the crew interrupting, loses all composure at big scores. On poor visits he also roasts the player with backhanded compliments ("Not the sharpest dart in the quiver").
- Texts in `tools/lines.mjs`, generator `tools/voice.mjs`: `NODE_USE_ENV_PROXY=1 [NARRATOR_ID=…] node tools/voice.mjs <caller|narrator> [keys] [--cost|--index]`.
- Narrator voice: ElevenLabs "Narrator" (`sYYMVISmZzKnPbYJXi9T`, Voice Design).

## v1.44 (2026-12-17)
- All clips generated (Creator month): caller ~1270 files in `www/voice/`, narrator ~1090 in `www/voice/narrator/`, together ~89 MB.
- Remarks are rare now and come at moments that deserve them: 180 (90 %), win (80 %), a player below 20 three visits running (70 %, roast), bust (50 %), 140+ (50 %), 0 (35 %), 100+ (30 %), otherwise 10 % (then 40 % of them an anecdote from `rfun`). After a remark the next three calls stay plain; the caller is at 80 % of the narrator's chances.
- Cricket table fills the free height (`height: min(100%, n × 90px + 32px)`, rows share it); only below 28 px per row the board scrolls. 6 players fit at 360×640 (32 px rows), 393×851 gives 54 px. From 5 players (`.many`) smaller name, dart count and marks.
- Generator: 4 requests at once, retries on 429/5xx.

## v1.45 (2026-12-17)
- Caller clears his throat less: takes with throat clearing / "hmm hmm" are marked in `index.json` (`_rare`, written by `tools/voice.mjs --index`) and play only 20 % of the time (before ~40 % on low scores); still twice as often as a remark.

## v1.46 (2026-12-18)
- Elimination stickers: red (`hot`) now means the gap can be thrown exactly with the darts left in this visit (`checkout(gap, dartsLeft, 'straight')`), grey dashed = not possible this visit. Before: red for any gap ≤ 60 in `dart` mode (wrong: 59 is no single dart, 100 with three darts was grey) and ≤ 60 × darts left in `visit` mode (wrong: e.g. 179).

## v1.47 (2026-12-18) — Kicker
- Zweite App im selben Wrapper: Schalter **Darts | Kicker** oben auf Play und Stats (`settings.sport`). Spieler, Cloud-Sync und Settings sind gemeinsam; im Kicker-Modus fällt der Records-Tab weg.
- Loggen (`www/js/kicker.js`): zwei Team-Felder mit Slots Back/Front (leerer Slot = allein → 1 v 1, 2 v 1, 2 v 2), Tore per Tasten 0 … Ziel (Goals to win 5/6/7/8/10, Standard 10), dann *Log 10 : 7*. Spieler bleiben stehen (Revanche), *Swap sides*, *Shuffle teams*. Letzte 5 Matches, antippen = löschen. 10:0 → Toast „Under the table“.
- Daten: gleiche `results`-Tabelle, `mode = 'kicker'`, eine Zeile pro Spieler; `stats` = `{teams, goals, names, team}`, also steckt das ganze Match in jeder Zeile. Keine Schemaänderung nötig, nur neue SQL-Funktion `delete_game` (jeder Mitspieler mit Token löscht das ganze Match, auf allen Geräten).
- Darts-Stats ignorieren Kicker-Zeilen (`MODES[r.mode]`-Check).
- Kicker-Stats: Rangliste nach Elo (Start 1000, Team = Mittel der Spieler, Tordifferenz skaliert ×0.75–1.25, immer über alle Zeit), Spieler-Kacheln (Win rate, Rating/Peak, Tore/Gegentore, Zu-Null, Streak), Form, Rating-Kurve, nach Format und Position, Partner, Gegner; bei 2 Spielern Head to head + zusammen; Best duos.
- Tests: `test/kicker.test.mjs`, Kicker-Ablauf im Smoke-Test.

## v1.48 (2026-12-19)
- Darts/Kicker-Umschalter klein oben rechts (Icons, aktive Seite mit Namen) auf Play, Stats und Records; ersetzt die Pille „Cloud sync on/off“ (Sync-Status nur noch in Settings). Darunter wechselt das ganze Menü, die Leiste unten bleibt (Records jetzt auch für Kicker).
- Records neu: oben *This week* (Darts: Games, Most wins, 180s, Highest visit, Best checkout, Best average; Kicker: Matches, Most wins, Best win rate, Climber = Rating-Gewinn, On a run, To nil), darunter *All-time* kompakt: pro Kategorie Gold gross, Silber/Bronze in einer Zeile, Rekorde der letzten 7 Tage mit „new“. Renderer `recordList()` in stats.js, `total`-Kategorien (laufende Zahlen) ohne Datum.
- Kicker-Rekorde: Highest rating (Peak), Longest win streak, Most wins to nil, Best win rate (10+), Biggest upset (Sieg mit kleinster Elo-Chance), Best duo (5+), Most matches.
- Settings in Abschnitte *General* (Design, Cloud sync), *Darts* (Players in game, Quick buttons, Voice), *Kicker* (Goals to win, vorher auf der Kicker-Play-Seite).
- Neues Kicker-Icon: Figur an der Stange.

## v1.49 (2026-12-19)
- Neue Icons im Darts | Kicker-Umschalter aus offenen Iconsets (eigene Zeichnungen waren zu klobig): Kicker = Fluent UI `sport-soccer-24-regular` (MIT). Darts wählbar unter Settings → Darts → Icon (`settings.dicon`): *Dart* = Hugeicons `dart` (MIT, Standard) oder *Target* = Tabler `target-arrow` (MIT). Fremd-Icons tragen `class="ext"` (eigene Füllung/Strich statt App-CSS). Quelle zum Suchen weiterer Icons: npm-Pakete `@iconify-json/<set>`.

## v1.50 (2026-12-19)
- Darts-Icon *Dart* ist jetzt der gefüllte Pfeil von game-icons.net (CC BY 3.0, Hinweis unten in Settings) statt Hugeicons; *Target* (Tabler) bleibt als Alternative.

## v1.51 (2026-12-19) — Kicker einfacher loggen
- Runder Tausch-Knopf am Aussenrand zwischen Back und Front jedes Teams (`kmove`); Namen lassen sich auch per Drag & Drop auf einen anderen Platz ziehen, auch ins andere Team (Pointer-Events, `kdrag()` in app.js; der Klick nach dem Loslassen wird geschluckt).
- Ein Tipp reicht fürs Resultat: Tore des Verlierers tippen, das andere Team bekommt automatisch die Siegzahl (falls noch leer).
- Stats *By position*: Einzelspieler als „Solo vs 1“ bzw. „Solo vs 2“ getrennt von Back/Front.

## v1.52 (2026-12-19)
- Settings → Kicker → *Change positions*: *Swap button* (Standard) oder *Drag and drop* (`settings.kswap`). Im Drag-Modus fällt der Knopf weg, nur dann blockieren die Namensfelder das Scrollen.
- Kicker wird eher nachträglich geloggt (fertiges Resultat), nicht live mitgezählt.

## Release build 52 (2026-12-19)
- Kicker-Branch nach `main` gebracht → Workflow baut und veröffentlicht. Neu: `RELEASE_NOTES.md` (kurz, englisch, neueste oben, Abschnitt `## Build N · v1.x`); der Workflow nimmt den Abschnitt des aktuellen Builds als Text des GitHub-Releases. Bei jedem Release ergänzen.

## v1.52 / Build 53 (2026-12-19) — Feedback
- Settings → General → *Feedback mode*: Long-Press (700 ms) irgendwo → Pille *Give feedback* → Formular (Bug/Idea/Other, Text, Absender oder Anonymous). Kontext: View + gedrücktes Element.
- Identität: zufällige Geräte-ID pro Installation (`madhouse.device`), kein Login. *My feedback* zeigt die eigenen Threads als Chat; roter Punkt bei neuer Antwort.
- DB: Tabellen `feedback`, `feedback_messages` (RLS, kein anon-Zugriff); RPCs `send_feedback`, `reply_feedback`, `my_feedback` prüfen die Geräte-ID.
- Claude liest/antwortet mit `tools/feedback.mjs` (Secret-Key nur über Proxy). Feedback wird nicht blind umgesetzt: Stephan entscheidet.

## Release build 53 (2026-12-19)
- App-Release ok. **Behoben:** Secret `SUPABASE_DB_URL` (Session-Pooler-URI) gesetzt, Migration läuft; Passwort darf keine Sonderzeichen wie `@` enthalten (sonst bricht die URI und das Log zeigt Teile davon). Vorher: Der Database-Workflow überspringt die Migration, weil das Repo-Secret `SUPABASE_DB_URL` fehlt (schon seit Dezember 10). Darum fehlen live `delete_game` (Build 52) und die Feedback-Tabellen/RPCs. Lösung: Secret setzen und Workflow neu starten, oder `supabase/schema.sql` im Supabase SQL Editor ausführen.
- Secret-Key (`sb_secret_…`) liegt als Network-Secret in der Claude-Umgebung; `service_role` braucht explizite Grants (neue Supabase-Projekte vergeben sie nicht automatisch).

## v1.53 / Build 54 (2026-12-19) — Neues App-Icon
- Nach 3 Runden (A–F, G–Z, P1–P12) gewählt: **P2 mit Dart** – Kreis diagonal geteilt, oben links Dartscheibe (Ringe weiss/grün, Bull mint), unten rechts Kicker-Ball (Fluent), Dart (game-icons) kommt von oben links, Spitze knapp ausserhalb der Mitte; schwarzer Spalt um den Pfeil (Ringe setzen aus, wie Tabler „target-arrow“). Steht für Darts + Kicker in einer App.
- Quelle `www/icons/icon.svg`; daraus Launcher-Icons (eckig, rund, adaptiver Vordergrund ×0.62 in der Safe Zone), Web-Icons und alle Splash-Screens (Logo 32 % der kürzeren Seite) neu gerendert.

## v1.54 / Build 55 (2026-12-19) — Darts-Rating (Elo)
- Neues Modul `www/js/elo.js`. Zählt X01 und Cricket (kein Training, kein Warm-up, ab 2 Spielern), rückwirkend aus allen Resultaten, Start 1000.
- Spiel → Duelle: Sieger schlägt alle (volles Gewicht); die anderen untereinander mit halbem Gewicht. Je Duell K/(Spieler−1), K = 24, in den ersten 10 Spielen 48.
- X01-Plätze hinter dem Sieger (Stephans Vorgabe): Legs zuerst, dann **wie viele Darts man mit dem gewählten Ausstieg mindestens noch braucht** (`dartsToFinish`, exakt per DP bis 1001 für straight/double/master). Bei Double out sind 40 und 2 je 1 Dart (gleichauf), 60 braucht 2, 169 braucht 4. Gleich viele Darts = gleichauf. Neu wird `left` im Resultat gespeichert; ältere Einzel-Leg-Spiele: Start − Punkte. Cricket: Punkte, dann Marks.
- Anzeige: Setup zeigt Rating und Siegchance (10^(R/400) anteilig), Resultat zeigt neues Rating und ±, Stats: Rating-Kachel, Kurve, House table nach Rating; Records: *Climber*. Rating-Kurve (`chart`) liegt jetzt in stats.js und dient Darts und Kicker.

## v1.55 / Build 56 (2026-12-19) — Kicker: Prognose, faire Teams, mehr Logging
- Entwurf 1 gewählt (Stephan), mit dem Team-Tausch zwischen den Scores: oben Siegchance als Balken Blau/Rot, Rating unter jedem Namen, Team-Schnitt „Ø“ im Kopf, runder ⇄-Knopf zwischen den Scores (`kswap`, ersetzt „Swap sides“). Unten *Random teams* und *Fair teams*.
- Fair: alle Aufteilungen (Permutationen) durchrechnen, zufällig eine nehmen, die höchstens 3 Prozentpunkte unfairer ist als die fairste (sonst immer dieselben Paare). `K.forecast()`, `K.fair()`.
- Logging pro Resultat-Zeile zusätzlich: `slots` (alle 4 Plätze), `pos` (back/front/solo; Solo-Spieler spielen beide Stangen, darum ohne Platz: in `slots` immer an erster Stelle des Teams), `color` (blue/red), `rating` (vorher), `ratings` (Team-Schnitte vorher), `chance` (Team 1 vorher), `made` (manual/random/fair; jede Handänderung setzt manual), `to`, `build`. Zeilenfelder (`pos`, `color`, `rating`) bleiben bei `matches()` aussen vor.

## Release build 56 (2026-12-19) + Wartung
- Build 56 veröffentlicht. Schema: `service_role` (Secret-Key) darf `players` und `results` lesen und löschen (für Wartung wie Testdaten entfernen); per Database-Workflow vom Branch aus eingespielt, kommt mit dem nächsten Release auch auf main.
- Test-Kicker-Matches von Spieler B, Spieler D, Spieler A, Spieler C: in der Datenbank gab es keine Kicker-Zeilen (nur Darts) — die Matches lagen nur lokal auf dem Handy; Löschen dort in der App.

## v1.56 / Build 57 (2026-12-19) — Kicker-Spielerauswahl
- Im Auswahl-Dialog eines Platzes stehen jetzt immer gleich: eine Zeile über die ganze Breite mit *Empty* (dieser Platz) und *Empty all* (alle vier Plätze), darunter *Cancel*. Ist nichts zu leeren, sind die Knöpfe ausgegraut statt weg. `modal()` kennt dafür `[null]` als Zeilenumbruch und die Klassen `half`, `wide`, `off` (= disabled).

## v1.57 / Build 58 (2026-12-22) — Vibration (Feedback von der Owner)
- Erstes App-Feedback umgesetzt (auf Stephans Auftrag): Settings → Darts → *Vibration* (Off/Light/Medium/Strong, Standard Off), kurzer Buzz bei jeder Dart-Eingabe (`throwDarts`), beim Umstellen einmal zur Probe.
- In der App über das neue Plugin `@capacitor/haptics` (9.0.0, `impact` LIGHT/MEDIUM/HEAVY; bringt die VIBRATE-Berechtigung mit), im Browser `navigator.vibrate` (15/30/50 ms). `npx cap sync android` hat die generierten Gradle-Dateien aktualisiert.

## v1.58 / Build 59 (2026-12-22) — 3 Feedbacks von der Owner
- **Level 1–10 (FACEIT-Stil)** in `elo.js` (`level`, `badge`, `ups`): 50er-Stufen, 1000 = Level 4, ab 1300 = Level 10; Farben grau/grün/gelb/orange/rot. Badge im Darts-Setup, Ergebnis-Rating, House table, Kicker-Slots und Kicker-Tabelle. Popup `levelUp()` nach gewertetem Darts-Spiel (finish) und Kicker-Log, wenn jemand ein neues Level erreicht (nur aufwärts).
- **Zurück/Swipe:** neues Plugin `@capacitor/app` (9.0.3) → Android-Zurück-Geste löst `backbutton` aus: schließt erst Popup/Feedback, dann Header-Zurück, sonst Home, im Menü App beenden. Im Browser Swipe vom linken Rand (<30 px, >80 px nach rechts) schließt Popups.
- **Fixes Vibration:** Probe-Buzz doppelt in gewählter Stärke; Fallback `navigator.vibrate`, falls das Plugin fehlschlägt. `render()` behält die Scrollposition, wenn dieselbe Ansicht neu gezeichnet wird (Settings sprang nach oben).

## v1.59 / Build 60 (2026-12-22) — Long press auf Double/Triple
- Langes Drücken (450 ms) auf Triple/Double wirft sofort das eingestellte Feld; Settings `hold3` (Standard 20) und `hold2` (Standard 0 = aus), wählbar 1–20, bei Double auch Bull. Auswahl über Picker-Modal (`holdpick`), „… off“ schaltet ab (`holdoff`).
- Nur wenn das Feld auf dem Pad aktiv ist (z.B. Cricket); kurzer Tap schaltet wie bisher den Multiplikator. Pad-Button zeigt klein „hold T20“.
- **Feedback 23.12. (noch in Build 60):** Elo zählt alle Matches (`RATED` + shanghai, atc, elimination; Training/Warm-up nicht), K fix 24 statt doppelt in den ersten 10 Spielen → alle Ratings neu gerechnet. Verlierer-Reihenfolge: Shanghai/Elimination Score, Around the Clock erreichte Zahl; neu gespeichert `at` (atc) und `score` (elimination), alte Elimination-Zeilen nach einem Kill = unentschieden.
- Würfe gross in der eigenen Zeile (`inRow`/`thrown`, Setting `throws`: row|line, Standard row; Cricket behält die Zusatzzeile). Spielerauswahl als Mehrfachauswahl mit OK (`addp`/`tick`).
- Vibration lag an ausgeschaltetem „Touch feedback“ in Android → Hinweis in den Settings.
- **Player-Banner** mit zwei festen Spalten (`.pill`, Darts/Kicker) und **Player Card** (`pmenu`: beide Ratings, Level-Leiter, letzte 4 Spiele). Tipp auf Darts/Kicker → `pcareer` mit Kurve und allen gewerteten Spielen (scrollbar); Zurück führt zur Card. Verwaltung (Reset/Remove/Delete) in `pmanage`. Daten aus `career(p, sport)`; `K.ratings` liefert dafür neu `delta`.
- Anzahl Darts mit Pfeil-Icon (`thrownN`) statt Wort in X01, Shanghai, Around the Clock, Elimination, Cricket. Überall dieselben Icons wie im Umschalter (`dicon()`, `ICON.kicker`).

## v1.60 / Build 61 (2026-12-23) — Dezente Level-Farben
- Level-Badges und Fortschrittsbalken über Variablen `--l1/--l2/--l4/--l8/--l10`; Minimal nutzt weiche Töne (grün/rot vom Theme, helles Gelb/Orange) und dünnere Ringe, Classic bleibt kräftig.
- Regel von Stephan: Release nur auf ausdrückliches „release“, eine Design-Auswahl ist keine Freigabe.
- **X01-Stats:** „Best leg“ je Startpunktzahl (`bestLegs` in `stats.js`), nur für beendete Legs; `compare` zeigt die Zeilen aller Spieler, sortiert. Records um 170 ergänzt. Neue Tests in `test/stats.test.mjs`. (Out-Regel wird nicht getrennt.)
- Dart-Icon statt „darts“ auch bei Best leg und in den Records; `DART`/`thrownN` liegen jetzt in `stats.js`.

## v1.61 / Build 62 (2026-12-23) — Etappe 1: Absichern
- Konzept (Whiteboard „Madhouse: Profile, Gruppen und Geräte“): Variante D, jedes Profil hat genau einen Betreuer; Gruppen geben Handys nur Spielrechte; Cloud nur mit Einladung; ein globales Elo je Sportart, Spiele gegen Gäste zählen sofort; 2FA freiwillig. Etappen: 1 Absichern, 2 Konten, 3 Gruppen, 4 Elo/Statistik, 5 Store-reif.
- **Einladungscode:** Tabelle `invites`, `register_player(…, p_code)`; Codes mit `tools/invite.mjs`. Ältere Apps bekommen beim Anlegen eine Meldung, alles andere läuft weiter.
- **Login-Sperre:** 10 Fehlversuche je Name in 15 Minuten (`login_fails`). Fehler kommt über `response.status` statt `raise`, sonst würde der Zähler zurückgerollt.
- **Inbox + Update-Banner:** Inbox zuoberst in den Settings (`inbox()` in `app.js`: neue Builds und Antworten auf Feedback, später die Anfragen aus Etappe 3), roter Punkt an *Settings*. Kopfzeile bleibt bewusst schlicht. Banner nur bei `**Important**` in den Release Notes oder nach 7 Tagen, wegklickbar bis zum nächsten Start. `www/js/update.js` fragt GitHub höchstens alle 6 Stunden. `CHANNEL` = `apk` oder `play`; `release.yml` baut das AAB mit `play` (kein Banner, Play-Regel).
- **Backup:** `tools/backup.yml` gehört in ein privates Repo mit Secret `SUPABASE_DB_URL`; Artefakte 30 Tage (kein Commit, damit gelöschte Daten wirklich verschwinden).
- `test/db.sh` testet das Schema lokal mit Postgres + PostgREST, mit `OLD=<commit>` auch als Upgrade.
- Für später (Wunsch Stephan): vier QR-Codes, gescannt mit der Handykamera: Gruppe beitreten (Etappe 3), eigenes Konto auf neuem Handy (Etappe 2), Profil übergeben (Etappe 3), als Gast auf fremdem Handy spielen (Etappe 3, auch ohne Gruppe; Resultat muss zu beiden). Jeder führt direkt an die richtige Stelle in der App. Für die Inbox zuerst Entwürfe zeigen.
- **23.12.2026:** Build 62 veröffentlicht. Tägliches Backup läuft im privaten Repo `madhouse-backup`, erstes Backup geprüft (5 Tabellen). `SUPABASE_DB_URL` muss in beiden Repos die Adresse vom Session pooler sein (die direkte läuft nur über IPv6).

## v1.62 / Build 63 — Etappe 2: Konten
- **Konto** (`accounts`): Name + Passwort (8+), nur mit Einladungscode; verwaltet beliebig viele Profile (`players.account_id`, höchstens 100). Settings → Account.
- **Schlüssel pro Handy** (`devices`, nur als SHA-256 gespeichert). Abmelden eines Handys nimmt die Profile dort weg; nicht hochgeladene Resultate warten auf die nächste Anmeldung. Neues Passwort oder Notfallcode meldet alle anderen ab.
- **QR-Code fürs neue Handy:** `docs/open.html#link=<code>` → Knopf öffnet `madhouse://link/<code>`; einmalig, 10 Minuten, altes Handy bestätigt (`link_start/claim/answer`) und wird gefragt, ob es abgemeldet werden soll. Heisst überall „Move to a new phone“.
- **Settings als Menü** mit Unterseiten (`SETPAGE`): Inbox, Account, General, Darts, Kicker, Feedback.
- **Alte Apps und andere Handys:** Der Token eines verwalteten Profils darf nur noch spielen (Resultate speichern, Match löschen). Reset und Löschen macht nur das Konto. Profile ohne Konto verhalten sich wie bisher.
- **Heutige Profile zuweisen:** nach dem Release `tools/accounts.mjs assign <Konto> all`.
- Profil-Passwort bleibt bis Etappe 3 der Weg, ein Profil auf ein fremdes Handy zu laden (*Password for other phones*).
- `test/account.e2e.sh` spielt alles mit zwei Browsern gegen eine lokale Datenbank durch. `database.yml` führt das Schema neu in einer Transaktion aus.
- `www/js/qr.js`: qrcode-generator 2.0.4 (MIT), wird erst beim Anzeigen geladen.
- **23.12.2026:** Build 63 veröffentlicht, Backup direkt davor. Alle 19 Profile sind dem Konto `der Owner` (Stephan) zugewiesen.

## v1.63 / Build 64 (2026-12-24)
- Neues Konto-Passwort wird zweimal eingegeben (erstellen, ändern, Notfallcode).
- `test/smoke.mjs` ruft nie mehr die echte Datenbank auf (Testprofil „Cloudy“ vom 19.12. stammt von dort).
- Inbox fragt beim Öffnen sofort nach einem neuen Build (höchstens einmal pro Minute), Knopf „Check for updates“.
- Update-Hinweis auf Stephans Handy bestätigt (63 → 64).

## v1.64 / Build 65 (2026-12-24)
- Update-Dialog: Knopf „View release on GitHub“.
- **Etappe 3 (Gruppen):** Tabellen `groups`, `group_players`, `group_phones` (Handy ohne Konto, eigener Schlüssel), `guests` (24 h, Nachreichen 7 Tage), `codes` (group 7 Tage/20 Konten, give 24 h, guest 10 min). Alles läuft über `play_info`, `load_results`, `code_info`. Gruppen gründen darf nur `accounts.founder`.
- Resultate: `load_results` gibt ganze Spiele der sichtbaren Spieler zurück (auch die Zeilen der Gegner). Die Tabelle `results` lesen alte Apps nur, solange `min_build` < 65 ist, danach kommt ein Fehler (keine leere Liste, sonst löschen sie lokal).
- Passwort/Token eines Profils gilt weiter (nur spielen), auch nach einer Übergabe. Später ablösen.
- Rating eines Gasts auf dem fremden Handy zählt nur die dort sichtbaren Spiele: das globale Elo kommt in Etappe 4.
- Hilfe mit Bildern: Settings → How it works.
- Tests: `test/db.sh` (179), `test/account.e2e.sh` und `test/account.e2e.sh group` (fünf Handys).
- **Release-Reihenfolge:** Backup → Push auf `main` (Datenbank + APK) → `node tools/accounts.mjs founder der Owner on` → erst wenn alle Kollegen aktualisiert haben (Stephan sagt Bescheid) `node tools/accounts.mjs minbuild 65`. Grund: Builds bis 61 zeigen bei der Sperre nur „Open Play Store“, dort gibt es die App nicht.
- Gruppen kann der Admin umbenennen. Name der ersten Gruppe: „Rohrbertos Erben“. Update von Build 61 mit geladenen Spielern geprüft: Spieler und offene Resultate bleiben.
- Handys mit per Passwort/Import geladenen Spielern bekommen die Gruppe von selbst angeboten (`play_info.offers`, Beweis = Tokens): ein Tipp, Admin bestätigt, danach löscht die App die Tokens (Gruppe ersetzt Passwort).
- **24.12.2026:** Build 65 veröffentlicht, Backup direkt davor, `der Owner` darf Gruppen gründen. `min_build` steht noch auf 0: Sperre der alten Versionen offen.

## v1.65 / Build 66 (2026-12-24)
- **Etappe 4 (Elo):** Die Datenbank rechnet (`elo_rate` in `schema.sql`, Trigger auf `results`), Ergebnis in `results.elo` (Stand nach dem Spiel) und `elo_d` (Änderung). Bei neuem oder gelöschtem Spiel wird ab dessen Zeitpunkt neu gerechnet. 5000 Spiele: 1,6 s, ein neues: 6 ms.
- Regeln stehen doppelt (SQL und `elo.js`/`kicker.js`, für noch nicht hochgeladene Spiele). `test/elo.db.mjs` vergleicht beide, `REAL=<json>` mit echten Resultaten: 160 Zeilen identisch, kein Rating springt.
- Gegner nur auf dem Gerät: Darts zählt nicht für das Cloud-Profil, Kicker zählt ihn als 1000.
- Gruppenfilter in Stats und Records (`only`, Standard `settings.group` unter General). Ratings zählen immer alle Spiele.
- Build 66 veröffentlicht, Backup direkt davor, Ratings live geprüft (identisch). `min_build` = 65: ältere Versionen sind gesperrt, Resultate nur noch über `load_results` lesbar.

## Nach Build 73 (2026-12-30, noch nicht veröffentlicht) — Ansagen Around the Clock und Cricket
- Around the Clock: statt Treffer sagt die Stimme die gewonnenen Felder und die nächste Zahl: `go<n>` (1–9, Stimmung steigt) + `on<n>` / `still<n>` / `last20`, `last25` (25 = Bull). `hits1–3` entfernt. 126 Clips, beide Stimmen, 2956 Credits.
- Unter dem Namen steht weiter die Zahl der Treffer (Statistik).
- Cricket (Cut-throat): nach den Marks wird gesagt, wer wie viele Punkte bekommt (`ev.to`, `dealt()` in `voice.js`): Name + Zahlen-Clip, die Zahl steigert die Stimmung selbst. Ab 100 für eine Person immer ein Spruch (`rflood`, bis zur Aufnahme `rdealt`).
- Ton nach Spielsituation (`sting()` in `moment.js`, je Empfänger): 2 = stand vor dem Sieg (vorne, höchstens 1 Zahl offen) oder verliert spät die Führung → Marks entfallen, dazu immer ein anerkennender Spruch (`rdenied`); 1 = normal → erfreut (`up<n>`); 0 = schon 100+ hinten → sachlich. Ganz ausrasten (`rflood`) erst ab 160 Punkten für eine Person (Stephans Wunsch).
- Stand statt Marks (`standing()`): nur eine Zahl offen → „Only twenty left“ (`last<n>`) bzw. „No score. Still on twenty“; alles zu, aber nicht vorne → „All closed, but … Max … forty … points ahead“ (`shut` + Name + Zahl + `ahead`, über 180 `front`).
- Mehrere Clips hintereinander laufen über `www/js/splice.js` (Web Audio): Stille am Rand weg, Pausen in den Teilen auf 0,16 s gekürzt (nicht in Sprüchen), leise Teile angehoben, lückenlos. Klappt das nicht, laufen sie wie früher einzeln.
- Möglichst wenige Schnitte pro Satz (Stephans Kritik: langsam, verschiedene Takes hörbar). Regel: ein oder zwei Betroffene mit Namen, alle anderen zusammen → „Everyone“, sonst keine Namen; nur der grösste Betrag. „All closed“ nur, wenn der Abstand neu ist.
- Form (von Stephan gewählt): „Max, plus seventeen!“ = Namens-Clip `name` + `plus<n>` (ein Take, Ton nach Höhe: erfreut, ab 60 begeistert, ab 160 ausrasten); alle anderen: `each` („Everyone,“). Gemischte Beträge ohne `plus<n>` (z. B. 37) nehmen den Zahlen-Clip.
- **Offen:** `plus<n>` für die 53 Beträge einer einzelnen Zahl (3261 Credits, `voice.mjs --cost`) und `name` für 11 Spieler (478, `names.mjs record caller/name narrator/name`), danach `upload caller/name narrator/name`.
- Alles aufgenommen (59 Clips, 1824 Credits), Namens-Clip `you` für den Erzähler hochgeladen (12 Spieler, 195 Credits): `tools/names.mjs record|upload narrator/you` nimmt nur diese Art. `names.local.json` fehlt in Cloud-Sessions, lässt sich aus der Spalte `say` in `player_clips` herleiten (ob mit `de:` steht dort nicht).

## v1.72 / Build 73 (veröffentlicht 2026-12-30) — Shanghai: dritter Dart, Stechen
- Dritter Dart fehlte seit Build 70: `has()` in `voice.js` erwartet Text, Shanghai gab bei 0–1 Marks eine Zahl → Fehler vor `render()`, der dritte Dart fehlte auf dem Bildschirm (gezählt war er).
- `throwDarts` zeichnet jetzt zuerst und spricht danach: ein Fehler der Stimme kann das Spiel nicht mehr blockieren. Regressionstest in `test/smoke.mjs`.
- Gleichstand an der Spitze (Feedback 25.12.): Stechen statt Sieg des ersten Spielers. Nur die Gleichauf-Führenden werfen weiter, auf die nächste Zahl (8, 9 …, nach 20 immer Bull), bis einer vorne ist (`s.po` in `engine.js`). Advanced-Option *Play-off when level at the top*: *Leaders only* (Standard) oder *Everyone* (alle werfen weiter und können noch gewinnen; `cfg.everyone`). Gespeichert wird der Score ohne Stechen, Elo unverändert.

## v1.71 / Build 72 (veröffentlicht 2026-12-27) — Sicherheit
- Zahlen aus fremden Resultaten werden als Zahlen gelesen, `index.html` hat eine Content-Security-Policy (neue Hosts dort bei `connect-src` eintragen).
- `save_results`/`send_feedback`/`reply_feedback` haben Grenzen. Eine vorhandene Partie ergänzt nur, wer mit allen darin spielen darf.
- Eigene Fehlversuch-Zähler für Anmelden, Wiederherstellen und Bestätigen. Neues Profil-Passwort oder Übergabe → neuer Token.
- Gruppencodes zählen jede Benutzung (40), Einladungscodes haben 12 Zeichen. Android-Backup ist aus.
- `public.yml` prüft alle Tabellen aus `schema.sql`, nach der Migration. `test/db.sh` vergleicht die offenen Funktionen mit der Liste.
- Backup direkt davor, `min_build` = 72: ältere Versionen müssen zuerst updaten.
- Alle Spieler-Passwörter sind gelöscht und die Tokens erneuert (einmaliger Schritt, wieder aus `schema.sql` entfernt). Spieler kommen über Konto oder Gruppe aufs Handy; ein neues Passwort lässt sich pro Spieler weiterhin setzen.
- Sicherheitsarbeit nie vor dem Release pushen: das Repo ist öffentlich. Keine Namen und keine offenen Punkte hier eintragen.

## v1.70 / Build 71 (veröffentlicht 2026-12-27) — Eliminations mit Namen
- `out`, `out2`, `out3` je Spieler und Stimme (`tools/names.mjs`), abwechselnd (`outs()` in `voice.js`). Mehrere auf einmal: nacheinander, jeder mit anderem Satz. Spieler ohne Aufnahme: einmal „Player eliminated!“.
- `throwDarts` übergibt nur die gerade Eliminierten, wer schon früher in der Aufnahme fiel, wird nicht nochmals genannt.
- Vier Caller-Clips (Spieler 1 `out`/`out3`, Spieler 2 `out`/`out2`) sind von Hand gewählte Varianten, zum Teil zusammengeschnitten: nicht mit `record` neu machen. Am Satzanfang und in Grossbuchstaben spricht die Stimme deutsche Namen englisch aus, ein „Oh,“ davor hilft.
- Kein Datenbank-Umbau. Clips werden nach dem Release mit `tools/names.mjs upload` hochgeladen.

## v1.69 / Build 70 (veröffentlicht 2026-12-26) — Ansagen Teil 2
- 115 alte Sprüche ohne „he/man“ neu aufgenommen (beide Stimmen).
- Neue Momente in `moment.js`: Elimination `rkill`/`rrevenge` (wirft die Person raus, die einen zuletzt rausgeworfen hat), Cricket `rclosed`/`rdealt` (ab 40 Punkten)/`rsilent`, Shanghai, Around the Clock `rstuck`/`rflying`. `rsilent` und `rstuck` alle 3 Aufnahmen ohne Treffer (`ev.nil`).
- Sprüche mit Bedingung: `@wort` am Zeilenende in `lines.mjs` → `_if` in `index.json` → geprüft mit `facts()` in `moment.js` (z. B. `bnb` = 20-5-1, `nodouble`, `whisker`, `crowd` ab 3 Spielern, `behind`). Passt nichts, bleibt der Sprecher still.
- Wiederholungen: `madhouse.heard` merkt sich je Pool die zuletzt gehörten 60 %, auch nach Neustart.
- Caller: „You require N“ (`req2`–`req50`) für den nächsten Spieler, wenn kein Spruch kam. `rnotin` = noch nicht im Spiel (Double in), beide Stimmen.
- Namen: Tabelle `player_clips` (Clips als base64, nur über `load_clips` für Handys, die mit dem Spieler spielen dürfen), auf dem Handy im Cache `madhouse-names` (`www/js/names.js`). Nur kurze Anreden (you, win, good, bad, bust), davor oder statt eines normalen Clips.
- Namen aufnehmen: `tools/names.mjs record`, dann `upload`. Aussprache in `names.local.json` (nicht im Repo, es ist öffentlich): `de:Name` = deutscher Modus, `/IPA/` = Lautschrift, beides mit englischer Stimme. Neue Spieler brauchen einen neuen Lauf. 108 Clips für 12 Spieler sind hochgeladen (2026-12-26).
- Kicker bleibt vorerst stumm (Wunsch), Entwürfe in `tools/lines.next.mjs`.

## v1.68 / Build 69 (2026-12-25) — mehrere Admins, Nachrichten, neue Mitglieder
- `groups.admin_id` = Owner (umbenennen, löschen, übergeben, Admins ernennen). `group_admins` = weitere Admins: einladen, annehmen, rausnehmen (nicht Owner oder andere Admins), Nachrichten beantworten. Gilt nur, solange das Konto einen Spieler in der Gruppe hat; wer geht und zurückkommt, ist wieder normales Mitglied.
- `group_notes`: Mitglied (Konto oder Handy, das nur mitspielt) schreibt an die Admins, eine Antwort zurück; max. 300 Zeichen, 5 offene pro Absender, 60 Tage.
- `group_news`: wer neu ist, 14 Tage in der Inbox aller; nur Admins sehen, wer angenommen hat.
- Gruppenseite: Abzeichen „Admin“ rechtsbündig in der Kopfzeile.
- Push gibt es nicht: bräuchte Firebase (eigenes Projekt) plus Versand vom Server. Offen.

## v1.67 / Build 68 (2026-12-25) — Handynamen, Nachricht beim Beitreten, Caller-Sprüche
- Name des Handys (`settings.phone`) ist Pflicht bei Konto erstellen, Anmelden, Wiederherstellen, Umziehen und Gruppe beitreten. Das Modell als Vorschlag ist weg. Ändern: Settings → General oder Account. DB: `rename_device`.
- Handys aus älteren Versionen, die andere sehen (Konto oder Gruppe): einmal beim Start gefragt, danach erinnert die Inbox.
- Beitreten hat ein freiwilliges Feld „Message to <Admin>“ (`group_join.p_note`, max. 120 Zeichen); wird beim Annehmen gelöscht. Alte Apps können weiter beitreten, nur ohne Nachricht.
- Standard: Erzähler und Vibration Light. „caller“ war bisher auch ohne Wahl gespeichert, darum stellt `settings.v` 5 alle einmalig auf den Erzähler um; ein gewähltes Vibration „Off“ bleibt.
- Caller: 57 eigene Sprüche für die Situationen aus `moment.js`.

## v1.66 / Build 67 (2026-12-25) — Ansagen nach Situation
- Etappe 5 (Store) ist auf später verschoben, zuerst wird getestet.
- `www/js/moment.js` beurteilt die X01-Aufnahme: hingestellt, Doppel verpasst, Dürre (9+ Darts auf Doppel), Rest 2, Rest 4/32/40/50/170/Bogey, hoher Checkout, Sieg (Aufholjagd, knapp, klar, aus dem Madhouse). `voice.js` wählt danach Spruch (`CHANCE`) und Ton: `calm<n>` = kleine Zahl ohne Enttäuschung, beide Stimmen.
- Serie unter 20 → `rslump`, danach 100+ → `rwake`. Schlechte Würfe werden öfter kommentiert (25 % statt 10 %). Seltene Momente (ab 0.8) durchbrechen die Pause nach einem Spruch.
- Erzähler: 100 schwache Sprüche raus, 102 neue (76 von Stephan behalten, 26 ergänzt, weil bei Madhouse/Sieg wenig übrig blieb). Neue Texte ohne „he“, rund 100 alte sagen noch „he“/„man“.
