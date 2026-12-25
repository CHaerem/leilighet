// Henting og utpakking utenfor hovedtråden.
// strom: en ferdig regnet fil (steg 13 og 14) pakkes ut og gis fra seg i biter på høyst «bit» byte, så hele fila aldri ligger utpakket.
// «dybde» er halve flyttall delt i fire flater per side (se 14_dybde.mjs) og settes sammen her. fil: adresse eller Blob.
self.strom = async (fil, slag, bit, ut) => {
  if (!(fil instanceof Blob)) { const q = await fetch(fil, { cache: 'force-cache' }); if (!q.ok) throw new Error(fil + ' ' + q.status); fil = await q.blob(); }
  const f = b => ut(slag === 'dybde' ? dybde(b) : b); if (new Uint8Array(await fil.slice(0, 1).arrayBuffer())[0] === 76) { for (const b of lzma(new Uint8Array(await fil.arrayBuffer()), bit)) if (await f(b) === false) return; return; }
  const les = fil.stream().pipeThrough(new DecompressionStream('gzip')).getReader(); let b = new Uint8Array(bit), n = 0;
  for (;;) { const { done, value } = await les.read(); if (done) break;
    for (let o = 0; o < value.length;) { const k = Math.min(bit - n, value.length - o); b.set(value.subarray(o, o + k), n); n += k; o += k; if (n === bit) { if (await f(b) === false) { les.cancel().catch(() => {}); return; } b = new Uint8Array(bit); n = 0; } } }
  if (n) await f(b.subarray(0, n));
};
const HALV = (() => { const t = new Uint16Array(2048); for (let v = 1; v < 2048; v++) { const e = 31 - Math.clz32(v); t[v] = e + 15 << 10 | v << 10 - e & 1023; } return t; })();      // heltallene 0-2047 som halve flyttall
function dybde(b) { const m = b.length / 4, n = Math.sqrt(m), u = new Uint16Array(m * 2);
  for (let y = 0, k = 0; y < n; y++) { let v = 0; for (let x = 0; x < n; x++, k++) { const z = b[k] | b[m + k] << 8; v = v + (z >> 1 ^ -(z & 1)) & 65535; u[k * 2] = v; u[k * 2 + 1] = HALV[b[2 * m + k] * 64 + b[3 * m + k]]; } } return new Uint8Array(u.buffer); }
// LZMA (steg 13): 8 byte hode («LZMA», lengden), så en rå LZMA1-strøm med lc 0, lp 4 og pb 4, fordi en ASTC-blokk er 16 byte. 20-25 % mindre enn gzip på
// bildene, og ingen nettleser har den innebygd. Vinduet er 1 MB, og bitene gis fra seg etter hvert, så hele bildet aldri ligger utpakket.
function* lzma(inn, bit) {
  const n = new DataView(inn.buffer, inn.byteOffset).getUint32(4, true), D = 1 << 20, buf = new Uint8Array(D + 2 * bit + 512), P = n => new Uint16Array(n).fill(1024), M = P(192), R = P(12), R0 = P(12), RL = P(192), R1 = P(12), R2 = P(12), lit = P(768 * 16), slot = P(256), spes = P(128), just = P(16), LM = [P(2), P(128), P(128), P(256)], LR = [P(2), P(128), P(128), P(256)];
  const rc = new Int32Array([-1, inn[9] << 24 | inn[10] << 16 | inn[11] << 8 | inn[12]]); let ip = 13, w = 0, gitt = 0, tot = 0, s = 0, d0 = 0, d1 = 0, d2 = 0, d3 = 0;
  const b = (T, i) => { const p = T[i], r = rc[0], c = rc[1], g = Math.imul(r >>> 11, p); if ((c ^ -2147483648) < (g ^ -2147483648)) { T[i] = p + (2048 - p >> 5); if (g >>> 24) rc[0] = g; else { rc[0] = g << 8; rc[1] = c << 8 | inn[ip++]; } return 0; } const x = r - g | 0, y = c - g | 0; T[i] = p - (p >> 5); if (x >>> 24) { rc[0] = x; rc[1] = y; } else { rc[0] = x << 8; rc[1] = y << 8 | inn[ip++]; } return 1; };
  const tre = (T, o, k) => { let m = 1; for (let i = 0; i < k; i++) m = m << 1 | b(T, o + m); return m - (1 << k); }, bak = (T, o, k) => { let m = 1, v = 0; for (let i = 0; i < k; i++) { const x = b(T, o + m); m = m << 1 | x; v |= x << i; } return v; };
  const lengde = (L, q) => b(L[0], 0) ? b(L[0], 1) ? 16 + tre(L[3], 0, 8) : 8 + tre(L[2], q * 8, 3) : tre(L[1], q * 8, 3);
  while (tot < n) { const q = tot & 15; let l;
    if (!b(M, s * 16 + q)) { const o = q * 768; let m = 1; if (s >= 7) { let x = buf[w - d0 - 1]; while (m < 256) { const y = x >> 7 & 1, z = b(lit, o + (1 + y << 8) + m); x <<= 1; m = m << 1 | z; if (y !== z) break; } } while (m < 256) m = m << 1 | b(lit, o + m); buf[w++] = m; tot++; s = s < 4 ? 0 : s < 10 ? s - 3 : s - 6; l = 0; }
    else if (b(R, s)) { if (!b(R0, s)) { if (!b(RL, s * 16 + q)) { s = s < 7 ? 9 : 11; l = 1; } } else { let d; if (!b(R1, s)) d = d1; else { if (!b(R2, s)) d = d2; else { d = d3; d3 = d2; } d2 = d1; } d1 = d0; d0 = d; } if (l !== 1) { l = lengde(LR, q) + 2; s = s < 7 ? 8 : 11; } }
    else { d3 = d2; d2 = d1; d1 = d0; l = lengde(LM, q); s = s < 7 ? 7 : 10; const t = tre(slot, Math.min(l, 3) * 64, 6); if (t < 4) d0 = t; else { const k = (t >> 1) - 1; d0 = (2 | t & 1) << k; if (t < 14) d0 += bak(spes, d0 - t, k); else { let v = 0; for (let i = 0; i < k - 4; i++) { let r = rc[0] >>> 1, c = rc[1]; if ((c ^ -2147483648) >= (r ^ -2147483648)) { c = c - r | 0; v = v << 1 | 1; } else v <<= 1; if (!(r >>> 24)) { r <<= 8; c = c << 8 | inn[ip++]; } rc[0] = r; rc[1] = c; } d0 += (v << 4) + bak(just, 0, 4); } } l += 2; }
    for (let i = 0; i < l; i++, w++) buf[w] = buf[w - d0 - 1]; tot += l;
    while (w - gitt >= bit) { yield buf.slice(gitt, gitt += bit); if (w > D + bit) { const o = w - D; buf.copyWithin(0, o, w); w -= o; gitt -= o; } } }
  if (w > gitt) yield buf.slice(gitt, w);
}
const klar = new Map();      // de som venter på at hovedtråden har tatt imot biten: høyst to utpakkede biter ligger i minnet
if (!self.document) onmessage = async ({ data: { url, fl, dekod, strom, arg, tatt, stopp, id } }) => {
  if (tatt) { klar.get(id)?.(!stopp); return; }
  try {
    if (strom) { await self.strom(strom, ...arg, b => new Promise(ok => { klar.set(id, ok); const u = b.byteLength === b.buffer.byteLength ? b : b.slice(); postMessage({ id, b: u }, [u.buffer]); })); klar.delete(id); postMessage({ id, ferdig: true }); return; }
    if (dekod) {      // en del av modellen: pakkes ut og deles i egenskapene skjermkortet skal ha
      const { lib, v, i, nv, ni } = dekod; if (!self.MeshoptDecoder) importScripts(lib); const D = self.MeshoptDecoder; await D.ready; let V = new Uint8Array(nv * 20); D.decodeVertexBuffer(V, nv, 20, v);
      const s = new Uint16Array(V.buffer), pos = new Uint16Array(nv * 4), nf = new Uint8Array(nv * 4), uv = new Uint16Array(nv * 2), ly = new Uint16Array(nv * 2);
      for (let k = 0; k < nv; k++) { const a = k * 10, b = k * 20, c = k * 4, e = k * 2; pos[c] = s[a]; pos[c + 1] = s[a + 1]; pos[c + 2] = s[a + 2]; pos[c + 3] = s[a + 3]; nf[c] = V[b + 8]; nf[c + 1] = V[b + 9]; nf[c + 2] = V[b + 10]; nf[c + 3] = V[b + 11]; uv[e] = s[a + 6]; uv[e + 1] = s[a + 7]; ly[e] = s[a + 8]; ly[e + 1] = V[b + 18]; }
      const ib = new Uint8Array(ni * 4); D.decodeIndexBuffer(ib, ni, 4, i); const ix = new Uint32Array(ib.buffer);
      postMessage({ pos, nf, uv, ly, ix }, [pos.buffer, nf.buffer, uv.buffer, ly.buffer, ix.buffer]); return;
    }
    const blob = url instanceof Blob ? url : await (await fetch(url)).blob(), l = new Uint32Array(await blob.slice(0, 24).arrayBuffer()), im = []; let o = 24;      // seks lengder, så seks bilder: aldri hele rundbildet pakket ut på én gang
    for (const n of l) im.push(await createImageBitmap(blob.slice(o, o += n), fl ? { resizeWidth: fl, resizeHeight: fl, resizeQuality: 'high' } : {})); postMessage({ im }, im);
  } catch (e) { postMessage({ id, feil: String(e) }); }
};
