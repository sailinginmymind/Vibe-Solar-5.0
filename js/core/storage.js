const KEY='vibe_solar_v4_state';
export const Storage={
  read(){try{return JSON.parse(localStorage.getItem(KEY))||null}catch{return null}},
  write(value){localStorage.setItem(KEY,JSON.stringify(value))},
  user(){return sessionStorage.getItem('utente_corrente')||localStorage.getItem('utente_corrente')||''},
  authenticated(){return localStorage.getItem('vibe_auth_valid')==='true'||sessionStorage.getItem('vibe_auth_valid')==='true'},
  setAuth(username,remember){localStorage.removeItem('vibe_auth_valid');sessionStorage.removeItem('vibe_auth_valid');localStorage.removeItem('utente_corrente');sessionStorage.removeItem('utente_corrente');const store=remember?localStorage:sessionStorage;store.setItem('vibe_auth_valid','true');store.setItem('utente_corrente',username)},
  logout(){['vibe_auth_valid','utente_corrente'].forEach(k=>{localStorage.removeItem(k);sessionStorage.removeItem(k)})}
};
