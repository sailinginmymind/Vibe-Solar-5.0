# Vibe Solar 5.4 — Energy Intelligence

PWA modulare per configurare e simulare più impianti fotovoltaici. Frontend statico per GitHub Pages, Google Apps Script e Google Sheets. Mantiene il login Apps Script e il modello dati di V5.3.

## Novità V5.4
- Nuova area **Energy Intelligence** con cabina di regia energetica.
- Motore di dispatch orario: prima autoconsumo diretto, poi carica accumulo, quindi scarica nei deficit, nel rispetto di DoD, efficienze e limiti di potenza configurati.
- Scenari Risparmio (−25%), Bilanciato e Intensivo (+30%).
- Centro notifiche per energia non servita, SoC basso, surplus e accumulo incompleto.
- Stima economica parametrica con tariffa di acquisto, valore del surplus e fattore CO₂ modificabili.
- Esportazione CSV della simulazione e backup JSON della configurazione.
- La power station viene inclusa nel dispatch solo se è configurato uno SoC noto; altrimenti è esclusa e segnalata, mai presunta piena.
- Nuova cache PWA v5.4.

## Installazione
1. Conserva una copia del repository attuale.
2. Sostituisci i file pubblicati con il contenuto di questa cartella, mantenendo `index.html` nella root.
3. Pubblica su GitHub Pages.
4. Il backend Apps Script non richiede modifiche per le nuove funzioni Energy Intelligence: vengono usati i dati impianto e i profili già sincronizzati in V5.3. Mantieni il backend V5.3 se già installato.
5. Riapri la PWA online per aggiornare il Service Worker. Se resta la vecchia versione, chiudi la PWA e ricarica il sito.

## Test
Esegui `npm test` con Node.js 20 o superiore.

## Limiti importanti
- È un modello previsionale/simulativo, non telemetria: nessuna misura reale viene inventata.
- La produzione dipende dalla disponibilità della previsione meteo; senza meteo l'orizzonte può essere più corto ed è marcato come simulazione.
- Il dispatch aggrega gli accumuli in un unico serbatoio equivalente; non simula priorità elettriche, tensioni DC separate, BMS, spunti o curve di potenza della power station.
- I valori economici e CO₂ sono stime indicative e non includono ammortamento, manutenzione, tasse, regole di scambio o limiti del distributore.
- L'integrazione hardware richiederà protocolli e dispositivi specifici (inverter, MPPT, smart meter, BMS).
- Il login resta quello Apps Script esistente, senza modifica delle credenziali o del flusso.
