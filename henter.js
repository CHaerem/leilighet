// Henter og pakker ut et rundbilde utenfor hovedtråden.
onmessage = async ({ data: { url, fl, del } }) => {
  try {
    if (del) { const b = await createImageBitmap(del), h = b.width / 2, im = []; for (let i = 0; i < 4; i++) im.push(await createImageBitmap(b, i % 2 * h, (i >> 1) * h, h, h)); b.close(); postMessage({ im }, im); return; }      // en skarp side, delt i fire
    const blob = await (await fetch(url)).blob();
    if (url.endsWith('.bin')) {      // seks lengder, så seks bilder: aldri hele rundbildet pakket ut på én gang
      const l = new Uint32Array(await blob.slice(0, 24).arrayBuffer()), im = []; let o = 24; for (const n of l) im.push(await createImageBitmap(blob.slice(o, o += n, 'image/jpeg'))); postMessage({ im }, im); return;
    }
    const b = await createImageBitmap(blob), n = b.width / 3, f = Math.min(fl, n), im = [];
    for (let i = 0; i < 6; i++) im.push(await createImageBitmap(b, i % 3 * n, Math.floor(i / 3) * n, n, n, f < n ? { resizeWidth: f, resizeHeight: f, resizeQuality: 'high' } : {}));
    b.close(); postMessage({ im }, im);
  } catch (e) { postMessage({ feil: String(e) }); }
};
