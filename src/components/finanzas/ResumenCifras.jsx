// Las cifras de arriba de Finanzas y de Revisión de órdenes, sin cajas: el número grande, su etiqueta y una nota, con letra legible y contraste alto. En el celular van más compactas.
// items: [{ etiqueta, valor, detalle?, clave? }]. Si se pasa `onElegir`, cada cifra es un botón que elige su `clave` (la elegida, `elegida`, va en rojo y subrayada).
import { TARJETA } from './estilos';

// `variante="tarjetas"`: una tarjeta por cifra, con el número grande (Revisión de órdenes y Caja); la elegida lleva borde rojo. Un item con `ancha` ocupa toda la fila en el celular. Sin ella, la fila única de siempre. `variante="destacada"` (Finanzas > Técnicos): en celular la primera cifra va grande y las demás en renglones chicos debajo; desde `sm`, la fila única.
export default function ResumenCifras({ items, onElegir, elegida, variante = 'unica' }) {
  if (variante === 'tarjetas') {
    return (
      <section aria-label="Resumen" className={`grid grid-cols-2 ${items.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-3`}>
        {items.map(({ etiqueta, valor, detalle, clave, ancha }) => {
          const elegido = Boolean(onElegir) && elegida === clave;
          const clases = `${ancha ? 'col-span-2 lg:col-span-1 ' : ''}min-w-0 text-left p-4 bg-card rounded-card shadow-card border-2 ${elegido ? 'border-red-600' : 'border-transparent'}`;
          const contenido = (
            <>
              <p className="text-xs font-bold text-muted-foreground">{etiqueta}</p>
              <p className={`mt-1 text-xl min-[380px]:text-2xl sm:text-3xl font-black tabular-nums leading-none break-words ${elegido ? 'text-red-700 dark:text-red-400' : 'text-foreground'}`}>{valor}</p>
              {detalle && <p className="mt-1.5 text-xs font-bold text-muted-foreground break-words">{detalle}</p>}
            </>
          );
          return onElegir ? (
            <button key={etiqueta} type="button" onClick={() => onElegir(clave)} aria-pressed={elegido} className={`${clases} hover:shadow-md transition-shadow`}>{contenido}</button>
          ) : (
            <div key={etiqueta} className={clases}>{contenido}</div>
          );
        })}
      </section>
    );
  }
  // `botones` (Revisión en celular): todas en una fila, solo número y nombre; tocar una la elige.
  if (variante === 'botones') {
    return (
      <section aria-label="Resumen" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }} className={`${TARJETA} grid divide-x divide-input py-2`}>
        {items.map(({ etiqueta, valor, clave }) => {
          const elegido = elegida === clave;
          return (
            <button key={etiqueta} type="button" onClick={() => onElegir(clave)} aria-pressed={elegido} className="min-w-0 px-0.5 py-1 text-center">
              <span className={`block text-xl font-black tabular-nums leading-tight ${elegido ? 'text-red-700 dark:text-red-400' : 'text-foreground'}`}>{valor}</span>
              <span className={`block text-xs font-bold text-muted-foreground ${elegido ? 'underline decoration-2 underline-offset-4 decoration-red-600' : ''}`}>{etiqueta}</span>
            </button>
          );
        })}
      </section>
    );
  }
  const destacada = variante === 'destacada';
  const [primera, ...resto] = items;
  const fila = (
    <section aria-label="Resumen" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }} className={`${TARJETA} ${destacada ? 'max-sm:hidden ' : ''}grid gap-x-3 sm:gap-x-8 p-4`}>
      {items.map(({ etiqueta, valor, detalle, clave }, i) => {
        const elegido = Boolean(onElegir) && elegida === clave;
        const contenido = (
          <>
            <p className={`text-base sm:text-lg lg:text-xl font-black tabular-nums leading-none break-words ${elegido ? 'text-red-700 dark:text-red-400' : 'text-foreground'}`}>{valor}</p>
            <p className={`mt-1 text-xs sm:text-xs font-bold text-foreground ${elegido ? 'underline decoration-2 underline-offset-4 decoration-red-600' : ''}`}>{etiqueta}</p>
            {detalle && <p className="text-xs sm:text-xs text-muted-foreground break-words">{detalle}</p>}
          </>
        );
        const borde = i > 0 ? 'border-l border-input pl-3 sm:pl-8' : '';
        return onElegir ? (
          <button key={etiqueta} type="button" onClick={() => onElegir(clave)} aria-pressed={elegido} className={`min-w-0 text-left hover:opacity-80 transition-opacity ${borde}`}>{contenido}</button>
        ) : (
          <div key={etiqueta} className={`min-w-0 ${borde}`}>{contenido}</div>
        );
      })}
    </section>
  );
  if (!destacada) return fila;
  return (
    <>
      <section aria-label="Resumen" className={`${TARJETA} p-4 sm:hidden`}>
        <p className="text-xs font-bold text-muted-foreground">{primera.etiqueta}</p>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <p className="text-3xl font-black tabular-nums text-foreground">{primera.valor}</p>
          <p className="text-sm font-bold tabular-nums text-muted-foreground">{primera.detalle}</p>
        </div>
        <dl className="mt-3 border-t border-input pt-2 space-y-1">
          {/* Una cifra con dos datos (`renglones`) va en dos renglones, uno por dato. */}
          {resto.flatMap((r) => r.renglones ?? [[r.etiqueta, `${r.valor} · ${r.detalle}`]]).map(([etiqueta, valor]) => (
            <div key={etiqueta} className="flex justify-between gap-3 text-xs">
              <dt className="text-muted-foreground">{etiqueta}</dt>
              <dd className="text-right font-bold tabular-nums text-foreground">{valor}</dd>
            </div>
          ))}
        </dl>
      </section>
      {fila}
    </>
  );
}
