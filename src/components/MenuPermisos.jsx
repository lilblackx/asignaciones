import { Check, ChevronDown } from 'lucide-react';
import Menu from './Menu';
import Boton from './Boton';

// Un desplegable con casillas: el botón dice el resumen de lo que está marcado y el panel lista las opciones permitidas con su casilla.
//   resumen: el texto del botón (p. ej. "Puede cerrar" o "Sin permisos").
//   opciones: [{ clave, etiqueta, ayuda?, marcado, deshabilitado?, onCambiar(nuevoValor) }]: las casillas.
//   acciones: [{ clave, etiqueta, detalle?, onClick }]: filas sin casilla que abren una edición (p. ej. los nombres de la plantilla).
//   vacio: texto del panel cuando no hay nada que elegir; con `opciones` y `acciones` vacías el botón queda deshabilitado.
// El panel es el Menu de la app (portal con posición fija, para que no lo recorte la tarjeta que lo contiene).
export default function MenuPermisos({ resumen, opciones = [], acciones = [], ariaLabel, deshabilitado = false, vacio = 'Este rol no tiene permisos que elegir.' }) {
  const sinNada = opciones.length === 0 && acciones.length === 0;
  return (
    <Menu
      rol="group"
      etiqueta={ariaLabel}
      alinear="izquierda"
      ancho={288}
      alto={320}
      className="p-1.5"
      boton={({ ref, abierto, alternar, id }) => (
        <Boton
          ref={ref}
          tamano="compacto"
          className="w-full justify-between min-w-0"
          onClick={alternar}
          disabled={deshabilitado}
          aria-haspopup="true"
          aria-expanded={abierto}
          aria-controls={abierto ? id : undefined}
          aria-label={ariaLabel}
        >
          <span className="truncate">{resumen}</span>
          <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
        </Boton>
      )}
    >
      {({ cerrar }) => (
        <>
          {sinNada && <p className="px-2.5 py-2 text-xs text-muted-foreground">{vacio}</p>}
          {opciones.map((o) => (
            <label key={o.clave} className={`flex items-start gap-2.5 rounded-campo px-2.5 py-2 text-sm ${o.deshabilitado ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-secondary'}`}>
              <input
                type="checkbox"
                checked={o.marcado}
                disabled={o.deshabilitado}
                onChange={(e) => o.onCambiar(e.target.checked)}
                className="sr-only peer"
              />
              <span aria-hidden="true" className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border border-input bg-card dark:bg-background peer-checked:bg-red-600 peer-checked:border-red-600 peer-focus-visible:ring-2 peer-focus-visible:ring-red-600/40 text-white [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100">
                <Check className="w-3 h-3" strokeWidth={3} />
              </span>
              <span className="min-w-0">
                <span className="block font-bold text-foreground">{o.etiqueta}</span>
                {o.ayuda && <span className="block text-etiqueta leading-snug text-muted-foreground">{o.ayuda}</span>}
              </span>
            </label>
          ))}
          {acciones.length > 0 && opciones.length > 0 && <div className="my-1 border-t border-border" />}
          {acciones.map((a) => (
            <button
              key={a.clave}
              type="button"
              onClick={() => { cerrar(); a.onClick(); }}
              className="w-full text-left rounded-campo px-2.5 py-2 text-sm hover:bg-secondary"
            >
              <span className="block font-bold text-foreground">{a.etiqueta}</span>
              {a.detalle && <span className="block text-etiqueta leading-snug text-muted-foreground break-words">{a.detalle}</span>}
            </button>
          ))}
        </>
      )}
    </Menu>
  );
}
