// Compatibilità con l'endpoint Google Apps Script già utilizzato dalla V3.2.
export const SCRIPT_URL='https://script.google.com/macros/s/AKfycbyUuvEa54vMsoT_BGXiwiVor4s6Sw1EjSktSwjUVyJ5etMiAGYIUoZhFvIGZaT9pBRL/exec';
async function readJson(response){if(!response.ok)throw new Error(`HTTP ${response.status}`);return response.json()}
export const API={
  async post(payload){const response=await fetch(SCRIPT_URL,{method:'POST',body:JSON.stringify(payload)});return readJson(response)},
  async get(action,params={}){const url=new URL(SCRIPT_URL);url.searchParams.set('action',action);Object.entries(params).forEach(([k,v])=>url.searchParams.set(k,v));return readJson(await fetch(url))},
  login(username,password,device,browser){return this.post({action:'login',username,password,device,browser})},
  saveSystem(username,system){return this.post({action:'saveSystem',username,system})},
  loadSystems(username){return this.get('getSystems',{username})},
  saveLegacySystem(username,system){return this.post({action:'salvaDatiCamper',username,nomeCamper:system.name,lineaA:(Number(system.panels)||0)*(Number(system.panelCount)||0),lineaB:0,batteriaAh:system.batteryAh,powerStationWh:system.powerStationWh})},
  loadLegacySystem(username){return this.get('getDatiCamper',{username})}
};
