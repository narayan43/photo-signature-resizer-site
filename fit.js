// Crops, resizes and compresses a photo in the browser. Nothing is uploaded.
globalThis.FPF = globalThis.FPF || {};
(() => {
  const PER_INCH = { cm: 2.54, mm: 25.4, in: 1 };
  const toPx = (v, unit, dpi) => Math.max(1, Math.round(unit === 'px' ? v : v / PER_INCH[unit] * dpi));
  // Macs count 1 KB as 1000 bytes, Windows and many websites as 1024. Results fit the limits both ways.
  const KB = /mac/i.test(navigator.platform) ? 1000 : 1024;
  const bounds = (min, max) => { const lo = Math.ceil(min * 1024), hi = Math.floor(max * 1000); return hi > lo ? [lo, hi] : [Math.ceil(min * 1000), Math.floor(max * 1024)]; };
  const unbase = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  // toBlob waits for the page to be idle, and fitting a photo saves it about ten times. Small ones are saved directly.
  const encode = (c, type, q) => c.width * c.height < 2.6e6
    ? Promise.resolve(new Blob([unbase(c.toDataURL(type, q).split(',')[1])], { type }))
    : new Promise(ok => c.toBlob(ok, type, q));

  async function setDpi(blob, dpi) {
    const b = new Uint8Array(await blob.arrayBuffer());
    if (b[2] === 0xff && b[3] === 0xe0 && b[6] === 0x4a && b[7] === 0x46) {
      b[13] = 1; b[14] = b[16] = dpi >> 8; b[15] = b[17] = dpi & 255;
    }
    return b;
  }

  async function bestJpeg(canvas, limit) {
    let b = await encode(canvas, 'image/jpeg', 1);
    if (b.size <= limit) return { blob: b, q: 1 };
    let lo = 0.02, hi = 1, best = null;
    for (let i = 0; i < 9; i++) {
      const q = (lo + hi) / 2;
      b = await encode(canvas, 'image/jpeg', q);
      if (b.size <= limit) { best = { blob: b, q }; lo = q; } else hi = q;
    }
    return best;
  }

  // Returns null when the photo cannot get under the limit at this size.
  async function compress(canvas, { min = 0, max, dpi, type }) {
    const [least, limit] = bounds(min, max);
    if (type === 'png') {
      const blob = await encode(canvas, 'image/png');
      return blob.size > limit ? null : { blob, q: 1, filled: false, small: blob.size < least };
    }
    const best = await bestJpeg(canvas, limit);
    if (!best) return null;
    let bytes = await setDpi(best.blob, dpi);
    const filled = bytes.length < least;
    if (filled) {
      // Bytes after the JPEG end marker are ignored by image readers but count towards file size.
      const p = new Uint8Array(Math.min(least + 256, limit));
      p.set(bytes); bytes = p;
    }
    return { blob: new Blob([bytes], { type: 'image/jpeg' }), q: best.q, filled };
  }

  // Photo size to start from when the form only gives a KB limit.
  async function suggest(img, max) {
    let s = Math.min(1, 1600 / Math.max(img.width, img.height));
    for (;;) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const b = await encode(c, 'image/jpeg', 0.7);
      if (b.size <= max * 1000 || Math.max(c.width, c.height) <= 200) return { w: c.width, h: c.height, unit: 'px' };
      s *= Math.max(0.5, Math.min(0.9, Math.sqrt(max * 1000 / b.size)));
    }
  }

  const sizeOk = (file, r) => !(r.max != null && file.size > r.max * 1024) && !(r.min != null && file.size < r.min * 1024);

  async function matches(file, r) {
    if (!sizeOk(file, r)) return false;
    if (r.type === 'png' && file.type !== 'image/png') return false;
    if (r.w == null) return true;
    const img = await createImageBitmap(file).catch(() => null);
    if (!img) return true;
    if (r.unit === 'px') return img.width === Math.round(r.w) && img.height === Math.round(r.h);
    return Math.abs(img.width / img.height / (r.w / r.h) - 1) < 0.03;
  }

  // Photos travel between the page and the side panel as text.
  async function pack(file, limit) {
    let blob = file;
    if (file.size > limit) {
      const img = await createImageBitmap(file).catch(() => null);
      if (!img) return null;
      const s = Math.min(1, 2400 / Math.max(img.width, img.height)), c = new OffscreenCanvas(Math.round(img.width * s), Math.round(img.height * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.9 });
    }
    const data = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.readAsDataURL(blob); });
    return { name: file.name, mime: blob.type, data };
  }
  const unpack = p => p && new File([unbase(p.data)], p.name, { type: p.mime });

  // Finds the person on a plain background: the middle and top of what differs from the upper corners. Null when unsure.
  function subject(img) {
    const k = 80 / Math.max(img.width, img.height), w = Math.max(8, Math.round(img.width * k)), h = Math.max(8, Math.round(img.height * k));
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, at = (x, y) => { const i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    const away = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    const left = at(1, 1), right = at(w - 2, 1);
    if (away(left, right) > 60) return null;
    let n = 0, sum = 0, top = -1;
    for (let y = 0; y < h * 0.65; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) if (Math.min(away(at(x, y), left), away(at(x, y), right)) > 90) { row++; sum += x; }
      n += row; if (top < 0 && row > w * 0.06) top = y;
    }
    const share = n / (w * h * 0.65);
    return top < 0 || share < 0.04 || share > 0.6 ? null : { x: sum / n / w, top: top / h };
  }

  Object.assign(FPF, { subject, kb: bytes => (bytes / KB).toFixed(1), pack, unpack, PER_INCH, toPx, compress, suggest, sizeOk, matches });
})();
