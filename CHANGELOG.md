# Vibe Solar 5.5

## Dashboard, posizione e meteo
- Nuova sezione dedicata **Posizione & Meteo**, con posizione GPS o ricerca manuale, coordinate, accuratezza GPS e data dell'ultima acquisizione.
- Mappa OpenStreetMap incorporata per visualizzare il punto selezionato.
- Meteo attuale arricchito con temperatura percepita, umidità, nuvolosità, vento, raffiche, precipitazioni e radiazione solare.
- Orari di alba e tramonto, indice UV e previsioni orarie delle prossime 12 ore.
- Previsioni giornaliere a 7 giorni con temperature, probabilità di precipitazione e radiazione globale.
- Cache meteo aggiornata alla nuova struttura dati; mantiene fallback ai dati in cache quando il servizio non è raggiungibile.
- Dashboard rivista: valori esplicitamente identificati come stime, consumo medio configurato e autonomia indicativa accanto allo stato batteria.
- Distinzione più chiara tra posizione GPS e posizione manuale; possibilità di rimuovere la posizione salvata.
- Cache PWA aggiornata a v5.5.0.

## Limiti dichiarati
- La posizione GPS viene acquisita su richiesta, non tracciata continuamente durante la guida.
- La mappa richiede connessione a OpenStreetMap.
- Meteo e produzione fotovoltaica sono previsioni/stime, non misure hardware.
- Il SoC batteria mostrato in dashboard è quello configurato nell'impianto, finché non sarà collegato un BMS o battery monitor.
- Il collegamento hardware non è ancora implementato.
