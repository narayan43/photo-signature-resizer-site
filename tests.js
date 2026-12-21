// Plays the part of a website: it checks each file it receives and shows exactly what arrived.
const $ = id => document.getElementById(id);
const RULES = {
  photo: { min: 20, max: 50, ratio: 3.5 / 4.5, size: '3.5 × 4.5 cm' }, sign: { min: 10, max: 20, w: 140, h: 60 }, passport: { min: 0, max: 100, ratio: 35 / 45, size: '35 × 45 mm' },
  own: null, idphoto: { min: 0, max: 100 }, alertphoto: { min: 0, max: 100 }, reloadphoto: { min: 20, max: 50 },
};
const passed = new Set(), received = new Map();

const part = (id, cls) => {
  const field = $(id).closest('.field');
  let el = field.querySelector(`.${cls}`);
  if (!el) { el = document.createElement(cls === 'got' ? 'div' : 'p'); el.className = cls; if (cls === 'answer') { el.dataset.for = id; el.setAttribute('role', 'status'); } field.append(el); }
  return el;
};
const answer = (id, text, good) => { const a = part(id, 'answer'); a.textContent = text; a.className = `answer ${good ? 'good' : 'error'}`; };
const score = () => { $('score').textContent = `${passed.size} of 7 upload boxes accepted`; };

function wrong(rule, kb, img) {
  if (!rule) return '';
  const { min = 0, max = Infinity, w, h } = rule;
  if (kb < min || kb > max) return min && max < Infinity ? `Error: file size must be between ${min} KB and ${max} KB.` : max < Infinity ? `Error: file size must be less than ${max} KB.` : `Error: file size must be more than ${min} KB.`;
  if (w && (img?.width !== w || img?.height !== h)) return `Error: the photo must be ${w} × ${h} pixels.`;
  if (rule.ratio && Math.abs(img.width / img.height / rule.ratio - 1) > 0.03) return `Error: the photo shape must be ${rule.size}.`;
  return '';
}

// Returns the rule for box 4 as this page checks it, from what the extension read.
function ownRule() {
  const r = globalThis.FPF?.read?.($('ownRule').textContent) || {}, rule = { min: r.min, max: r.max };
  if (r.unit === 'px') Object.assign(rule, { w: r.w, h: r.h }); else if (r.w) Object.assign(rule, { ratio: r.w / r.h, size: `${r.w} × ${r.h} ${r.unit}` });
  return rule;
}

async function inspect(id, file) {
  const bytes = new Uint8Array(await file.arrayBuffer()), img = await createImageBitmap(file).catch(() => null), got = part(id, 'got');
  const dpi = bytes[0] === 0xff && bytes[6] === 0x4a && bytes[13] === 1 ? bytes[14] * 256 + bytes[15] : 0;
  const text = document.createElement('div');
  text.textContent = [file.name, `${globalThis.FPF?.kb?.(file.size) ?? (file.size / 1024).toFixed(1)} KB`, img && `${img.width} × ${img.height} px`, dpi && `${dpi} DPI`].filter(Boolean).join(' · ');
  got.replaceChildren(text);
  if (img) {
    const c = document.createElement('canvas'), k = Math.min(90 / img.height, 130 / img.width);
    c.width = Math.max(1, img.width * k); c.height = Math.max(1, img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); got.prepend(c);
  }
  return { bytes, img };
}

for (const id of Object.keys(RULES)) {
  $(id).addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    const { bytes, img } = await inspect(id, file), problem = wrong(id === 'own' ? ownRule() : RULES[id], file.size / 1024, img);
    passed.delete(id); received.delete(id);
    if (problem && id === 'alertphoto') { answer(id, 'Not accepted'); e.target.value = ''; alert(problem); }
    else if (problem && id === 'reloadphoto') answer(id, 'Now click Submit.', true);
    else if (problem) answer(id, problem);
    else { passed.add(id); received.set(id, bytes); answer(id, 'Accepted. This is the file the form received:', true); part(id, 'answer').after(part(id, 'got')); }
    score();
  });
}

$('submit').onclick = () => {
  const file = $('reloadphoto').files[0];
  if (!file) return answer('reloadphoto', 'Choose a file first.');
  if (wrong(RULES.reloadphoto, file.size / 1024)) location.href = `${location.pathname}?sent=1`;
};
$('other').onchange = e => e.target.files[0] && inspect('other', e.target.files[0]);
$('saved').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  const { bytes } = await inspect('saved', file);
  const same = [...received].find(([, b]) => b.length === bytes.length && b.every((v, i) => v === bytes[i]));
  if (same) answer('saved', `Same file that box ${Object.keys(RULES).indexOf(same[0]) + 1} received.`, true);
  else {
    answer('saved', received.size ? 'The file opens correctly. It is a different file from the ones accepted above.' : 'The file opens correctly. There is nothing to compare it with yet, because no box above is accepted.');
    part('saved', 'answer').className = 'answer';
  }
};

function reads() {
  if (!globalThis.FPF?.about) return;
  for (const id of Object.keys(RULES)) {
    const line = part(id, 'reads'); line.textContent = '';
    const { rule } = FPF.about($(id));
    line.textContent = FPF.hasRule(rule) ? `Extension reads: ${FPF.describe(rule)}` : 'Extension reads: nothing yet';
  }
}
$('ownText').oninput = () => { $('ownRule').textContent = $('ownText').value; reads(); };
$('ownRule').textContent = $('ownText').value;
reads(); score();
if (new URLSearchParams(location.search).has('sent')) {
  history.replaceState(null, '', location.pathname);
  answer('reloadphoto', wrong(RULES.reloadphoto, Infinity));
  $('reloadphoto').scrollIntoView({ block: 'center' });
}
