/**
 * VIBE SOLAR 4.0 — Google Apps Script backend
 * Mantiene la struttura Login esistente (username in A, password in B)
 * e le azioni legacy login / salvaDatiCamper / getDatiCamper.
 * Aggiunge Systems per salvare più impianti per utente.
 * Prima di sostituire lo script esistente, fare una copia di backup del progetto.
 */
const SHEET_SYSTEMS = 'Systems';
const SHEET_CAMPER = 'DatiCamper';
const SHEET_LOGIN = 'Login';
const SHEET_ACCESS = 'Accessi';

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function norm_(v) { return String(v == null ? '' : v).trim().toLowerCase(); }
function book_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheet_(name, headers) {
  const ss = book_(); let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); if (headers) sh.appendRow(headers); }
  if (headers && sh.getLastRow() === 0) sh.appendRow(headers);
  return sh;
}
function headerIndex_(headers) { const out = {}; headers.forEach((h,i) => out[String(h).trim()] = i); return out; }
function ensureSystems_() {
  return sheet_(SHEET_SYSTEMS, ['Username','System_ID','Nome','Pannelli_Wp','Numero_Pannelli','Batteria_Ah','Tensione_V','PowerStation_Wh','Tilt_Gradi','SOC_Percento','Origine_Dati','UltimaModifica']);
}
function readSystems_(username) {
  const sh = ensureSystems_(); const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  const h = headerIndex_(values[0]);
  return values.slice(1).filter(r => norm_(r[h.Username]) === norm_(username)).map(r => ({
    id: String(r[h.System_ID] || ''), name: String(r[h.Nome] || 'Impianto'), panels: Number(r[h.Pannelli_Wp]) || 0,
    panelCount: Number(r[h.Numero_Pannelli]) || 0, batteryAh: Number(r[h.Batteria_Ah]) || 0,
    voltage: Number(r[h.Tensione_V]) || 12, powerStationWh: Number(r[h.PowerStation_Wh]) || 0,
    tilt: Number(r[h.Tilt_Gradi]) || 0, soc: Number(r[h.SOC_Percento]) || 0,
    source: String(r[h.Origine_Dati] || 'simulation'), updatedAt: r[h.UltimaModifica] ? new Date(r[h.UltimaModifica]).toISOString() : ''
  }));
}
function saveSystem_(username, s) {
  const sh = ensureSystems_(); const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const values = sh.getDataRange().getValues(); const h = headerIndex_(values[0]);
    let row = -1;
    for (let i=1;i<values.length;i++) if (norm_(values[i][h.Username]) === norm_(username) && String(values[i][h.System_ID]) === String(s.id)) { row=i+1; break; }
    const data = [username,s.id,s.name,Number(s.panels)||0,Number(s.panelCount)||0,Number(s.batteryAh)||0,Number(s.voltage)||12,Number(s.powerStationWh)||0,Number(s.tilt)||0,Number(s.soc)||0,String(s.source||'simulation'),new Date()];
    if (row < 0) sh.appendRow(data); else sh.getRange(row,1,1,data.length).setValues([data]);
    return true;
  } finally { lock.releaseLock(); }
}
function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(data.action || ''); const ss = book_();
    if (action === 'login') {
      const sh = ss.getSheetByName(SHEET_LOGIN); if (!sh) return json_({success:false,errorType:'utente_non_trovato'});
      const rows = sh.getDataRange().getValues(); const username = norm_(data.username); const password = String(data.password || '').trim();
      let found = false, valid = false, original = String(data.username || '').trim();
      for (let i=1;i<rows.length;i++) if (norm_(rows[i][0]) === username) { found=true; valid=String(rows[i][1] || '').trim() === password; original=String(rows[i][0]); break; }
      if (!found) return json_({success:false,errorType:'utente_non_trovato'});
      if (!valid) return json_({success:false,errorType:'password_errata'});
      const access = sheet_(SHEET_ACCESS,['Timestamp','Username','Device','Browser']); access.appendRow([new Date(),original,data.device||'',data.browser||'']);
      return json_({success:true,username:original});
    }
    if (action === 'salvaDatiCamper') {
      const username=String(data.username||'').trim(); if(!username) return json_({success:false,error:'username mancante'});
      const sh=sheet_(SHEET_CAMPER,['Utenti','Nome_Camper','W_Pannelli_A','W_Pannelli_B','Batteria_Ah','PowerStation_Wh','UltimaModifica']);
      const rows=sh.getDataRange().getValues(); let row=-1;
      for(let i=1;i<rows.length;i++) if(norm_(rows[i][0])===norm_(username)){row=i+1;break;}
      const values=[username,data.nomeCamper||'Il mio impianto',Number(data.lineaA)||0,Number(data.lineaB)||0,Number(data.batteriaAh)||0,Number(data.powerStationWh)||0,new Date()];
      const lock=LockService.getScriptLock();lock.waitLock(10000);try{if(row<0)sh.appendRow(values);else sh.getRange(row,1,1,values.length).setValues([values]);}finally{lock.releaseLock();}
      return json_({success:true});
    }
    if (action === 'saveSystem') {
      const username=String(data.username||'').trim();const s=data.system||{};
      if(!username||!s.id||!s.name) return json_({success:false,error:'Dati impianto incompleti'});
      saveSystem_(username,s);return json_({success:true});
    }
    return json_({success:false,error:'Azione non riconosciuta'});
  } catch(err) { return json_({success:false,error:String(err)}); }
}
function doGet(e) {
  try {
    const action=String((e&&e.parameter&&e.parameter.action)||'');const username=String((e&&e.parameter&&e.parameter.username)||'').trim();
    if(!username) return json_({success:false,error:'username mancante'});
    if(action==='getSystems') return json_({success:true,data:readSystems_(username)});
    if(action==='getDatiCamper') {
      const sh=book_().getSheetByName(SHEET_CAMPER);if(!sh)return json_({success:true,data:null});
      const rows=sh.getDataRange().getValues();
      for(let i=1;i<rows.length;i++) if(norm_(rows[i][0])===norm_(username)) return json_({success:true,data:{nomeCamper:rows[i][1],lineaA:rows[i][2],lineaB:rows[i][3],batteriaAh:rows[i][4],powerStationWh:rows[i][5]}});
      return json_({success:true,data:null});
    }
    return json_({success:false,error:'Azione non riconosciuta'});
  } catch(err) { return json_({success:false,error:String(err)}); }
}
