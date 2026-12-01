# Vibe Solar 5.3

## Novità
- Load Planner: configurazione dei dispositivi con potenza e fascia oraria locale.
- Supporto a fasce notturne che attraversano la mezzanotte e selezione dei giorni della settimana nel modello dati.
- Riepilogo dei consumi medi settimanali e del picco simultaneo configurato.
- Outlook energetico sulle successive 72 ore, con produzione meteo e consumi programmati.
- Persistenza dei profili di carico in locale e in Google Sheets tramite la nuova colonna `Profili_Carico_JSON`.
- Cache PWA aggiornata alla versione 5.3.

## Note di correttezza
- Le previsioni meteo restano stime, non misure hardware.
- I profili appena aggiunti si applicano tutti i giorni; la struttura dati supporta anche selezione dei giorni.
- Se non sono configurati profili, il sistema mantiene il consumo medio e le ore/giorno precedentemente impostati.
- Per la sincronizzazione cloud è necessario aggiornare e ridistribuire `backend/Code.gs`.
