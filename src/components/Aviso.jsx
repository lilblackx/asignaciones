import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { NIVELES } from './nivelesAviso';

// El aviso de toda la app: un solo estilo con cuatro niveles. Un título corto que se lee de un vistazo, el detalle debajo (o plegado con `plegable`),
// los códigos de orden como chips y, si hace falta, UNA acción clara.
//   nivel: 'info' (algo que saber), 'atencion' (algo por atender), 'error' (algo falló o está mal), 'exito' (todo bien).
//   titulo: la frase corta. children: el detalle (opcional).
//   accion: { etiqueta, onClick, icono?: Icono, deshabilitada?, cargando? } o un nodo ya hecho.
//   plegable: el detalle y los códigos quedan tras un botón "Ver detalle" (abierto si `abierto`).
//   compact: para dentro de las listas (tarjetas de orden): menos relleno y letra de 12 px. Con `plegable`, el título y "Ver detalle" van en una sola línea.
// Los colores salen en claro y oscuro ya medidos a 4.5:1 (texto) y 3:1 (ícono).

// Los códigos de las órdenes de un aviso. Con `onElegir` son botones que filtran la lista; sin él, solo etiquetas. Muestra hasta `maximo` y dice cuántas más hay.
export function CodigosAviso({ codigos, onElegir, maximo = 6, compact = false }) {
  if (!codigos || codigos.length === 0) return null;
  const visibles = codigos.slice(0, maximo);
  const resto = codigos.length - visibles.length;
  const base = `inline-flex items-center justify-center rounded-boton px-2.5 font-black tabular-nums border ${compact ? 'min-h-6 text-etiqueta' : 'min-h-7 text-xs'} border-current/30 bg-white/60 dark:bg-black/20`;
  return (
    <ul className="flex flex-wrap gap-1.5 mt-2" aria-label="Órdenes de este aviso">
      {visibles.map((codigo) => (
        <li key={codigo}>
          {onElegir
            ? <button type="button" onClick={() => onElegir(codigo)} className={`${base} max-lg:min-h-11 max-lg:px-3.5 hover:bg-white dark:hover:bg-black/40 transition-colors`} title={`Ver la orden ${codigo}`}>{codigo}</button>
            : <span className={base}>{codigo}</span>}
        </li>
      ))}
      {resto > 0 && <li className="inline-flex items-center text-xs font-bold">y {resto} más</li>}
    </ul>
  );
}

export default function Aviso({ nivel = 'atencion', titulo, children, codigos, onElegirCodigo, accion, plegable = false, abierto = false, compact = false, icono: IconoPropio, role, className = '' }) {
  const n = NIVELES[nivel] || NIVELES.atencion;
  const Icono = IconoPropio || n.Icono;
  const [desplegado, setDesplegado] = useState(abierto);
  const idDetalle = useId();
  // Sin `titulo`, el contenido es el mensaje mismo (un aviso de una sola frase): va como línea principal y no hay detalle.
  const textoPrincipal = titulo ?? children;
  const detalle = titulo ? children : null;
  const hayDetalle = Boolean(detalle) || (codigos && codigos.length > 0);
  const mostrarDetalle = hayDetalle && (!plegable || desplegado);
  const enUnaLinea = compact && plegable && hayDetalle;
  const tamanoIcono = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';

  const boton = accion && typeof accion === 'object' && 'onClick' in accion ? (() => {
    const IconoAccion = accion.icono;
    return (
      <button
        type="button"
        onClick={accion.onClick}
        disabled={accion.deshabilitada}
        className={`shrink-0 inline-flex items-center justify-center gap-1.5 rounded-boton font-black transition-colors disabled:opacity-60 disabled:shadow-none ${n.boton} ${compact ? 'px-3 py-1.5 text-xs min-h-8 max-lg:min-h-11' : 'px-4 py-2 text-sm min-h-10 max-lg:min-h-11'}`}
      >
        {IconoAccion && <IconoAccion className="w-4 h-4" aria-hidden="true" />}{accion.etiqueta}
      </button>
    );
  })() : accion;

  return (
    <div role={role || n.rol} className={`rounded-campo border ${n.caja} ${compact ? 'p-2 text-xs' : 'p-3 text-xs sm:text-sm'} ${className}`}>
      <div className="flex items-start gap-2.5">
        <Icono className={`${tamanoIcono} shrink-0 mt-0.5 ${n.icono}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className={enUnaLinea ? 'flex items-start gap-2' : undefined}>
            <div className={`${titulo ? 'font-black' : 'font-bold'} leading-snug break-words ${enUnaLinea ? 'min-w-0' : ''}`}>{textoPrincipal}</div>
            {plegable && hayDetalle && (
              <button
                type="button"
                aria-expanded={desplegado}
                aria-controls={idDetalle}
                onClick={() => setDesplegado((d) => !d)}
                // En una sola línea, el área para tocar sigue midiendo 44 px en el celular sin hacer más alto el aviso (márgenes negativos).
                className={`px-1 inline-flex items-center gap-1 text-xs font-bold underline underline-offset-2 max-lg:min-h-11 ${enUnaLinea ? 'shrink-0 leading-snug whitespace-nowrap max-lg:-my-3' : 'mt-1 -ml-1'}`}
              >
                {desplegado ? (enUnaLinea ? 'Ocultar' : 'Ocultar detalle') : 'Ver detalle'}
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${desplegado ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
            )}
          </div>
          {hayDetalle && (
            <div id={idDetalle} hidden={!mostrarDetalle}>
              {detalle && <div className="leading-snug break-words whitespace-pre-wrap mt-0.5 font-normal">{detalle}</div>}
              <CodigosAviso codigos={codigos} onElegir={onElegirCodigo} compact={compact} />
            </div>
          )}
        </div>
        {boton && !compact && <div className="shrink-0 self-center max-sm:hidden">{boton}</div>}
      </div>
      {boton && (compact ? <div className="mt-2 [&>button]:w-full">{boton}</div> : <div className="mt-2.5 sm:hidden [&>button]:w-full">{boton}</div>)}
    </div>
  );
}

// Varios avisos en uno solo que se despliega ("3 avisos por atender"). Siempre empieza cerrado, en PC y en celular, para que no le quite espacio a lo que se vino a ver.
export function AvisosAgrupados({ total, nivel = 'atencion', children, className = '' }) {
  const n = NIVELES[nivel] || NIVELES.atencion;
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  if (!total) return null;
  const Icono = n.Icono;
  return (
    <div className={`space-y-2 ${className}`}>
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={id}
        onClick={() => setAbierto((a) => !a)}
        className={`w-full min-h-11 px-3.5 flex items-center justify-between gap-2 rounded-campo border text-sm font-black ${n.caja}`}
      >
        <span className="flex items-center gap-2"><Icono className={`w-4 h-4 shrink-0 ${n.icono}`} aria-hidden="true" /> {total === 1 ? '1 aviso por atender' : `${total} avisos por atender`}</span>
        <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {abierto && <div id={id} className="space-y-2">{children}</div>}
    </div>
  );
}
