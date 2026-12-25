// Switches the product video between English and Hindi.
const film = document.getElementById('film'), buttons = document.querySelectorAll('.langs button');
function show(lang, play) {
  const at = film.currentTime / (film.duration || 1);
  film.poster = `assets/product-${lang}.jpg`;
  film.setAttribute('aria-label', lang === 'hi' ? 'Product video in Hindi: how to add and use Photo and Signature Resizer' : 'Product video in English: how to add and use Photo and Signature Resizer');
  film.innerHTML = `<source src="assets/product-${lang}.mp4" type="video/mp4"><track kind="captions" srclang="${lang}" label="${lang === 'hi' ? 'हिंदी' : 'English'}" src="assets/product-${lang}.vtt">`;
  film.load();
  if (play) { film.addEventListener('loadedmetadata', () => { film.currentTime = at * film.duration; }, { once: true }); film.play().catch(() => {}); }
  buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
}
buttons.forEach(b => b.onclick = () => { if (b.getAttribute('aria-pressed') === 'false') show(b.dataset.lang, film.currentTime > 0); });
