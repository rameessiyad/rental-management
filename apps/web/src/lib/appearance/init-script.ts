import { SNAPSHOT_KEY } from "./storage-keys";

/** Runs in <head> before paint so a saved appearance never flashes the default one. */
export const appearanceInitScript = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SNAPSHOT_KEY,
)}));if(s){var r=document.documentElement;for(var k in s.vars)r.style.setProperty(k,s.vars[k]);for(var a in s.data)r.dataset[a]=s.data[a]}}catch(e){}`;
