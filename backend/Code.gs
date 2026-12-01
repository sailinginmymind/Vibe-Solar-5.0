/**
 * VIBE SOLAR 5.4 — backend compatibile con API V5.3
 * Mantiene la struttura Login esistente (username in A, password in B)
 * e le azioni legacy login / salvaDatiCamper / getDatiCamper.
 * Estende Systems con i parametri del motore energetico V5.
 */
const SHEET_SYSTEMS = 'Systems';
const SHEET_CAMPER = 'DatiCamper';
const SHEET_LOGIN = 'Login';
const SHEET_ACCESS = 'Accessi';

const SYSTEM_HEADERS = [
  'Username',
  'System_ID',
  'Nome',
  'Pannelli_Wp',
  'Numero_Pannelli',
  'Batteria_Ah',
  'Tensione_V',
  'PowerStation_Wh',
  'PowerStation_SOC_Percento',
  'Tilt_Gradi',
  'Azimuth_Gradi',
  'SOC_Percento',
  'DoD_Percento',
  'Efficienza_Carica',
  'Efficienza_Scarica',
  'Max_Carica_W',
  'Max_Scarica_W',
  'Perdite_Sistema',
  'Coeff_Temperatura',
  'NOCT',
  'Consumo_Medio_W',
  'Ore_Consumo',
  'Origine_Dati',
  'Profili_Carico_JSON',
  'UltimaModifica'
];

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function norm_(v) {
  return String(v == null ? '' : v).trim().toLowerCase();
}

function book_() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function sheet_(name, headers) {
  const ss = book_();
  let sh = ss.getSheetByName(name);

  if (!sh) {
    sh = ss.insertSheet(name);
    if (headers) sh.appendRow(headers);
  }

  if (headers && sh.getLastRow() === 0) sh.appendRow(headers);
  return sh;
}

function headerIndex_(headers) {
  const out = {};
  headers.forEach((h, i) => {
    out[String(h).trim()] = i;
  });
  return out;
}

function ensureSystems_() {
  const sh = sheet_(SHEET_SYSTEMS, SYSTEM_HEADERS);

  if (sh.getLastRow() === 0) {
    sh.appendRow(SYSTEM_HEADERS);
    return sh;
  }

  const lastCol = Math.max(1, sh.getLastColumn());
  const current = sh
    .getRange(1, 1, 1, lastCol)
    .getValues()[0]
    .map(String)
    .map(v => v.trim());

  const missing = SYSTEM_HEADERS.filter(h => !current.includes(h));

  if (missing.length) {
    sh.getRange(1, current.length + 1, 1, missing.length).setValues([missing]);
  }

  return sh;
}

function val_(row, h, key, fallback) {
  const i = h[key];
  return i === undefined ? fallback : row[i];
}

function num_(row, h, key, fallback) {
  const v = val_(row, h, key, fallback);
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str_(row, h, key, fallback) {
  const v = val_(row, h, key, fallback);
  return String(v == null ? fallback : v);
}

function readSystems_(username) {
  const sh = ensureSystems_();
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];

  const h = headerIndex_(values[0]);

  return values
    .slice(1)
    .filter(r => norm_(r[h.Username]) === norm_(username))
    .map(r => ({
      id: str_(r, h, 'System_ID', ''),
      name: str_(r, h, 'Nome', 'Impianto'),
      panels: num_(r, h, 'Pannelli_Wp', 0),
      panelCount: num_(r, h, 'Numero_Pannelli', 0),
      batteryAh: num_(r, h, 'Batteria_Ah', 0),
      voltage: num_(r, h, 'Tensione_V', 12),
      powerStationWh: num_(r, h, 'PowerStation_Wh', 0),
      powerStationSoc: val_(r, h, 'PowerStation_SOC_Percento', ''),
      tilt: num_(r, h, 'Tilt_Gradi', 0),
      azimuth: num_(r, h, 'Azimuth_Gradi', 180),
      soc: num_(r, h, 'SOC_Percento', 0),
      dod: num_(r, h, 'DoD_Percento', 80),
      chargeEff: num_(r, h, 'Efficienza_Carica', 95),
      dischargeEff: num_(r, h, 'Efficienza_Scarica', 95),
      maxChargeW: num_(r, h, 'Max_Carica_W', 0),
      maxDischargeW: num_(r, h, 'Max_Scarica_W', 0),
      losses: num_(r, h, 'Perdite_Sistema', 0.14),
      tempCoeff: num_(r, h, 'Coeff_Temperatura', -0.004),
      noct: num_(r, h, 'NOCT', 45),
      avgLoadW: num_(r, h, 'Consumo_Medio_W', 80),
      loadHours: num_(r, h, 'Ore_Consumo', 24),
      source: str_(r, h, 'Origine_Dati', 'simulation'),
      loadProfiles: (() => { try { const raw = str_(r, h, 'Profili_Carico_JSON', '[]'); const parsed = JSON.parse(raw || '[]'); return Array.isArray(parsed) ? parsed : []; } catch (e) { return []; } })(),
      updatedAt: r[h['UltimaModifica']]
        ? new Date(r[h['UltimaModifica']]).toISOString()
        : ''
    }));
}

function saveSystem_(username, s) {
  const sh = ensureSystems_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const values = sh.getDataRange().getValues();
    const h = headerIndex_(values[0]);
    let row = -1;

    for (let i = 1; i < values.length; i++) {
      if (
        norm_(values[i][h.Username]) === norm_(username) &&
        String(values[i][h.System_ID]) === String(s.id)
      ) {
        row = i + 1;
        break;
      }
    }

    const n = (v, d) => {
      const x = Number(v);
      return Number.isFinite(x) ? x : d;
    };

    const fields = {
      Username: username,
      System_ID: s.id,
      Nome: s.name,
      Pannelli_Wp: n(s.panels, 0),
      Numero_Pannelli: n(s.panelCount, 0),
      Batteria_Ah: n(s.batteryAh, 0),
      Tensione_V: n(s.voltage, 12),
      PowerStation_Wh: n(s.powerStationWh, 0),
      PowerStation_SOC_Percento: s.powerStationSoc === null || s.powerStationSoc === '' ? '' : n(s.powerStationSoc, 0),
      Tilt_Gradi: n(s.tilt, 0),
      Azimuth_Gradi: n(s.azimuth, 180),
      SOC_Percento: n(s.soc, 0),
      DoD_Percento: n(s.dod, 80),
      Efficienza_Carica: n(s.chargeEff, 95),
      Efficienza_Scarica: n(s.dischargeEff, 95),
      Max_Carica_W: n(s.maxChargeW, 0),
      Max_Scarica_W: n(s.maxDischargeW, 0),
      Perdite_Sistema: n(s.losses, 0.14),
      Coeff_Temperatura: n(s.tempCoeff, -0.004),
      NOCT: n(s.noct, 45),
      Consumo_Medio_W: n(s.avgLoadW, 80),
      Ore_Consumo: n(s.loadHours, 24),
      Origine_Dati: String(s.source || 'simulation'),
      Profili_Carico_JSON: JSON.stringify(Array.isArray(s.loadProfiles) ? s.loadProfiles : []),
      UltimaModifica: new Date()
    };
    // Preserve existing column order: new headers may have been appended to
    // older user spreadsheets by ensureSystems_().
    const headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
    const data = headers.map(header => Object.prototype.hasOwnProperty.call(fields, header) ? fields[header] : '');
    if (row < 0) sh.appendRow(data);
    else sh.getRange(row, 1, 1, data.length).setValues([data]);

    return true;
  } finally {
    lock.releaseLock();
  }
}

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(data.action || '');
    const ss = book_();

    if (action === 'login') {
      const sh = ss.getSheetByName(SHEET_LOGIN);
      if (!sh) return json_({ success: false, errorType: 'utente_non_trovato' });

      const rows = sh.getDataRange().getValues();
      const username = norm_(data.username);
      const password = String(data.password || '').trim();

      let found = false;
      let valid = false;
      let original = String(data.username || '').trim();

      for (let i = 1; i < rows.length; i++) {
        if (norm_(rows[i][0]) === username) {
          found = true;
          valid = String(rows[i][1] || '').trim() === password;
          original = String(rows[i][0]);
          break;
        }
      }

      if (!found) return json_({ success: false, errorType: 'utente_non_trovato' });
      if (!valid) return json_({ success: false, errorType: 'password_errata' });

      const access = sheet_(SHEET_ACCESS, [
        'Timestamp',
        'Username',
        'Device',
        'Browser'
      ]);

      access.appendRow([
        new Date(),
        original,
        data.device || '',
        data.browser || ''
      ]);

      return json_({ success: true, username: original });
    }

    if (action === 'salvaDatiCamper') {
      const username = String(data.username || '').trim();
      if (!username) return json_({ success: false, error: 'username mancante' });

      const sh = sheet_(SHEET_CAMPER, [
        'Utenti',
        'Nome_Camper',
        'W_Pannelli_A',
        'W_Pannelli_B',
        'Batteria_Ah',
        'PowerStation_Wh',
        'UltimaModifica'
      ]);

      const rows = sh.getDataRange().getValues();
      let row = -1;

      for (let i = 1; i < rows.length; i++) {
        if (norm_(rows[i][0]) === norm_(username)) {
          row = i + 1;
          break;
        }
      }

      const values = [
        username,
        data.nomeCamper || 'Il mio impianto',
        Number(data.lineaA) || 0,
        Number(data.lineaB) || 0,
        Number(data.batteriaAh) || 0,
        Number(data.powerStationWh) || 0,
        new Date()
      ];

      const lock = LockService.getScriptLock();
      lock.waitLock(10000);

      try {
        if (row < 0) sh.appendRow(values);
        else sh.getRange(row, 1, 1, values.length).setValues([values]);
      } finally {
        lock.releaseLock();
      }

      return json_({ success: true });
    }

    if (action === 'saveSystem') {
      const username = String(data.username || '').trim();
      const s = data.system || {};
      if (!username || !s.id || !s.name) {
        return json_({ success: false, error: 'Dati impianto incompleti' });
      }
      saveSystem_(username, s);
      return json_({ success: true });
    }

    return json_({ success: false, error: 'Azione non riconosciuta' });
  } catch (err) {
    return json_({ success: false, error: String(err) });
  }
}

function doGet(e) {
  try {
    const action = String((e && e.parameter && e.parameter.action) || '');
    const username = String((e && e.parameter && e.parameter.username) || '').trim();

    if (!username) return json_({ success: false, error: 'username mancante' });

    if (action === 'getSystems') {
      return json_({ success: true, data: readSystems_(username) });
    }

    if (action === 'getDatiCamper') {
      const sh = book_().getSheetByName(SHEET_CAMPER);
      if (!sh) return json_({ success: true, data: null });

      const rows = sh.getDataRange().getValues();

      for (let i = 1; i < rows.length; i++) {
        if (norm_(rows[i][0]) === norm_(username)) {
          return json_({
            success: true,
            data: {
              nomeCamper: rows[i][1],
              lineaA: rows[i][2],
              lineaB: rows[i][3],
              batteriaAh: rows[i][4],
              powerStationWh: rows[i][5]
            }
          });
        }
      }

      return json_({ success: true, data: null });
    }

    return json_({ success: false, error: 'Azione non riconosciuta' });
  } catch (err) {
    return json_({ success: false, error: String(err) });
  }
}