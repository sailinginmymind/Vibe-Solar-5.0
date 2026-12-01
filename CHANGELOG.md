# Vibe Solar 5.4

## Energy Intelligence
- Nuova sezione di controllo energetico con flussi FV → carichi → accumulo.
- Motore orario di dispatch con autoconsumo diretto, accumulo surplus, scarica nei deficit, DoD, efficienze e limiti di carica/scarica.
- Inclusione della power station solo quando il suo SoC è conosciuto.
- Confronto tra tre scenari di consumo.
- Centro notifiche con regole trasparenti per deficit, riserva bassa, surplus e accumulo non configurato.
- Stima economica e ambientale configurabile.
- Esportazione CSV delle serie orarie e backup JSON dei dati impianto.
- Aggiornamento versione PWA e cache Service Worker.

## Limiti dichiarati
- Il modello aggrega batteria servizi e power station in un accumulo equivalente quando lo SoC della power station è noto.
- Non è collegato a hardware e non produce misure reali.
- Le stime economiche non sono una previsione contrattuale dei ricavi.
