import { claseBotonIcono, TAMANO_ICONO_GLIFO } from './estilos';

// El botón de solo icono de la app (cerrar, quitar, flechas, actualizar, menú): un cuadrado con el icono al centro y su nombre en `etiqueta` (lo lee el lector de pantalla y sale al pasar el cursor).
// `icono`: un componente de lucide. `tono`: suave (gris, el normal), relleno (fondo gris), borde (con borde fino), peligro (se pone rojo al pasar), exito (verde), encabezado (la cápsula de los
// encabezados) oscuro (sobre cabecera negra), sobreFoto (negro translúcido sobre una foto) o un color suave (verde, ambar, azul, naranja, cielo). `redondo`: círculo en lugar de esquinas suaves. `tamano`: mini (24 px), compacto (32 px), normal (36 px), grande (44 px), encabezado (36 px, 44 en celular) o xl (48 px). Con `children` (un punto de aviso, por ejemplo) los pone sobre el icono. `girando`: el icono da vueltas. En celular el área táctil llega a 44 px.
// El resto de las props (onClick, disabled, aria-pressed, className...) pasan al botón.
export default function BotonIcono({ icono: Icono, etiqueta, tono = 'suave', tamano = 'normal', redondo = false, girando = false, titulo, className = '', type = 'button', children, ...resto }) {
  // Si el sitio lo coloca con absolute o fixed, no se le pone relative (se pisarían).
  const posicionado = /(^|\s)(absolute|fixed)(\s|$)/.test(className);
  return (
    <button type={type} aria-label={etiqueta} title={titulo ?? etiqueta} className={`${claseBotonIcono(tono, tamano, redondo, posicionado)} ${className}`} {...resto}>
      <Icono className={`${TAMANO_ICONO_GLIFO[tamano]} ${girando ? 'animate-spin' : ''}`} aria-hidden="true" />
      {children}
    </button>
  );
}
