// Says whether the extension is working on this page. The extension adds its own Resize buttons beside upload boxes.
(() => {
  const line = document.getElementById('ext'), start = Date.now();
  const look = () => {
    if (document.querySelector('form-photo-fitter-button')) { line.textContent = 'The extension is on. You can start.'; line.className = 'on'; return; }
    if (Date.now() - start > 3000 && !line.className) { line.className = 'off'; line.innerHTML = 'The extension is not on here. It works in Chrome on a computer. If you just added it, reload this page. You can also <a href="index.html">watch the video</a>.'; }
    setTimeout(look, 300);
  };
  look();
})();
