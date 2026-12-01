# Changelog

## 5.2.0

### Correttezza energetica
- Corretto il calcolo dell'autonomia considerando efficienza di scarica e soglia DoD.
- Riscritto il bilancio a energia per intervallo (Wh), distinguendo carica immagazzinata e scarica erogata.
- Applicati i limiti di potenza di carica e scarica.
- La power station viene considerata solo se il SoC è conosciuto; capacità e SoC sono salvati su Google Sheets.

### Fotovoltaico e previsioni
- Calcolo della posizione solare indipendente da fuso orario e ora legale del browser.
- Potenza installata calcolata come Wp del modulo × numero moduli.
- Conversione corretta dei timestamp locali Open-Meteo con offset UTC.
- Energia giornaliera integrata usando la durata dell'intervallo.

### Affidabilità
- Cache meteo con timeout e fallback sull'ultima risposta salvata.
- Versione cache Service Worker aggiornata.
- Salvataggio Apps Script compatibile con fogli che hanno intestazioni aggiunte in coda.
- Aggiunti test automatici per motore solare, batteria e bilancio energetico.
