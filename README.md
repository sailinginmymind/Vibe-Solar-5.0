# Vibe Solar 5.5 — Dashboard, Position & Weather

PWA modulare per configurare e simulare più impianti fotovoltaici. Frontend statico per GitHub Pages, Google Apps Script e Google Sheets. Mantiene il login Apps Script e il modello dati di V5.3/V5.4.

## Novità V5.5
- Nuova sezione **Posizione & Meteo** con GPS su richiesta, ricerca manuale della località, coordinate e precisione della posizione.
- Mappa OpenStreetMap con indicatore della posizione selezionata.
- Meteo attuale: temperatura, temperatura percepita, umidità, nuvolosità, vento, raffiche, precipitazioni e radiazione solare.
- Alba, tramonto, indice UV, previsione oraria a 12 ore e tendenza giornaliera a 7 giorni.
- Cache meteo con fallback ai dati precedenti se Open-Meteo non è raggiungibile.
- Dashboard più trasparente: la potenza fotovoltaica è indicata come stima da previsione o simulazione; il SoC è esplicitamente configurato e non telemetria reale; mostra anche carico medio e autonomia indicativa.
- Possibilità di cancellare la posizione salvata.

## Installazione / aggiornamento
1. Fai una copia del repository attuale.
2. Sostituisci i file pubblicati con il contenuto di questa cartella, mantenendo `index.html` nella root.
3. Pubblica su GitHub Pages.
4. Il backend Apps Script non richiede modifiche per queste funzionalità.
5. Riapri la PWA online per aggiornare il Service Worker; se necessario chiudi e riapri la PWA.

## Test.
Esegui `npm test` con Node.js 20 o superiore.

## Limiti importanti
- La posizione GPS viene acquisita solo su richiesta; non viene effettuato tracking continuo.
- La mappa richiede connessione Internet e carica OpenStreetMap.
- Meteo e produzione FV sono previsioni/stime, non misure elettriche reali.
- Il SoC mostrato è quello configurato dall'utente, non letto da un BMS.
- Senza posizione o meteo disponibili, il modello solare ricade su simulazione e la identifica come tale.
- L'integrazione hardware (MPPT, inverter, shunt, BMS) resta da implementare.
- Il login resta quello Apps Script esistente, senza modifica delle credenziali o del flusso.
