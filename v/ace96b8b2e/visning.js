// Leiligheten til fots. Lyset er regnet ut på forhånd (Cycles) og ligger i hvert punkt i modellen,
// så telefonen eller maskinen bare trenger å tegne farge × lys. Koordinater: x øst, y nord, z opp, i meter.
import * as THREE from './lib/three.module.min.js';

const $ = id => document.getElementById(id);
const OYE = 1.6, FART = 1.7;

// Rommene: [navn, startpunkt, blikk mot, eksponering i stopp, hvitpunkt i kelvin]
const ROM = {
  stue: ['Stua', [3.425, 0.875, 0], [0.7, 2.18, 1.3], -0.1, 4700],
  kjokken: ['Kjøkkenet', [1.675, 3.225, 0], [2.95, 4.85, 1.0], 1.2, 4500],
  bad: ['Badet', [6.675, 4.025, 0], [5.4, 4.0, 1.25], 0.3, 2700],
  entre: ['Entreen', [7.675, 2.375, 0], [8.05, 4.6, 0.95], 2.4, 3200],
  garderobe: ['Garderoben', [7.575, 1.475, 0], [7.05, -0.1, 1.05], 1.9, 2900],
  hems: ['Hemsen', [4.625, 4.525, 2.45], [2.2, 4.2, 3.4], -0.45, 5200],
  soverom: ['Soverommet', [5.675, 3.875, 2.45], [8.3, 3.7, 3.2], 1.4, 5200],
  terrasse: ['Terrassen', [2.575, 9.375, 2.9], [3.1, 6.0, 3.7], -5.0, 5700],
};
const UTE_FRA_INNE = -4.3;      // eksponering på det man ser gjennom vinduene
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
const MOBIL = matchMedia('(pointer:coarse)').matches;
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
const BUD = MOBIL ? [{ flate: 1024, dybde: 384, bland: 3, inne: 3, skala: 2, gaa: 2, stor: 512, liten: 256, speil: 256 }, { flate: 768, dybde: 256, bland: 1, inne: 2, skala: 1.25, stor: 256, speil: 128 }, { flate: 512, dybde: 256, bland: 1, inne: 1, skala: 1, stor: 256, speil: 96 }][lett]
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
vec3 flytt(vec3 c,int i,float ute){ vec3 g=uFv[i]*exp2(mix(uFe[i].x,uFe[i].y,ute)); if(all(lessThan(abs(g-1.),vec3(.01)))) return c;
  c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); c=mat3(${invers(...UTM[0])})*pow(max(mat3(${invers(...UTM[1])})*c,0.),vec3(1./2.2));
  c=c*(511./512.)+.5/512.; c=vec3(texture(uInv,vec2(c.r,.5)).r,texture(uInv,vec2(c.g,.5)).r,texture(uInv,vec2(c.b,.5)).r); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,${(1 / METNING).toFixed(5)}); c=${PIV}+(c-${PIV})*${(1 / KONTRAST).toFixed(5)};
  c=mat3(${invers(...INN[0])})*(mat3(${invers(...INN[1])})*exp2(c*16.5-12.47393)); return agx(max(c,0.)*g); }
uniform samplerCube uP0,uP1,uP2,uD0,uD1,uD2; uniform vec3 uS0,uS1,uS2,uPw,uPk; uniform float uPn; vec3 vP_;      // rundbilder: fargevekt og dekning for de tre nærmeste, og om man står midt i ett
// rundbildet ser flata bare når dybden der stemmer begge veier: noe foran = skjult, noe langt bak (himmel, en kant) = feil farge
// midten må stemme for seg: en tynn spile som bare stenger midten, slapp halvveis gjennom snittet og ble et dobbeltbilde
float kant_;
float ser(samplerCube D,vec3 d,vec3 n){ float l=length(d),c=abs(dot(n,d))/l,e=l*.012/max(c,.12)+.03,g=l-e,h=l+2.*e; vec3 u=normalize(cross(d,abs(d.z)<.8*l?vec3(0.,0.,1.):vec3(1.,0.,0.)))*l*.0045,w=cross(d/l,u); vec2 q=textureLod(D,d,0.).rg; float t=q.r,s=step(g,t)*step(t,h),m=s; float k=floor(q.g/64.); kant_=(q.g-64.*k)/63.; if(k>.5) m*=1.-smoothstep(max(.12,l*.05/max(c,.12)),max(.3,l*.12/max(c,.12)),.05*exp2(k*.2));
  for(int i=0;i<${NS};i++){ float a=float(i)*${(2 * Math.PI / NS).toFixed(4)},r=(i&1)==0?1.:.55; t=textureLod(D,d+(u*cos(a)+w*sin(a))*r,0.).r; s+=step(g,t)*step(t,h); } return m*smoothstep(.7,1.,s/${NS + 1}.)*smoothstep(.015,.12,c)*(1.-smoothstep(80.,200.,l)); }      // det fjerne: dybden er den forenklede modellens, fargen det fulle terrengets
// Vekta i hver piksel: helst bildet som ser flata fra samme kant som øyet, og fra like langt hold (ellers er det grovt).
float vekt(vec3 a,vec3 n){ vec3 e=vP_-cameraPosition; float l=length(a),k=length(e); return dot(n,a)*dot(n,e)<=0.?0.:exp(-6.*(1.-dot(a,e)/(l*k))-.5*max(0.,l/k-1.)); }      // 0: bildet ser baksiden (en dør er bare 4 cm tykk)
// Det tredje bildet brukes bare der de to nærmeste ikke ser: der de gjør det, ville et tredje bare gjort dem uskarpe.
vec4 rundbilde(vec3 p,vec3 n,float ute){ if(uPk.x<=0.) return vec4(0.,0.,0.,1.); vP_=p; vec3 a=p-uS0,c=vec3(0.); float s=0.,hull=1.,v,w;
  w=uPn>=1.?1.:vekt(a,n); v=uPn>=1.?1.:w>0.?max(uPn,ser(uD0,a,n)):uPn; if(v>0.){ s=v*uPw.x*max(w,1e-3)*(uPn>=1.?1.:max(kant_,.02)); hull=1.-v*uPk.x; c=s*flytt(texture(uP0,a).rgb,0,ute); }
  if(uPk.y>0.){ a=p-uS1; w=vekt(a,n); if(w>0.){ v=ser(uD1,a,n); if(v>0.){ w=v*uPw.y*max(w,1e-3)*max(kant_,.02); s+=w; hull*=1.-v*uPk.y; c+=w*flytt(texture(uP1,a).rgb,1,ute); } } }
  if(uPk.z>0.&&hull>.02){ a=p-uS2; w=vekt(a,n); if(w>0.){ v=ser(uD2,a,n); if(v>0.){ v*=smoothstep(.02,.15,hull); w=v*uPw.z*max(w,1e-3)*max(kant_,.02); s+=w; hull*=1.-v*uPk.z; c+=w*flytt(texture(uP2,a).rgb,2,ute); } } }
  return s<=1e-7?vec4(0.,0.,0.,1.):vec4(c/s,hull); }      // a: hvor mye som mangler
vec4 ut(vec3 c,float ute,float a){
  if(uRaa>1.5) return vec4(vec3(min(length(uSyn),6e4)),1.);
  if(uRaa>.5) return vec4(min(c*(ute>.5?exp2(uEvUte-uEv):1.),vec3(200.)),1.);
  c=agx(c*uHvit*exp2(mix(uEv,uEvUte,ute)+2.05)); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; return vec4(c,a); }
`;
const U = { uHvit: { value: new THREE.Vector3(1, 1, 1) }, uEv: { value: 0 }, uEvUte: { value: UTE_FRA_INNE }, uRaa: { value: 0 }, uMat: { value: null }, uA: { value: null }, uB: { value: null }, uEnv: { value: null }, uOye: { value: new THREE.Vector3() }, uP0: { value: null }, uP1: { value: null }, uD0: { value: null }, uD1: { value: null }, uS0: { value: new THREE.Vector3() }, uS1: { value: new THREE.Vector3() }, uP2: { value: null }, uD2: { value: null }, uS2: { value: new THREE.Vector3() }, uPw: { value: new THREE.Vector3() }, uPk: { value: new THREE.Vector3() }, uPn: { value: 0 }, uInv: { value: kurveInv }, uFv: { value: [0, 1, 2].map(() => new THREE.Vector3(1, 1, 1)) }, uFe: { value: [0, 1, 2].map(() => new THREE.Vector2()) } };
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
  if(uRaa<.5&&vI.y!=1){ rb=rundbilde(vP,normalize(cross(dFdx(vP),dFdy(vP))),vUte); if(rb.a<.004){ farge=vec4(rb.rgb,1.); return; } }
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
  if(k==1){ if(uRaa<.5) farge.a*=1.-uPk.x; } else farge.rgb=mix(rb.rgb,farge.rgb,rb.a); }`;

// ---------- oppsett
const tegner = new THREE.WebGLRenderer({ canvas: $('v'), antialias: true, powerPreference: 'high-performance' });
tegner.toneMapping = THREE.NoToneMapping; tegner.outputColorSpace = THREE.LinearSRGBColorSpace;
let skala = Math.min(devicePixelRatio, BUD.skala); tegner.setPixelRatio(skala);
// Telefonen får rundbildene og dybden rundt hvert punkt ferdige (steg 13 og 14): bildene i ASTC, som skjermkortet leser direkte i 2048 per
// side for 8 MB, og dybden regnet på forhånd. Til 24. desember 2026 pakket den ut JPEG i 1024 (33 MB), laget forminskede utgaver og tegnet
// scenen seks ganger for dybden, midt mens man gikk. På terrassen står punktene tettest, og der krasjet eierens iPhone 16 Pro.
const astc = MOBIL && lett < 2 && !/[?&]uten/.test(location.search) && tegner.getContext().getExtension('WEBGL_compressed_texture_astc'); let ferdige = false;      // ferdige: modell.json sier at filene finnes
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

// Hva som kan ses fra hvert punkt er regnet ut på forhånd (rundbilder/synlig.mjs). Mens man går, tegnes bare det.
const indekser = [], grupper = [], syn = { punkt: [], maks: null, gaa: null, dybde: null };
class Utvalg {
  constructor(himmel) { this.scene = new THREE.Scene(); this.scene.matrixAutoUpdate = false; const h = new THREE.Mesh(himmel.geometry, himmel.material); h.frustumCulled = false; h.renderOrder = -1; this.scene.add(h); this.del = []; }
  utvid() {                      // delene som er kommet siden sist
    indekser.forEach(({ at, A, G, d }, k) => { if (this.del[k]) return; const ix = new THREE.BufferAttribute(new Uint32Array(syn.maks[k] * 3), 1); ix.setUsage(THREE.DynamicDrawUsage); this.q = null;
      const m = d.r.map(([id, , , x, y, z, r]) => { const g = new THREE.BufferGeometry(); for (const q in at) g.setAttribute(q, at[q]); g.setIndex(ix); g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r); const o = new THREE.Mesh(g, id === 200 ? G : A); o.matrixAutoUpdate = o.visible = false; o.userData.tom = true; if (id >= 200) speilOgGlass.push(o); if (id === 200) o.renderOrder = 5; this.scene.add(o); return o; });
      this.del[k] = { ix, m }; });
  }
  velg(q) {                      // q: punktet; fyller indeksene med det som synes derfra
    if (this.q === q) return this.scene; this.q = q; const { hode, n0 } = hodet(q);
    this.del.forEach(({ ix, m }, k) => { const h = hode[k], ut = ix.array, inn = indekser[k].ix; let i = n0 + h.b[0], slutt = 0, o = 0; const tall = () => { let v = 0, s = 0, b; do { b = q.data[i++]; v |= (b & 127) << s; s += 7; } while (b > 127); return v; };
      if (syn.lop) for (let j = 0; j < h.l; j++) { const f = slutt + tall(); slutt = f + tall(); ut.set(inn.subarray(f * 3, slutt * 3), o); o += (slutt - f) * 3; }
      else for (let j = 0; j < h.n; j++) { const a = (slutt + tall()) * 3; slutt = a / 3 + 1; ut[o++] = inn[a]; ut[o++] = inn[a + 1]; ut[o++] = inn[a + 2]; }
      if (o) { ix.clearUpdateRanges(); ix.addUpdateRange(0, o); ix.needsUpdate = true; } m.forEach((x, z) => { const n = h.n ? h.r[z][1] : 0; x.userData.tom = !n; x.visible = n > 0; x.geometry.setDrawRange(n ? h.r[z][0] * 3 : 0, n * 3); }); });
    return this.scene;
  }
}
const hodet = q => { if (!q.hode) { q.n0 = 4 + new DataView(q.data.buffer, q.data.byteOffset).getUint32(0, true); q.hode = JSON.parse(new TextDecoder().decode(q.data.subarray(4, q.n0))); } return q; };
// Er det punktet ser, hentet? Uten grupper i modell.json (en side bygget før steg 12) er modellen én gruppe. For å gå holder det
// at ingen gruppe mangler mer enn 1500 trekanter (fra hemsen ses 200 av badets), men dybden til et rundbilde skal ha alt.
const mangler = (q, faa = 1500) => q.data ? grupper.filter(g => !g.klar && !g.feil && g.deler.reduce((s, d) => s + hodet(q).hode[d.nr].n, 0) > faa) : [];
const alt = () => grupper.every(g => g.klar);
function naerPunkt(x, y, z, lastet) { let b = null, d = 1e9; for (const q of syn.punkt) { if (lastet ? !q.data : q.feil) continue; const e = Math.hypot(q.p[0] - x, q.p[1] - y, 2 * (q.p[2] - z)) - (syn.gaa?.q === q ? .15 : 0); if (e < d) { d = e; b = q; } } return b; }
// Mangler lista for punktet, tegnes det som synes fra det nærmeste som er hentet. Aldri hele scenen: på terrassen er den 1,8
// millioner trekanter der 0,1 synes, og på tregt nett ble den tegnet bilde etter bilde til lista kom (24. desember 2026:
// eierens iPhone 16 Pro krasjet når han gikk ut dit).
const lettScene = (u, ...p) => { let q = syn.gaa && naerPunkt(...p); if (q && !q.data) q = naerPunkt(...p, true); return q ? u.velg(q) : scene; };
let vilHa = null;                // punktet noen venter på, hentes før de andre
async function liste(p, faa) { const q = syn.gaa && naerPunkt(...p); if (!q) return; vilHa = q; if (!q.data && !q.feil) await new Promise(ok => (q.venter ||= []).push(ok)); await Promise.all(mangler(q, faa).map(hentGruppe)); }
async function hentLister() {    // de nærmeste først, resten i ro og mak
  for (;;) { const k = kam.position, a2 = q => Math.hypot(q.p[0] - k.x, q.p[1] - k.y, 2 * (q.p[2] - k.z)), v = syn.punkt.filter(q => !q.data && !q.feil).sort((a, b) => (b === vilHa) - (a === vilHa) || a2(a) - a2(b))[0]; if (!v) return;
    try { const r = await fetch(`s_${v.navn}.bin`); if (!r.ok) throw r.status; v.data = new Uint8Array(await r.arrayBuffer()); } catch { v.feil = true; } v.venter?.forEach(f => f()); v.venter = null; }
}

// Mens modellen hentes, vises rundbildet der man starter: man kan se seg rundt med en gang, og resten lastes bak.
const forhand = { t: null, p: null };
async function forhandsvis(info) {
  try {
    const id = location.hash.slice(1) in ROM ? location.hash.slice(1) : 'stue', R = ROM[id];
    const [av, r] = (info.rund || []).map(q => [Math.hypot(q.p[0] - R[1][0], q.p[1] - R[1][1], gulvAv(q) - R[1][2]), q]).sort((a, b) => a[0] - b[0])[0] || [];
    if (!r || av > .2) return;
    if (ferdige) { const d = await gunzip(await blob(punktfil(r, 'p_'))); if (forhand.ferdig) return; const p = lagPlass(1024); base(p, 1); await leggAstc(p, d, [[1024, 1], [512, 2], [256, 3]], true); p.eier = { av: 0, vil: true }; plasser.push(p); forhand.plass = p; return visForhand(r, p.t, R); }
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
  ferdige = astc && self.DecompressionStream && info.ferdige || false; if (ferdige) { BUD.dybde = info.ferdige.dybde; BUD.inne = lett ? 2 : 5; }
  // forhåndsbildet får linja for seg selv: startet modellen og teksturene samtidig, kom det først etter 9 s på 9 Mbit
  if (BUD.flate) await Promise.race([forhandsvis(info), new Promise(r => setTimeout(r, 10000))]);
  nav = info.nav; nav.m = new Map(nav.k.map(([k, ...h]) => [k, h])); nav.e = new Map(nav.k.map(([k], i) => [k, nav.o?.[i]]));
  const id0 = location.hash.slice(1) in ROM ? location.hash.slice(1) : 'stue', p0 = ROM[id0][1];
  if (info.grupper) grupper.push(...info.grupper); else grupper.push({ navn: 'alt', fil: info.bin || ['modell.bin'], bytes: info.bytes, deler: info.deler.map((d, nr) => ({ ...d, nr })) });
  if (info.syn) { syn.maks = (info.syn2 || info.syn).maks; syn.lop = !!info.syn2; for (const [navn, ...p] of info.syn.punkt) syn.punkt.push({ navn, p }); }
  if (syn.lop) { const l = await hent('lister.bin'); syn.punkt.forEach((q, i) => { const [a, n] = info.syn2.fra[i]; q.data = l.subarray(a, a + n); }); }
  // det som ses herfra hentes først, resten mens man går. Teksturene er fargen sin i snitt til de er kommet: rundbildene dekker det meste
  const q0 = syn.punkt.length && naerPunkt(p0[0], p0[1], p0[2] + OYE), foerst = syn.lop && q0 ? mangler(q0) : grupper, senere = !!info.snitt;
  total = faat + foerst.reduce((s, g) => s + g.bytes, 0) + (senere ? 0 : 4.3e6);
  const m = new Float32Array(4 * 4 * info.mat.length);
  info.mat.forEach((r, i) => { m.set([r[0], r[1], r[2], r[9], r[3], r[4], r[5], r[10], r[6], r[7], r[8], r[11] ?? .5], i * 16); });
  const mt = new THREE.DataTexture(m, 4, info.mat.length, THREE.RGBAFormat, THREE.FloatType); mt.needsUpdate = true; U.uMat.value = mt;
  const snitt = f => { const t = new THREE.DataArrayTexture(new Uint8Array(f.flatMap(c => [...c, 255])), 1, 1, f.length); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  if (senere) { U.uA.value = snitt(info.snitt.stor); U.uB.value = snitt(info.snitt.smaa); }
  const teksturer = async () => { if (ferdige) { for (const [k, navn, n, lag] of [['uA', 'o_stor.bin', ferdige.stor, info.stor.length], ['uB', 'o_smaa.bin', ferdige.smaa, info.smaa.length]]) { const t = await stabelAstc(navn, n, lag); U[k].value?.dispose(); U[k].value = t; uren = 3; } return; }
    for (const [k, f, n] of [['uA', info.stor, BUD.stor], ['uB', info.smaa, BUD.liten ?? Math.min(512, BUD.stor)]]) { const t = await lagStabel(f, n); U[k].value?.dispose(); U[k].value = t; uren = 3; } };      // etter hverandre, så de to ikke ligger pakket ut samtidig
  const sky = await bilde('himmel.jpg'), forst = Promise.all(foerst.map(hentGruppe)); if (!senere) await teksturer(); await forst;
  $('ltekst').textContent = 'Setter opp rommene'; await new Promise(r => setTimeout(r, 30));
  const ht = new THREE.Texture(sky); Object.assign(ht, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, flipY: false, needsUpdate: true, generateMipmaps: false, minFilter: THREE.LinearFilter });
  const h = new THREE.Mesh(new THREE.SphereGeometry(11000, 48, 24), new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uH: { value: ht } },
    vertexShader: 'out vec3 d; void main(){ d=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }',
    fragmentShader: `precision highp float; in vec3 d; uniform sampler2D uH; out vec4 farge; ${FELLES} void main(){ vec3 e=normalize(d); float v=acos(clamp(e.z,0.,1.))/1.5707963; vec3 c=textureGrad(uH,vec2(.5-atan(e.y,e.x)/6.2831853,clamp(v,.002,.995)),vec2(.0004),vec2(.0004)).rgb*45.4; uSyn=vec3(6e4); farge=ut(c,1.,1.); if(uRaa<.5){ vec4 rb=rundbilde(cameraPosition+e*5000.,e,1.); farge.rgb=mix(rb.rgb,farge.rgb,rb.a); } }` }));
  h.frustumCulled = false; h.renderOrder = -1; scene.add(h);
  if (info.syn) { syn.gaa = new Utvalg(h); syn.gaa.utvid(); if (!ferdige) { syn.dybde = new Utvalg(h); syn.dybde.utvid(); } if (!syn.lop) hentLister(); }
  if (BUD.flate) for (const r of info.rund || []) rund.push({ ...r, st: 0 });
  lagRinger(); byggRom(); storrelse(); const blikk = forhand.t && [st.gir, st.nikk]; forhand.ferdig = true;
  await liste([p0[0], p0[1], p0[2] + OYE]); hopp(id0); if (blikk) [st.gir, st.nikk] = blikk; st.startet = true;
  const s4 = spor.les(), sted = s4.sted3 || ((s4.stopp || []).some(x => Date.now() - x < 20000) && !location.hash && s4.sted4) || null; hvor = () => [...st.p, st.gir, st.nikk, Date.now()]; if (sted && Date.now() - sted[5] < 36e5 && N.hoy(sted[0], sted[1], sted[2]) !== null) { st.p = sted.slice(0, 3); st.z = st.p[2]; st.oy = N.oye(...st.p); [st.gir, st.nikk] = sted.slice(3, 5); settRom(romVed(st.p), true); } spor.sett({ sted3: null });      // tilbake etter at grafikken ble sluppet: der man sto
  $('last').style.opacity = 0; setTimeout(() => $('last').remove(), 600); document.body.classList.add('klar'); $('tips').style.opacity = 1; bomTid = setTimeout(() => { $('tips').style.opacity = 0; }, 7000);
  requestAnimationFrame(loop);
  try { for (let teks = !senere;;) {      // resten i bakgrunnen: det man er på vei til først, så teksturene, så resten; til slutt rundbildene
    const v = grupper.filter(g => !g.klar && !g.feil && !(g.ingen && MOBIL)), na = naerPunkt(...kam.position.toArray()), haster = (vilHa && mangler(vilHa)[0]) || (na && mangler(na)[0]);
    if (!haster && !teks) { teks = true; await teksturer().catch(e => console.warn('teksturer', e)); continue; }
    if (!v.length) break; await hentGruppe(haster || v[0]); } } catch (e) { console.warn('resten av modellen', e); }
  arbD?.terminate(); arbD = null; if (BUD.flate) forhent();
}
// Er det neste man går inn i, ikke hentet, venter man på terskelen i stedet for å gå inn i et halvt rom.
let venter = 0; function sperret(t) { if (alt() || !syn.lop) return false; const m = st.sti[Math.min(8, st.sti.length - 1)] || [st.p[0] + .4 * Math.cos(st.gir), st.p[1] + .4 * Math.sin(st.gir), st.p[2]], g = mangler(naerPunkt(m[0], m[1], m[2] + st.oy)); if (!g.length) { if (venter) { venter = 0; $('tips').style.opacity = 0; } return false; }
  for (const x of g) hentGruppe(x); if (!venter) { venter = t; vis('Henter neste rom', 20000); } return true; }
// ---------- én gruppe av modellen: hentes, pakkes ut i en egen tråd og legges på skjermkortet én egenskap om gangen
let arbD, delKo = Promise.resolve(); const stykke = f => () => { try { f(); } catch (e) { console.error(e); } };
const iKo = f => st.startet ? new Promise(ok => jobber.push(() => { stykke(f)(); ok(); })) : new Promise(ok => setTimeout(() => { stykke(f)(); ok(); }));      // før visningen er i gang, tømmer ingen køen
async function pakkUtDel(bin, d) {
  const v = bin.slice(d.v[0], d.v[0] + d.v[1]), i = bin.slice(d.i[0], d.i[0] + d.i[1]), lib = document.querySelector('script[src*=meshopt]')?.src;
  if (arbD === undefined && lib && self.WebAssembly) try { arbD = new Worker(new URL('henter.js', document.baseURI)); } catch { arbD = null; }
  if (arbD) { const r = await new Promise(ok => { const k = setTimeout(() => ok(null), 20000), f = x => { clearTimeout(k); ok(x); }; arbD.onmessage = e => f(e.data.pos ? e.data : null); arbD.onerror = e => { e.preventDefault?.(); f(null); }; arbD.postMessage({ dekod: { lib, v, i, nv: d.nv, ni: d.ni } }); }); if (r) return r; arbD?.terminate(); arbD = null; }
  const D = await dekoder(), V = new Uint8Array(d.nv * 20), ix = new Uint8Array(d.ni * 4), pust = () => new Promise(r => setTimeout(r)); D.decodeVertexBuffer(V, d.nv, 20, v); await pust(); D.decodeIndexBuffer(ix, d.ni, 4, i); await pust();
  const s = new Uint16Array(V.buffer), pos = new Uint16Array(d.nv * 4), nf = new Uint8Array(d.nv * 4), uv = new Uint16Array(d.nv * 2), ly = new Uint16Array(d.nv * 2);
  for (let i = 0; i < d.nv; i++) { if (i % 200000 === 199999) await pust(); const a = i * 10; pos.set(s.subarray(a, a + 4), i * 4); nf.set(V.subarray(i * 20 + 8, i * 20 + 12), i * 4); uv[i * 2] = s[a + 6]; uv[i * 2 + 1] = s[a + 7]; ly[i * 2] = s[a + 8]; ly[i * 2 + 1] = V[i * 20 + 18]; }
  return { pos, nf, uv, ly, ix: new Uint32Array(ix.buffer) };
}
function hentGruppe(g) { return g.lofte ||= (async () => { husk('g ' + g.navn);
  try {
    const igjen = async (f, n) => { try { return await hent(f); } catch (e) { if (!n) throw e; await new Promise(ok => setTimeout(ok, 1500)); return igjen(f, n - 1); } }, del = await Promise.all(g.fil.map(f => igjen(f, 3))); let bin = del[0]; if (del.length > 1) { bin = new Uint8Array(g.bytes); let o = 0; for (const x of del) { bin.set(x, o); o += x.length; } }
    for (const d of g.deler) {
      const { pos, nf, uv, ly, ix } = await (delKo = delKo.catch(() => {}).then(() => pakkUtDel(bin, d))), at = { aPos: new THREE.BufferAttribute(pos, 4), aNf: new THREE.BufferAttribute(nf, 4), aUv: new THREE.BufferAttribute(uv, 2), aLys: new THREE.BufferAttribute(ly, 2) };
      for (const b of Object.values(at)) b.onUpload(function () { this.array = null; });      // ligger på skjermkortet nå
      const lo = new THREE.Vector3(...d.lo), hi = new THREE.Vector3(...d.hi), A = mat(), G = mat({ transparent: true, depthWrite: false }); for (const q of [A, G]) { q.uniforms.uLo.value = lo; q.uniforms.uHi.value = hi; }
      for (const k in at) await iKo(() => { const en = new THREE.Scene(), eg = new THREE.BufferGeometry(); eg.setAttribute(k, at[k]); eg.setDrawRange(0, 3); const eo = new THREE.Mesh(eg, A); eo.frustumCulled = false; en.add(eo); const bak = tegner.getRenderTarget(); tegner.setRenderTarget(pekRT); tegner.render(en, kam); tegner.setRenderTarget(bak); });
      indekser[d.nr] = { ix, at, A, G, d };
      if (!MOBIL) { const idx = new THREE.BufferAttribute(ix, 1);      // hele scenen tegnes bare på datamaskin, i ro
        for (const [id, a, n, x, y, z, r] of d.r) { const e = new THREE.BufferGeometry(); for (const k in at) e.setAttribute(k, at[k]); e.setIndex(idx); e.setDrawRange(a, n); e.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r);
          const o = new THREE.Mesh(e, id === 200 ? G : A); o.matrixAutoUpdate = false; if (id >= 200) speilOgGlass.push(o); if (id === 200) o.renderOrder = 5; scene.add(o); } }
      if (syn.gaa) await iKo(() => { syn.gaa.utvid(); syn.dybde?.utvid(); uren = 3; });
    }
    g.klar = true;
  } catch (e) { g.feil = true; console.warn('gruppe ' + g.navn, e); if (!st.startet) throw e; } })(); }


// Tunge ting deles i små jobber, én per bilde på skjermen, så gangen ikke rykker.
const jobber = [];
function flateJobb(rt, cc, i, foer, etter) { // tegner én av seks sider av et rundskue
  const bak = tegner.getRenderTarget(); foer(); const mip = rt.texture.generateMipmaps; if (i < 5) rt.texture.generateMipmaps = false;
  tegner.setRenderTarget(rt, i); tegner.render(lettScene(syn.dybde, cc.position.x, cc.position.y, cc.position.z), cc.children[i]); rt.texture.generateMipmaps = mip; if (i === 5) rt.texture.needsPMREMUpdate = false; tegner.setRenderTarget(bak); etter(); U.uRaa.value = 0;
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
const lagret = new Map(); function blob(fil) { let l = lagret.get(fil); if (!l) { l = fetch(fil).then(r => { if (!r.ok) throw new Error(fil + ' ' + r.status); return r.blob(); }); l.catch(() => lagret.delete(fil)); lagret.set(fil, l); } return l; }
async function forhent() { for (;;) { const v = rund.filter(r => r.st !== 3 && !lagret.has(bildefil(r))).sort((a, b) => a.av - b.av)[0]; if (!v) return; try { await blob(bildefil(v)); } catch { await new Promise(ok => setTimeout(ok, 3000)); } } }
const punktfil = (r, k) => r.fil.replace('r_', k).replace('.jpg', '.bin');
const gunzip = async b => new Uint8Array(await new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
const bildefil = r => ferdige ? punktfil(r, 'p_') : r.fil.replace('r_', BUD.flate <= 1024 ? 'm_' : 'h_').replace('.jpg', '.bin');      // m_: 1024 per side, h_: 2048
const pakkUt = (url, fl) => (pakkKo = pakkKo.then(() => pakkUt1(url, fl), () => pakkUt1(url, fl)));
function pakkUt1(url, fl) {       // bildet pakkes ut i en egen tråd når nettleseren tillater det
  const her = async () => { const blob = url instanceof Blob ? url : await (await fetch(url)).blob(); if (url instanceof Blob || url.endsWith('.bin')) return Promise.all((await biter(blob)).map(b => createImageBitmap(b))); const b = await createImageBitmap(blob), n = b.width / 3, f = Math.min(fl, n), im = []; for (let i = 0; i < 6; i++) im.push(await createImageBitmap(b, i % 3 * n, Math.floor(i / 3) * n, n, n, f < n ? { resizeWidth: f, resizeHeight: f, resizeQuality: 'high' } : {})); b.close(); return im; };
  if (arb === null) return her();
  return new Promise((ok, nei) => { try { arb ||= new Worker(new URL('henter.js', document.baseURI)); } catch { arb = null; return her().then(ok, nei); }
    const opp = () => { arb?.terminate(); arb = null; her().then(ok, nei); }, k = setTimeout(opp, 20000); arb.onerror = e => { e.preventDefault?.(); clearTimeout(k); opp(); }; arb.onmessage = e => { clearTimeout(k); if (e.data.im) ok(e.data.im); else opp(); }; arb.postMessage({ url: url instanceof Blob ? url : new URL(url, document.baseURI).href, fl }); });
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
  const gl = tegner.getContext(), C = gl.TEXTURE_CUBE_MAP, lag = (P, f) => { const tex = gl.createTexture(), t = new THREE.CubeTexture(); tegner.state.bindTexture(C, tex); f(); for (const [k, v] of P) gl.texParameteri(C, gl['TEXTURE_' + k], typeof v === 'string' ? gl[v] : v);
    const e = tegner.properties.get(t); e.__webglTexture = tex; e.__webglInit = true; return { t, tex }; }, K = [['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['MAG_FILTER', 'LINEAR'], ['MIN_FILTER', 'LINEAR_MIPMAP_LINEAR']];
  if (ferdige) { const a = lag([...K, ['BASE_LEVEL', 1], ['MAX_LEVEL', 3]], () => gl.texStorage2D(C, 4, astc.COMPRESSED_RGBA_ASTC_8x8_KHR, 2048, 2048)), n = BUD.dybde, d = lag([['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE'], ['MAG_FILTER', 'NEAREST'], ['MIN_FILTER', 'NEAREST']], () => gl.texStorage2D(C, 1, gl.RG16F, n, n));
    return { fl, ...a, dt: d.t, dtex: d.tex, eier: null }; }
  const rt = new THREE.WebGLCubeRenderTarget(BUD.dybde, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  return { fl, ...lag(K, () => gl.texStorage2D(C, Math.floor(Math.log2(fl)) + 1, gl.RGBA8, fl, fl)), rt, dt: rt.texture, eier: null };
}
const iJobb = f => new Promise(ok => jobber.push(() => { f(); ok(); }));
// Fargene i ferdig komprimerte sider, én om gangen. nivaa: [bredde, nivå] i den rekkefølgen fila har dem
async function leggAstc(p, d, nivaa, naa, gyldig = () => true) {
  const gl = tegner.getContext(), C = gl.TEXTURE_CUBE_MAP, L = []; let o = 0, bunke = [], tyngde = 0;
  for (const [n, k] of nivaa) for (let i = 0; i < 6; i++) { const b = (n / 8) ** 2 * 16; L.push([n, k, i, d.subarray(o, o += b)]); }
  const legg = B => { if (!gyldig()) return; tegner.state.bindTexture(C, p.tex); for (const [n, k, i, s] of B) gl.compressedTexSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, k, 0, 0, n, n, astc.COMPRESSED_RGBA_ASTC_8x8_KHR, s); };
  if (naa) return legg(L);
  for (const x of L) { bunke.push(x); tyngde += x[3].length; if (tyngde > 6e5) { const B = bunke; bunke = []; tyngde = 0; await iJobb(() => legg(B)); } } if (bunke.length) await iJobb(() => legg(bunke));      // rundt en halv MB per bilde på skjermen
}
const base = (p, k) => { const gl = tegner.getContext(); tegner.state.bindTexture(gl.TEXTURE_CUBE_MAP, p.tex); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_BASE_LEVEL, k); };
async function stabelAstc(fil, n, lag) {      // overflatene i ett: lag for lag, alle nivåer
  const d = await gunzip(new Blob([await hent(fil)])), gl = tegner.getContext(), C = gl.TEXTURE_2D_ARRAY, tex = gl.createTexture(), t = new THREE.DataArrayTexture(null, n, n, lag), F = astc.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR, m = Math.floor(Math.log2(n)) + 1;
  await iKo(() => { tegner.state.bindTexture(C, tex); gl.texStorage3D(C, m, F, n, n, lag); for (const [k, v] of [['MIN_FILTER', 'LINEAR_MIPMAP_LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'REPEAT'], ['WRAP_T', 'REPEAT']]) gl.texParameteri(C, gl['TEXTURE_' + k], gl[v]);
    const a = gl.getExtension('EXT_texture_filter_anisotropic'); if (a) gl.texParameterf(C, a.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(a.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); });
  let o = 0; for (let i = 0; i < lag; i++) await iKo(() => { tegner.state.bindTexture(C, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); for (let k = 0; k < m; k++) { const s = Math.max(1, n >> k), b = Math.ceil(s / 6) ** 2 * 16; gl.compressedTexSubImage3D(C, k, 0, 0, i, s, s, 1, F, d.subarray(o, o += b)); } });
  const e = tegner.properties.get(t); e.__webglTexture = tex; e.__webglInit = true; return t;
}
async function speilFerdig(rom, n) {      // speilingene i et rom, regnet på forhånd (steg 14)
  husk('s ' + rom);
  try { const h = new Uint16Array((await gunzip(await blob(`e_${rom}.bin`))).buffer), gl = tegner.getContext(), C = gl.TEXTURE_CUBE_MAP, s = n * n * 4, tex = gl.createTexture(), t = new THREE.CubeTexture();
    await iJobb(() => { tegner.state.bindTexture(C, tex); gl.texStorage2D(C, Math.floor(Math.log2(n)) + 1, gl.RGBA16F, n, n); for (const [k, v] of [['MIN_FILTER', 'LINEAR_MIPMAP_LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(C, gl['TEXTURE_' + k], gl[v]);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (let i = 0; i < 6; i++) gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, 0, 0, n, n, gl.RGBA, gl.HALF_FLOAT, h.subarray(i * s, (i + 1) * s)); gl.generateMipmap(C); });
    const e = tegner.properties.get(t); e.__webglTexture = tex; e.__webglInit = true; env['rt' + rom] = { dispose() { gl.deleteTexture(tex); tegner.state.unbindTexture(); } }; env[rom] = t; if (st.rom === rom) U.uEnv.value = t; uren = 3;
  } catch (e) { console.warn('speiling ' + rom, e); }
}
async function hentFerdig(r) {   // rundbildet og dybden rundt det, ferdig regnet: tre filer, ingen utpakking og ingen tegning
  r.st = 1; henter++; husk('b ' + r.fil.slice(2, -4));
  try {
    const gl = tegner.getContext(), C = gl.TEXTURE_CUBE_MAP, for_ = forhand.plass && forhand.fil === r.fil, [y, d] = await Promise.all([blob(punktfil(r, 'y_')).then(gunzip), for_ ? null : blob(punktfil(r, 'p_')).then(gunzip)]); let p;
    await iJobb(() => { p = for_ ? forhand.plass : finnPlass(r); if (for_) forhand.fil = null; p.eier = r; if (!for_) base(p, 1); for (const k of ['uD0', 'uD1', 'uD2']) if (U[k].value === p.dt) U[k].value = null; }); r.fin = 0;
    if (d) await leggAstc(p, d, [[1024, 1], [512, 2], [256, 3]]);
    const n = BUD.dybde, H = new Uint16Array(y.buffer), s = n * n * 2; for (let a = 0; a < 6; a += 2) await iJobb(() => { tegner.state.bindTexture(C, p.dtex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const i of [a, a + 1]) gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, 0, 0, n, n, gl.RG, gl.HALF_FLOAT, H.subarray(i * s, (i + 1) * s)); });
    r.plass = p; r.tid = performance.now(); r.st = 2; uren = 3; henter--;
  } catch (e) { r.st = 3; henter--; console.error(e); }
}
let finer = false; async function gjorFin(r) {      // 2048 per side legges på det som alt vises
  finer = true; const p = r.plass; r.fin = 1; husk('f ' + r.fil.slice(2, -4));
  try { const f = await fetch(punktfil(r, 'q_')); if (!f.ok) throw new Error('q_ ' + f.status); const d = await gunzip(await f.blob()), g = () => p.eier === r && r.st === 2; if (g()) { await leggAstc(p, d, [[2048, 0]], false, g); await iJobb(() => { if (g()) { base(p, 0); r.fin = 2; uren = Math.max(uren, 2); } }); } }
  catch (e) { r.fin = 3; console.warn('skarpt bilde', e); } finally { if (r.fin === 1) r.fin = 0; finer = false; }
}
function finnPlass(ny) {
  if (plasser.length < BUD.inne) { const p = lagPlass(ny.fl); plasser.push(p); p.eier = ny; return p; }
  const p = plasser.reduce((a, b) => (b.eier.vil ? 0 : 100) + b.eier.av > (a.eier.vil ? 0 : 100) + a.eier.av ? b : a); p.eier.st = 0; p.eier.plass = null; p.eier = ny; return p;
}
async function hentRund(r) {
  if (ferdige) return hentFerdig(r);
  r.st = 1; henter++;
  try {
    // det første rundbildet er ofte det forhåndsvisningen alt har pakket ut: bruk de samme bildene, så det ikke hentes og ligger i minnet to ganger
    const gjenbruk = forhand.t && forhand.fil === r.fil && !forhand.gitt && forhand.t.image.every(b => b.width === Math.min(BUD.flate, b.width));
    // én side om gangen: pakkes ut, lastes opp og slippes før den neste, så bare én side ligger utpakket (4 MB på telefonen, ikke 155)
    const gl = tegner.getContext(), fil = bildefil(r), nativ = fil.startsWith('h_') ? 2048 : 1024, fl = gjenbruk ? forhand.t.image[0].width : Math.min(BUD.flate, nativ), deler = gjenbruk ? null : await biter(await blob(fil)); let p, cc;
    r.fl = fl;
    for (let i = 0; i < 6; i++) { const b = gjenbruk ? (forhand.gitt = true, forhand.t.image[i]) : await createImageBitmap(deler[i], fl < nativ ? { resizeWidth: fl, resizeHeight: fl, resizeQuality: 'high' } : {});
      await new Promise(ok => jobber.push(() => { p ||= finnPlass(r); tegner.state.bindTexture(gl.TEXTURE_CUBE_MAP, p.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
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
// Telefonen holder rundbildene i 1024 per side, og det er 2,5 ganger for lite for skjermen. Står man stille midt i et, hentes
// sidene man ser på i 2048 og legges utenpå, høyst tre om gangen (16 MB hver), og slippes når man går.
const biter = async b => { const n = new Uint32Array(await b.slice(0, 24).arrayBuffer()); let o = 24; return [...n].map(l => b.slice(o, o += l, 'image/jpeg')); };      // h_*.bin: seks lengder, så seks bilder
// De var av et døgn, fordi eierens iPhone 16 Pro krasjet; det viste seg å være hele scenen som ble tegnet (se lettScene).
const SKARP = { paa: false, r: null, del: null, henter: false, flate: new Map(), neste: null, ledig: [] };
let skarpArb; const fireDel = async del => { const b = await createImageBitmap(del), h = b.width / 2, im = []; for (let i = 0; i < 4; i++) im.push(await createImageBitmap(b, i % 2 * h, (i >> 1) * h, h, h)); b.close(); return im; };
// siden pakkes ut og deles i fire i en egen tråd: 16 MB i ett tok over 50 ms og ga et rykk
const pakkSkarp = del => { if (skarpArb === undefined) try { skarpArb = new Worker(new URL('henter.js', document.baseURI)); } catch { skarpArb = null; }
  if (!skarpArb) return fireDel(del); return new Promise((ok, nei) => { skarpArb.onmessage = e => e.data.im ? ok(e.data.im) : nei(new Error(e.data.feil)); skarpArb.onerror = e => { e.preventDefault?.(); skarpArb = null; fireDel(del).then(ok, nei); }; skarpArb.postMessage({ del }); }); };
function skarpPlass() { const gl = tegner.getContext(), tex = gl.createTexture(), t = new THREE.Texture(), C = gl.TEXTURE_2D; tegner.state.bindTexture(C, tex); gl.texStorage2D(C, 1, gl.RGBA8, 2048, 2048);
  for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']]) gl.texParameteri(C, gl['TEXTURE_' + k], gl[v]); const e = tegner.properties.get(t); e.__webglTexture = tex; e.__webglInit = true; return t; }
const skarpBlob = r => { if (SKARP.neste?.r !== r) SKARP.neste = { r, b: fetch(r.fil.replace('r_', 'h_').replace('.jpg', '.bin')).then(q => { if (!q.ok) throw new Error('skarp ' + q.status); return q.blob(); }) }; SKARP.neste.b.catch(() => { SKARP.neste = null; }); return SKARP.neste.b; };
const SIDE = [(s, t) => [1, -t, -s], (s, t) => [-1, -t, s], (s, t) => [s, 1, t], (s, t) => [s, -1, -t], (s, t) => [s, -t, 1], (s, t) => [-s, -t, -1]];      // som i rundbilder/til_kube.py
function slippSide(i) { const o = SKARP.flate.get(i); if (!o) return; SKARP.flate.delete(i); rundScene.remove(o); o.geometry.dispose(); o.material.dispose(); SKARP.ledig.push(o.material.uniforms.uT.value); }
function slippSkarp() { if (!SKARP.r) return; SKARP.r = SKARP.del = null; for (const i of [...SKARP.flate.keys()]) slippSide(i); }
function sider() {               // sidene i bildet nå, den som fyller mest først
  const n = new Map(), d = new THREE.Vector3(); for (const x of [-.9, -.45, 0, .45, .9]) for (const y of [-.9, -.45, 0, .45, .9]) { d.set(x, y, .5).unproject(kam).sub(kam.position); const a = [d.x, d.y, d.z], k = a.map(Math.abs), m = k.indexOf(Math.max(...k)), i = 2 * m + (a[m] < 0); n.set(i, (n.get(i) || 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map(v => v[0]);
}
async function skjerp(r) {
  if (SKARP.r !== r) { slippSkarp(); SKARP.r = r; } if (SKARP.henter) return; const vil = sider(), i = vil.find(k => !SKARP.flate.has(k)); if (i === undefined) return;
  SKARP.henter = true; let im;
  try { const del = SKARP.del || await biter(await skarpBlob(r)); if (SKARP.r !== r) return; SKARP.del = del; im = await pakkSkarp(del[i]); if (SKARP.r !== r) return im.forEach(b => b.close());
    for (const k of [...SKARP.flate.keys()]) if (SKARP.flate.size >= 3 && !vil.includes(k)) slippSide(k);
    const g = new THREE.BufferGeometry(), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(q => SIDE[i](...q).map(v => v * 10)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap(([s, t]) => [(s + 1) / 2, (t + 1) / 2]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const T = SKARP.ledig.pop() || skarpPlass(), gl = tegner.getContext(), tex = tegner.properties.get(T).__webglTexture;
    for (let n = 0; n < 4; n++) await new Promise(ok => jobber.push(() => { tegner.state.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, n % 2 * 1024, (n >> 1) * 1024, gl.RGBA, gl.UNSIGNED_BYTE, im[n]); im[n].close(); ok(); }));
    if (SKARP.r !== r) { SKARP.ledig.push(T); return; }
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, uniforms: { uT: { value: T }, uA: { value: 0 } },
      vertexShader: 'out vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }', fragmentShader: 'precision highp float; in vec2 u; uniform highp sampler2D uT; uniform float uA; out vec4 farge; void main(){ farge=vec4(texture(uT,u).rgb,uA); }' }));
    o.frustumCulled = false; o.renderOrder = 1; o.tid = performance.now(); rundScene.add(o); SKARP.flate.set(i, o); uren = Math.max(uren, 2);
  } catch (e) { SKARP.paa = false; console.warn('skarpt bilde', e); } finally { SKARP.henter = false; }
}
function visSkarp(t) { let igjen = false; for (const o of SKARP.flate.values()) { const a = Math.min(1, Math.max(0, (t - o.tid) / 250)); o.material.uniforms.uA.value = a; if (a < 1) igjen = true; } if (igjen) uren = Math.max(uren, 2); }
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
  if (ferdige && !finer) { const q = vil.slice(0, 4).find(r => r.st === 2 && !r.fin); if (q) gjorFin(q); }
  if (SKARP.paa && st.sti.length && !st.glir) { const e = st.sti.at(-1), r = rund.reduce((a, b) => Math.hypot(b.p[0] - e[0], b.p[1] - e[1], 2 * (gulvAv(b) - e[2])) < Math.hypot(a.p[0] - e[0], a.p[1] - e[1], 2 * (gulvAv(a) - e[2])) ? b : a); if (Math.hypot(r.p[0] - e[0], r.p[1] - e[1]) < .5) skarpBlob(r).catch(() => {}); }
  const g = Math.min(5, n[BUD.bland] ? n[BUD.bland].av : 5); let ferdig = true, m = 0;       // vekta er null idet et annet blir nærmere
  U.uPw.value.set(0, 0, 0); U.uPk.value.set(0, 0, 0); U.uPn.value = 0;
  for (const r of n.slice(0, BUD.bland)) { if (r.st !== 2 || r.av >= g) continue; const f = Math.min(1, Math.max(0, (t - r.tid) / 500)); if (f < 1) ferdig = false;
    U['uP' + m].value = r.plass.t; U['uD' + m].value = r.plass.dt; U['uS' + m].value.set(...r.p);
    const T = r.tone ||= toneAv(romVed([r.p[0], r.p[1], gulvAv(r)])); U.uFv.value[m].set(st.naa[2] / T[2], st.naa[3] / T[3], st.naa[4] / T[4]); U.uFe.value[m].set(st.naa[0] - T[0], st.naa[1] - T[1]);
    U.uPw.value.setComponent(m, f * ((g - r.av) / (g * (r.av + .02))) ** 2 + 1e-4); U.uPk.value.setComponent(m, f * Math.min(1, (g - r.av) / (.2 * g)));
    if (r === n[0]) U.uPn.value = Math.min(1, Math.max(0, 1.2 - r.av / .03)); m++; }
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
function sti(til) {          // korteste vei i gangkartet
  const naer = rund.find(r => r.st !== 3 && Math.hypot(r.p[0] - til[0], r.p[1] - til[1]) < .45 && Math.abs(gulvAv(r) - til[2]) < .1); if (naer) til = [naer.p[0], naer.p[1], til[2]];      // rett inn i rundbildet, så det er skarpt med en gang man er framme
  const nx = nav.nx, id = (k, h) => k * 1000 + h, s = naermest(...st.p), a = N.ved(s[0], s[1]), b = N.ved(til[0], til[1]);
  const S = id(a, Math.round(s[2] * 100)), M = id(b, Math.round((N.hoy(til[0], til[1], til[2]) ?? til[2]) * 100)), fra = new Map([[S, -1]]); let ko = [S];
  while (ko.length && !fra.has(M)) { const ny = []; for (const q of ko) { const k = Math.floor(q / 1000), h = q % 1000; for (const d of [1, -1, nx, -nx, nx + 1, nx - 1, -nx + 1, -nx - 1]) for (const g of nav.m.get(k + d) || []) if (Math.abs(g - h) < 29) { const w = id(k + d, g); if (!fra.has(w)) { fra.set(w, q); ny.push(w); } } } ko = ny; }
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
  if (st.startet && sl) { sl.style.transition = 'none'; sl.style.opacity = 1; Promise.race([liste([R[1][0], R[1][1], R[1][2] + OYE]), new Promise(ok => setTimeout(ok, 20000))]).then(() => requestAnimationFrame(() => requestAnimationFrame(() => { sl.style.transition = 'opacity .45s'; sl.style.opacity = 0; uren = 3; }))); } st.p = naermest(...R[1]); st.z = st.p[2]; st.oy = N.oye(...st.p); const e = [R[2][0] - st.p[0], R[2][1] - st.p[1], R[2][2] - st.p[2] - st.oy]; st.gir = Math.atan2(e[1], e[0]); st.nikk = Math.atan2(e[2], Math.hypot(e[0], e[1])); st.sti = []; st.glir = false; st.fart = 0; st.v = [0, 0]; st.sving = [0, 0]; settRom(id, true); uren = 3; }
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
function storrelse() { tegner.setSize(innerWidth, innerHeight, false); kam.aspect = innerWidth / innerHeight; kam.fov = (kam.aspect < 1 ? Math.min(90, Math.max(78, 2 * Math.atan(Math.tan(25 * Math.PI / 180) / kam.aspect) * 180 / Math.PI)) : 62) * zoom; kam.updateProjectionMatrix(); uren = 3; }
addEventListener('resize', storrelse);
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
  requestAnimationFrame(loop); const dt = Math.min(.05, (t - forrige) / 1000 || 0); forrige = t;
  stedNaa = ROM[st.rom][0]; tungNaa = jobber.length > 0 || !!henter || SKARP.henter;      // det som kan ta minnet: rundbilder på vei inn og jobber i køen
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
  for (let i = uren > 0 ? 1 : 3; i-- && jobber.length;) jobber.shift()();
  const ro = t - rolig > 250 && !dra && !jobber.length; if (ro && !helt) uren = Math.max(uren, 1);      // til slutt ett bilde i full kvalitet
  if (uren <= 0) { sist = 0; return; } uren--;
  U.uEv.value = st.naa[0]; U.uEvUte.value = st.naa[1]; U.uHvit.value.set(st.naa[2], st.naa[3], st.naa[4]);
  const oy = N.oye(st.p[0], st.p[1], st.p[2]); if (Math.abs(oy - st.oy) > .002) { st.oy += (oy - st.oy) * Math.min(1, 5 * dt); uren = Math.max(uren, 1); }
  kam.position.set(st.p[0], st.p[1], st.z + st.oy); const cn = Math.cos(st.nikk); kam.lookAt(kam.position.x + Math.cos(st.gir) * cn, kam.position.y + Math.sin(st.gir) * cn, kam.position.z + Math.sin(st.nikk));
  const midt = velgRund(t); if (SKARP.r && !(midt && SKARP.r.av < .03)) slippSkarp();
  if (midt && SKARP.paa && !st.sti.length) skjerp(rund.reduce((a, b) => b.av < a.av ? b : a)); if (midt) visSkarp(t);
  const hel = midt || ro && uren === 0, v = hel ? BUD.full : gaaSkala; helt = hel; if (v !== skala) { skala = v; tegner.setPixelRatio(v); sist = 0; }
  const fp = forhand.t && !midt && forhand.p, fv = fp && Math.hypot(kam.position.x - fp[0], kam.position.y - fp[1], kam.position.z - fp[2]) < .02;      // rundbildet fra lastingen, til det ekte er klart
  if (midt || fp && !fv) slippForhand();
  if (fv) { const u = U.uP0.value; U.uP0.value = forhand.t; tegner.render(rundScene, kam); U.uP0.value = u; uren = Math.max(uren, 1); }
  else tegner.render(midt ? rundScene : hel && !MOBIL && alt() ? scene : lettScene(syn.gaa, kam.position.x, kam.position.y, kam.position.z), kam);
  if (ring && !fv) { oppdaterRinger(); RING.uniforms.uMidt.value = midt ? 1 : 0; RING.depthTest = !midt; tegner.autoClear = false; tegner.render(ringer, kam); tegner.autoClear = true; }
  // går det tregt mens man beveger seg, tegnes det grovere til man står stille
  // gangoppløsningen går ned når bildene er trege, og opp igjen etter et par sekunder med jevne: et rykk av hopp og opplasting skal ikke gjøre resten av besøket uskarpt, men et nivå som faller rett igjen, prøves sjeldnere og sjeldnere.
  // medianen av de siste 45 bildene bestemmer: noen rykk under lasting gjorde ellers hele gangen uskarp
  if (midt || skala !== gaaSkala) sist = 0; else { if (sist) { tider.push(t - sist); if (tider.length > 45) tider.shift(); snitt = [...tider].sort((a, b) => a - b)[tider.length >> 1]; if (++antall > 45 && snitt > 25 && gaaSkala > BUD.minst) { gaaSkala = Math.max(BUD.minst, gaaSkala * .82); antall = 0; tider.length = 0; if (t - hevet < 4000) vent = Math.min(7680, vent * 2); }
      else if (antall > vent && snitt < 20 && gaaSkala < gaaStart) { gaaSkala = Math.min(gaaStart, gaaSkala / .82); antall = 0; hevet = t; } } sist = t; }
}
// Steg 14 leser dybden ut herfra: seks sider på rad, avstand og kanttall som halve flyttall
function lesKube(tk, n, kanaler) { const ut = new Uint16Array(6 * n * n * kanaler), gl = tegner.getContext(), fb = gl.createFramebuffer(), f = new Float32Array(n * n * 4); tegner.state.bindFramebuffer(gl.FRAMEBUFFER, fb);
  for (let i = 0; i < 6; i++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, tegner.properties.get(tk).__webglTexture, 0); gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, f); for (let k = 0; k < n * n; k++) for (let c = 0; c < kanaler; c++) ut[(i * n * n + k) * kanaler + c] = THREE.DataUtils.toHalfFloat(c === 3 ? 1 : Math.min(65000, f[k * 4 + c])); }
  tegner.state.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); return ut; }
self.__st = { rund, grupper, jobber, avstandVed, friSikt, syn, scene, lettScene, nav: () => nav, get skala() { return [skala, gaaSkala]; }, BUD, env, st, hopp, tegner, kam, U, sti, naermest, plasser, lesKube, get uren() { return uren; }, tving() { uren = 2; }, SKARP };
start().catch(e => { $('ltekst').textContent = 'Modellen ble ikke hentet. Last siden på nytt. (' + e.message + ')'; console.error(e); });
