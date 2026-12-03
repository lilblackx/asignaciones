import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle, Phone } from 'lucide-react';
import { getEnlaceLlamada, getEnlaceWhatsApp, parseTelefonos } from '../utils/telefono';

// Llamar es gris y Chat verde (el color de WhatsApp). El color vive aquí para que sea el mismo en todas las pantallas.

const ACCIONES = {
  llamar: {
    Icon: Phone,
    color: 'bg-secondary text-foreground hover:bg-accent',
    texto: 'Llamar',
    titulo: 'Llamar al cliente',
    aria: (nombre) => `Llamar a ${nombre || 'el cliente'}`,
    enlace: getEnlaceLlamada,
    externo: false,
  },
  chat: {
    Icon: MessageCircle,
    color: 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 hover:bg-green-200 dark:hover:bg-green-900/50',
    texto: 'Chat',
    titulo: 'WhatsApp al cliente',
    aria: (nombre) => `Escribir por WhatsApp a ${nombre || 'el cliente'}`,
    enlace: getEnlaceWhatsApp,
    externo: true,
  },
};

// Botón "Llamar" o "Chat" de una orden. Con un solo teléfono es un enlace directo;
// con varios sigue siendo un único botón y, al tocarlo, deja elegir a cuál número.
// No renderiza nada si ningún teléfono es usable.
// La medida de las tres pastillas de al lado de un dato (Llamar, Copiar, Chat); las pantallas que las quieren de otro tamaño pasan su propio `className`.
export const PASTILLA_TELEFONO = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-boton text-xs font-bold transition-colors';

export default function TelefonoAccion({ telefono, tipo, nombre, className = PASTILLA_TELEFONO }) {
  const { Icon, color, texto, titulo, aria, enlace, externo } = ACCIONES[tipo];
  const [abierto, setAbierto] = useState(false);
  const primeraOpcion = useRef(null);

  const opciones = parseTelefonos(telefono)
    .map(numero => ({ numero, href: enlace(numero) }))
    .filter(o => o.href);

  useEffect(() => {
    if (!abierto) return undefined;
    // En captura y con stopPropagation: si la hoja está sobre un modal, Escape
    // cierra solo la hoja y no el modal de abajo.
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setAbierto(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    primeraOpcion.current?.focus();
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [abierto]);

  if (opciones.length === 0) return null;

  const contenido = (
    <>
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" /> <span className="truncate">{texto}</span>
    </>
  );

  if (opciones.length === 1) {
    return (
      <a
        href={opciones[0].href}
        {...(externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        aria-label={aria(nombre)}
        title={titulo}
        className={`${className} ${color} max-lg:min-h-11`}
      >
        {contenido}
      </a>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        aria-haspopup="dialog"
        aria-label={`${aria(nombre)}: elegir número`}
        title={`${titulo}: elegir número`}
        className={`${className} ${color} max-lg:min-h-11`}
      >
        {contenido}
      </button>
      {abierto && createPortal(
        <div
          className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          role="presentation"
          onClick={() => setAbierto(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${texto}: elegir número`}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-card border border-border rounded-card shadow-xl p-3 space-y-2 shadow-card"
          >
            <p className="text-xs font-bold text-muted-foreground px-1">{texto} a:</p>
            {opciones.map((o, i) => (
              <a
                key={o.numero}
                ref={i === 0 ? primeraOpcion : undefined}
                href={o.href}
                {...(externo ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                onClick={() => setAbierto(false)}
                className="flex items-center gap-2 py-3 px-3 rounded-boton bg-secondary text-foreground text-sm font-bold hover:bg-accent transition-colors"
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" /> {o.numero}
              </a>
            ))}
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="w-full py-2 max-lg:min-h-11 rounded-campo text-xs font-bold text-muted-foreground hover:bg-secondary transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
