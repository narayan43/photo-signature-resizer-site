// A pretend exam website. It knows nothing about the extension: it only looks at the files its upload boxes receive.
const $ = id => document.getElementById(id);
const NEEDS = {
  photo: { min: 20, max: 50, fits: i => Math.abs(i.width / i.height / (3.5 / 4.5) - 1) < 0.03, wrong: 'Wrong photo. Please follow the size written above.' },
  signature: { min: 10, max: 20, fits: i => i.width === 140 && i.height === 60, wrong: 'Wrong signature. Please follow the size written above.' },
  idcard: { min: 10, max: 40, fits: i => i.width === 300 && i.height === 200, wrong: 'Wrong photo size. See the notice.' },
};
const good = new Set(), turns = {};

for (const [id, need] of Object.entries(NEEDS)) $(id).addEventListener('change', async () => {
  const file = $(id).files[0], turn = turns[id] = (turns[id] || 0) + 1;
  if (!file) return;
  const img = await createImageBitmap(file).catch(() => null), kb = file.size / 1024;
  if (turn !== turns[id]) return;
  const ok = !!img && kb >= need.min && kb <= need.max && need.fits(img), state = document.querySelector(`[data-for=${id}]`), slot = document.querySelector(`[data-slot=${id}]`);
  ok ? good.add(id) : good.delete(id);
  state.textContent = ok ? 'Accepted' : need.wrong; state.className = `state ${ok ? 'good' : 'bad'}`;
  if (img) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); slot.replaceChildren(c); }
  const line = document.createElement('li'), size = /mac/i.test(navigator.platform) ? file.size / 1000 : kb;
  line.textContent = `${file.name} · ${img ? `${img.width} × ${img.height} px` : 'not a photo'} · ${size.toFixed(1)} KB · ${ok ? 'accepted' : 'wrong size'}`;
  line.className = ok ? 'good' : 'bad'; $('log').querySelector('.none')?.remove(); $('log').append(line);
  $('result').textContent = '';
});

$('form').onsubmit = e => {
  e.preventDefault();
  const left = Object.keys(NEEDS).filter(id => !good.has(id)).map(id => document.querySelector(`label[for=${id}]`).textContent);
  $('result').textContent = left.length ? `Still to do: ${left.join(', ')}` : 'All three are correct. This form is ready.'; $('result').className = left.length ? 'bad' : 'good';
};

// The size for the ID card is only in a picture, so the extension cannot read it.
const n = $('notice').getContext('2d');
n.fillStyle = '#fff6d6'; n.fillRect(0, 0, 600, 120); n.strokeStyle = '#c9a227'; n.lineWidth = 4; n.strokeRect(2, 2, 596, 116);
n.fillStyle = '#3d3208'; n.font = '700 32px system-ui'; n.fillText('NOTICE: ID card', 26, 50); n.font = '30px system-ui'; n.fillText('300 × 200 px, 10 to 40 KB', 26, 94);

const draw = {
  photo(g, w, h) {
    g.fillStyle = '#c9dcec'; g.fillRect(0, 0, w, h); g.fillStyle = '#31527a'; g.beginPath(); g.ellipse(w / 2, h * 1.02, w * .4, h * .3, 0, 0, 7); g.fill();
    g.fillStyle = '#b9805c'; g.fillRect(w * .44, h * .55, w * .12, h * .2); g.beginPath(); g.ellipse(w / 2, h * .44, w * .17, h * .17, 0, 0, 7); g.fill();
    g.fillStyle = '#2a1d16'; g.beginPath(); g.ellipse(w / 2, h * .34, w * .18, h * .1, 0, Math.PI, 0); g.fill(); for (const x of [.44, .56]) { g.beginPath(); g.arc(w * x, h * .43, w * .012, 0, 7); g.fill(); }
    g.strokeStyle = '#7d3f2b'; g.lineWidth = w * .008; g.beginPath(); g.arc(w / 2, h * .48, w * .05, .3, 2.8); g.stroke();
  },
  signature(g, w, h) { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1c2c6b'; g.lineWidth = h * .025; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * .12, h * .6); for (let i = 0; i < 7; i++) g.bezierCurveTo(w * (.16 + i * .1), h * .1, w * (.22 + i * .1), h * 1, w * (.23 + i * .1), h * .5); g.stroke(); },
  idcard(g, w, h) { g.fillStyle = '#e9eef6'; g.fillRect(0, 0, w, h); g.fillStyle = '#27508a'; g.fillRect(0, 0, w, h * .2); g.fillStyle = '#b5c3d8'; g.fillRect(w * .06, h * .3, w * .24, h * .55); g.fillStyle = '#4a5a70'; for (let i = 0; i < 4; i++) g.fillRect(w * .36, h * (.34 + i * .13), w * (.5 - i * .07), h * .05); g.fillStyle = '#fff'; g.font = `700 ${h * .1}px system-ui`; g.fillText('SAMPLE CARD', w * .06, h * .14); },
};
for (const b of document.querySelectorAll('[data-sample]')) b.onclick = async () => {
  const id = b.dataset.sample, [w, h] = { photo: [1500, 1800], signature: [1600, 700], idcard: [1500, 950] }[id], c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = w; c.height = h; draw[id](g, w, h);
  for (let i = 0; i < 25000; i++) { g.fillStyle = `rgba(${i * 7 % 255},${i * 13 % 255},${i * 29 % 255},.06)`; g.fillRect(i * 7919 % w, i * 104729 % h, 7, 7); }
  const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .95)), dt = new DataTransfer();
  dt.items.add(new File([blob], `sample-${id}.jpg`, { type: 'image/jpeg' })); $(id).files = dt.files;
  for (const type of ['input', 'change']) $(id).dispatchEvent(new Event(type, { bubbles: true }));
};
