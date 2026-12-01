# Vibe Solar 5.0

PWA modulare per monitorare e simulare più impianti energetici.
Frontend statico compatibile con GitHub Pages, Google Apps Script come API e Google Sheets come archivio.

## Novità V5.0

- Motore solare basato su posizione geografica, ora locale, geometria solare, inclinazione e azimut.
- Recupero meteo da Open-Meteo con irraggiamento globale, diretto normale e diffuso.
- Distinzione esplicita tra `forecast`, `simulation`, `manual` e predisposizione `hardware`.
- Gestione batteria con Ah, V, Wh, SoC, DoD, efficienze e limiti di carica/scarica.
- Bilancio energetico giornaliero: produzione → carichi → batteria → deficit/eccedenza.
- Geocoding manuale e geolocalizzazione browser.
- Cache meteo locale per 15 minuti.
- Persistenza locale e cloud dei nuovi parametri impianto.
- Service Worker aggiornato alla cache `vibe-solar-v5.0.0`.

## Pubblicazione su GitHub Pages

1. Copia i file nel repository mantenendo i percorsi relativi.
2. Verifica che `index.html` sia nella root del sito.
3. Pubblica da GitHub Pages.
4. Aggiorna il deployment Google Apps Script con `backend/Code.gs`.
5. Apri l'app via HTTPS. Non usare `file://`.
6. Esegui login, imposta posizione, aggiorna meteo e salva un impianto.

## Test da eseguire sul deployment reale

- Login con utente esistente nel foglio `Login`.
- Login errato: deve mostrare password errata / utente non trovato.
- Impostazione GPS negata: l'app resta usabile con simulazione.
- Ricerca manuale località: deve valorizzare località e coordinate.
- Meteo offline: l'app deve continuare a mostrare la simulazione.
- Salvataggio nuovo impianto su `Systems`.
- Riapertura app: i parametri devono essere recuperati.
- Cambio impianto attivo.
- Verifica unità: W, Wh, kWh, Ah, V.
- Verifica cache Service Worker dopo nuova pubblicazione.