import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { LADO_BOTON, posicionDelBoton, seBajoBastante } from '../utils/volverArriba';

// El botón "Volver arriba" de toda la app. Se monta una sola vez (main.jsx) y no hay que ponerlo en ninguna pantalla: cada pantalla desplaza una zona distinta (la página, el panel de un módulo,
// el cuerpo de una ventana), así que escucha el desplazamiento de todo el documento y trabaja sobre la última zona grande en la que se bajó.
const REVISAR_CADA_MS = 400;

const seVe = (el) => el.getClientRects().length > 0;
const rectDe = (el) => (el === document.scrollingElement
  ? { left: 0, top: 0, right: document.documentElement.clientWidth, bottom: window.innerHeight }
  : el.getBoundingClientRect());

// Dónde va el botón para esa zona, o null si ya no toca mostrarlo: se subió, la zona se quitó o se ocultó, o tiene algo encima (una ventana, el menú).
function estadoPara(el) {
  if (!el?.isConnected || !seVe(el) || el.tagName === 'TEXTAREA' || el.closest('[role="listbox"], nav, aside')) return null;
  if (!seBajoBastante(el, window.innerHeight)) return null;
  const ventanas = [...document.querySelectorAll('[role="dialog"]')].filter(seVe);
  if (ventanas.length > 0 && !ventanas.some((v) => v === el || v.contains(el))) return null;
  const zona = rectDe(el);
  if (el !== document.scrollingElement) {
    const centro = document.elementFromPoint((zona.left + zona.right) / 2, (Math.max(zona.top, 0) + Math.min(zona.bottom, window.innerHeight)) / 2);
    if (!el.contains(centro)) return null;
  }
  // El tema se pone con una clase dentro de la app (no en <html>) y este botón va por fuera: se copia.
  return { ...posicionDelBoton(zona, { ancho: window.innerWidth, alto: window.innerHeight }), oscuro: Boolean(document.querySelector('#root .dark')) };
}

const igual = (a, b) => a === b || Boolean(a && b && a.left === b.left && a.top === b.top && a.oscuro === b.oscuro);

export default function BotonVolverArriba() {
  const zona = useRef(null);
  const [estado, setEstado] = useState(null);

  useEffect(() => {
    const alDesplazar = (e) => {
      const el = e.target === document ? document.scrollingElement : e.target;
      const nuevo = estadoPara(el);
      if (nuevo) zona.current = el;
      // Otra zona que no lo merece (un desplegable, una tabla de lado) no quita el botón de la que sí.
      else if (el !== zona.current) return;
      setEstado((anterior) => (igual(anterior, nuevo) ? anterior : nuevo));
    };
    document.addEventListener('scroll', alDesplazar, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', alDesplazar, { capture: true });
  }, []);

  // Mientras se ve, se revisa que siga tocando: cambiar de módulo o abrir una ventana no avisa con ningún desplazamiento.
  const visible = Boolean(estado);
  useEffect(() => {
    if (!visible) return undefined;
    const revisar = () => {
      const nuevo = estadoPara(zona.current);
      setEstado((anterior) => (igual(anterior, nuevo) ? anterior : nuevo));
    };
    const reloj = setInterval(revisar, REVISAR_CADA_MS);
    window.addEventListener('resize', revisar);
    return () => { clearInterval(reloj); window.removeEventListener('resize', revisar); };
  }, [visible]);

  if (!estado) return null;
  const subir = () => {
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    zona.current?.scrollTo({ top: 0, behavior: suave ? 'smooth' : 'auto' });
  };
  return (
    <div className={estado.oscuro ? 'dark' : ''}>
      <button
        type="button"
        onClick={subir}
        // No le quita el foco a la ventana ni al campo en el que se estaba.
        onMouseDown={(e) => e.preventDefault()}
        aria-label="Volver arriba"
        title="Volver arriba"
        style={{ left: estado.left, top: estado.top, width: LADO_BOTON, height: LADO_BOTON }}
        className="fixed z-[90] inline-flex items-center justify-center rounded-full border border-input bg-card text-foreground shadow-lg hover:bg-secondary transition-colors animate-fade-in print:hidden"
      >
        <ArrowUp className="w-5 h-5" aria-hidden="true" />
      </button>
    </div>
  );
}
