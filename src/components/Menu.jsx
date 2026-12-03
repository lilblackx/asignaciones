import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePresencia } from '../hooks/usePresencia';

const MARGEN = 8;
const MenuContexto = createContext(() => {});

// El menú desplegable de la app (acciones de una fila, permisos, exportar, "Nuevo"): un botón que abre un panel flotante junto a él. Es el único: ningún sitio calcula su propia posición ni
// su propio cierre. El panel va en un portal con posición fija, para que no lo recorte la tarjeta o la tabla que lo contiene, y se cierra al tocar fuera, con Escape, al desplazar la página o al cambiar el tamaño.
//   boton: función ({ ref, abierto, alternar, id }) que dibuja el botón que lo abre (usa Boton o BotonIcono; pasa `ref`, `aria-expanded`, `aria-haspopup` y `onClick={alternar}`).
//   children: el contenido del panel, o una función ({ cerrar }) que lo devuelve. Las filas de opción son <ItemMenu> (cierran el menú solas).
//   alinear: de qué lado del botón se abre ('derecha' pega el panel al borde derecho del botón; 'izquierda', al izquierdo). ancho: el ancho del panel en px (sin él, el que pida el contenido; con él, el panel nunca se sale de la pantalla). alto: lo que
//   se calcula que mide el panel, para decidir si se abre hacia abajo o hacia arriba. rol: 'menu' (lista de acciones), 'group' o 'dialog'. etiqueta: su nombre para el lector de pantalla.
//   hojaEnMovil: en celular (menos de 640 px) el panel sale pegado abajo y ocupa el ancho de la pantalla, en vez de junto al botón. `onAbrir` / `onCerrar`: avisos opcionales.
export default function Menu({ boton, children, alinear = 'derecha', ancho = null, alto = 240, rol = 'menu', etiqueta, hojaEnMovil = false, className = '', onAbrir, onCerrar }) {
  const [abierto, setAbierto] = useState(false);
  const [pos, setPos] = useState(null);
  const [destino, setDestino] = useState(null);
  const botonRef = useRef(null);
  const panelRef = useRef(null);
  const id = useId();
  const { montado, saliendo } = usePresencia(abierto, 120);

  const cerrar = useCallback(() => setAbierto(false), []);

  const colocar = useCallback(() => {
    const el = botonRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const hoja = hojaEnMovil && window.innerWidth < 640;
    if (hoja) { setPos({ hoja: true }); return; }
    // El ancho sin la barra de desplazamiento: `right` se mide desde ahí, y con innerWidth el panel quedaba corrido respecto a su botón en PC.
    const vista = document.documentElement.clientWidth;
    const anchoPanel = ancho ? Math.min(ancho, vista - MARGEN * 2) : null;
    const abajo = window.innerHeight - r.bottom;
    const arriba = abajo < alto && r.top > abajo;
    const horizontal = alinear === 'izquierda'
      ? { left: anchoPanel ? Math.min(Math.max(MARGEN, r.left), vista - anchoPanel - MARGEN) : Math.max(MARGEN, r.left) }
      : { right: anchoPanel ? Math.min(Math.max(MARGEN, vista - r.right), vista - anchoPanel - MARGEN) : Math.max(MARGEN, vista - r.right) };
    setPos({
      ...horizontal,
      ...(anchoPanel ? { width: anchoPanel } : {}),
      maxHeight: (arriba ? r.top : abajo) - MARGEN - 4,
      ...(arriba ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }),
    });
  }, [alinear, ancho, alto, hojaEnMovil]);

  useEffect(() => {
    if (!abierto) return undefined;
    // La lista de un desplegable que se pinta aparte (un SelectMenu dentro del panel) no cuenta como "fuera".
    const fuera = (e) => {
      if (botonRef.current?.contains(e.target) || panelRef.current?.contains(e.target) || e.target.closest?.('[role="listbox"]')) return;
      setAbierto(false);
    };
    const tecla = (e) => { if (e.key === 'Escape') { setAbierto(false); botonRef.current?.focus(); } };
    // Desplazar la página lo cierra (quedaría separado de su botón); desplazar el propio panel, no.
    const mover = (e) => { if (!panelRef.current?.contains(e.target)) setAbierto(false); };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    window.addEventListener('resize', mover);
    window.addEventListener('scroll', mover, true);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
      window.removeEventListener('resize', mover);
      window.removeEventListener('scroll', mover, true);
    };
  }, [abierto]);

  const alternar = () => {
    if (!abierto) {
      // El panel hereda el tema oscuro del contenedor del botón (las ventanas lo llevan en su propia clase).
      setDestino(botonRef.current?.closest('.dark') || document.body);
      colocar();
      onAbrir?.();
    } else onCerrar?.();
    setAbierto((v) => !v);
  };
  const cerrarYAvisar = () => { if (abierto) onCerrar?.(); cerrar(); };

  const hoja = pos?.hoja;
  return (
    <MenuContexto.Provider value={cerrarYAvisar}>
      {boton({ ref: botonRef, abierto, alternar, id })}
      {montado && pos && destino && createPortal(
        <div
          ref={panelRef}
          id={id}
          role={rol}
          aria-label={etiqueta}
          style={hoja ? undefined : pos}
          className={`fixed z-[300] overflow-y-auto overscroll-contain rounded-card border border-border bg-card shadow-xl shadow-card ${hoja ? 'inset-x-2 bottom-3 max-h-[85dvh]' : ''} ${saliendo ? 'animate-menu-salida pointer-events-none' : 'animate-menu-entrada'} ${className}`}
        >
          {typeof children === 'function' ? children({ cerrar: cerrarYAvisar }) : children}
        </div>,
        destino,
      )}
    </MenuContexto.Provider>
  );
}

// Una fila de acción del menú: icono y texto; cierra el menú antes de hacer lo suyo. `grande`: 44 px (la tarjeta de la orden en celular). `peligro`: roja (anular, cancelar).
// Con `disabled` se ve apagada y no hace nada (`titulo` explica por qué). `detalle`: una segunda línea chica bajo el texto.
export function ItemMenu({ icono: Icono = null, children, onClick, peligro = false, grande = false, disabled = false, titulo, detalle, className = '' }) {
  const cerrar = useContext(MenuContexto);
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      title={titulo}
      onClick={() => { cerrar(); onClick?.(); }}
      className={`w-full flex items-center gap-2 text-left font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${grande ? 'min-h-11 px-3 text-sm rounded-campo' : 'px-3 py-2 text-xs'} ${peligro ? 'text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20' : 'text-foreground hover:bg-secondary'} ${className}`}
    >
      {Icono && <Icono className={`shrink-0 ${grande ? 'w-4 h-4' : 'w-3.5 h-3.5'}`} aria-hidden="true" />}
      <span className="min-w-0">
        <span className="block">{children}</span>
        {detalle && <span className="block text-etiqueta font-normal leading-snug text-muted-foreground">{detalle}</span>}
      </span>
    </button>
  );
}
