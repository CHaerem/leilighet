// Henter og pakker ut et rundbilde utenfor hovedtråden.
onmessage = async ({ data: { url, fl, del, dekod } }) => {
  try {
    if (dekod) {      // en del av modellen: pakkes ut og deles i egenskapene skjermkortet skal ha
      const { lib, v, i, nv, ni } = dekod; if (!self.MeshoptDecoder) importScripts(lib); const D = self.MeshoptDecoder; await D.ready; const V = new Uint8Array(nv * 20), ib = new Uint8Array(ni * 4); D.decodeVertexBuffer(V, nv, 20, v); D.decodeIndexBuffer(ib, ni, 4, i);
      const s = new Uint16Array(V.buffer), pos = new Uint16Array(nv * 4), nf = new Uint8Array(nv * 4), uv = new Uint16Array(nv * 2), ly = new Uint16Array(nv * 2), ix = new Uint32Array(ib.buffer);
      for (let k = 0; k < nv; k++) { const a = k * 10, b = k * 20, c = k * 4, e = k * 2; pos[c] = s[a]; pos[c + 1] = s[a + 1]; pos[c + 2] = s[a + 2]; pos[c + 3] = s[a + 3]; nf[c] = V[b + 8]; nf[c + 1] = V[b + 9]; nf[c + 2] = V[b + 10]; nf[c + 3] = V[b + 11]; uv[e] = s[a + 6]; uv[e + 1] = s[a + 7]; ly[e] = s[a + 8]; ly[e + 1] = V[b + 18]; }
      postMessage({ pos, nf, uv, ly, ix }, [pos.buffer, nf.buffer, uv.buffer, ly.buffer, ix.buffer]); return;
    }
    if (del) { const b = await createImageBitmap(del), h = b.width / 2, im = []; for (let i = 0; i < 4; i++) im.push(await createImageBitmap(b, i % 2 * h, (i >> 1) * h, h, h)); b.close(); postMessage({ im }, im); return; }      // en skarp side, delt i fire
    const blob = url instanceof Blob ? url : await (await fetch(url)).blob();
    if (url instanceof Blob || url.endsWith('.bin')) {      // seks lengder, så seks bilder: aldri hele rundbildet pakket ut på én gang
      const l = new Uint32Array(await blob.slice(0, 24).arrayBuffer()), im = []; let o = 24; for (const n of l) im.push(await createImageBitmap(blob.slice(o, o += n, 'image/jpeg'))); postMessage({ im }, im); return;
    }
    const b = await createImageBitmap(blob), n = b.width / 3, f = Math.min(fl, n), im = [];
    for (let i = 0; i < 6; i++) im.push(await createImageBitmap(b, i % 3 * n, Math.floor(i / 3) * n, n, n, f < n ? { resizeWidth: f, resizeHeight: f, resizeQuality: 'high' } : {}));
    b.close(); postMessage({ im }, im);
  } catch (e) { postMessage({ feil: String(e) }); }
};
