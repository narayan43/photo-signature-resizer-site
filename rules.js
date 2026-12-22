// Reads photo rules such as "20 KB to 50 KB, 3.5 cm x 4.5 cm" from English or Hindi text.
globalThis.FPF = globalThis.FPF || {};
(() => {
  const LIMITS = { px: [10, 6000], cm: [0.5, 30], mm: [5, 300], in: [0.2, 12] };
  const SIGN = /(?:^|[^a-z])sign(?![a-z]|[ -]?(?:in|up|out)\b)|signature|हस्ताक्षर|दस्तखत/i;
  const PHOTO = /photo|picture|\bimage\b|\bimg\b|passport|फोटो|फ़ोटो|तस्वीर|छायाचित्र/i;

  const DOC = /resume|\bcv\b|certificate|mark ?sheet|\bpdf\b|document|aadhaar|प्रमाण|दस्तावेज/i;

  function normalize(text) {
    return String(text).normalize('NFC').replace(/\d{9,}/g, ' ')      // an ID or phone number, never a size
      .replace(/[०-९]/g, d => d.charCodeAt(0) - 0x966)
      .replace(/के\.?\s?बी\.?|किलोबाइट/g, ' kb ').replace(/एम\.?\s?बी\.?|मेगाबाइट/g, ' mb ')
      .replace(/से\.\s?मी\.?|सेमी|सेंटीमीटर/g, ' cm ').replace(/मि\.\s?मी\.?|मिमी|मिलीमीटर/g, ' mm ')
      .replace(/पिक्सेल|पिक्सल/g, ' px ').replace(/इंच/g, ' inch ')
      .replace(/चौड़ाई|चौड़ाई/g, ' width ').replace(/ऊंचाई|ऊँचाई|लंबाई|लम्बाई/g, ' height ')
      .toLowerCase()
      .replace(/\bkilobytes?\b|\bk\.\s?b\b\.?/g, 'kb').replace(/\bmegabytes?\b|\bm\.\s?b\b\.?/g, 'mb')
      .replace(/(\d)\s*kbs?\b/g, '$1 kb').replace(/(\d)\s*mbs?\b/g, '$1 mb')
      .replace(/[×✕✖*]/g, ' x ').replace(/[‐‑–—−]/g, '-').replace(/(\d),(?=\d{3}\b)/g, '$1')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/(\d) ?(?:\( ?)?([km])i?b\b(?: ?\))?/g, '$1 $2b')      // 20 (KB), 20 KiB
      .replace(/(\d) ?~ ?(?=\d)/g, '$1 - ').replace(/(\d [km]b) ?(?:~|up ?to|till?|until) ?(?=\d)/g, '$1 - ')
      .replace(/(\d[\d.]* [km]b) ?(?:≤|<=|<(?= ?(?:file )?size))/g, 'min $1 ').replace(/≤|<=/g, ' max ').replace(/≥|>=/g, ' min ')
      .replace(/\bbreadth\b/g, 'width');
  }

  const toKB = (n, unit) => +n * (unit === 'mb' ? 1024 : 1);

  // Takes out what a page says about photos the user already chose: "me.jpg, 498 KB, 1500 x 2000 px".
  function without(text, files) {
    for (const f of files) {
      text = text.replace(/(?<![\d,.])(\d[\d,]{0,14}(?:\.(\d{1,6}))?)\s*(kb|kib|mb|mib|bytes)\b/gi, (all, n, dec, unit) => {
        const v = +n.replace(/,/g, ''), u = unit[0].toLowerCase(), places = (dec || '').length;
        if (u === 'b') return v === f.size ? ' ' : all;
        if (u === 'k' ? !places && (v % 10 === 0 || v < 100 && v % 5 === 0) : +(v * 2).toFixed(6) % 1 === 0) return all;      // 50 KB or 1.5 MB is more likely the rule
        return [1024, 1000].some(k => (f.size / (u === 'k' ? k : k * k)).toFixed(places) === v.toFixed(places)) ? ' ' : all;
      });
      if (f.w) text = text.replace(new RegExp(`(?<![\\d.])${f.w}\\s*(?:px|pixels?)?\\s*[x×✕*]\\s*${f.h}(?!\\.?\\d)(?:\\s*(?:px|pixels?))?|(?<![\\d.])(?:${f.w}|${f.h})\\s*(?:px|pixels?)`, 'gi'), ' ');
    }
    return text;
  }

  function readKB(t) {
    const RANGE = /(\d+(?:\.\d+)?)\s*(kb|mb)?\s*(?:to|-|and|&|से)\s*(?:max\w*\s*)?(\d+(?:\.\d+)?)\s*(kb|mb)\b/, range = t.match(RANGE);
    // A page that lists the limits of many forms is not telling us which one to use.
    if (new Set([...t.matchAll(new RegExp(RANGE, 'g'))].map(m => `${toKB(m[1], m[2] || m[4])}-${toKB(m[3], m[4])}`)).size > 2) return {};
    if (range) {
      const min = toKB(range[1], range[2] || range[4]), max = toKB(range[3], range[4]);
      if (max > min && max >= 3) return { min, max };
    }
    const out = {}, plain = [];
    for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(kb|mb)\b/g)) {
      const kb = toKB(m[1], m[2]);
      if (!kb) continue;
      const before = t.slice(Math.max(0, m.index - 45), m.index).match(/[^\d\n]*$/)[0];
      const after = t.slice(m.index + m[0].length, m.index + m[0].length + 24).split('\n')[0];
      const notMore = /\b(not|n't|no|never)\b[^.]*\b(more|greater|larger|bigger|exceed\w*|above|over)\b/.test(before);
      const notLess = /\b(not|n't|no|never)\b[^.]*\b(less|smaller|lower|below|under)\b/.test(before);
      if (notLess && !notMore) out.min = Math.max(out.min || 0, kb);
      else if (notMore || /\b(less|smaller|max\w*|up ?to|under|below|within|exceed\w*|at most)\b|<|अधिकतम/.test(before) ||
          /^\s*(से कम|तक|से (अधिक|ज्यादा|ज़्यादा) (नहीं|न )|or less|max\w*\b(?!\W*\d))/.test(after)) out.max = Math.min(out.max || Infinity, kb);
      else if (/\b(min\w*|at ?least|more than|greater than|above|larger than)\b|>|न्यूनतम|कम से कम/.test(before) ||
          /^\s*(से (अधिक|ज्यादा|ज़्यादा)|or more|min\w*\b(?!\W*\d))/.test(after)) out.min = Math.max(out.min || 0, kb);
      // A form asks for 50 KB, not 48.7 KB. A loose number like that is the size of some photo, not a limit.
      else if (m[2] === 'mb' ? +(m[1] * 2).toFixed(6) % 1 === 0 || !/\.\d\d/.test(m[1]) : m[1] % .5 === 0) plain.push(kb);
    }
    if (out.max == null && plain.length) out.max = plain[0];
    if (out.max < 3) delete out.max;      // "1 KB = 1000 bytes" is an explanation, not a limit
    if (out.max > 51200) delete out.max;      // what the server can take, not what a form asks for
    if (out.max == null && out.min < 3) delete out.min;
    return out;
  }

  const unitOf = u => !u ? null : /^cm/.test(u) ? 'cm' : /^mm/.test(u) ? 'mm' : /^p/.test(u) ? 'px' : 'in';

  function readSize(t) {
    const N = '(\\d+(?:\\.\\d+)?)', U = '(cms?|mms?|px|pixels?|inch(?:es)?|in|"|\'\')?';
    const L = '(?:\\s*\\(?\\s*(w|h|width|height|wide|high|tall)\\b(?!\\s*(?:x|by)\\s*[a-z])\\.?\\s*\\)?)?';
    let w, h, unit;
    // A page that lists many sizes (one per country, say) is not telling us which one to use.
    const all = new Set([...t.matchAll(/(\d+(?:\.\d+)?)\s*(?:cms?|mms?|px|pixels?|inch(?:es)?|in|")?\s*(?:x|by)\s*(\d+(?:\.\d+)?)/g)].map(m => [+m[1], +m[2]].sort().join()));
    if (all.size > 3) return {};
    // Two different sizes in pixels: a smallest and a largest one, or buttons of a tool. The user has to say which.
    if (new Set([...t.matchAll(/(\d{2,4})\s*(?:px|pixels?)?\s*(?:x|by)\s*(\d{2,4})(?![\d.])(?!\s*(?:cm|mm|in))/g)].map(m => [+m[1], +m[2]].sort().join())).size > 1) return {};
    const m = t.match(new RegExp(`${N}\\s*${U}${L}\\s*(?:x|by)\\s*${N}\\s*${U}${L}`));
    if (m) {
      w = +m[1]; h = +m[4]; unit = unitOf(m[5]) || unitOf(m[2]);
      if (unit === 'in' && Math.max(w, h) > 12) unit = null;
      if (!unit) unit = Math.min(w, h) >= 40 ? 'px' : Math.max(w, h) < 10 ? 'cm' : null;
      const before = t.slice(Math.max(0, m.index - 30), m.index), after = t.slice(m.index + m[0].length, m.index + m[0].length + 30);
      const hFirst = /^h|^t/.test(m[3] || '') || (!m[3] && /^w/.test(m[6] || '')) ||
        /\b(height|h)\s*(x|by)\s*(width|w)\b/.test(before) || /^\W*(height|h)\s*(x|by)\s*(width|w)\b/.test(after);
      if (hFirst) [w, h] = [h, w];
    } else {
      const a = t.match(new RegExp(`width[^\\d\\n]{0,15}${N}\\s*${U}`)), b = t.match(new RegExp(`(?:height|length)[^\\d\\n]{0,15}${N}\\s*${U}`));
      if (a && b) { w = +a[1]; h = +b[1]; unit = unitOf(a[2]) || unitOf(b[2]) || (Math.min(w, h) >= 40 ? 'px' : null); }
    }
    if (!unit) return {};
    const [lo, hi] = LIMITS[unit];
    return [w, h].every(v => v >= lo && v <= hi) ? { w, h, unit } : {};
  }

  function read(text) {
    const t = normalize(text), r = { ...readKB(t), ...readSize(t) };
    const dpi = t.match(/(\d{2,3})\s*dpi|dpi\D{0,6}(\d{2,3})/);
    if (dpi) { const d = +(dpi[1] || dpi[2]); if (d >= 72 && d <= 600) r.dpi = d; }
    if (/\bpng\b/.test(t) && !/jpe?g/.test(t)) r.type = 'png';
    return r;
  }

  const kindOf = text => SIGN.test(text) ? 'sign' : PHOTO.test(text) ? 'photo' : null;
  const both = text => SIGN.test(text) && PHOTO.test(text);
  // True when a text gives photos and signatures sizes of their own.
  function eitherOne(text) {
    if (!both(text)) return false;
    const [a, b] = [readFor(text, 'photo'), readFor(text, 'sign')];
    return has(a) && has(b) && JSON.stringify(a) !== JSON.stringify(b);
  }
  const has = r => !!r && (r.max != null || r.min != null || r.w != null);

  // "Photo 300 x 250 px, 50 KB and signature 150 x 350 px, 30 KB" in one sentence: cut where it changes from one to the other.
  const EITHER = new RegExp(`(${SIGN.source})|(?:${PHOTO.source})`, 'gi'), SIZE = /[\d०-९]\s*\(?(?:kb|mb|px|pixel|cm|mm|inch|केबी|के\.|पिक्स|सेमी)|[\d०-९]\s*[x×*]\s*[\d०-९]/i;
  function parts(line) {
    if (line.length > 1000 || !both(line)) return [line];
    const cuts = []; let was = null;
    for (const m of line.matchAll(EITHER)) { const now = m[1] ? 'sign' : 'photo'; if (now !== was) cuts.push(m.index); was = now; }
    const out = cuts.map((at, i) => line.slice(i ? at : 0, cuts[i + 1]));
    return out.length > 1 && !SIZE.test(line.slice(0, cuts[0])) && out.every(p => SIZE.test(p)) ? out : [line];
  }

  // Where one block describes several uploads, keep only the lines about this one.
  function readFor(text, kind, several) {
    if (!kind) return several ? {} : read(text);
    const own = kind === 'sign' ? SIGN : PHOTO, other = kind === 'sign' ? PHOTO : SIGN;
    if (!several && !other.test(text)) return read(text);
    const kept = [];
    let on = false;
    for (const line of text.split(/\n|;|\.\s/).flatMap(parts)) {
      if (own.test(line)) on = true; else if (other.test(line) || DOC.test(line)) on = false;
      if (on) kept.push(line);
    }
    return read(kept.join('\n'));
  }

  Object.assign(FPF, { read, readFor, kindOf, hasRule: has, without, both, eitherOne });
})();
