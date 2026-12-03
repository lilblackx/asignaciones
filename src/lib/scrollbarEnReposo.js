// El scrollbar solo se ve mientras algo se desliza (ver styles/scrollbar.css): CSS no sabe cuándo hay un deslizamiento, así que aquí se marca con `data-desplazando` lo que se está moviendo
// (la página, una lista, una ventana) y se le quita la marca al quedarse quieto.
const ESPERA_MS = 900;
const temporizadores = new WeakMap();

export function marcarDesplazamiento() {
  // El evento `scroll` no sube por el árbol: se escucha en la captura para alcanzar cualquier lista o ventana.
  document.addEventListener('scroll', (e) => {
    const el = e.target === document ? document.documentElement : e.target;
    if (!(el instanceof Element)) return;
    clearTimeout(temporizadores.get(el));
    if (!el.hasAttribute('data-desplazando')) el.setAttribute('data-desplazando', '');
    temporizadores.set(el, setTimeout(() => el.removeAttribute('data-desplazando'), ESPERA_MS));
  }, { capture: true, passive: true });
}
