// Leiligheten til fots. Lyset er regnet ut på forhånd (Cycles) og ligger i hvert punkt i modellen,
// så telefonen eller maskinen bare trenger å tegne farge × lys. Koordinater: x øst, y nord, z opp, i meter.
import * as THREE from './lib/three.module.min.js';

const $ = id => document.getElementById(id);
const OYE = 1.6, FART = 1.7;

// Rommene: [navn, startpunkt, blikk mot, eksponering i stopp, hvitpunkt i kelvin]
const ROM = {
  stue: ['Stua', [3.425, 0.875, 0], [0.7, 2.18, 1.3], 0.15, 4700],
  kjokken: ['Kjøkkenet', [1.675, 3.225, 0], [2.95, 4.85, 1.0], 1.5, 4500],
  bad: ['Badet', [6.675, 4.025, 0], [5.4, 4.0, 1.25], 0.3, 2700],
  entre: ['Entreen', [7.675, 2.375, 0], [8.05, 4.6, 0.95], 2.5, 3400],
  garderobe: ['Garderoben', [7.575, 1.475, 0], [7.05, -0.1, 1.05], 1.9, 2900],
  hems: ['Hemsen', [4.625, 4.525, 2.45], [2.2, 4.2, 3.4], -0.45, 5200],
  soverom: ['Soverommet', [5.675, 3.875, 2.45], [8.3, 3.7, 3.2], 1.4, 5200],
  terrasse: ['Terrassen', [2.575, 9.375, 2.9], [3.1, 6.0, 3.7], -5.0, 5700],
};
const UTE_FRA_INNE = -3.4;      // eksponering på det man ser gjennom vinduene
const SPEIL = { bad: [5.9, 4.1, 1.5], garderobe: [7.5, 1.1, 1.5], soverom: [6.6, 3.4, 3.9] };

function romVed(p) {
  const [x, y] = p, z = p[2];
  if (y > 5.05) return 'terrasse';
  if (z > 2.2) return x > 5.1 ? 'soverom' : 'hems';
  if (x > 6.46 && y < 2.0) return 'garderobe';
  if (x > 3.89 && y > 3.2 && !(x > 7.3 || x - 6.73 > y - 3.2)) return 'bad';
  if (x > 6.46) return 'entre';
  return y > (x < 3 ? 2.65 : 3.1) ? 'kjokken' : 'stue';
}

// ---------- hvor mye maskinen får bære. Ett stopp sier ingenting: telefonen kan ta grafikken når noe annet åpnes, og en
// lenke til et rom kan åpne siden på nytt midt i lastingen. Lettere utgave kommer først etter to stopp innen to minutter i
// samme fane, og huskes bare der (sessionStorage overlever at iOS laster en krasjet side på nytt, og er tom i en ny fane).
// Gjettet siden på ett stopp, endte eieren i lett utgave tre ganger på én kveld (23. desember 2026).
const MOBIL = matchMedia('(pointer:coarse)').matches, HELE = /[?&]hele/.test(location.search);      // HELE: hent også trekantene ingen punkter ser, så prøvene kan sammenligne med hele modellen
const spor = { les() { try { return JSON.parse(sessionStorage.getItem('gaa3')) || {}; } catch { return {}; } }, sett(n) { try { sessionStorage.setItem('gaa3', JSON.stringify({ ...spor.les(), ...n })); } catch { /* privat modus */ } } };
function stoppet(hva) { const s = spor.les(), n = [...(s.stopp || []).filter(t => Date.now() - t < 120000), Date.now()], to = n.length > 1; spor.sett({ tung: 0, hva, stopp: to ? [] : n, lett: to ? Math.min(2, (s.lett || 0) + 1) : s.lett || 0 }); }
if (Date.now() - (spor.les().tung || 0) < 8000) stoppet('siden');      // pulsen slås av når siden lukkes: er den fersk, stoppet siden brått midt i tungt arbeid
if (spor.les().sover) {      // siden ble lagt til side mens den var skjult: ikke hent noe før den vises igjen
  await new Promise(ok => { const f = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', f); ok(); } }; document.addEventListener('visibilitychange', f); f(); });
  spor.sett({ sover: 0 }); }
const lett = spor.les().lett || 0;
var lukket = false, tungNaa = true, stedNaa = 'lastingen'; const hendt = [], husk = hva => { hendt.push(hva); if (hendt.length > 6) hendt.shift(); spor.sett({ hendt }); };      // det siste som skjedde, så et stopp kan forklares: simulatoren krasjer aldri
let hvor = null; const foerHendt = spor.les().hendt || []; const puls = () => spor.sett({ tung: tungNaa && !lukket && document.visibilityState === 'visible' ? Date.now() : 0, sted: stedNaa, ...(hvor && { sted4: hvor() }) });
const stoppSted = spor.les().sted; puls(); const pulsen = setInterval(puls, 2000);
document.addEventListener('visibilitychange', puls); addEventListener('pagehide', () => { lukket = true; puls(); }); addEventListener('pageshow', () => { lukket = false; puls(); });
// TELEFONEN HAR ET TAK VI IKKE KAN MÅLE: Safari stopper siden når grafikkminnet blir for stort, og simulatoren gjør det ikke. Utgaven som
// aldri krasjet på eierens iPhone 16 Pro (24. desember 2026 kl. 12:51), ba om 252 MB medregnet lerretet; to senere ba om rundt 400 for å bli
// skarpere, og krasjet. Prøven prover/gpuminne.js feiler over 250. Lerretet har samme størrelse hele tiden: å bytte den koster et ekstra sett.
// flate: rundbildenes sidelengde, dybde: kanttestens, bland: hvor mange som blandes, inne: hvor mange som holdes i minnet
const BUD = MOBIL ? [{ flate: 1024, dybde: 384, bland: 2, inne: 2, skala: 2, gaa: 2, stor: 512, liten: 256, speil: 256 }, { flate: 768, dybde: 256, bland: 1, inne: 2, skala: 1.25, stor: 256, speil: 128 }, { flate: 512, dybde: 256, bland: 1, inne: 1, skala: 1, stor: 256, speil: 96 }][lett]
  : [{ flate: (navigator.deviceMemory ?? 8) >= 8 ? 2048 : 1536, dybde: 768, bland: 3, inne: 4, skala: 2, stor: 1024, speil: 512 }, { flate: 1024, dybde: 512, bland: 2, inne: 3, skala: 1.25, stor: 512, speil: 256 }, { flate: 0, skala: 1, stor: 512, speil: 256 }][lett];

// ---------- henting
let faat = 0, total = 24.6e6;
const bar = document.querySelector('#bar i');
let sistVist = 0; const vist = () => { const t = performance.now(), e = $('ltekst'); if (t - sistVist < 250 || !e || e.textContent.startsWith('Setter') || e.textContent.startsWith('Modellen')) return; sistVist = t; e.textContent = `Henter modellen, ${Math.min(faat, total) / 1e6 | 0} av ${total / 1e6 | 0} MB`; };      // på tregt nett skal man se at noe skjer
async function hent(u) {
  const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status);
  if (!r.body) return new Uint8Array(await r.arrayBuffer());
  const les = r.body.getReader(), del = []; let n = 0;
  for (;;) { const { done, value } = await les.read(); if (done) break; del.push(value); n += value.length; faat += value.length; bar.style.width = Math.min(98, 100 * faat / total) + '%'; vist(); }
  const ut = new Uint8Array(n); let o = 0; for (const d of del) { ut.set(d, o); o += d.length; } return ut;
}
async function dekoder() {
  try { await self.MeshoptDecoder.ready; return self.MeshoptDecoder; }
  catch { // uten WebAssembly: samme dekoder i ren JavaScript
    return (await import('./lib/meshopt_decoder_reference.js')).MeshoptDecoder;
  }
}
async function bilde(u) { return createImageBitmap(new Blob([await hent(u)], { type: 'image/jpeg' })); }
// Ett lag om gangen rett på skjermkortet: alle 19 MB i ett tok et bilde på 30 ms, og lå i minnet to ganger.
async function lagStabel(filer, n) {
  const gl = tegner.getContext(), C = gl.TEXTURE_2D_ARRAY, tex = gl.createTexture(), t = new THREE.DataArrayTexture(null, n, n, filer.length), c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }), bind = () => { tegner.state.bindTexture(C, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); };
  await iKo(() => { bind(); gl.texStorage3D(C, Math.floor(Math.log2(n)) + 1, gl.SRGB8_ALPHA8, n, n, filer.length); for (const [k, v] of [['MIN_FILTER', 'LINEAR_MIPMAP_LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'REPEAT'], ['WRAP_T', 'REPEAT']]) gl.texParameteri(C, gl['TEXTURE_' + k], gl[v]);
    const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(C, a.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(a.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); });
  const rad = await Promise.all(filer.map(hent));          // hentes samlet, men pakkes ut ett og ett
  for (let i = 0; i < rad.length; i++) { const im = await createImageBitmap(new Blob([rad[i]], { type: 'image/jpeg' })); rad[i] = null;
    await iKo(() => { g.setTransform(1, 0, 0, -1, 0, n); g.drawImage(im, 0, 0, n, n); im.close(); bind(); gl.texSubImage3D(C, 0, 0, 0, i, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, g.getImageData(0, 0, n, n).data); }); }
  await iKo(() => { bind(); gl.generateMipmap(C); }); c.width = c.height = 1;
  const e = tegner.properties.get(t); e.__webglTexture = tex; e.__webglInit = true; return t;
}

// ---------- farge: hvitbalanse og AgX, som i Blender-bildene
function hvit(T) {
  const x = T >= 4000 && T > 5000 ? -4.607e9 / T ** 3 + 2.9678e6 / T ** 2 + 99.11 / T + .244063 : -.2661239e9 / T ** 3 - .2343589e6 / T ** 2 + 877.6956 / T + .17991;
  const y = T > 5000 ? -3 * x * x + 2.87 * x - .275 : T > 4000 ? 3.081758 * x ** 3 - 5.8733867 * x * x + 3.75112997 * x - .37001483 : -.9549476 * x ** 3 - 1.37418593 * x * x + 2.09137015 * x - .16748867;
  const X = x / y, Z = (1 - x - y) / y, r = [3.2406 * X - 1.5372 - .4986 * Z, -.9689 * X + 1.8758 + .0415 * Z, .0557 * X - .204 + 1.057 * Z];
  const g = r.map(v => 1 / Math.max(v, .05)), l = .2126 * g[0] * r[0] + .7152 * g[1] * r[1] + .0722 * g[2] * r[2];
  return g.map(v => v / l);
}
const METNING = 1.05, KONTRAST = 1.3, PIV = .606;          // metning og kontrast i AgX-rommet, som rundbilder/agx.py
const NS = MOBIL ? 4 : 8;      // punkter i kanttesten
// Den omvendte tonekurven: rundbildene er ferdig tonet for sitt rom, og mens man går mellom to rom må de vises med
// eksponeringen og hvitpunktet øyet har nå. Ellers møtes to eksponeringer i samme bilde, som lyse kanter og flekker.
const invers = (...v) => new THREE.Matrix3().fromArray(v).invert().elements.map(x => x.toFixed(12)).join();
const INN = [[.6274039,.0690973,.0163914,.3292830,.9195404,.0880133,.0433131,.0113623,.8955953], [.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859]];
const UTM = [[1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405], [1.6604910,-.1245505,-.0181508,-.5876411,1.1328999,-.1005789,-.0728499,-.0083494,1.1187297]];
const kurveInv = (() => { const n = 512, k = c => { const q = c * c, r = q * q; return 15.5 * r * q - 40.14 * r * c + 31.96 * r - 6.868 * q * c + .4298 * q + .1191 * c - .00232; }, a = new Uint16Array(n);
  for (let i = 0; i < n; i++) { let l = 0, h = 1; for (let j = 0; j < 30; j++) { const m = (l + h) / 2; k(m) < i / (n - 1) ? l = m : h = m; } a[i] = THREE.DataUtils.toHalfFloat((l + h) / 2); }
  const t = new THREE.DataTexture(a, n, 1, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
const FELLES = `
uniform vec3 uHvit; uniform float uEv, uEvUte, uRaa; vec3 uSyn;
vec3 agx(vec3 c){
  c=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859)*(mat3(.6274039,.0690973,.0163914,.3292830,.9195404,.0880133,.0433131,.0113623,.8955953)*c);
  c=clamp(${PIV}+((log2(max(c,1e-10))+12.47393)/16.5-${PIV})*${KONTRAST.toFixed(3)},0.,1.); c=clamp(mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,${METNING.toFixed(3)}),0.,1.); vec3 x2=c*c,x4=x2*x2;
  c=15.5*x4*x2-40.14*x4*c+31.96*x4-6.868*x2*c+.4298*x2+.1191*c-.00232;
  c=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405)*c;
  c=pow(max(c,0.),vec3(2.2)); c=mat3(1.6604910,-.1245505,-.0181508,-.5876411,1.1328999,-.1005789,-.0728499,-.0083494,1.1187297)*c;
  c=clamp(c,0.,1.); return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
uniform highp sampler2D uInv; uniform vec3 uFv[3]; uniform vec2 uFe[3];      // fra rundbildets hvitpunkt og eksponering (inne, ute) til øyets
vec3 flytt(vec3 c,int i,float ute,vec3 tone){ vec3 g=tone*uFv[i]*exp2(mix(uFe[i].x,uFe[i].y,ute)); if(all(lessThan(abs(g-1.),vec3(.01)))) return c;
  c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); c=mat3(${invers(...UTM[0])})*pow(max(mat3(${invers(...UTM[1])})*c,0.),vec3(1./2.2));
  c=c*(511./512.)+.5/512.; c=vec3(texture(uInv,vec2(c.r,.5)).r,texture(uInv,vec2(c.g,.5)).r,texture(uInv,vec2(c.b,.5)).r); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,${(1 / METNING).toFixed(5)}); c=${PIV}+(c-${PIV})*${(1 / KONTRAST).toFixed(5)};
  c=mat3(${invers(...INN[0])})*(mat3(${invers(...INN[1])})*exp2(c*16.5-12.47393)); return agx(max(c,0.)*g); }
uniform samplerCube uP0,uP1,uP2,uD0,uD1,uD2; uniform float uFin; uniform vec3 uS0,uS1,uS2,uPw,uPk; uniform float uPn; vec3 vP_;      // rundbilder: fargevekt og dekning for de tre nærmeste, og om man står midt i ett
// rundbildet ser flata bare når dybden der stemmer begge veier: noe foran = skjult, noe langt bak (himmel, en kant) = feil farge
// midten må stemme for seg: en tynn spile som bare stenger midten, slapp halvveis gjennom snittet og ble et dobbeltbilde
float kant_; bool himmel_=false;      // himmel_: tegner himmelen, og innenfra tas bildet bare der det har terreng (6e4 i dybden er himmel; glasset gir himmelen i bildet en annen tone)
float ser(samplerCube D,vec3 d,vec3 n){ float l=length(d),c=abs(dot(n,d))/l,e=l*.008/max(c,.12)+.02,g=l-e,h=l+1.5*e; bool f=l>120.; if(f){ g=60.; h=himmel_&&uEvUte<uEv-.01?5e4:1e6; } vec3 u=normalize(cross(d,abs(d.z)<.8*l?vec3(0.,0.,1.):vec3(1.,0.,0.)))*l*.0045,w=cross(d/l,u); vec2 q=textureLod(D,d,0.).rg; float t=q.r,s=step(g,t)*step(t,h),m=s; float k=floor(q.g/64.); kant_=(q.g-64.*k)/63.; if(k>.5) m*=1.-smoothstep(max(.12,l*.05/max(c,.12)),max(.3,l*.12/max(c,.12)),.05*exp2(k*.2));
  for(int i=0;i<${NS};i++){ float a=float(i)*${(2 * Math.PI / NS).toFixed(4)},r=(i&1)==0?1.:.55; t=textureLod(D,d+(u*cos(a)+w*sin(a))*r,0.).r; s+=step(g,t)*step(t,h); } return m*smoothstep(.7,1.,s/${NS + 1}.)*(f?1.:smoothstep(.015,.12,c)); }      // det fjerne (og himmelen): bildet har det fulle terrenget og modellen bare et forenklet, så der bildet også ser langt, er retningen nok
// Vekta i hver piksel: helst bildet som ser flata fra samme kant som øyet, og fra like langt hold (ellers er det grovt).
float vekt(vec3 a,vec3 n){ vec3 e=vP_-cameraPosition; float l=length(a),k=length(e); return dot(n,a)*dot(n,e)<=0.?0.:exp(-6.*(1.-dot(a,e)/(l*k))-.5*max(0.,l/k-1.)); }      // 0: bildet ser baksiden (en dør er bare 4 cm tykk)
// Det tredje bildet brukes bare der de to nærmeste ikke ser: der de gjør det, ville et tredje bare gjort dem uskarpe.
vec4 rundbilde(vec3 p,vec3 n,float ute){ if(uPk.x<=0.) return vec4(0.,0.,0.,1.); vP_=p; vec3 a=p-uS0,c=vec3(0.); float s=0.,hull=1.,v,w;
  w=uPn>=1.?1.:vekt(a,n); v=uPn>=1.?1.:w>0.?max(uPn,ser(uD0,a,n)):uPn; if(v>0.){ s=v*uPw.x*max(w,1e-3)*(uPn>=1.?1.:max(kant_,.02)); hull=1.-v*uPk.x; c=s*flytt(texture(uP0,a).rgb,0,ute,vec3(1.)); }
  if(uPk.y>0.){ a=p-uS1; w=vekt(a,n); if(w>0.){ v=ser(uD1,a,n); if(v>0.){ w=v*uPw.y*max(w,1e-3)*max(kant_,.02); s+=w; hull*=1.-v*uPk.y; c+=w*flytt(texture(uP1,a).rgb,1,ute,vec3(1.)); } } }
  if(uPk.z>0.&&hull>.02){ a=p-uS2; w=vekt(a,n); if(w>0.){ v=ser(uD2,a,n); if(v>0.){ v*=smoothstep(.02,.15,hull); w=v*uPw.z*max(w,1e-3)*max(kant_,.02); s+=w; hull*=1.-v*uPk.z; c+=w*flytt(texture(uP2,a).rgb,2,ute,vec3(1.)); } } }
  return s<=1e-7?vec4(0.,0.,0.,1.):vec4(c/s,hull); }      // a: hvor mye som mangler
// Der ingen av bildene ser flata, ser de den ofte like ved siden av (bak en kleshenger, langs kanten av et skap): da tas fargen fra det nærmeste
// stedet i samme plan som et av de to nærmeste bildene ser. Bare innen et par meter: lenger unna er flekkene små, og naboene ble til korn i gulvet. Det innbakte lyset er regnet per hjørne i modellen, og bommer mest akkurat i slike kroker.
float krok_;      // hvor lukket det er rundt en flate ingen ser: der er det mørkere enn det innbakte lyset sier
// Uten forgreninger i løkka: med «continue» i den tok det samme ti ganger så lang tid (Metal, 25. desember 2026).
${[0, 1].map(j => `vec4 nabo${j}(vec3 p,vec3 n,float ute){ vec3 a=p-uS${j}; float l=length(a),h=dot(n,a); if(abs(h)<.1*l||h*dot(n,p-cameraPosition)<=0.) return vec4(0.);
  vec3 d=a/l,u=normalize(cross(d,abs(d.z)<.8?vec3(0.,0.,1.):vec3(1.,0.,0.))),w=cross(d,u); vec4 s=vec4(0.),x,y,k; float o=0.,z=0.; vec3 e[4];
  for(int r=0;r<4;r++){ float q=.02*exp2(float(r)*1.3),v=float(r)*.7854+.2,t=cos(v),f=sin(v); vec3 b=(u*t+w*f)*q,c=(w*t-u*f)*q; e[0]=d+b; e[1]=d-b; e[2]=d+c; e[3]=d-c;
    x=h/vec4(dot(n,e[0]),dot(n,e[1]),dot(n,e[2]),dot(n,e[3]))*sqrt(1.+q*q); y=vec4(textureLod(uD${j},e[0],0.).r,textureLod(uD${j},e[1],0.).r,textureLod(uD${j},e[2],0.).r,textureLod(uD${j},e[3],0.).r);
    o+=dot(step(.04,x-y)*step(x-y,vec4(.7)),vec4(1.)); k=step(abs(y-x),.012+.01*x)*step(0.,x); z+=dot(k,vec4(1.)); k/=q*q+.0004;
    if(dot(k,vec4(1.))>0.) s+=vec4(k.x*textureLod(uP${j},e[0],2.).rgb+k.y*textureLod(uP${j},e[1],2.).rgb+k.z*textureLod(uP${j},e[2],2.).rgb+k.w*textureLod(uP${j},e[3],2.).rgb,dot(k,vec4(1.))); }
  krok_=max(krok_,o/16.); return s.a<=0.?vec4(0.):vec4(flytt(s.rgb/s.a,${j},ute,vec3(1.)),smoothstep(0.,3.,z)); }`).join('\n')}
vec4 naboer(vec3 p,vec3 n,float ute){ vec4 a=nabo0(p,n,ute); if(a.a>=1.||uPk.y<=0.) return a; vec4 b=nabo1(p,n,ute); return a.a+b.a<=0.?a:vec4(mix(b.rgb,a.rgb,a.a/(a.a+b.a*(1.-a.a))),max(a.a,b.a)); }
// Speilet viser det rundbildet ser der strålen treffer, ikke speilbildet slik det var fra rundbildets plass: da følger det med når man går.
vec4 speil(vec3 p,vec3 r,vec3 tone){
  for(int j=0;j<2;j++){ if(j==1&&uPk.y<=0.) break; vec3 S=j==0?uS0:uS1; float t=.04,f=0.,d=0.; bool traff=false;
    for(int i=0;i<${MOBIL ? 16 : 30};i++){ vec3 q=p+r*t-S; d=j==0?textureLod(uD0,q,0.).r:textureLod(uD1,q,0.).r; if(d<length(q)&&t>.08){ traff=true; break; } f=t; t=t*${MOBIL ? 1.34 : 1.16}+.01; } if(!traff) continue;
    float a=f,b=t; for(int i=0;i<6;i++){ float m=(a+b)*.5; vec3 q=p+r*m-S; d=j==0?textureLod(uD0,q,0.).r:textureLod(uD1,q,0.).r; if(d<length(q)) b=m; else a=m; }
    vec3 q=p+r*b-S; float l=length(q); d=j==0?textureLod(uD0,q,0.).r:textureLod(uD1,q,0.).r;
    if(abs(d-l)>.05+.03*l){ if(j==0&&uPk.y>0.) continue; vec3 c=vec3(0.),u=normalize(cross(q,vec3(0.,0.,1.)))*l,w=cross(q/l,u); float n=0.;      // skjult av noe: fargen fra det nærmeste stedet ved siden av i samme avstand
      for(int i=0;i<18;i++){ float v=float(i)*2.4,m=.02+.016*float(i); vec3 e=q+(u*cos(v)+w*sin(v))*m; d=j==0?textureLod(uD0,e,0.).r:textureLod(uD1,e,0.).r; if(abs(d-l)<.12*l){ float k=1./(m*m); n+=k; c+=k*(j==0?textureLod(uP0,e,3.).rgb:textureLod(uP1,e,3.).rgb); } } if(n<=0.) continue; return vec4(flytt(c/n,j,0.,tone),1.); }
    return vec4(j==0?flytt(textureLod(uP0,q,0.).rgb,0,0.,tone):flytt(textureLod(uP1,q,0.).rgb,1,0.,tone),1.); }
  return vec4(0.); }
vec4 ut(vec3 c,float ute,float a){
  if(uRaa>1.5) return vec4(vec3(min(length(uSyn),6e4)),1.);
  if(uRaa>.5) return vec4(min(c*(ute>.5?exp2(uEvUte-uEv):1.),vec3(200.)),1.);
  c=agx(c*uHvit*exp2(mix(uEv,uEvUte,ute)+2.05)); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; return vec4(c,a); }
`;
const U = { uHvit: { value: new THREE.Vector3(1, 1, 1) }, uEv: { value: 0 }, uEvUte: { value: UTE_FRA_INNE }, uRaa: { value: 0 }, uMat: { value: null }, uA: { value: null }, uB: { value: null }, uEnv: { value: null }, uOye: { value: new THREE.Vector3() }, uP0: { value: null }, uP1: { value: null }, uD0: { value: null }, uD1: { value: null }, uS0: { value: new THREE.Vector3() }, uS1: { value: new THREE.Vector3() }, uP2: { value: null }, uD2: { value: null }, uS2: { value: new THREE.Vector3() }, uPw: { value: new THREE.Vector3() }, uPk: { value: new THREE.Vector3() }, uPn: { value: 0 }, uFin: { value: 1 }, uInv: { value: kurveInv }, uFv: { value: [0, 1, 2].map(() => new THREE.Vector3(1, 1, 1)) }, uFe: { value: [0, 1, 2].map(() => new THREE.Vector2()) } };
const VS = `
in vec4 aPos; in vec4 aNf; in vec2 aUv; in vec2 aLys; uniform vec3 uLo,uHi; uniform sampler2D uMat;
out vec3 vL,vG,vA,vE,vN,vP; out vec2 vU; out float vUte,vS; flat out ivec2 vI;
void main(){ vec3 p=mix(uLo,uHi,aPos.xyz/65535.); int m=int(aPos.w+.5);
  vec4 a=texelFetch(uMat,ivec2(0,m),0),b=texelFetch(uMat,ivec2(1,m),0),e=texelFetch(uMat,ivec2(2,m),0);
  vG=a.rgb; vA=b.rgb; vE=e.rgb; vS=e.w; vI=ivec2(int(floor(a.w+.5)),int(b.w+.5));
  vec2 o=aNf.xy; o=(o-step(127.5,o)*256.)/127.; vec3 n=vec3(o,1.-abs(o.x)-abs(o.y)); if(n.z<0.) n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.); vN=normalize(n);
  vec2 k=aNf.zw/255.; float l=exp2(aLys.x/65535.*19.-13.); vec3 c=vec3(k,max(0.,1.-k.x-k.y)); c=mix(vec3(.48,.34,.18),c,smoothstep(.0005,.004,l)); vL=c*l/max(dot(c,vec3(.2126,.7152,.0722)),1e-3);
  vUte=step(.5,aLys.y/255.); vL*=max(1.,.008/max(dot(vL,vec3(.2126,.7152,.0722)),1e-5)); vU=aUv/65535.*64.; vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
const FS = `
precision highp float; precision highp sampler2DArray;
in vec3 vL,vG,vA,vE,vN,vP; in vec2 vU; in float vUte,vS; flat in ivec2 vI; uniform sampler2DArray uA,uB; uniform samplerCube uEnv; uniform vec3 uOye; out vec4 farge; ${FELLES}
void main(){ uSyn=vP-cameraPosition; vec2 dx=dFdx(vU),dy=dFdy(vU); vec3 a=vG; vec4 rb=vec4(0.,0.,0.,1.);
  if(uRaa<.5&&vI.y==2&&uPk.x>0.&&uPn<1.){ vec3 V=normalize(cameraPosition-vP),N=normalize(vN); vec4 s=speil(vP,reflect(-V,dot(N,V)<0.?-N:N),vG); if(s.a>0.){ farge=vec4(s.rgb,1.); return; } }
  vec4 nb=vec4(0.); krok_=0.;
  if(uRaa<.5&&vI.y!=1){ rb=rundbilde(vP,normalize(cross(dFdx(vP),dFdy(vP))),vUte); if(rb.a<.004){ farge=vec4(rb.rgb,1.); return; } { float k=uFin*(1.-smoothstep(${MOBIL ? '1.1,1.7' : '1.3,2.2'},length(uSyn))); vec3 n=normalize(cross(dFdx(vP),dFdy(vP))); if(uPk.x>0.&&k>0.){ nb=naboer(vP,n,vUte); nb.a*=k; krok_*=k; } } }
  if(vI.x>=100) a=textureGrad(uB,vec3(vU,float(vI.x-100)),dx,dy).rgb*vG+vA; else if(vI.x>=0) a=textureGrad(uA,vec3(vU,float(vI.x)),dx,dy).rgb*vG+vA;
  a=clamp(a,0.,.97); vec3 V=normalize(cameraPosition-vP),N=normalize(vN); float c=dot(N,V); if(c<0.){N=-N;c=-c;}
  vec3 R=reflect(-V,N); float f=pow(1.-c,5.); vec3 L=vL*a+vE; float al=1.; int k=vI.y; if(k==6) L=a*1.1;
  if(uRaa<.5&&k>0){
    if(k==1){ float F=.04+.6*f; L=textureLod(uEnv,R,1.).rgb*F+vL*.03; al=clamp(F+.05,0.,.6); L/=al; }
    else if(k==2) L=textureLod(uEnv,R,0.).rgb*vG*1.35;
    else if(k==3) L+=textureLod(uEnv,R,1.5).rgb*(.04+.8*f);
    else if(k==4) L=vL*a*.35+textureLod(uEnv,R,3.).rgb*a*.75;
    else L+=textureLod(uEnv,R,3.5).rgb*(.025+.35*f);
  } else if(k==4) L=vL*a*.8;
  if(uRaa<.5&&k==0&&vUte>.5) L+=vL*vS*(.07+.42*f);      // himmelen speiler seg litt i alt ute; vL er himmellyset som når fram, så det blir borte under tak og bak møbler
  float d=length(vP-cameraPosition); if(vUte>.5) L=mix(L,vec3(4.7,4.95,5.1),1.-exp(-max(0.,d-40.)/18000.));      // som «dis» i utsikt.py
  farge=ut(L,k==1||k==2?(uEvUte==uEv?1.:0.):vUte,al);
  if(k==1){ if(uRaa<.5) farge.a*=1.-uPk.x; } else farge.rgb=mix(rb.rgb,mix(farge.rgb*(1.-.7*smoothstep(.4,.9,krok_)),nb.rgb,nb.a),rb.a); }`;

// ---------- oppsett
const tegner = new THREE.WebGLRenderer({ canvas: $('v'), antialias: true, powerPreference: 'high-performance' });
tegner.toneMapping = THREE.NoToneMapping; tegner.outputColorSpace = THREE.LinearSRGBColorSpace;
let skala = Math.min(devicePixelRatio, BUD.skala); tegner.setPixelRatio(skala);
// Rundbildene og dybden rundt hvert punkt kommer ferdige (steg 13 og 14): bildene i ASTC, som skjermkortet leser direkte i 2048 per side for
// 8 MB, og dybden regnet på forhånd. Gjelder telefoner og Mac-er. Skjermkort uten ASTC (Windows) får AVIF i 2048 og regner dybden selv.
const astc = !/[?&]uten/.test(location.search) && self.DecompressionStream && tegner.getContext().getExtension('WEBGL_compressed_texture_astc') || null; let ferdige = false;      // ferdige: modell.json sier at filene finnes
const scene = new THREE.Scene(), kam = new THREE.PerspectiveCamera(70, 1, .05, 12000); kam.up.set(0, 0, 1);
const speilOgGlass = [];
const mat = (extra = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: { ...U, uLo: { value: null }, uHi: { value: null } }, side: THREE.DoubleSide, ...extra });

let nav;                       // gangkart: rute -> gulvhøyder i cm
const N = { ved(x, y) { return Math.floor((y - nav.y0) / nav.c) * nav.nx + Math.floor((x - nav.x0) / nav.c); }, hoy(x, y, z) { let b = null, d = .32; for (const h of nav.m.get(N.ved(x, y)) || []) { const e = Math.abs(h / 100 - z); if (e < d) { d = e; b = h / 100; } } return b; },
  oye(x, y, z) { const k = N.ved(x, y), h = nav.m.get(k) || [], o = nav.e.get(k); let b = OYE, d = .32; h.forEach((v, i) => { const e = Math.abs(v / 100 - z); if (e < d && o) { d = e; b = o[i] / 100; } }); return b; } };      // øyehøyden: lavere under skråtaket
const gulvAv = q => q.g ?? q.p[2] - OYE;
function naermest(x, y, z) { let b, bd = 1e9; for (const [k, v] of nav.m) for (const h of v) { const a = nav.x0 + (k % nav.nx + .5) * nav.c, c = nav.y0 + (Math.floor(k / nav.nx) + .5) * nav.c, d = (a - x) ** 2 + (c - y) ** 2 + 9 * (h / 100 - z) ** 2; if (d < bd) { bd = d; b = [a, c, h / 100]; } } return b; }

const st = { p: [5.6, 2.35, 0], z: 0, oy: OYE, gir: 0, nikk: 0, sti: [], rom: 'stue', fart: 0, v: [0, 0], sving: [0, 0] };
const env = {}, tast = new Set(), spak = { x: 0, y: 0 };
let uren = 3;                  // antall bilder som må tegnes
const gl = tegner.getContext();

// Hva som kan ses fra hvert punkt er regnet ut på forhånd (rundbilder/synlig.mjs). Mens man går, tegnes bare det.
const indekser = [], grupper = [], syn = { punkt: [], maks: null, gaa: null, dybde: null };
// Trekantene som tegnes, ligger i én indeksbuffer, og det finnes to: den ene tegnes mens den andre skrives, litt per bilde, og så byttes de.
// Til 25. desember 2026 ble hele utvalget (opptil 5,7 MB) skrevet i ett bilde, oppå det skjermkortet holdt på å lese, hver gang nærmeste punkt skiftet.
const SKRAP = new Uint32Array(240000);
const indeksBuffer = n => { const b = gl.createBuffer(); tegner.resetState(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, n, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); return b; };      // må bindes som indeksbuffer første gang; siden kan den skrives gjennom COPY_WRITE_BUFFER uten å røre det three har bundet
class Utvalg {
  constructor(himmel, en) {      // en: bare én buffer, til dybden, som tegnes med en gang den er skrevet
    this.scene = new THREE.Scene(); this.scene.matrixAutoUpdate = false; const h = new THREE.Mesh(himmel.geometry, himmel.material); h.frustumCulled = false; h.renderOrder = -1; this.scene.add(h); this.del = []; this.foran = 0; this.byttet = -9; const n = this.plass = Math.round((en ? 1 : 1.5) * Math.max(...syn.punkt.map(q => hodet(q).hode.reduce((s, h) => s + h.n * 3, 0))));
    this.par = (en ? [0] : [0, 1]).map(() => { const b = indeksBuffer(n * 4); return new THREE.GLBufferAttribute(b, gl.UNSIGNED_INT, 1, 4, n); }); if (en) this.par[1] = this.par[0]; }
  utvid() {                      // delene som er kommet siden sist
    indekser.forEach(({ at, A, G, d }, k) => { if (this.del[k]) return; this.gammel = true;
      this.del[k] = d.r.map(([id, , , x, y, z, r]) => { const g = new THREE.BufferGeometry(); for (const q in at) g.setAttribute(q, at[q]); g.setIndex(this.par[this.foran]); g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r); const o = new THREE.Mesh(g, id === 200 ? G : A); o.matrixAutoUpdate = o.visible = false; o.userData.tom = true; if (id >= 200) speilOgGlass.push(o); if (id === 200) o.renderOrder = 5; this.scene.add(o); return o; }); });
  }
  velg(q, straks, q2 = null) {   // q: punktet, q2: punktet på den andre siden av en dør; det som synes derfra, tegnes når det er skrevet ferdig
    if (q && (this.q !== q || this.q2 !== q2 || this.gammel)) { this.q = q; this.q2 = q2; this.gammel = false; this.b = { q, q2, k: 0, o: 0, r: [] }; } if (straks) while (this.b) this.skriv(); return this.scene; }
  arbeid() { if (!this.b || bildeNr < this.byttet + 3) return false; this.skriv(); return true; }      // en MB per bilde, og aldri i en buffer som ble tegnet nå nettopp
  lop(q, k) {                    // [fra, til, fra, til ...] i delens trekanter
    const { hode, n0 } = hodet(q), h = hode[k], d = q.data, ut = []; let i = n0 + h.b[0], s = 0; const tall = () => { let v = 0, a = 0, b; do { b = d[i++]; v |= (b & 127) << a; a += 7; } while (b > 127); return v; };
    for (let j = 0; j < h.l; j++) { const f = s + tall(); s = f + tall(); ut.push(f, s); } return ut; }
  skriv() {
    const B = this.b, S = SKRAP; let n = 0; const legg = () => { if (!n) return; gl.bindBuffer(gl.COPY_WRITE_BUFFER, this.par[1 - this.foran].buffer); gl.bufferSubData(gl.COPY_WRITE_BUFFER, B.o * 4, S, 0, n); B.o += n; n = 0; };
    for (; B.k < this.del.length; B.k++) { const soner = indekser[B.k]?.d.r; if (!this.del[B.k]) continue; const inn = indekser[B.k].ix;
      if (!B.l) { let a = this.lop(B.q, B.k); if (B.q2) { const c = this.lop(B.q2, B.k), u = []; for (let i = 0, j = 0; i < a.length || j < c.length;) { const [f, t] = j >= c.length || i < a.length && a[i] <= c[j] ? [a[i++], a[i++]] : [c[j++], c[j++]]; if (u.length && f <= u.at(-1)) u[u.length - 1] = Math.max(u.at(-1), t); else u.push(f, t); } a = u; }
        B.l = a; B.j = 0; B.z = 0; B.f = a[0]; B.r[B.k] = soner.map(() => [0, 0]); }
      while (B.j < B.l.length) { while ((soner[B.z][1] + soner[B.z][2]) / 3 <= B.f) B.z++; const slutt = Math.min(B.l[B.j + 1], (soner[B.z][1] + soner[B.z][2]) / 3), k = Math.min(slutt - B.f, (S.length - n) / 3 | 0, (this.plass - B.o - n) / 3 | 0); if (!k) { if (n) return legg(); break; }      // full: en MB er skrevet, eller bufferen har ikke plass til mer
        const r = B.r[B.k][B.z]; if (!r[1]) r[0] = B.o + n; r[1] += k * 3; S.set(inn.subarray(B.f * 3, (B.f + k) * 3), n); n += k * 3; B.f += k; if (B.f === B.l[B.j + 1]) { B.j += 2; B.f = B.l[B.j]; } }
      B.l = null; }
    legg(); this.foran = 1 - this.foran; this.byttet = bildeNr; this.b = null; this.vist = B.q;
    this.del.forEach((m, k) => m.forEach((x, z) => { const [a, c] = B.r[k]?.[z] || [0, 0]; x.userData.tom = !c; x.visible = c > 0; x.geometry.setIndex(this.par[this.foran]); x.geometry.setDrawRange(a, c); }));
  }
}
const hodet = q => { if (!q.hode) { q.n0 = 4 + new DataView(q.data.buffer, q.data.byteOffset).getUint32(0, true); q.hode = JSON.parse(new TextDecoder().decode(q.data.subarray(4, q.n0))); } return q; };
// Er det punktet ser, hentet? Uten grupper i modell.json (en side bygget før steg 12) er modellen én gruppe. For å gå holder det
// at ingen gruppe mangler mer enn 1500 trekanter (fra hemsen ses 200 av badets), men dybden til et rundbilde skal ha alt.
const mangler = (q, faa = 1500) => q ? grupper.filter(g => !g.klar && !g.feil && g.deler.reduce((s, d) => s + hodet(q).hode[d.nr].n, 0) > faa) : [];
const alt = () => grupper.every(g => g.klar || g.ingen && !HELE);
function naerPunkt(x, y, z) { let b = null, d = 1e9; for (const q of syn.punkt) { const e = Math.hypot(q.p[0] - x, q.p[1] - y, 2 * (q.p[2] - z)) - (syn.gaa?.q === q ? .15 : 0); if (e < d) { d = e; b = q; } } return b; }
// Aldri hele scenen: på terrassen er den 1,8 millioner trekanter der 0,1 synes, og eierens iPhone 16 Pro krasjet da den ble tegnet der.
// I en døråpning ser man inn i to rom, og lista til det nærmeste punktet mangler det som er bak dørbladet: opptil en femtedel av bildet ble hull.
// Da tegnes også det det nærmeste punktet i naborommet ser.
const punktRom = q => q.rom ||= romVed([q.p[0], q.p[1], q.p[2] - OYE]);
function dorPunkt(q, x, y, z) { let b = null, d = Math.hypot(q.p[0] - x, q.p[1] - y, 2 * (q.p[2] - z)) + .5; for (const o of syn.punkt) { if (punktRom(o) === punktRom(q) || Math.abs(o.p[2] - q.p[2]) > .7) continue; const e = Math.hypot(o.p[0] - x, o.p[1] - y, 2 * (o.p[2] - z)) - (syn.gaa.q2 === o ? .15 : 0); if (e < d) { d = e; b = o; } } return b; }
const velgUtvalg = () => { const p = kam.position.toArray(), q = naerPunkt(...p); syn.gaa.velg(q, false, dorPunkt(q, ...p)); };
const lettScene = (u, ...p) => u ? u === syn.gaa ? u.scene : u.velg(naerPunkt(...p), true) : scene;
let vilHa = null;                // punktet noen venter på, hentes før de andre
async function liste(p, faa) { const q = syn.gaa && naerPunkt(...p); if (!q) return; vilHa = q; await Promise.all(mangler(q, faa).map(hentGruppe)); }

// Mens modellen hentes, vises rundbildet der man starter: man kan se seg rundt med en gang, og resten lastes bak.
const forhand = { t: null, p: null };
async function forhandsvis(info) {
  try {
    const id = location.hash.slice(1) in ROM ? location.hash.slice(1) : 'stue', R = ROM[id];
    const [av, r] = (info.rund || []).map(q => [Math.hypot(q.p[0] - R[1][0], q.p[1] - R[1][1], gulvAv(q) - R[1][2]), q]).sort((a, b) => a[0] - b[0])[0] || [];
    if (!r || av > .2) return;
    if (ferdige) { const p = lagPlass(1024); await strom(await blob(punktfil(r, 'p_')), 'astc', BIT, async (d, i) => { leggSider(p.tex, LITEN, i * BIT, d); await new Promise(f => setTimeout(f)); }); if (forhand.ferdig) return; p.eier = { av: 0, vil: true }; plasser.push(p); forhand.plass = p; return visForhand(r, p.t, R); }
    const im = await pakkUt(await blob(bildefil(r)), BUD.flate);
    if (forhand.ferdig) { im.forEach(b => b.close()); return; }
    const t = new THREE.CubeTexture(im); Object.assign(t, { colorSpace: THREE.NoColorSpace, flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true }); visForhand(r, t, R);
  } catch (e) { console.warn('forhåndsvisning', e); }
}
function visForhand(r, t, R) {
    const p = r.p, e = [R[2][0] - p[0], R[2][1] - p[1], R[2][2] - p[2]]; Object.assign(forhand, { t, p, fil: r.fil }); st.gir = Math.atan2(e[1], e[0]); st.nikk = Math.atan2(e[2], Math.hypot(e[0], e[1])); storrelse(); $('last').classList.add('liten');
    const tegn = () => { if (forhand.ferdig || !forhand.t) return; requestAnimationFrame(tegn); kam.position.set(...p); const cn = Math.cos(st.nikk); kam.lookAt(p[0] + Math.cos(st.gir) * cn, p[1] + Math.sin(st.gir) * cn, p[2] + Math.sin(st.nikk)); const u = U.uP0.value; U.uP0.value = t; tegner.render(rundScene, kam); U.uP0.value = u; };
    tegn();
}
function slippForhand() { if (!forhand.t) return; if (forhand.plass) { forhand.t = null; return; } forhand.t.dispose(); if (!forhand.gitt) for (const b of forhand.t.image) b.close?.(); forhand.t = null; }

async function start() {
  const info = JSON.parse(new TextDecoder().decode(await hent('modell.json')));
  ferdige = astc && info.ferdige?.y === 2 && info.ferdige || false; if (ferdige) { BUD.dybde = info.ferdige.dybde; BUD.inne = lett ? 2 : MOBIL ? 5 : 10; BUD.skarpe = lett ? 2 - lett : MOBIL ? 4 : 8; BUD.bland = 3; }
  // forhåndsbildet får linja for seg selv: startet modellen og teksturene samtidig, kom det først etter 9 s på 9 Mbit
  if (BUD.flate) await Promise.race([forhandsvis(info), new Promise(r => setTimeout(r, 10000))]);
  nav = info.nav; nav.m = new Map(nav.k.map(([k, ...h]) => [k, h])); nav.e = new Map(nav.k.map(([k], i) => [k, nav.o?.[i]]));
  const id0 = location.hash.slice(1) in ROM ? location.hash.slice(1) : 'stue', p0 = ROM[id0][1];
  if (info.grupper) grupper.push(...info.grupper); else grupper.push({ navn: 'alt', fil: info.bin || ['modell.bin'], bytes: info.bytes, deler: info.deler.map((d, nr) => ({ ...d, nr })) });
  if (info.syn2) { for (const [navn, ...p] of info.syn.punkt) syn.punkt.push({ navn, p });
    const l = await hent('lister.bin'); syn.punkt.forEach((q, i) => { const [a, n] = info.syn2.fra[i]; q.data = l.subarray(a, a + n); }); }
  // det som ses herfra hentes først, resten mens man går. Teksturene er fargen sin i snitt til de er kommet: rundbildene dekker det meste
  const q0 = syn.punkt.length && naerPunkt(p0[0], p0[1], p0[2] + OYE), foerst = q0 ? mangler(q0) : grupper, senere = !!info.snitt;
  total = faat + foerst.reduce((s, g) => s + g.bytes, 0) + (senere ? 0 : 4.3e6);
  const m = new Float32Array(4 * 4 * info.mat.length);
  info.mat.forEach((r, i) => { m.set([r[0], r[1], r[2], r[9], r[3], r[4], r[5], r[10], r[6], r[7], r[8], r[11] ?? .5], i * 16); });
  const mt = new THREE.DataTexture(m, 4, info.mat.length, THREE.RGBAFormat, THREE.FloatType); mt.needsUpdate = true; U.uMat.value = mt;
  const snitt = f => { const t = new THREE.DataArrayTexture(new Uint8Array(f.flatMap(c => [...c, 255])), 1, 1, f.length); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  if (senere) { U.uA.value = snitt(info.snitt.stor); U.uB.value = snitt(info.snitt.smaa); }
  const teksturer = async () => { if (ferdige && MOBIL) { for (const [k, navn, n, lag] of [['uA', 'o_stor.bin', ferdige.stor, info.stor.length], ['uB', 'o_smaa.bin', ferdige.smaa, info.smaa.length]]) { const t = await stabelAstc(navn, n, lag); U[k].value?.dispose(); U[k].value = t; uren = 3; } return; }
    for (const [k, f, n] of [['uA', info.stor, BUD.stor], ['uB', info.smaa, BUD.liten ?? Math.min(512, BUD.stor)]]) { const t = await lagStabel(f, n); U[k].value?.dispose(); U[k].value = t; uren = 3; } };      // etter hverandre, så de to ikke ligger pakket ut samtidig
  const sky = await bilde('himmel.jpg'), forst = Promise.all(foerst.map(hentGruppe)); if (!senere) await teksturer(); await forst;
  $('ltekst').textContent = 'Setter opp rommene'; await new Promise(r => setTimeout(r, 30));
  const ht = new THREE.Texture(sky); Object.assign(ht, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, flipY: false, needsUpdate: true, generateMipmaps: false, minFilter: THREE.LinearFilter });
  const h = new THREE.Mesh(new THREE.SphereGeometry(11000, 48, 24), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uH: { value: ht } },
    vertexShader: 'out vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }',
    fragmentShader: `precision highp float; in vec3 d; uniform sampler2D uH; out vec4 farge; ${FELLES} void main(){ vec3 e=normalize(d); float v=acos(clamp(e.z,0.,1.))/1.5707963; vec3 c=textureGrad(uH,vec2(.5-atan(e.y,e.x)/6.2831853,clamp(v,.002,.995)),vec2(.0004),vec2(.0004)).rgb*45.4; uSyn=vec3(6e4); himmel_=true; farge=ut(c,1.,1.); if(uRaa<.5){ vec4 rb=rundbilde(cameraPosition+e*5000.,e,1.); farge.rgb=mix(rb.rgb,farge.rgb,rb.a); } }` }));
  h.frustumCulled = false; h.renderOrder = -1; scene.add(h); tegner.initTexture(ht); sky.close(); ht.image = null;
  if (syn.punkt.length) { syn.gaa = new Utvalg(h); syn.gaa.utvid(); if (!ferdige) { syn.dybde = new Utvalg(h, true); syn.dybde.utvid(); } }
  if (BUD.flate) for (const r of info.rund || []) rund.push({ ...r, st: 0 });
  lagRinger(); byggRom(); storrelse(); const blikk = forhand.t && [st.gir, st.nikk]; forhand.ferdig = true;
  await liste([p0[0], p0[1], p0[2] + OYE]); if (syn.gaa) { syn.gaa.velg(q0); while (syn.gaa.b) { syn.gaa.skriv(); await new Promise(r => setTimeout(r)); } } hopp(id0); if (blikk) [st.gir, st.nikk] = blikk; st.startet = true;
  const s4 = spor.les(), sted = s4.sted3 || ((s4.stopp || []).some(x => Date.now() - x < 20000) && !location.hash && s4.sted4) || null; hvor = () => [...st.p, st.gir, st.nikk, Date.now()]; if (sted && Date.now() - sted[5] < 36e5 && N.hoy(sted[0], sted[1], sted[2]) !== null) { st.p = sted.slice(0, 3); st.z = st.p[2]; st.oy = N.oye(...st.p); [st.gir, st.nikk] = sted.slice(3, 5); settRom(romVed(st.p), true); } spor.sett({ sted3: null });      // tilbake etter at grafikken ble sluppet: der man sto
  $('last').style.opacity = 0; setTimeout(() => $('last').remove(), 600); document.body.classList.add('klar'); $('tips').style.opacity = 1; bomTid = setTimeout(() => { $('tips').style.opacity = 0; }, 7000);
  requestAnimationFrame(loop);
  try { for (let teks = !senere;;) {      // resten i bakgrunnen: det man er på vei til først, så teksturene, så resten; til slutt rundbildene
    const v = grupper.filter(g => !g.klar && !g.feil && !(g.ingen && !HELE)), na = naerPunkt(...kam.position.toArray()), haster = (vilHa && mangler(vilHa)[0]) || (na && mangler(na)[0]);
    if (!haster && !teks) { teks = true; await teksturer().catch(e => console.warn('teksturer', e)); continue; }
    if (!v.length) break; await hentGruppe(haster || v[0]); } } catch (e) { console.warn('resten av modellen', e); }
  arbD?.terminate(); arbD = undefined; if (BUD.flate) forhent();
}
// Er det neste man går inn i, ikke hentet, venter man på terskelen i stedet for å gå inn i et halvt rom.
let venter = 0; function sperret(t) { if (alt() || !syn.gaa) return false; const m = st.sti[Math.min(8, st.sti.length - 1)] || [st.p[0] + .4 * Math.cos(st.gir), st.p[1] + .4 * Math.sin(st.gir), st.p[2]], g = mangler(naerPunkt(m[0], m[1], m[2] + st.oy)); if (!g.length) { if (venter) { venter = 0; $('tips').style.opacity = 0; } return false; }
  for (const x of g) hentGruppe(x); if (!venter) { venter = t; vis('Henter neste rom', 20000); } return true; }
// ---------- én gruppe av modellen: hentes, pakkes ut i en egen tråd og legges på skjermkortet én egenskap om gangen
let arbD, delKo = Promise.resolve(); const stykke = f => () => { try { f(); } catch (e) { console.error(e); } };
const iKo = f => st.startet ? new Promise(ok => jobber.push(() => { stykke(f)(); ok(); })) : new Promise(ok => setTimeout(() => { stykke(f)(); ok(); }));      // før visningen er i gang, tømmer ingen køen
// En buffer lages tom og fylles med en MB per bilde: den største egenskapen er 5,8 MB, og ble lagt opp i ett.
async function tilBuffer(a, type, antall, indekser) { let b; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), C = gl.COPY_WRITE_BUFFER; await iKo(() => { if (indekser) { b = indeksBuffer(u.length); return; } b = gl.createBuffer(); gl.bindBuffer(C, b); gl.bufferData(C, u.length, gl.STATIC_DRAW); });
  for (let o = 0; o < u.length; o += 1e6) await iKo(() => { gl.bindBuffer(C, b); gl.bufferSubData(C, o, u, o, Math.min(1e6, u.length - o)); }); return new THREE.GLBufferAttribute(b, type, antall, a.BYTES_PER_ELEMENT, a.length / antall); }
async function pakkUtDel(bin, d) {
  const v = bin.slice(d.v[0], d.v[0] + d.v[1]), i = bin.slice(d.i[0], d.i[0] + d.i[1]), lib = document.querySelector('script[src*=meshopt]')?.src;
  if (arbD === undefined && lib && self.WebAssembly) try { arbD = new Worker(new URL('henter.js', document.baseURI)); } catch { arbD = null; }
  if (arbD) { const r = await new Promise(ok => { const k = setTimeout(() => ok(null), 20000), f = x => { clearTimeout(k); ok(x); }; arbD.onmessage = e => f(e.data.pos ? e.data : null); arbD.onerror = e => { e.preventDefault?.(); f(null); }; arbD.postMessage({ dekod: { lib, v, i, nv: d.nv, ni: d.ni } }, [v.buffer, i.buffer]); }); if (r) return r; arbD?.terminate(); arbD = null; return pakkUtDel(bin, d); }
  const D = await dekoder(), V = new Uint8Array(d.nv * 20), ix = new Uint8Array(d.ni * 4), pust = () => new Promise(r => setTimeout(r)); D.decodeVertexBuffer(V, d.nv, 20, v); await pust(); D.decodeIndexBuffer(ix, d.ni, 4, i); await pust();
  const s = new Uint16Array(V.buffer), pos = new Uint16Array(d.nv * 4), nf = new Uint8Array(d.nv * 4), uv = new Uint16Array(d.nv * 2), ly = new Uint16Array(d.nv * 2);
  for (let i = 0; i < d.nv; i++) { if (i % 200000 === 199999) await pust(); const a = i * 10; pos.set(s.subarray(a, a + 4), i * 4); nf.set(V.subarray(i * 20 + 8, i * 20 + 12), i * 4); uv[i * 2] = s[a + 6]; uv[i * 2 + 1] = s[a + 7]; ly[i * 2] = s[a + 8]; ly[i * 2 + 1] = V[i * 20 + 18]; }
  return { pos, nf, uv, ly, ix: new Uint32Array(ix.buffer) };
}
function hentGruppe(g) { return g.lofte ||= (async () => { husk('g ' + g.navn);
  try {
    const igjen = async (f, n) => { try { return await hent(f); } catch (e) { if (!n) throw e; await new Promise(ok => setTimeout(ok, 1500)); return igjen(f, n - 1); } }, del = await Promise.all(g.fil.map(f => igjen(f, 3))); let bin = del[0]; if (del.length > 1) { bin = new Uint8Array(g.bytes); let o = 0; for (const x of del) { bin.set(x, o); o += x.length; } } del.length = 0;
    for (const d of g.deler) {
      const u = await (delKo = delKo.catch(() => {}).then(() => pakkUtDel(bin, d))), at = {}; for (const [k, n, type, antall] of [['aPos', 'pos', gl.UNSIGNED_SHORT, 4], ['aNf', 'nf', gl.UNSIGNED_BYTE, 4], ['aUv', 'uv', gl.UNSIGNED_SHORT, 2], ['aLys', 'ly', gl.UNSIGNED_SHORT, 2]]) { at[k] = await tilBuffer(u[n], type, antall); u[n] = null; }
      const lo = new THREE.Vector3(...d.lo), hi = new THREE.Vector3(...d.hi), A = mat(), G = mat({ transparent: true, depthWrite: false }); for (const q of [A, G]) { q.uniforms.uLo.value = lo; q.uniforms.uHi.value = hi; }
      if (!g.ingen) indekser[d.nr] = { ix: u.ix, at, A, G, d };
      if (HELE) { const idx = await tilBuffer(u.ix, gl.UNSIGNED_INT, 1, true);
        for (const [id, a, n, x, y, z, r] of d.r) { const e = new THREE.BufferGeometry(); for (const k in at) e.setAttribute(k, at[k]); e.setIndex(idx); e.setDrawRange(a, n); e.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r);
          const o = new THREE.Mesh(e, id === 200 ? G : A); o.matrixAutoUpdate = false; if (id >= 200) speilOgGlass.push(o); if (id === 200) o.renderOrder = 5; scene.add(o); } }
      if (syn.gaa) await iKo(() => { syn.gaa.utvid(); syn.dybde?.utvid(); uren = 3; });
    }
    g.klar = true;
  } catch (e) { g.feil = true; console.warn('gruppe ' + g.navn, e); if (!st.startet) throw e; } })(); }


// Tunge ting deles i små jobber, én per bilde på skjermen, så gangen ikke rykker.
const jobber = [];
function flateJobb(rt, cc, i, foer, etter) { // tegner én av seks sider av et rundskue. Utvalget velges før «foer» skjuler glasset: ellers kom glasset med i dybden på den første siden
  const bak = tegner.getRenderTarget(), s = lettScene(syn.dybde, cc.position.x, cc.position.y, cc.position.z); foer(); const mip = rt.texture.generateMipmaps; if (i < 5) rt.texture.generateMipmaps = false;
  tegner.setRenderTarget(rt, i); tegner.render(s, cc.children[i]); rt.texture.generateMipmaps = mip; if (i === 5) rt.texture.needsPMREMUpdate = false; tegner.setRenderTarget(bak); etter(); U.uRaa.value = 0;
}
function rundkamera(naer, rt, p) { const cc = new THREE.CubeCamera(naer, 12000, rt); cc.coordinateSystem = tegner.coordinateSystem; cc.updateCoordinateSystem(); cc.position.set(...p); cc.updateMatrixWorld(true); return cc; }

// Speilinger: ett rundskue per rom, tegnet første gang man kommer inn.
const speilBrukt = new Map();
function rundskue(rom) {
  if (env[rom]) { U.uEnv.value = env[rom]; speilBrukt.set(rom, performance.now()); return; } if (env['v' + rom]) return; env['v' + rom] = true;
  // bare de siste rommenes speilinger holdes i minnet (en per rom ble 34 MB på telefon etter en runde)
  for (let ferdige; (ferdige = [...speilBrukt].filter(([g]) => env[g] && g !== rom)).length && speilBrukt.size >= (MOBIL ? 3 : 4);) { const [g] = ferdige.sort((a, b) => a[1] - b[1])[0]; speilBrukt.delete(g); if (U.uEnv.value === env[g]) U.uEnv.value = null; env['rt' + g]?.dispose(); delete env[g]; delete env['rt' + g]; delete env['v' + g]; }
  if (ferdige) { speilBrukt.set(rom, performance.now()); speilFerdig(rom, ferdige.speil[rom]); return; }
  const rt = new THREE.WebGLCubeRenderTarget(rom in SPEIL ? BUD.speil : Math.min(192, BUD.speil), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); env['rt' + rom] = rt; speilBrukt.set(rom, performance.now());
  const R = ROM[rom], cc = rundkamera(.05, rt, SPEIL[rom] || [R[1][0], R[1][1], R[1][2] + 1.5]); let ev, eu, uk;
  const L = [0, 1, 2, 3, 4, 5].map(i => () => { flateJobb(rt, cc, i, () => { ev = U.uEv.value; eu = U.uEvUte.value; uk = U.uEnv.value; U.uEnv.value = null; U.uEv.value = R[3]; U.uEvUte.value = rom === 'terrasse' ? R[3] : UTE_FRA_INNE; U.uRaa.value = 1; for (const o of speilOgGlass) o.visible = false; },
    () => { for (const o of speilOgGlass) o.visible = !o.userData.tom; U.uEv.value = ev; U.uEvUte.value = eu; U.uEnv.value = uk; }); if (i === 5) { env[rom] = rt.texture; if (st.rom === rom) U.uEnv.value = rt.texture; uren = 3; } });
  liste(cc.position.toArray(), 0).then(() => { if (U.uEnv.value || st.startet) jobber.push(...L); else L.forEach(f => f()); });
}

// ---------- rundbilder: ferdig rendrede bilder i øyehøyde, lagt på modellen der de faktisk ser flaten
const rund = [], plasser = []; let henter = 0, arb;
let pakkKo = Promise.resolve();      // én om gangen: tråden har ett svar-håndtak, og forhåndsvisningen og første rundbilde kom ellers i beina på hverandre
// Rundbildene hentes på forhånd, det neste på veien først: kom de først når de trengtes, manglet det nærmeste i 11 % av
// bildene mens man gikk på 30 Mbit, og den grovere modellen syntes til det var tonet inn
const lagret = new Map(); function blob(fil) { let l = lagret.get(fil); if (!l) { l = fetch(fil, { cache: 'force-cache' }).then(r => { if (!r.ok) throw new Error(fil + ' ' + r.status); return r.blob(); }); l.catch(() => lagret.delete(fil)); } else lagret.delete(fil); lagret.set(fil, l); return l; }
// Bare de nærmeste holdes i minnet; resten hentes én gang så nettleseren har dem i mellomlageret sitt (alt i minnet var 103 MB etter en runde).
const filene = r => ferdige ? [punktfil(r, 'p_'), punktfil(r, 'y_')] : [bildefil(r)], varme = new Set();
async function forhent() { const HOLD = MOBIL ? 12 : 40;
  for (;;) { const v = rund.filter(r => r.st !== 3).sort((a, b) => a.av - b.av), naer = new Set(v.slice(0, HOLD).flatMap(filene)); for (const f of [...lagret.keys()]) if (!naer.has(f) && lagret.size > HOLD * 2) lagret.delete(f);
    const f = [...naer].find(f => !lagret.has(f)), k = f || v.flatMap(filene).find(f => !varme.has(f) && !lagret.has(f)); if (!k) { await new Promise(ok => setTimeout(ok, 1000)); continue; }
    try { if (f) await blob(f); else { const l = (await fetch(k, { cache: 'force-cache' })).body.getReader(); while (!(await l.read()).done); } varme.add(k); } catch { await new Promise(ok => setTimeout(ok, 3000)); } } }
const punktfil = (r, k) => r.fil.replace('r_', k).replace('.jpg', '.bin');
const bildefil = r => ferdige ? punktfil(r, 'p_') : punktfil(r, 'h_');      // h_: AVIF i 2048 per side, til skjermkort uten ASTC
// Filene fra steg 13 og 14 pakkes ut i en egen tråd (strom i henter.js) og kommer i biter som legges på skjermkortet etter hvert; f gir false for å stoppe
let arbF, stromNr = 0; const strommer = new Map(), strom = async (fil, slag, bit, f) => {
  if (arbF === undefined) try { arbF = new Worker(new URL('henter.js', document.baseURI)); arbF.onmessage = ({ data: d }) => strommer.get(d.id)?.(d); arbF.onerror = e => { e.preventDefault?.(); arbF = null; for (const s of [...strommer.values()]) s({ feil: 'tråden stoppet' }); }; } catch { arbF = null; }
  if (!arbF) { if (!self.strom) await import(new URL('henter.js', document.baseURI)); let i = 0; return self.strom(fil, slag, bit, b => f(b, i++)); }
  const id = ++stromNr; let i = 0; await new Promise((ok, nei) => { strommer.set(id, async d => { if (d.ferdig || d.feil) { strommer.delete(id); return d.feil ? nei(new Error(d.feil)) : ok(); } let r; try { r = await f(d.b, i++); } catch (e) { nei(e); r = false; } arbF?.postMessage({ id, tatt: 1, stopp: r === false }); if (r === false) { strommer.delete(id); ok(); } }); arbF.postMessage({ id, strom: typeof fil === 'string' ? new URL(fil, document.baseURI).href : fil, arg: [slag, bit] }); });
};
const pakkUt = (url, fl) => (pakkKo = pakkKo.then(() => pakkUt1(url, fl), () => pakkUt1(url, fl)));
function pakkUt1(url, fl) {       // bildet pakkes ut i en egen tråd når nettleseren tillater det
  const krymp = fl < 2048 ? { resizeWidth: fl, resizeHeight: fl, resizeQuality: 'high' } : {}, her = async () => { const im = []; for (const b of await biter(url)) im.push(await createImageBitmap(b, krymp)); return im; };
  if (arb === null) return her();
  return new Promise((ok, nei) => { try { arb ||= new Worker(new URL('henter.js', document.baseURI)); } catch { arb = null; return her().then(ok, nei); }
    const opp = () => { arb?.terminate(); arb = null; her().then(ok, nei); }, k = setTimeout(opp, 20000); arb.onerror = e => { e.preventDefault?.(); clearTimeout(k); opp(); }; arb.onmessage = e => { clearTimeout(k); if (e.data.im) ok(e.data.im); else opp(); }; arb.postMessage({ url, fl: fl < 2048 ? fl : 0 }); });
}
// Dybden lages i to trinn: først avstanden til det nærmeste (i ett delt mål), så, ved siden av den i samme tall, to ting om
// kantene rundt: hvor mye nærmere det står noe like ved (1,8 cm målt der det står: bladene på en plante ligger ikke helt likt
// i modellen og i bildet, og uten det kom de med på veggen bak), og hvor langt det er til en kant, så to rundbilder går
// gradvis over i hverandre i stedet for med en skarp søm i silhuetten av en stol.
let raaDybde = null; const NAER = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { uD: { value: null } },
  vertexShader: 'out vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }',
  fragmentShader: `precision highp float; in vec3 d; uniform highp samplerCube uD; out vec4 farge; void main(){ vec3 e=normalize(d),u=normalize(cross(e,abs(e.z)<.8?vec3(0.,0.,1.):vec3(1.,0.,0.))),w=cross(e,u); float t=textureLod(uD,e,0.).r,m=t,f=1.;
    for(int i=-4;i<=4;i++) for(int j=-4;j<=4;j++){ vec2 o=vec2(float(i),float(j))*${(Math.PI / BUD.dybde).toFixed(6)}; float q=textureLod(uD,e+u*o.x+w*o.y,0.).r; if(length(o)<=.018/q+.003) m=min(m,q); }
    for(int i=0;i<8;i++) for(int j=1;j<=5;j++){ float v=float(i)*.3926991,r=(float(j)-.5*float(i&1))/5.; vec3 o=(u*cos(v)+w*sin(v))*r*.045; float a=textureLod(uD,e+o,0.).r,b=textureLod(uD,e-o,0.).r; if(min(a,b)<t*.97&&1./a+1./b>2.08/t) f=min(f,r-.1); }
    farge=vec4(t,64.*floor(clamp(log2(max((t-m)/.05,1.))*5.,0.,31.))+floor(f*63.+.5),0.,1.); }` });
const naerScene = new THREE.Scene(); { const o = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), NAER); o.frustumCulled = false; naerScene.add(o); }
function lagPlass(fl) {          // en fast plass i skjermkortets minne, som brukes om igjen
  const C = gl.TEXTURE_CUBE_MAP, lag = (P, f) => { const tex = gl.createTexture(), t = new THREE.CubeTexture(); tegner.state.bindTexture(C, tex); f(); for (const [k, v] of P) gl.texParameteri(C, gl['TEXTURE_' + k], typeof v === 'string' ? gl[v] : v);
    const e = tegner.properties.get(t); e.__webglTexture = tex; e.__webglInit = true; return { t, tex }; }, K = [['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['MAG_FILTER', 'LINEAR'], ['MIN_FILTER', 'LINEAR_MIPMAP_LINEAR']];
  if (fl === 2048 && ferdige) return { ...lag([...K, ['MIN_LOD', 1]], () => gl.texStorage2D(C, 4, astc.COMPRESSED_RGBA_ASTC_8x8_KHR, 2048, 2048)), eier: null, lod: 1 };
  if (ferdige) { const a = lag(K, () => gl.texStorage2D(C, 3, astc.COMPRESSED_RGBA_ASTC_8x8_KHR, 1024, 1024)), n = BUD.dybde, d = lag([['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['MAG_FILTER', 'NEAREST'], ['MIN_FILTER', 'NEAREST']], () => gl.texStorage2D(C, 1, gl.RG16F, n, n));
    return { fl, ...a, dt: d.t, dtex: d.tex, eier: null }; }
  const rt = new THREE.WebGLCubeRenderTarget(BUD.dybde, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  return { fl, ...lag(K, () => gl.texStorage2D(C, Math.floor(Math.log2(fl)) + 1, gl.RGBA8, fl, fl)), rt, dt: rt.texture, eier: null };
}
const iJobb = f => new Promise(ok => jobber.push(() => { f(); ok(); }));
let bildeNr = 0; const senere = []; const iFred = () => new Promise(ok => senere.push([bildeNr + 3, ok]));      // tre bilder: da er skjermkortet ferdig med det som ble tegnet sist
// Sidene i en fil etter hverandre: [bredde, nivå, side, start]. Målt med tre nivåer ligger hele bildet på 1024 i 2 MB, og hvert bilde er helt før det brukes:
// et nivå som mangler når teksturen brukes, nullstiller nettleseren først (6 MB i ett bilde på skjermen, og på nytt for hvert nye rundbilde).
const sideliste = nivaa => { let o = 0; return nivaa.flatMap(([n, k]) => [0, 1, 2, 3, 4, 5].map(i => { const s = o; o += n * n / 4; return [n, k, i, s]; })); }, LITEN = sideliste([[1024, 0], [512, 1], [256, 2]]), UNDER = sideliste([[1024, 1], [512, 2], [256, 3]]), OEVERST = sideliste([[2048, 0]]), BIT = 524288;
function leggSider(tex, sider, fra, d) { const F = astc.COMPRESSED_RGBA_ASTC_8x8_KHR; tegner.state.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
  for (const [n, k, i, s] of sider) { const a = Math.max(fra, s), b = Math.min(fra + d.length, s + n * n / 4); if (a < b) gl.compressedTexSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, k, 0, (a - s) / n * 4, n, (b - a) / n * 4, F, d.subarray(a - fra, b - fra)); } }
async function stabelAstc(fil, n, lag) {      // overflatene i ett: lag for lag, alle nivåer
  const C = gl.TEXTURE_2D_ARRAY, tex = gl.createTexture(), t = new THREE.DataArrayTexture(null, n, n, lag), F = astc.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR, m = Math.floor(Math.log2(n)) + 1;
  await iKo(() => { tegner.state.bindTexture(C, tex); gl.texStorage3D(C, m, F, n, n, lag); for (const [k, v] of [['MIN_FILTER', 'LINEAR_MIPMAP_LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'REPEAT'], ['WRAP_T', 'REPEAT']]) gl.texParameteri(C, gl['TEXTURE_' + k], gl[v]);
    const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(C, a.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(a.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); });
  const L = Array.from({ length: m }, (_, k) => Math.ceil(Math.max(1, n >> k) / 6) ** 2 * 16);
  await strom(fil, 'astc', L.reduce((a, b) => a + b), (d, i) => iKo(() => { tegner.state.bindTexture(C, tex); let o = 0; L.forEach((b, k) => { const s = Math.max(1, n >> k); gl.compressedTexSubImage3D(C, k, 0, 0, i, s, s, 1, F, d.subarray(o, o += b)); }); }));
  const e = tegner.properties.get(t); e.__webglTexture = tex; e.__webglInit = true; return t;
}
const rett = () => { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); };
async function speilFerdig(rom, n) {      // speilingene i et rom, regnet på forhånd (steg 14)
  husk('s ' + rom);
  try { const C = gl.TEXTURE_CUBE_MAP, tex = gl.createTexture(), t = new THREE.CubeTexture();
    await iJobb(() => { tegner.state.bindTexture(C, tex); gl.texStorage2D(C, Math.floor(Math.log2(n)) + 1, gl.RGBA16F, n, n); for (const [k, v] of [['MIN_FILTER', 'LINEAR_MIPMAP_LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(C, gl['TEXTURE_' + k], gl[v]); });
    await strom(`e_${rom}.bin`, 'flyt', n * n * 8, (d, i) => iJobb(() => { tegner.state.bindTexture(C, tex); rett(); gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, 0, 0, n, n, gl.RGBA, gl.HALF_FLOAT, new Uint16Array(d.buffer, d.byteOffset, d.length / 2)); })); await iJobb(() => { tegner.state.bindTexture(C, tex); gl.generateMipmap(C); });
    const e = tegner.properties.get(t); e.__webglTexture = tex; e.__webglInit = true; env['rt' + rom] = { width: n, dispose() { gl.deleteTexture(tex); tegner.state.unbindTexture(); } }; env[rom] = t; if (st.rom === rom) U.uEnv.value = t; uren = 3;
  } catch (e) { console.warn('speiling ' + rom, e); }
}
async function hentFerdig(r) {   // rundbildet og dybden rundt det, ferdig regnet: ingen utpakking av bilder og ingen tegning
  r.st = 1; henter++; husk('b ' + r.fil.slice(2, -4));
  try {
    const C = gl.TEXTURE_CUBE_MAP, for_ = forhand.plass && forhand.fil === r.fil, Y = blob(punktfil(r, 'y_')), P = for_ ? null : blob(punktfil(r, 'p_')), p = for_ ? forhand.plass : finnPlass(r); if (for_) forhand.fil = null; p.eier = r; for (const k of ['uD0', 'uD1', 'uD2']) if (U[k].value === p.dt) U[k].value = null; await iFred();
    if (P) await strom(await P, 'astc', BIT, (d, i) => iJobb(() => leggSider(p.tex, LITEN, i * BIT, d)));
    const n = BUD.dybde; await strom(await Y, 'dybde', n * n * 4, (d, i) => iJobb(() => { tegner.state.bindTexture(C, p.dtex); rett(); gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, 0, 0, n, n, gl.RG, gl.HALF_FLOAT, new Uint16Array(d.buffer, d.byteOffset, d.length / 2)); }));
    r.plass = p; r.tid = performance.now(); r.st = 2; uren = 3; henter--;
  } catch (e) { r.st = 3; henter--; console.error(e); }
}
// 2048 per side: noen få plasser for seg, til dem man står ved og er på vei til. Bildet legges i en plass ingen ser, og er det helt, tones det
// inn over det i 1024 ved å slippe nivået gradvis fram (MIN_LOD). Vekslet man grunnivå i stedet, måtte nettleseren lage teksturen på nytt.
let finer = false; const skarpe = [], tekstur = r => r.skarp ? r.skarp.t : r.plass.t;
async function gjorFin(r, vil) {
  let s = skarpe.length < BUD.skarpe ? null : skarpe.find(s => !s.eier) || skarpe.filter(s => !vil.includes(s.eier)).sort((a, b) => b.eier.av - a.eier.av)[0]; if (!s && skarpe.length >= BUD.skarpe) return;
  finer = true; husk('f ' + r.fil.slice(2, -4)); if (s) slippSkarp(s.eier); else skarpe.push(s = lagPlass(2048)); s.eier = r; r.fin = 1; const g = () => s.eier === r && r.st === 2;
  try { await iFred(); tegner.state.bindTexture(gl.TEXTURE_CUBE_MAP, s.tex); gl.texParameterf(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_LOD, s.lod = 1);
    const legg = sider => (d, i) => iJobb(() => { if (g()) leggSider(s.tex, sider, i * BIT, d); }).then(g); await strom(punktfil(r, 'q_'), 'astc', BIT, legg(OEVERST)); if (g()) await strom(await blob(punktfil(r, 'p_')), 'astc', BIT, legg(UNDER));
    if (g()) { r.skarp = s; r.fin = 2; uren = Math.max(uren, 2); } }
  catch (e) { r.fin = 3; s.eier = null; console.warn('skarpt bilde', e); } finally { if (r.fin === 1) { r.fin = 0; if (s.eier === r) s.eier = null; } finer = false; }
}
function slippSkarp(r) { if (!r) return; const s = r.skarp; r.skarp = null; if (r.fin === 2) r.fin = 0; for (const x of skarpe) if (x.eier === r) x.eier = null; if (s) for (const k of ['uP0', 'uP1', 'uP2']) if (U[k].value === s.t) U[k].value = r.plass?.t || null; }
function tonSkarpe(dt) { for (const s of skarpe) if (s.lod > 0 && s.eier?.skarp === s) { const f = Math.ceil(s.lod * 8); s.lod = Math.max(0, s.lod - dt / .35); const n = Math.ceil(s.lod * 8); if (n !== f) { tegner.state.bindTexture(gl.TEXTURE_CUBE_MAP, s.tex); gl.texParameterf(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_LOD, n / 8); } uren = Math.max(uren, 2); } }
function finnPlass(ny) {
  if (plasser.length < BUD.inne) { const p = lagPlass(ny.fl); plasser.push(p); p.eier = ny; return p; }
  const p = plasser.reduce((a, b) => (b.eier.vil ? 0 : 100) + b.eier.av > (a.eier.vil ? 0 : 100) + a.eier.av ? b : a); slippSkarp(p.eier); p.eier.st = 0; p.eier.plass = null; p.eier = ny; return p;
}
async function hentRund(r) {
  if (ferdige) return hentFerdig(r);
  r.st = 1; henter++;
  try {
    // det første rundbildet er ofte det forhåndsvisningen alt har pakket ut: bruk de samme bildene, så det ikke hentes og ligger i minnet to ganger
    const gjenbruk = forhand.t && forhand.fil === r.fil && !forhand.gitt && forhand.t.image.every(b => b.width === Math.min(BUD.flate, b.width));
    // én side om gangen: pakkes ut, lastes opp og slippes før den neste, så bare én side ligger utpakket (4 MB på telefonen, ikke 155)
    const nativ = 2048, fl = gjenbruk ? forhand.t.image[0].width : Math.min(BUD.flate, nativ), deler = gjenbruk ? null : await biter(await blob(bildefil(r))); let p, cc;
    r.fl = fl;
    for (let i = 0; i < 6; i++) { const b = gjenbruk ? (forhand.gitt = true, forhand.t.image[i]) : await createImageBitmap(deler[i], fl < nativ ? { resizeWidth: fl, resizeHeight: fl, resizeQuality: 'high' } : {});
      await new Promise(ok => jobber.push(() => { p ||= finnPlass(r); tegner.state.bindTexture(gl.TEXTURE_CUBE_MAP, p.tex); rett();
        gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, b); b.close(); ok(); })); }
    await liste(r.p, 0);
    jobber.push(() => { tegner.state.bindTexture(gl.TEXTURE_CUBE_MAP, p.tex); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); raaDybde ||= new THREE.WebGLCubeRenderTarget(BUD.dybde, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); cc = rundkamera(.03, raaDybde, r.p); });
    for (let i = 0; i < 6; i++) jobber.push(() => flateJobb(raaDybde, cc, i, () => { U.uRaa.value = 2; for (const o of speilOgGlass) if (o.renderOrder === 5) o.visible = false; }, () => { for (const o of speilOgGlass) o.visible = !o.userData.tom; }));
    for (let i = 0; i < 6; i++) jobber.push(() => { const bak = tegner.getRenderTarget(); for (const k of ['uD0', 'uD1', 'uD2']) if (U[k].value === p.dt) U[k].value = null; NAER.uniforms.uD.value = raaDybde.texture; tegner.setRenderTarget(p.rt, i); tegner.render(naerScene, cc.children[i]); tegner.setRenderTarget(bak); });
    jobber.push(() => { r.plass = p; r.tid = performance.now(); r.st = 2; uren = 3; henter--; });
  } catch (e) { r.st = 3; henter--; console.error(e); }
}
// Står man midt i et rundbilde, tegnes bare bildet: da er det like lett å se seg rundt som i et vanlig foto.
const rundScene = new THREE.Scene(); { const o = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { uP0: U.uP0 },
  vertexShader: 'out vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }', fragmentShader: 'precision highp float; in vec3 d; uniform samplerCube uP0; out vec4 farge; void main(){ farge=vec4(texture(uP0,d).rgb,1.); }' })); o.frustumCulled = false; rundScene.add(o); }
const biter = async b => { const n = new Uint32Array(await b.slice(0, 24).arrayBuffer()); let o = 24; return [...n].map(l => b.slice(o, o += l, 'image/avif')); };      // h_*.bin: seks lengder, så seks bilder
// Ringer på gulvet der rundbildene står: der er bildet i full kvalitet, og et trykk på gulvet ved en ring går dit.
// Står man midt i et rundbilde, finnes det ingen dybde å teste mot, så ringen prøves mot rundbildets egen dybde.
const ringer = new THREE.Scene(), RING = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, uniforms: { uD0: U.uD0, uS0: U.uS0, uMidt: { value: 0 } },
  vertexShader: 'in float aA; out vec3 vP; out vec2 vR; out float vA; void main(){ vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vP=w.xyz; vR=position.xy; vA=aA; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: 'precision highp float; in vec3 vP; in vec2 vR; in float vA; uniform samplerCube uD0; uniform vec3 uS0; uniform float uMidt; out vec4 farge; void main(){ float r=length(vR),w=fwidth(r),a=smoothstep(.135-w,.135+w,r)*(1.-smoothstep(.165-w,.165+w,r));'
    + ' if(uMidt>.5){ vec3 d=vP-uS0; if(length(d)>textureLod(uD0,d,0.).r+.05) discard; } a*=vA*(1.-smoothstep(4.5,8.,length(vP-cameraPosition))); if(a<.01) discard; farge=vec4(1.,1.,1.,a*.7); }' });
let ring = null;
function lagRinger() {
  if (!rund.length) return; const g = new THREE.CircleGeometry(.19, 40); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(rund.length).fill(1), 1));
  ring = new THREE.InstancedMesh(g, RING, rund.length); ring.frustumCulled = false; const m = new THREE.Matrix4();
  rund.forEach((r, i) => ring.setMatrixAt(i, m.makeTranslation(r.p[0], r.p[1], (N.hoy(r.p[0], r.p[1], gulvAv(r)) ?? gulvAv(r)) + .015))); ringer.add(ring);
}
function oppdaterRinger() {      // ringen man står i, og rundbilder som ikke kom, vises ikke
  const a = ring.geometry.attributes.aA; let endret = false;
  rund.forEach((r, i) => { const v = r.av < .35 || r.st === 3 ? 0 : 1; if (a.array[i] !== v) { a.array[i] = v; endret = true; } }); if (endret) a.needsUpdate = true;
}

function velgRund(t) {
  if (!rund.length) return false; const k = kam.position; for (const r of rund) r.av = Math.hypot(r.p[0] - k.x, r.p[1] - k.y, 2 * (r.p[2] - k.z));
  const n = [...rund].sort((a, b) => a.av - b.av);
  // hvor man er om et øyeblikk: på stien, eller rett fram med spaken. De to nærmeste er alltid med, resten av plassene går til dem man er på vei til
  const m0 = st.sti[Math.min(45, st.sti.length - 1)], fart = Math.hypot(...st.v) > .3, f = m0 ? [m0[0], m0[1], m0[2]] : fart ? [st.p[0] + 1.1 * st.v[0], st.p[1] + 1.1 * st.v[1], st.p[2]] : [st.p[0] + 1.3 * Math.cos(st.framme ?? st.gir), st.p[1] + 1.3 * Math.sin(st.framme ?? st.gir), st.p[2]];
  if (st.framme === undefined || t - rolig > 300 && !dra && Math.cos(st.gir - st.framme) < .6) st.framme = st.gir;      // står man stille, gjøres det klart dit man ser: et trykk framover skal ikke vente på bildet
  const fram = r => Math.hypot(r.p[0] - f[0], r.p[1] - f[1], 2 * (gulvAv(r) - f[2])), vil = [...new Set([...n.slice(0, 2), ...[...rund].sort((a, b) => fram(a) - fram(b)).slice(0, BUD.inne)])].slice(0, BUD.inne);
  for (const r of rund) r.vil = vil.includes(r); if (!henter) { const v = vil.find(r => r.st === 0); if (v) hentRund(v); }
  if (ferdige && !finer) { const n = vil.slice(0, BUD.skarpe), q = n.find(r => r.st === 2 && !r.fin); if (q) gjorFin(q, n); }
  const g = Math.min(5, n[BUD.bland] ? n[BUD.bland].av : 5); let ferdig = true, m = 0;       // vekta er null idet et annet blir nærmere
  U.uPw.value.set(0, 0, 0); U.uPk.value.set(0, 0, 0); U.uPn.value = 0;
  for (const r of n.slice(0, BUD.bland)) { if (r.st !== 2 || r.av >= g) continue; const f = Math.min(1, Math.max(0, (t - r.tid) / 500)); if (f < 1) ferdig = false;
    U['uP' + m].value = tekstur(r); U['uD' + m].value = r.plass.dt; U['uS' + m].value.set(...r.p);
    const T = r.tone ||= toneAv(romVed([r.p[0], r.p[1], gulvAv(r)])); U.uFv.value[m].set(st.naa[2] / T[2], st.naa[3] / T[3], st.naa[4] / T[4]); U.uFe.value[m].set(st.naa[0] - T[0], st.naa[1] - T[1]);
    U.uPw.value.setComponent(m, f * ((g - r.av) / (g * (r.av + .02))) ** 2 + 1e-4); U.uPk.value.setComponent(m, f * Math.min(1, (g - r.av) / (.2 * g)));
    if (r === n[0]) U.uPn.value = Math.min(1, Math.max(0, 1.2 - r.av / .03)); m++; }
  for (; m < 3; m++) U['uP' + m].value = U['uD' + m].value = null;      // en tekstur som står bundet uten å brukes, kan ikke skrives i uten at skjermkortet må vente
  const midt = U.uPn.value === 1 && ferdig && st.vant; if (midt) U.uPk.value.set(1, 0, 0); if (!ferdig) uren = 2; return midt;
}

// ---------- bevegelse
function fram(x, y, z) {     // hvor langt det er fritt gulv i blikkretningen, høyst 30 cm (den åpneste av tre stråler, 20 grader til hver side)
  let best = 0; for (const w of [0, .35, -.35]) { const c = Math.cos(st.gir + w), q = Math.sin(st.gir + w); let l = 0; while (l < .3 && N.hoy(x + c * (l + .05), y + q * (l + .05), z) !== null) l += .05; best = Math.max(best, l); } return best;
}
function gaa(dx, dy) {       // ett steg, glir langs vegger, men kommer ikke nærmere enn 30 cm det man ser på
  const f0 = fram(...st.p);
  for (const v of [0, .5, -.5, 1, -1, 1.35, -1.35]) { const c = Math.cos(v) * Math.cos(v), n = Math.sin(v) * Math.cos(v), a = dx * c - dy * n, b = dx * n + dy * c; const x = st.p[0] + a, y = st.p[1] + b, h = N.hoy(x, y, st.p[2]); if (h !== null && (a || b) && fram(x, y, h) >= Math.min(.3, f0) - 1e-6) { st.p = [x, y, h]; return true; } }
  return false;
}
// Hvor mange ruter det er fra en rute til nærmeste kant, 0-6 (30 cm). Veien holder seg midt i døråpningene: den korteste gikk så nær
// dørbladene at øyet skar gjennom dem på vei inn på badet og i garderoben (25. desember 2026).
let klaring = null; const naboer8 = () => { const nx = nav.nx; return [1, -1, nx, -nx, nx + 1, nx - 1, -nx + 1, -nx - 1]; };
function lagKlaring() { klaring = new Map(); let ko = []; const D = naboer8(), alle = []; for (const [k, l] of nav.m) for (const h of l) alle.push([k, h]);
  for (const [k, h] of alle) if (D.some(d => !(nav.m.get(k + d) || []).some(g => Math.abs(g - h) < 29))) { klaring.set(k * 1000 + h, 0); ko.push([k, h]); }
  for (let n = 1; n < 6 && ko.length; n++) { const ny = []; for (const [k, h] of ko) for (const d of D) for (const g of nav.m.get(k + d) || []) if (Math.abs(g - h) < 29 && !klaring.has((k + d) * 1000 + g)) { klaring.set((k + d) * 1000 + g, n); ny.push([k + d, g]); } ko = ny; } }
const STRAFF = [70, 35, 18, 9, 4, 1];
function sti(til) {          // den korteste veien i gangkartet som ikke skraper langs kantene
  const naer = rund.find(r => r.st !== 3 && Math.hypot(r.p[0] - til[0], r.p[1] - til[1]) < .45 && Math.abs(gulvAv(r) - til[2]) < .1); if (naer) til = [naer.p[0], naer.p[1], til[2]];      // rett inn i rundbildet, så det er skarpt med en gang man er framme
  const nx = nav.nx, id = (k, h) => k * 1000 + h, s = naermest(...st.p), a = N.ved(s[0], s[1]), b = N.ved(til[0], til[1]);
  const S = id(a, Math.round(s[2] * 100)), M = id(b, Math.round((N.hoy(til[0], til[1], til[2]) ?? til[2]) * 100)), fra = new Map([[S, -1]]), D = naboer8(); if (!klaring) lagKlaring();
  const pris = new Map([[S, 0]]), kasser = [[S]];      // kassene er ordnet etter pris, i tideler av en rute
  for (let c = 0; c < kasser.length; c++) for (const q of kasser[c] || []) { if (pris.get(q) !== c) continue; if (q === M) { c = 1e9; break; } const k = Math.floor(q / 1000), h = q % 1000;
    D.forEach((d, i) => { for (const g of nav.m.get(k + d) || []) if (Math.abs(g - h) < 29) { const w = id(k + d, g), n = c + (i < 4 ? 10 : 14) + (STRAFF[klaring.get(w)] ?? 0); if (n < (pris.get(w) ?? 1e9)) { pris.set(w, n); fra.set(w, q); (kasser[n] ||= []).push(w); } } }); }
  if (!fra.has(M)) return []; const r = []; for (let q = M; q !== -1; q = fra.get(q)) { const k = Math.floor(q / 1000); r.push([nav.x0 + (k % nx + .5) * nav.c, nav.y0 + (Math.floor(k / nx) + .5) * nav.c, (q % 1000) / 100]); }
  r.reverse(); return r.map((p, i) => { let x = 0, y = 0, n = 0; for (let j = Math.max(0, i - 3); j <= Math.min(r.length - 1, i + 3); j++) { x += r[j][0]; y += r[j][1]; n++; } return i === r.length - 1 ? [...til] : [x / n, y / n, p[2]]; });
}
// glasset skjules mens avstanden måles, som i kanttestens dybde: man skal kunne trykke gjennom det, og et vindu er ikke en vegg
const utenGlass = () => speilOgGlass.filter(o => o.renderOrder === 5 && o.visible).map(o => { o.visible = false; return o; });
// Hvor langt unna er det første man ser i en piksel? Én piksel tegnet med avstand i stedet for farge.
const pekRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true }), pekBuf = new Float32Array(4);
function avstandVed(px, py) {
  const bak = tegner.getRenderTarget(), skjult = utenGlass();
  try { kam.setViewOffset(innerWidth, innerHeight, Math.floor(px), Math.floor(py), 1, 1); U.uRaa.value = 2;
    tegner.setRenderTarget(pekRT); tegner.clear(); tegner.render(lettScene(syn.gaa, kam.position.x, kam.position.y, kam.position.z), kam);
    pekBuf.fill(0); tegner.readRenderTargetPixels(pekRT, 0, 0, 1, 1, pekBuf); return pekBuf[0] > 0 ? pekBuf[0] : null;
  } catch { return null; } finally { kam.clearViewOffset(); U.uRaa.value = 0; tegner.setRenderTarget(bak); for (const o of skjult) o.visible = !o.userData.tom; uren = 2; }
}
// Hvor er det mest å se herfra? Fire striper på én piksels høyde, rett ut til alle kanter, med avstand i stedet for farge.
const siktRT = new THREE.WebGLRenderTarget(64, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true }), siktBuf = new Float32Array(256), siktKam = new THREE.PerspectiveCamera(90, 1, .05, 200);
function friSikt() {
  const bak = tegner.getRenderTarget(), skjult = utenGlass(), k = kam.position, her = romVed(st.p), prover = [], bredde = Math.atan(Math.tan(kam.fov * Math.PI / 360) * kam.aspect);
  try { U.uRaa.value = 2; siktKam.up.set(0, 0, 1); siktKam.position.copy(k); siktKam.setViewOffset(64, 64, 0, 32, 64, 1); const sc = lettScene(syn.gaa, k.x, k.y, k.z);
    for (let q = 0; q < 4; q++) { const v = q * Math.PI / 2; siktKam.lookAt(k.x + Math.cos(v), k.y + Math.sin(v), k.z - .12); siktKam.updateMatrixWorld();
      tegner.setRenderTarget(siktRT); tegner.clear(); tegner.render(sc, siktKam); siktBuf.fill(0); tegner.readRenderTargetPixels(siktRT, 0, 0, 64, 1, siktBuf); if (!siktBuf.some(Boolean)) return null;
      for (let c = 0; c < 64; c++) { const a = v - Math.atan((c + .5) / 32 - 1), d = siktBuf[c * 4] > 0 && siktBuf[c * 4] < 50 ? Math.min(6, siktBuf[c * 4]) : 2.5; prover.push([a, d, romVed([k.x + Math.cos(a) * (d - .05), k.y + Math.sin(a) * (d - .05), st.p[2]]) === her]); } }
  } catch { return null; } finally { U.uRaa.value = 0; tegner.setRenderTarget(bak); for (const o of skjult) o.visible = !o.userData.tom; uren = 2; }
  let best = null, mest = -1;
  for (let i = 0; i < 72; i++) { const v = i / 72 * 2 * Math.PI; let s = 0, n = 0; let r = 0; for (const [a, d, i] of prover) { const e = Math.atan2(Math.sin(a - v), Math.cos(a - v)); if (Math.abs(e) < bredde) { s += Math.sqrt(d); r += i; n++; } } if (n && s / n * (.4 + .6 * r / n) > mest) { mest = s / n * (.4 + .6 * r / n); best = v; } }      // langt å se, og helst i rommet man står i
  return best;
}
function pekPaaGulv(px, py) {
  const v = new THREE.Vector3(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, .5).unproject(kam).sub(kam.position).normalize();
  const d = avstandVed(px, py) ?? 14, k = kam.position;     // strålen stopper ved det første den treffer, ikke i rommet bak veggen
  for (let t = .3; t < Math.min(14, d + .15); t += .04) { const x = k.x + v.x * t, y = k.y + v.y * t, z = k.z + v.z * t; for (const h of nav.m.get(N.ved(x, y)) || []) if (z <= h / 100 && z > h / 100 - .12) return [x, y, h / 100]; if (z < -.2) break; }
  if (d < 14) {                // traff noe som ikke har en gangrute akkurat der (kanten av et trinn, 13 cm fra rekkverket): nærmeste rute like ved, i samme høyde
    const x = k.x + v.x * d, y = k.y + v.y * d, z = k.z + v.z * d; let b = null, bd = .09;
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) for (const h of nav.m.get(N.ved(x + i * nav.c, y + j * nav.c)) || []) { const e = (i * nav.c) ** 2 + (j * nav.c) ** 2; if (h / 100 <= z + .05 && h / 100 > z - .35 && e < bd) { bd = e; b = [x + i * nav.c, y + j * nav.c, h / 100]; } }
    if (b && Math.abs(b[2] - st.p[2]) > .12) return b; }      // samme etasje tas av regelen under, som går bort til det man pekte på
  if (v.z > -.05) return null;                               // tak og vegger høyt oppe: ingen tur
  const t = Math.min((st.p[2] - k.z) / v.z, d);             // bord, sofa eller vegg i veien: nærmeste ledige plass foran den, i samme etasje
  return t < 9 ? [k.x + v.x * t, k.y + v.y * t, st.p[2]] : null;
}
let bomTid = 0;        // et trykk som ikke traff gulvet: si kort hva som virker, i stedet for at ingenting skjer
function vis(tekst, ms) { const t = $('tips'); t.textContent = tekst; t.style.opacity = 1; clearTimeout(bomTid); bomTid = setTimeout(() => { t.style.opacity = 0; bomTid = setTimeout(tipstekst, 700); }, ms); }
const bom = () => vis('Trykk på gulvet for å gå dit.', 1800);
function prikk(x, y) { const p = document.createElement('i'); p.className = 'prikk'; p.style.left = x + 'px'; p.style.top = y + 'px'; document.body.append(p); setTimeout(() => p.remove(), 700); }
function hopp(id) { const R = ROM[id], sl = $('slor'); st.snu = null; st.snuNeste = false; st.fraTrykk = false;        // et kort slør over byttet, så hoppet ikke rykker
  if (st.startet && sl) { sl.style.transition = 'none'; sl.style.opacity = 1; const nr = hopp.nr = (hopp.nr || 0) + 1, framme = async () => { await iFred(); for (const t0 = performance.now(); nr === hopp.nr && performance.now() - t0 < 1500;) { const r = rund.reduce((a, b) => b.av < a.av ? b : a, rund[0]); if (!syn.gaa?.b && (!r || r.st === 2 || r.st === 3)) break; uren = Math.max(uren, 2); await new Promise(ok => setTimeout(ok, 16)); } };
    Promise.race([liste([R[1][0], R[1][1], R[1][2] + OYE]).then(framme), new Promise(ok => setTimeout(ok, 20000))]).then(() => nr === hopp.nr && requestAnimationFrame(() => requestAnimationFrame(() => { sl.style.transition = 'opacity .45s'; sl.style.opacity = 0; uren = 3; }))); } st.p = naermest(...R[1]); st.z = st.p[2]; st.oy = N.oye(...st.p); const e = [R[2][0] - st.p[0], R[2][1] - st.p[1], R[2][2] - st.p[2] - st.oy]; st.gir = Math.atan2(e[1], e[0]); st.nikk = Math.atan2(e[2], Math.hypot(e[0], e[1])); st.sti = []; st.glir = false; st.fart = 0; st.v = [0, 0]; st.sving = [0, 0]; settRom(id, true); uren = 3; }
const toneAv = id => { const R = ROM[id]; return [R[3], id === 'terrasse' ? R[3] : UTE_FRA_INNE, ...hvit(R[4])]; };      // eksponering inne og ute, og hvitpunkt
function settRom(id, straks) {
  if (st.startet && id !== st.rom) { const v = $('romnavn'); v.textContent = ROM[id][0]; v.style.transition = 'none'; v.style.opacity = 1; clearTimeout(settRom.t); settRom.t = setTimeout(() => { v.style.transition = 'opacity .8s'; v.style.opacity = 0; }, 1400); }      // romnavnet kort øverst
  st.rom = st.tone = id; st.lys = toneAv(id);
  if (straks || !st.naa) st.naa = [...st.lys]; rundskue(id);
  const rad = $('romrad'); if (rad) for (const b of rad.children) { const paa = b.dataset.id === id; b.setAttribute('aria-pressed', paa); if (paa) rad.scrollTo({ left: b.offsetLeft - rad.offsetLeft - rad.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' }); }
}
function byggRom() {    // omvisningsknappen står fast til venstre, rommene ruller ved siden av den
  const rad = document.createElement('div'); rad.id = 'romrad';
  if (rund.length) { const t = document.createElement('button'); t.id = 'turknapp'; t.textContent = 'Omvisning'; t.setAttribute('aria-pressed', false); t.onclick = () => st.tur ? stoppTur() : startTur(); $('rom').append(t); }
  for (const id in ROM) { const b = document.createElement('button'); b.dataset.id = id; b.textContent = ROM[id][0]; b.onclick = () => { stoppTur(); hopp(id); }; rad.append(b); }
  $('rom').append(rad); const mer = () => { rad.classList.toggle('mer', rad.scrollLeft + rad.clientWidth < rad.scrollWidth - 4); rad.classList.toggle('foer', rad.scrollLeft > 4); };
  rad.addEventListener('scroll', mer, { passive: true }); addEventListener('resize', mer); mer();
}
// ---------- omvisningen: fra rundbilde til rundbilde gjennom hele leiligheten, med et sakte blikk rundt i hvert
const TUR = ['stue1', 'stue4', 'kjokken1', 'stue6', 'gang1', 'bad1', 'entre1', 'garderobe1', 'hems5', 'hems3', 'soverom1', 'hems1', 'terrasse1', 'terrasse3', 'terrasse4'];
function startTur() { st.snu = null; st.snuNeste = false; st.fraTrykk = false; const q = TUR.map(n => rund.find(r => r.fil === `r_${n}.jpg`)).filter(Boolean); if (!q.length) return; st.tur = { q, i: -1, fase: 'se', t0: -1e9 }; $('turknapp').textContent = 'Stopp'; $('turknapp').setAttribute('aria-pressed', true); $('tips').style.opacity = 0; }
function friRetning(x, y, z) {      // retningen med mest fri gulvflate i gangkartet, glattet over 70 grader så et smalt dørhull ikke vinner
  const K = 36, l = [];
  for (let k = 0; k < K; k++) { const v = k / K * 2 * Math.PI, c = Math.cos(v), q = Math.sin(v); let n = 0; while (n < 6 && N.hoy(x + c * (n + .1), y + q * (n + .1), z) !== null) n += .1; l.push(n); }
  let best = st.gir, mest = -1;
  for (let k = 0; k < K; k++) { let s = 0; for (let j = -3; j <= 3; j++) s += l[(k + j + K) % K] * (4 - Math.abs(j)); if (s > mest + .05) { mest = s; best = k / K * 2 * Math.PI; } }
  return best;
}
function stoppTur() { if (!st.tur) return; st.tur = null; st.sti = []; const b = $('turknapp'); if (b) { b.textContent = 'Omvisning'; b.setAttribute('aria-pressed', false); } }
function tur(t, dt) {
  const T = st.tur; if (!T) return;
  if (T.fase === 'gaa' && !st.sti.length) { T.fase = 'se'; T.t0 = t; T.maal = friSikt() ?? friRetning(...st.p); }
  if (T.fase === 'se') {
    if (t - T.t0 < 5000) {      // sveip fra litt til venstre til litt til høyre for retningen med mest å se
      let d = T.maal - .3 + .6 * (t - T.t0) / 5000 - st.gir; d = Math.atan2(Math.sin(d), Math.cos(d)); st.gir += d * Math.min(1, 2.5 * dt); st.nikk += (-.08 - 1.2 * (OYE - st.oy) - st.nikk) * Math.min(1, 2 * dt); uren = Math.max(uren, 2); return; }
    if (++T.i >= T.q.length) { stoppTur(); vis('Omvisningen er ferdig. Dra eller trykk for å gå videre selv.', 3500); return; }
    const r = T.q[T.i]; st.glir = false; st.sti = sti(naermest(r.p[0], r.p[1], gulvAv(r))); T.fase = 'gaa'; if (!st.sti.length) { T.fase = 'se'; T.t0 = t - 5000; }
  }
}

if (!lett && (spor.les().stopp || []).some(x => Date.now() - x < 20000)) {      // ett stopp: si hvor, så det kan meldes videre
  const d = document.createElement('div'); d.id = 'lett'; d.style.padding = '10px 14px'; d.textContent = `Siden stoppet (${stoppSted || 'ukjent sted'}) og ble lastet på nytt. ${spor.les().hva}: ${foerHendt.join(', ')}`; document.body.append(d); setTimeout(() => d.remove(), 20000); }
if (lett) {
  const d = document.createElement('div'), b = document.createElement('button'); d.id = 'lett'; d.append(`Lettere utgave: ${spor.les().hva} stoppet to ganger (${stoppSted || 'ukjent sted'}). `, b); b.textContent = 'Prøv full kvalitet';
  b.onclick = () => { clearInterval(pulsen); lukket = true; spor.sett({ lett: 0, stopp: [], tung: 0 }); location.reload(); }; document.body.append(d); setTimeout(() => d.remove(), 15000);
}

// ---------- styring
const cv = $('v'), mus = matchMedia('(hover:hover) and (pointer:fine)'); const roligBlikk = matchMedia('(prefers-reduced-motion:reduce)'); let dra = null, zoom = 1;
const tipstekst = () => { $('tips').textContent = mus.matches ? 'Dra med musa for å se deg rundt. Klikk på gulvet eller en ring, eller bruk W, A, S og D, for å gå. Tallene 1-8 bytter rom.' : 'Dra for å se deg rundt, knip for å zoome. Trykk på gulvet eller en ring for å gå dit.'; };
tipstekst(); mus.addEventListener('change', tipstekst);
cv.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.45, Math.min(1.15, zoom * Math.exp(e.deltaY * .0012))); storrelse(); }, { passive: false });
cv.addEventListener('pointerdown', e => { stoppTur(); st.snu = null; st.sving = [0, 0]; if (dra) return; dra = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: e.timeStamp }; cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', e => { if (!dra || e.pointerId !== dra.id) return; const k = kam.fov * Math.PI / 180 / innerHeight * 1.15; const gx = (e.clientX - dra.x) * k, gy = (e.clientY - dra.y) * k, ms = Math.max(1, e.timeStamp - (dra.ts || dra.t)); st.gir += gx; st.nikk = Math.max(-1.35, Math.min(1.35, st.nikk + gy)); dra.ts = e.timeStamp; dra.v = [gx, gy].map((g, i) => .5 * (dra.v?.[i] || 0) + .5 * g * 1000 / ms); dra.x = e.clientX; dra.y = e.clientY; uren = 2; });
const slipp = e => { if (!dra || e.pointerId !== dra.id) return; const d = dra; dra = null; if (d.v && e.type === 'pointerup' && e.timeStamp - d.ts < 60 && !roligBlikk.matches) st.sving = d.v.map(v => Math.max(-4, Math.min(4, v))); if (st.startet && e.type === 'pointerup' && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 9 && e.timeStamp - d.t < 450) { let g = pekPaaGulv(e.clientX, e.clientY); if (g) { prikk(e.clientX, e.clientY); st.fraTrykk = [...st.p]; const r = rund.map(r => [Math.hypot(r.p[0] - g[0], r.p[1] - g[1], 2 * (gulvAv(r) - g[2])), r]).sort((a, b) => a[0] - b[0])[0]; if (r && r[0] < 1) g = [r[1].p[0], r[1].p[1], gulvAv(r[1])]; st.glir = false; st.sti = sti(naermest(...g)); $('tips').style.opacity = 0; } else bom(); } };
cv.addEventListener('pointerup', slipp); cv.addEventListener('pointercancel', slipp);
// to fingre: knip for å zoome (den første fingeren slutter da å dra)
const fingre = new Map(); let knip = null;
const knipAvstand = () => { const [a, b] = [...fingre.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
cv.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; fingre.set(e.pointerId, [e.clientX, e.clientY]); if (fingre.size === 2) { dra = null; st.sving = [0, 0]; knip = { d: knipAvstand(), z: zoom }; } });
cv.addEventListener('pointermove', e => { if (!fingre.has(e.pointerId)) return; fingre.set(e.pointerId, [e.clientX, e.clientY]); if (knip && fingre.size === 2) { zoom = Math.max(.45, Math.min(1.15, knip.z * knip.d / Math.max(20, knipAvstand()))); storrelse(); } });
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => { fingre.delete(e.pointerId); if (fingre.size < 2) knip = null; });
const sp = $('spak'), kn = sp.firstElementChild;
sp.addEventListener('pointerdown', e => { stoppTur(); sp.setPointerCapture(e.pointerId); flytt(e); $('tips').style.opacity = 0; });
sp.addEventListener('pointermove', e => { if (sp.hasPointerCapture(e.pointerId)) flytt(e); });
for (const t of ['pointerup', 'pointercancel']) sp.addEventListener(t, () => { spak.x = spak.y = 0; kn.style.transform = ''; });
function flytt(e) { const r = sp.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 44, y = (e.clientY - r.top - r.height / 2) / 44; const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l; spak.x = x; spak.y = -y; kn.style.transform = `translate(${x * 38}px,${y * 38}px)`; }
const TAST = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'v', KeyD: 'h', ArrowLeft: 'l', ArrowRight: 'r' };
addEventListener('keydown', e => { const n = +e.key, ider = Object.keys(ROM); if (TAST[e.code] || n >= 1 && n <= ider.length) stoppTur(); if (st.startet && n >= 1 && n <= ider.length && !e.metaKey && !e.ctrlKey && !e.altKey) { hopp(ider[n - 1]); return; } if (TAST[e.code] && !e.metaKey && !e.ctrlKey) { tast.add(TAST[e.code]); $('tips').style.opacity = 0; if (e.target === cv || e.target === document.body) e.preventDefault(); } });
addEventListener('keyup', e => tast.delete(TAST[e.code])); addEventListener('blur', () => tast.clear());
// stående telefon: minst 50 grader i bredden, ellers er et lite rom bare vegg
// Lerretet lages bare på nytt når størrelsen faktisk er ny: knipezoom kaller hit for hver bevegelse, og hvert nytt lerret er 50 MB ved siden av det gamle.
let maalt = ''; function storrelse() { const m = innerWidth + 'x' + innerHeight; if (m !== maalt) { maalt = m; tegner.setSize(innerWidth, innerHeight, false); } kam.aspect = innerWidth / innerHeight; kam.fov = (kam.aspect < 1 ? Math.min(90, Math.max(78, 2 * Math.atan(Math.tan(25 * Math.PI / 180) / kam.aspect) * 180 / Math.PI)) : 62) * zoom; kam.updateProjectionMatrix(); uren = 3; }
let snudd = 0; addEventListener('resize', () => { if (!MOBIL) return storrelse(); clearTimeout(snudd); snudd = setTimeout(storrelse, 120); });      // iOS melder flere størrelser mens telefonen snus
addEventListener('hashchange', () => { const id = location.hash.slice(1); if (st.startet && id in ROM) { stoppTur(); hopp(id); } });      // en lenke til et rom når siden alt er åpen
// Mister nettleseren grafikken (ofte etter en stund i bakgrunnen på telefon), lastes siden på nytt når den vises igjen
// En skjult visning slipper grafikken. Alle åpne visninger deler én grafikkprosess i iOS, og en lenke til et rom åpner en ny
// mens den gamle blir liggende: fire visninger tok 295 MB der én tar 90 (iOS-simulatoren, 23. desember 2026), og det vokste
// for hver lenke. Å slippe grafikkonteksten var ikke nok: grafikkprosessen vokste likevel, side for side. Etter 30 s skjult
// laster siden seg derfor på nytt som en tom side som venter (se «sover» øverst), og kommer man tilbake, starter den der man sto.
let skjultTid = 0;
const sov = () => { if (document.visibilityState !== 'hidden' || !st.startet || lukket) return; clearInterval(pulsen); lukket = true; spor.sett({ tung: 0, sover: 1, sted3: [...st.p, st.gir, st.nikk, Date.now()] }); location.reload(); };
document.addEventListener('visibilitychange', () => { clearTimeout(skjultTid); if (document.visibilityState === 'hidden') skjultTid = setTimeout(sov, 30000); });
// Åpnes en ny visning, sover de skjulte med en gang: den nye trenger mest minne nettopp mens den laster
try { const k = new BroadcastChannel('gaa3'); k.onmessage = sov; k.postMessage('ny'); } catch { /* eldre nettleser: da etter 30 s */ }
cv.addEventListener('webglcontextlost', e => {
  e.preventDefault(); if ($('tapt')) return; const d = document.createElement('div'), b = document.createElement('button'); d.id = 'tapt';
  d.append(Object.assign(document.createElement('p'), { textContent: 'Nettleseren slapp grafikken. Siden lastes på nytt.' }), b); b.textContent = 'Last inn nå'; b.onclick = () => location.reload();
  document.body.append(d);
  if (document.visibilityState === 'visible') { stoppet('grafikken'); lukket = true; setTimeout(() => location.reload(), 1500); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') location.reload(); });
});

const tider = []; let helt = false, forrige = 0, rolig = 0, sist = 0, snitt = 16, antall = 0, gaaSkala = Math.min(skala, BUD.gaa ?? (MOBIL ? 1.3 : 1.5)), gaaStart = gaaSkala, vent = 600, hevet = -1e9; BUD.full = skala; BUD.minst = Math.min(skala, MOBIL && !lett ? 1.6 : MOBIL ? 1 : .7);
function loop(t) {
  requestAnimationFrame(loop); const dt = Math.min(.05, (t - forrige) / 1000 || 0); forrige = t; bildeNr++; while (senere.length && senere[0][0] <= bildeNr) senere.shift()[1]();
  stedNaa = ROM[st.rom][0]; tungNaa = jobber.length > 0 || !!henter;      // det som kan ta minnet: rundbilder på vei inn og jobber i køen
  if (!dra && (Math.abs(st.sving[0]) > .02 || Math.abs(st.sving[1]) > .02)) { st.gir += st.sving[0] * dt; st.nikk = Math.max(-1.35, Math.min(1.35, st.nikk + st.sving[1] * dt)); const a = Math.exp(-5.5 * dt); st.sving[0] *= a; st.sving[1] *= a; rolig = Math.max(rolig, t - 200); uren = 2; }      // blikket glir ut når fingeren slipper
  if (tast.has('l')) { st.gir += 1.8 * dt; st.snu = null; uren = 2; } if (tast.has('r')) { st.gir -= 1.8 * dt; st.snu = null; uren = 2; }
  let f = spak.y + tast.has('f') - tast.has('b'), s = spak.x + tast.has('h') - tast.has('v'); const l = Math.hypot(f, s);
  const stopp = (l > .08 || st.sti.length) && !st.glir && sperret(t);
  // farten bygges opp og ned over et par tideler: full fart fra første bilde og bråstopp i det siste kjentes som et rykk
  if (l > .08) { st.sti = []; st.glir = false; st.fraTrykk = false; st.snu = null; rolig = t; }
  { const k = l > .08 && !stopp ? FART / Math.max(1, l) : 0, c = Math.cos(st.gir), q = Math.sin(st.gir), a = Math.min(1, (k ? 7 : 11) * dt), V = st.v; V[0] += ((c * f + q * s) * k - V[0]) * a; V[1] += ((q * f - c * s) * k - V[1]) * a;
    if (!st.sti.length && Math.hypot(...V) > .04) { if (!gaa(V[0] * dt, V[1] * dt)) V[0] = V[1] = 0; rolig = t; uren = 2; } else if (!k) V[0] = V[1] = 0; }
  if (l > .08) st.fart = 0;
  else if (st.sti.length) { rolig = t;
    const full = FART * (st.glir ? .45 : st.tur ? .8 : 1.15), rest = st.sti.length * nav.c; st.fart = stopp ? 0 : Math.min(full, st.fart + 3.5 * dt, Math.sqrt(.02 + 3.2 * rest)); let igjen = st.fart * dt; while (st.sti.length && igjen > 0) { const m = st.sti[0], dx = m[0] - st.p[0], dy = m[1] - st.p[1], d = Math.hypot(dx, dy); if (d <= igjen) { st.p = [...m]; st.sti.shift(); igjen -= d; } else { st.p[0] += dx / d * igjen; st.p[1] += dy / d * igjen; st.p[2] = m[2]; igjen = 0; } }
    // blikket følger et punkt 2 m fram på stien, og løfter eller senker seg med trappa
    const m = st.sti[Math.min(40, st.sti.length - 1)]; if (m && !dra && !st.glir) { const d = Math.hypot(m[0] - st.p[0], m[1] - st.p[1]); if (d > .15) { let g = Math.atan2(m[1] - st.p[1], m[0] - st.p[0]) - st.gir; g = Math.atan2(Math.sin(g), Math.cos(g)); st.gir += g * Math.min(1, 1.8 * dt); }
      const nk = Math.max(-.45, Math.min(.45, .8 * Math.atan2(m[2] - st.p[2], Math.max(d, .3)))) - .1; st.nikk += (nk - st.nikk) * Math.min(1, 1.5 * dt); } uren = 2;
  }
  else if (t - rolig > 300) { // stopper man like ved et rundbilde, glir man de siste centimeterne inn i det
    const r = rund.find(r => r.av < .5 && r.av > .004 && r.st === 2); if (r && r !== st.proevd) { st.proevd = r; const v = sti([r.p[0], r.p[1], gulvAv(r)]); if (v.length && v.length < 9) { st.glir = true; st.sti = v; } }
    // kom man fram med nesa mot en vegg eller et skap, snur blikket seg sakte mot rommet
    else if (st.fraTrykk && t - rolig > 700 && !st.tur && !dra) { const f = st.fraTrykk; st.fraTrykk = false; if (Math.hypot(st.p[0] - f[0], st.p[1] - f[1]) > .6) { const d = [.25, .5, .75].map(q => avstandVed(innerWidth * q, innerHeight / 2) ?? 9); if (d[0] + d[1] + d[2] < 4.2) st.snuNeste = true; } }      // retningen regnes i neste bilde, så målingene deles på to
  }
  if (l > .08) st.proevd = null;
  tur(t, dt);
  if (st.snuNeste) { st.snuNeste = false; if (!dra && !st.sti.length) st.snu = friSikt() ?? friRetning(...st.p); }
  if (st.snu != null) { let d = st.snu - st.gir; d = Math.atan2(Math.sin(d), Math.cos(d)); if (dra || st.sti.length || Math.abs(d) < .01) st.snu = null; else { st.gir += d * Math.min(1, 2.2 * dt); uren = 2; } }
  st.z += (st.p[2] - st.z) * Math.min(1, 11 * dt); if (Math.abs(st.p[2] - st.z) > .002) uren = 2;
  const r = romVed(st.p); if (r !== st.rom) settRom(r);
  // øyet venner seg til rommet man er på vei inn i: 1,2 m før døra i stedet for etter den, der hele stua sto blå i to sekunder (men ikke ut: da ble hemsen svart)
  { let m = st.sti.length ? st.sti[Math.min(24, st.sti.length - 1)] : l > .08 && f > 0 ? [st.p[0] + .8 * Math.cos(st.gir), st.p[1] + .8 * Math.sin(st.gir), st.p[2]] : null, n = m && (st.sti.length || N.hoy(...m) !== null) ? romVed(m) : r; if (n === 'terrasse') n = r; if (n !== st.tone) { st.tone = n; st.lys = toneAv(n); } }
  st.vant = st.lys.every((l, i) => Math.abs(l - st.naa[i]) < .05);      // øyet har vent seg til rommet
  if (st.vant) st.naa = [...st.lys]; else { st.lys.forEach((l, i) => { st.naa[i] += (l - st.naa[i]) * Math.min(1, 2.6 * dt); }); uren = 2; }
  if (syn.gaa) velgUtvalg(); if (syn.gaa?.arbeid()) uren = Math.max(uren, 1); else for (let i = uren > 0 ? 1 : 2; i-- && jobber.length;) jobber.shift()();      // én ting per bilde, høyst en MB
  tonSkarpe(dt);
  const ro = t - rolig > 250 && !dra && !jobber.length; if (ro && !helt) uren = Math.max(uren, 1);      // til slutt ett bilde i full kvalitet
  if (uren <= 0) { sist = 0; return; } uren--;
  U.uEv.value = st.naa[0]; U.uEvUte.value = st.naa[1]; U.uHvit.value.set(st.naa[2], st.naa[3], st.naa[4]);
  const oy = N.oye(st.p[0], st.p[1], st.p[2]); if (Math.abs(oy - st.oy) > .002) { st.oy += (oy - st.oy) * Math.min(1, 5 * dt); uren = Math.max(uren, 1); }
  kam.position.set(st.p[0], st.p[1], st.z + st.oy); const cn = Math.cos(st.nikk); kam.lookAt(kam.position.x + Math.cos(st.gir) * cn, kam.position.y + Math.sin(st.gir) * cn, kam.position.z + Math.sin(st.nikk));
  // Kroppen er 13 cm fra dørbladet når man går gjennom en dør, og da er det bare i veien: det som er nærmere enn 24 cm, tegnes ikke der. Ellers er grensa 10,
  // for planten foran bokhylla er nær nok til å forsvinne
  { const dor = syn.gaa?.q2 && [syn.gaa.q, syn.gaa.q2].some(q => ['bad', 'garderobe', 'soverom', 'terrasse'].includes(punktRom(q))), n = Math.min(dor ? .24 : .1, .09 / (Math.tan(kam.fov * Math.PI / 360) * kam.aspect)); if (Math.abs(n - kam.near) > .002) { kam.near += (n - kam.near) * Math.min(1, 8 * dt); kam.updateProjectionMatrix(); uren = Math.max(uren, 1); } }
  const midt = velgRund(t);
  const hel = midt || ro && uren === 0, v = hel ? BUD.full : gaaSkala; helt = hel; if (v !== skala) { skala = v; tegner.setPixelRatio(v); sist = 0; }
  const fp = forhand.t && !midt && forhand.p, fv = fp && Math.hypot(kam.position.x - fp[0], kam.position.y - fp[1], kam.position.z - fp[2]) < .02;      // rundbildet fra lastingen, til det ekte er klart
  if (midt || fp && !fv) slippForhand();
  if (fv) { const u = U.uP0.value; U.uP0.value = forhand.t; tegner.render(rundScene, kam); U.uP0.value = u; uren = Math.max(uren, 1); }
  else tegner.render(midt ? rundScene : hel && HELE && alt() ? scene : lettScene(syn.gaa, kam.position.x, kam.position.y, kam.position.z), kam);
  if (ring && !fv) { oppdaterRinger(); RING.uniforms.uMidt.value = midt ? 1 : 0; RING.depthTest = !midt; tegner.autoClear = false; tegner.render(ringer, kam); tegner.autoClear = true; }
  // går det tregt mens man beveger seg, tegnes det grovere til man står stille
  // gangoppløsningen går ned når bildene er trege, og opp igjen etter et par sekunder med jevne: et rykk av hopp og opplasting skal ikke gjøre resten av besøket uskarpt, men et nivå som faller rett igjen, prøves sjeldnere og sjeldnere.
  // På telefon er det én oppløsning både i ro og i bevegelse, og den går bare ned: ellers lages lerretet på nytt hver gang man stopper.
  // medianen av de siste 45 bildene bestemmer: noen rykk under lasting gjorde ellers hele gangen uskarp
  if (midt || skala !== gaaSkala) sist = 0; else { if (sist) { tider.push(t - sist); if (tider.length > 45) tider.shift(); snitt = [...tider].sort((a, b) => a - b)[tider.length >> 1]; if (++antall > 45 && snitt > 21 && U.uFin.value && gaaSkala > BUD.minst) { U.uFin.value = 0; antall = 0; tider.length = 0; }      // først går utfyllingen av det ingen bilder ser, så oppløsningen
      else if (antall > 45 && snitt > 25 && gaaSkala > BUD.minst) { gaaSkala = Math.max(BUD.minst, gaaSkala * .82); if (MOBIL) BUD.full = gaaSkala; antall = 0; tider.length = 0; if (t - hevet < 4000) vent = Math.min(7680, vent * 2); }
      else if (!MOBIL && antall > vent && snitt < 20 && gaaSkala < gaaStart) { gaaSkala = Math.min(gaaStart, gaaSkala / .82); antall = 0; hevet = t; } } sist = t; }
}
// Steg 14 leser dybden ut herfra: seks sider på rad, avstand og kanttall som halve flyttall
function lesKube(tk, n, kanaler) { const ut = new Uint16Array(6 * n * n * kanaler), gl = tegner.getContext(), fb = gl.createFramebuffer(), f = new Float32Array(n * n * 4); tegner.state.bindFramebuffer(gl.FRAMEBUFFER, fb);
  for (let i = 0; i < 6; i++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, tegner.properties.get(tk).__webglTexture, 0); gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, f); for (let k = 0; k < n * n; k++) for (let c = 0; c < kanaler; c++) ut[(i * n * n + k) * kanaler + c] = THREE.DataUtils.toHalfFloat(c === 3 ? 1 : Math.min(65000, f[k * 4 + c])); }
  tegner.state.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); return ut; }
self.__st = { velgUtvalg, rund, grupper, jobber, avstandVed, friSikt, syn, scene, lettScene, nav: () => nav, get skala() { return [skala, gaaSkala]; }, BUD, env, st, hopp, tegner, kam, U, sti, naermest, plasser, lesKube, get uren() { return uren; }, tving() { uren = 2; }, lagret, skarpe };
start().catch(e => { $('ltekst').textContent = 'Modellen ble ikke hentet. Last siden på nytt. (' + e.message + ')'; console.error(e); });
