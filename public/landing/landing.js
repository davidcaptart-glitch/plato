// Página de presentación: aparición al bajar, pestañas de instalación y botón de instalar.
document.body.classList.remove('no-js');

const apariciones = document.querySelectorAll('.rv');
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  apariciones.forEach((e) => io.observe(e));
} else apariciones.forEach((e) => e.classList.add('in'));

// Pestañas: empieza por el dispositivo de quien la mira.
const tabs = [...document.querySelectorAll('[role="tab"]')];
const elegir = (t) => tabs.forEach((x) => {
  x.setAttribute('aria-selected', String(x === t));
  x.tabIndex = x === t ? 0 : -1;
  document.getElementById(x.getAttribute('aria-controls')).hidden = x !== t;
});
tabs.forEach((t, i) => {
  t.addEventListener('click', () => elegir(t));
  t.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; elegir(n); n.focus(); }
  });
});
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
elegir(document.getElementById(ios ? 't-iphone' : /Android/.test(navigator.userAgent) ? 't-android' : 't-pc'));

// Instalar: con el manifiesto y el service worker de la app, el navegador deja instalarla desde aquí.
const instalar = document.getElementById('installBtn');
const abrir = document.getElementById('openBtn');
const listo = () => { instalar.hidden = true; abrir.classList.remove('ghost'); };
let oferta = null;
navigator.serviceWorker?.register('../sw.js', { scope: '../' }).catch(() => {});
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); oferta = e; instalar.hidden = false; abrir.classList.add('ghost'); });
instalar.addEventListener('click', async () => {
  if (!oferta) return;
  oferta.prompt();
  await oferta.userChoice.catch(() => null);
  oferta = null;
  listo();
});
addEventListener('appinstalled', () => { listo(); document.getElementById('installed').hidden = false; });
