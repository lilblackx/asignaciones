import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { usePresencia } from '../hooks/usePresencia';
import { claseSelector, SELECTOR_ABIERTO } from './estilos';

const DEFAULT_CLASS = `${claseSelector('normal')} ${SELECTOR_ABIERTO}`;
const PANEL_MAX_HEIGHT = 288;
const PANEL_MAX_WIDTH = 320;
const VIEWPORT_MARGIN = 8;

// Dropdown propio (el <select> nativo no se puede estilizar). `items` mezcla
// opciones sueltas { value, label } y grupos { group, options: [...] }.
// `icon` se dibuja dentro del recuadro, a la izquierda; con `onIconClick` el ícono es un botón aparte (con `iconLabel` para los lectores
// de pantalla) que hace otra cosa sin abrir la lista (p. ej. abrir un calendario). `displayLabel` reemplaza el texto que muestra el botón
// (para un valor que no está en la lista). `className` reemplaza el estilo del botón (debe dejar espacio a la derecha
// para la flecha: pr-*). El panel se pinta en un portal con posición fija para
// que no lo recorte el scroll de los modales.
export default function SelectMenu({
  id, value, onChange, items, ariaLabel, icon: Icon, onIconClick, iconLabel, displayLabel,
  disabled = false, className = DEFAULT_CLASS, chevronClassName = 'w-3.5 h-3.5 right-3'
}) {
  // Con w-full en `className` el selector ocupa todo el ancho; sin él (badges
  // pequeños) se ajusta al texto y la flecha queda pegada al botón.
  const fullWidth = /(^|\s)w-full(\s|$)/.test(className);
  // Con ícono, el texto deja sitio a la izquierda (el relleno izquierdo pasa a pl-9).
  const claseBoton = Icon ? className.replace(/(^|\s)pl-[\d.]+(?=\s|$)/, ' pl-9') : className;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [pos, setPos] = useState(null);
  const [portalTarget, setPortalTarget] = useState(null);
  const { montado, saliendo } = usePresencia(open, 120);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();

  const flat = useMemo(
    () => items.flatMap(it => (it.group ? it.options : [it])),
    [items]
  );
  const selected = flat.find(o => o.value === value) || flat[0];

  const updatePos = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - rect.bottom - VIEWPORT_MARGIN;
    const above = rect.top - VIEWPORT_MARGIN;
    const up = below < 200 && above > below;
    // Se abre hacia el lado con más espacio: hacia la derecha desde el borde
    // izquierdo del botón, o hacia la izquierda desde su borde derecho.
    // Sin la barra de desplazamiento: `right` se mide desde ahí.
    const vista = document.documentElement.clientWidth;
    const espacioDerecha = vista - rect.left - VIEWPORT_MARGIN;
    const espacioIzquierda = rect.right - VIEWPORT_MARGIN;
    const alignRight = espacioDerecha < PANEL_MAX_WIDTH && espacioIzquierda > espacioDerecha;
    // El tope del panel nunca es menor que el propio campo: un campo ancho no abre una lista más angosta que él.
    const maxWidth = Math.min(Math.max(PANEL_MAX_WIDTH, rect.width), vista - VIEWPORT_MARGIN * 2);
    setPos({
      ...(alignRight
        ? { right: Math.max(VIEWPORT_MARGIN, vista - rect.right), maxWidth: Math.min(maxWidth, espacioIzquierda) }
        : { left: Math.max(VIEWPORT_MARGIN, rect.left), maxWidth: Math.min(maxWidth, espacioDerecha) }),
      minWidth: Math.min(rect.width, maxWidth),
      maxHeight: Math.min(PANEL_MAX_HEIGHT, up ? above : below),
      ...(up ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 })
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (buttonRef.current?.contains(e.target) || listRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
    };
  }, [open, updatePos]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, pos]);

  const openMenu = () => {
    setActiveIndex(Math.max(0, flat.findIndex(o => o.value === value)));
    // El modo oscuro es una clase en un div de la app, no en <html>: el panel
    // debe montarse dentro de ese div para heredarlo.
    setPortalTarget(buttonRef.current?.closest('.dark') || document.body);
    updatePos();
    setOpen(true);
  };

  const choose = (opt) => {
    onChange(opt.value);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === 'Escape') {
      // Los modales cierran con Esc a nivel documento: aquí solo se cierra el menú.
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === 'Tab') {
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(i => Math.min(flat.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(i => Math.max(0, i - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(flat.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose(flat[activeIndex]);
    }
  };

  const renderOption = (opt) => {
    const i = flat.indexOf(opt);
    const isSelected = opt.value === value;
    return (
      <li
        key={opt.value}
        id={`${listId}-${i}`}
        data-index={i}
        role="option"
        aria-selected={isSelected}
        className={`flex items-center justify-between gap-2 px-3 py-2 mx-1 rounded-xl text-sm font-medium cursor-pointer transition-colors ${
          i === activeIndex ? 'bg-secondary' : ''
        } ${isSelected ? '!font-bold text-red-700 dark:text-red-400' : 'text-foreground'}`}
        onPointerEnter={() => setActiveIndex(i)}
        onClick={() => choose(opt)}
      >
        {opt.descripcion ? (
          <span className="min-w-0">
            <span className="block truncate">{opt.label}</span>
            <span className="block text-xs font-normal text-muted-foreground">{opt.descripcion}</span>
          </span>
        ) : <span className="truncate">{opt.label}</span>}
        {isSelected && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
      </li>
    );
  };

  return (
    <div className={`items-center gap-2 ${fullWidth ? 'flex w-full' : 'inline-flex'}`}>
      <div className={`relative ${fullWidth ? 'w-full min-w-0' : ''}`}>
        <button
          ref={buttonRef}
          id={id}
          type="button"
          role="combobox"
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open ? `${listId}-${activeIndex}` : undefined}
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : openMenu())}
          onKeyDown={onKeyDown}
          className={`block text-left ${claseBoton}`}
        >
          <span className="block truncate">{displayLabel ?? selected?.label}</span>
        </button>
        {Icon && (onIconClick ? (
          <button
            type="button"
            onClick={onIconClick}
            aria-label={iconLabel}
            title={iconLabel}
            disabled={disabled}
            className="absolute left-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-campo text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-secondary focus-visible:ring-2 focus-visible:ring-red-600 outline-none transition-colors disabled:opacity-50"
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" aria-hidden="true" />)}
        <ChevronDown className={`absolute top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none transition-transform ${open ? 'rotate-180' : ''} ${chevronClassName}`} aria-hidden="true" />

        {montado && pos && portalTarget && createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={ariaLabel}
            onMouseDown={(e) => e.preventDefault()}
            style={pos}
            className={`fixed z-[300] w-max overflow-auto py-1.5 bg-card border border-border rounded-card shadow-xl ${saliendo ? 'animate-menu-salida pointer-events-none' : 'animate-menu-entrada'} shadow-card`}
          >
            {items.map(it =>
              it.group ? (
                <li key={it.group} role="presentation">
                  <div className="px-3 pt-2 pb-1 mt-1 border-t border-border text-etiqueta font-bold text-muted-foreground">
                    {it.group}
                  </div>
                  <ul role="group" aria-label={it.group}>
                    {it.options.map(renderOption)}
                  </ul>
                </li>
              ) : (
                renderOption(it)
              )
            )}
          </ul>,
          portalTarget
        )}
      </div>
    </div>
  );
}
