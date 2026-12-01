# Vibe Solar 5.3

PWA modulare per configurare e simulare più impianti fotovoltaici. Frontend statico per GitHub Pages, Google Apps Script e Google Sheets come archivio. Il login esistente è mantenuto.

## Novità V5.3
- Load Planner: dispositivi con potenza, ora di avvio e spegnimento, supporto ai turni notturni e ai giorni della settimana nel modello.
- Stima del consumo medio giornaliero e del picco simultaneo configurato.
- Bilancio energetico sulle successive 72 ore con produzione da Open-Meteo e consumi programmati.
- Profili di carico salvati in locale e sincronizzati in Google Sheets tramite `Profili_Carico_JSON`.
- Cache PWA aggiornata.

## Installazione
1. Fai una copia del repository attuale.
2. Sostituisci i file con quelli contenuti in questa cartella e mantieni `index.html` nella root pubblicata.
3. Pubblica su GitHub Pages.
4. Per salvare i profili carico su Google Sheets, sostituisci il contenuto di `backend/Code.gs` e distribuisci una nuova versione della Web App Apps Script.
5. Riapri la PWA online una volta per aggiornare la cache del Service Worker.

## Test
Esegui `npm test` con Node.js 20 o superiore.

## Limiti da conoscere
- Il consumo programmato è un modello orario semplificato: non rappresenta cicli di compressori, spunti, standby variabili o curve reali di assorbimento.
- La previsione 72 ore usa gli intervalli meteo disponibili. Se il meteo manca, la produzione viene identificata come simulazione.
- Le previsioni non sono telemetria: per avere misure reali servirà integrare inverter, MPPT, smart meter o BMS compatibili.
- Il login rimane quello Apps Script esistente, senza introdurre nuovi token o modificare le credenziali.
