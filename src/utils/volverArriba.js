// Cuándo y dónde sale el botón "Volver arriba" (ver components/BotonVolverArriba). Funciones puras, para poder probarlas.

export const LADO_BOTON = 44;
export const MARGEN_BOTON = 16;
// Una zona más baja que esta parte de la pantalla (un desplegable, una lista dentro de un formulario) no lleva botón.
export const PARTE_MINIMA_DE_LA_PANTALLA = 0.5;
const MINIMO_BAJADO = 300;

// ¿Se ha bajado lo suficiente en una zona que lo merece? Casi una pantalla de esa zona (y nunca menos de MINIMO_BAJADO).
export function seBajoBastante({ scrollTop, clientHeight }, altoVentana) {
  if (!(clientHeight >= altoVentana * PARTE_MINIMA_DE_LA_PANTALLA)) return false;
  return scrollTop > Math.max(MINIMO_BAJADO, clientHeight * 0.8);
}

// La esquina inferior derecha de lo que se desplaza (así queda por encima de los botones fijos de abajo de una ventana), sin salirse de la pantalla. `zona`: { right, bottom }.
export function posicionDelBoton(zona, { ancho, alto }) {
  const dentro = (valor, maximo) => Math.round(Math.max(MARGEN_BOTON, Math.min(valor, maximo) - MARGEN_BOTON - LADO_BOTON));
  return { left: dentro(zona.right, ancho), top: dentro(zona.bottom, alto) };
}
