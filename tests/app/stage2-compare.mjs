// Compară fluxurile F3, F6, F7 (etapa 2.0) rulate pe aplicația nouă (TARGET=… OUT=/tmp/s2new
// node tests/oracle/gen-golden-stage2.mjs) cu cele din versiunea actuală. Afișează diferențele
// din afara textelor de ecran; textele de ecran se compară separat (tests/oracle/dom-compare.mjs).
import fs from "fs";
const norm=(v,k="")=>{ if(typeof v==="string"){ if(/^\d{13}-[a-z0-9]{5}$/.test(v))return v.slice(0,14)+"*"; if(k==="id"&&/^c[a-z0-9]{12}$/.test(v))return v.slice(0,9)+"*"; return v;}
 if(Array.isArray(v))return v.map(e=>norm(e,k)); if(v&&typeof v=="object")return Object.fromEntries(Object.keys(v).sort().map(x=>[x,norm(v[x],x)])); return v;};
const diffs=(a,b,p,out)=>{ if(JSON.stringify(a)===JSON.stringify(b))return; if(a&&b&&typeof a=="object"&&typeof b=="object"){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diffs(a[k],b[k],p+"."+k,out);return;} out.push(p+": acum="+JSON.stringify(a)?.slice(0,140)+" | nou="+JSON.stringify(b)?.slice(0,140));};
for(const f of ["F3_recalculate","F6_deep_link","F7_withdraw_proposal"]){
 const a=norm(JSON.parse(fs.readFileSync("tests/golden/ui-stage2/"+f+".json"))), b=norm(JSON.parse(fs.readFileSync("/tmp/s2new/"+f+".json")));
 const out=[]; for(const k of Object.keys(a)) if(!/screen|Screen|main|onArrival|after(Patient|Recalc)$|regimenStep|detailsAfter|cardBefore/.test(k) || true) diffs(a[k],b[k],k,out);
 console.log("==",f,out.length); console.log(out.filter(l=>!/(Screen|onArrival|afterPatient|regimenStep|detailsScreen|detailsAfter|afterRecalc|staleScreen): /.test(l)).slice(0,30).join("\n"));
}
