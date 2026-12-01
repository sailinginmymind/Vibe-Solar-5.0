# Vibe Solar 5.2

PWA modulare per monitorare e simulare più impianti fotovoltaici e sistemi di accumulo.
Frontend statico per GitHub Pages, Google Apps Script come API e Google Sheets come archivio.
Mantiene il login Google Apps Script esistente.

## Novità V5.2

- Potenza pannello singolo (Wp) × numero pannelli = potenza nominale installata.
- Motore solare aggiornato: posizione solare calcolata in UTC + longitudine, senza dipendere dal fuso orario del browser o dall'ora legale.
- Calcolo della potenza FV con irraggiamento sul piano dei moduli, temperatura cella, coefficiente termico, perdite e limite inverter opzionale.
- Bilancio energetico a intervalli: energia prodotta/consumata, uso diretto, carica, scarica, deficit ed eccedenza.
- Efficienze applicate nel verso corretto: la carica immagazzina meno dell'energia in ingresso; la scarica sottrae alla batteria più energia di quella erogata ai carichi.
- Autonomia batteria corretta per efficienza di scarica e soglia DoD.
- Power station: viene inclusa nel bilancio solo se è nota anche la sua percentuale di carica; la sola capacità in Wh non viene trattata come se fosse piena.
- SoC power station opzionale, salvato anche su Google Sheets.
- Previsioni: conversione dei timestamp locali Open-Meteo tramite offset esplicito, integrazione Wh per intervallo e scelta dell'ora più vicina per il dato corrente.
- Cache meteo di 15 minuti, timeout di rete e uso dell'ultima cache disponibile se la chiamata fallisce.
- Cache PWA aggiornata alla versione 5.2.

## Unità e convenzioni

- Wp: potenza nominale di un singolo modulo in condizioni STC.
- W: potenza istantanea o media sull'intervallo.
- Wh: energia; un valore di potenza media in W su un intervallo di un'ora corrisponde numericamente a Wh.
- Ah × V = Wh nominali della batteria.
- SoC: stato di carica; DoD: profondità massima di scarica.
- L'energia di una power station non viene conteggiata finché il suo SoC non è inserito.
- I dati `forecast` e `simulation` sono stime, non misure hardware.

## Pubblicazione su GitHub Pages

1. Conserva una copia del repository attuale.
2. Sostituisci i file con quelli di questa cartella mantenendo la struttura.
3. Verifica che `index.html` sia nella root pubblicata.
4. Pubblica GitHub Pages e apri il sito tramite HTTPS.
5. Se usi le nuove colonne Google Sheets, distribuisci la nuova versione di `backend/Code.gs` come nuova versione della Web App Apps Script.
6. La funzione `ensureSystems_()` aggiunge le intestazioni mancanti mantenendo le colonne già presenti; il salvataggio mappa i dati per nome colonna.

## Verifiche da fare sul deployment reale

- Login corretto ed errato con account esistente.
- Salvataggio e ricaricamento di più impianti.
- Verifica potenza totale con, ad esempio, 2 moduli da 200 Wp = 400 Wp.
- Posizione GPS concessa e negata; ricerca manuale.
- Meteo online, cache valida, cache scaduta e assenza di rete.
- Verifica di un sistema senza batteria, con batteria e con power station con SoC noto.
- Confronto tra SoC iniziale/finale e bilancio energetico.
- Verifica su browser con fuso orario diverso da quello dell'impianto.
- Aggiornamento Service Worker dopo la pubblicazione.

## Limiti noti

- Le stime non sostituiscono un inverter/MPPT, un contatore o un BMS reale.
- Ombreggiamenti, mismatch tra moduli, curve I-V, clipping MPPT e orientamenti multipli non sono ancora modellati in modo dettagliato.
- La power station è modellata come accumulo semplificato: non è un'integrazione con il dispositivo.
- Il login esistente è mantenuto per compatibilità; non è stato trasformato in autenticazione con token.
- È necessario collaudare la sincronizzazione con il proprio deployment Google Apps Script e foglio reale.
