import { claseInsignia } from './estilos';

// La insignia (etiqueta de estado o de marca) de toda la app: una píldora chica con un color por significado, siempre con la misma forma, tamaño y letra. Es la única: ninguna pantalla pinta la suya.
// `tono`: el significado, no el color suelto — neutro, ambar (atención, pendiente), verde (hecho, bien), rojo (urgente, problema), azul (informativo, programado), cielo (en camino, reciente), violeta (marca de la
// oficina: JM, alguien revisando), naranja (infraestructura), teal (en sitio). `fuerte`: relleno sólido con texto blanco (estados que deben saltar a la vista); sin él, fondo suave con texto oscuro. `icono`: un icono de lucide antes del
// texto. `como`: la etiqueta HTML ('span' por defecto, 'div' si va en su propia línea). `className` y el resto de las props (title, aria-label) pasan al elemento.
// InsigniaConector (la del conector con su punto y su cantidad) es aparte: es más grande y lleva el color del cable.
export default function Insignia({ tono = 'neutro', fuerte = false, icono: Icono = null, como: Etiqueta = 'span', className = '', children, ...resto }) {
  return (
    <Etiqueta className={`${claseInsignia(tono, fuerte)} ${className}`} {...resto}>
      {Icono && <Icono className="w-3 h-3 shrink-0" aria-hidden="true" />}
      {children}
    </Etiqueta>
  );
}
