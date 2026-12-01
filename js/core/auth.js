import {API} from './api.js';import {Storage} from './storage.js';
function deviceInfo(){const ua=navigator.userAgent;return{device:/tablet/i.test(ua)?'Tablet':/mobile/i.test(ua)?'Smartphone':'Computer',browser:/Firefox/i.test(ua)?'Firefox':/Edg/i.test(ua)?'Edge':/Chrome/i.test(ua)?'Chrome':/Safari/i.test(ua)?'Safari':'Altro'}}
export const Auth={
 async login(username,password,remember){const info=deviceInfo();const result=await API.login(username,password,info.device,info.browser);if(!result.success){const messages={password_errata:'Password errata.',utente_non_trovato:'Utente non trovato.'};throw new Error(messages[result.errorType]||'Credenziali non valide.')}Storage.setAuth(username,remember);return username},
 logout(){Storage.logout();location.reload()}
};
