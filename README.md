# Vibe Solar 4.0

PWA modulare per monitorare e simulare più impianti energetici. Frontend statico (GitHub Pages compatibile), Google Apps Script come API e Google Sheets come archivio.

## Avvio rapido

1. Estrai la cartella `vibe-solar-v4`.
2. Pubblica il contenuto su un repository GitHub Pages (root del sito).
3. Apri l'URL pubblicato e accedi con le credenziali già presenti nel foglio `Login`.
4. Per il test locale usa un server statico (ad esempio Live Server in VS Code). Non aprire `index.html` con `file://`: i moduli ES e il service worker richiedono HTTP/HTTPS.

## Compatibilità backend

- Il login continua a chiamare la stessa Web App Apps Script e usa l'azione `login` con `username`, `password`, `device` e `browser`.
- Il backend deve essere aggiornato con `backend/Code.gs` per abilitare la persistenza cloud multi-impianto: aggiunge `Systems`, `getSystems` e `saveSystem`, mantenendo `Login`, `Accessi`, `DatiCamper`, `login`, `salvaDatiCamper` e `getDatiCamper`.
- Prima di sostituire il codice Apps Script, fai una copia del progetto e verifica che `Login` abbia username in colonna A e password in colonna B. Il comportamento login rimane compatibile con lo script precedente.
- Dopo aver aggiornato il progetto Apps Script, aggiorna la distribuzione Web App esistente (Esegui come proprietario; accesso secondo la configurazione che già usi). L'URL deve rimanere quello configurato in `js/core/api.js` oppure va aggiornato lì.

## Funzionalità V4.0

- Login esistente via Google Apps Script.
- Dashboard energia con potenza istantanea simulata, energia giornaliera stimata, SOC e grafico produzione/consumo.
- Gestione locale di più impianti e componenti principali.
- Simulatore con ora, nuvolosità, tilt e temperatura modificabili.
- Analisi di produzione e meteo tramite Open-Meteo con geolocalizzazione facoltativa.
- PWA installabile e cache offline del frontend.
- Origine dati esplicitata: simulazione o inserimento manuale. L'hardware è predisposto a livello di modello ma non ancora collegato.

## Limiti noti della prima build

- Le curve solari sono stime indicative, non un dimensionamento elettrico certificato né misure di produzione.
- Il meteo richiede connessione Internet e autorizzazione alla posizione; se negata, l'app resta utilizzabile con parametri simulati.
- L'integrazione hardware (MPPT, inverter, shunt, BMS, MQTT/Bluetooth/API vendor) non è implementata.
- Il login resta quello legacy richiesto per questa release. Lo script legacy confronta password memorizzate nel foglio `Login`: non è un modello di autenticazione adatto a un servizio pubblico multi-tenant. Non esporre il foglio e limita la distribuzione agli utenti fidati; una fase successiva dovrà introdurre sessioni/token e password hash senza interrompere la compatibilità durante la migrazione.
- GitHub Pages e Apps Script sono origini differenti: il browser deve riuscire a seguire il redirect Apps Script e leggere la risposta JSON. Testare login, lettura e scrittura sul deployment effettivo prima di considerare completata la sincronizzazione.

## Struttura

```text
vibe-solar-v4/
├── index.html
├── manifest.json
├── sw.js
├── assets/
├── css/app.css
├── js/app.js
├── js/core/{api,auth,storage}.js
├── js/engines/solar.js
├── js/services/weather.js
└── backend/Code.gs
```
