import Segmentado from './Segmentado';
import EstadoVacio from './EstadoVacio';
import { TIPOS_CONTEO } from '../utils/ventasPorPlan';
import { aBs, bolivares, dolares } from '../utils/finanzas';

// Instaladas por promotor y por plan: una fila por promotor, una columna por plan y el total. Arriba se elige qué contar (instalaciones, reconexiones o ambas).
// `conteo`: lo que arma instaladasPorPlan. `montos` (Finanzas): lo que arma montosPromotores; con él se agregan las columnas en dólares y en bolívares (a `tasa`).
// En el celular la tabla se desliza de lado y el nombre del promotor queda fijo a la izquierda.
export default function TablaPorPlan({ conteo, tipo, onTipo, montos = null, tasa = null, titulo = 'Instaladas por plan', nota = null }) {
  const encabezado = 'px-2 py-2 text-right text-etiqueta font-bold text-muted-foreground whitespace-nowrap';
  const celda = 'px-2 py-2 text-right tabular-nums whitespace-nowrap';
  const fija = 'sticky left-0 z-10 bg-card';
  const conBs = montos && tasa > 0;
  return (
    <section aria-label={titulo} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-black text-foreground">{titulo}</h3>
        <Segmentado compacto tactil ajustar ariaLabel="Qué contar" opciones={TIPOS_CONTEO} valor={tipo} onCambiar={onTipo} />
      </div>
      {nota}
      {conteo.filas.length === 0 ? (
        <EstadoVacio compacto titulo="Todavía no hay instaladas en este periodo" />
      ) : (
        <div className="overflow-x-auto rounded-card border border-transparent bg-card shadow-card">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className={`${fija} px-3 py-2 text-left text-etiqueta font-bold text-muted-foreground`}>Promotor</th>
                {conteo.columnas.map((c) => <th key={c.clave} scope="col" className={encabezado}>{c.nombre}</th>)}
                <th scope="col" className={encabezado}>Total</th>
                {montos && <th scope="col" className={encabezado}>Monto $</th>}
                {conBs && <th scope="col" className={encabezado}>Monto Bs</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {conteo.filas.map((f) => (
                <tr key={f.clave}>
                  <th scope="row" className={`${fija} px-3 py-2 text-left font-bold text-foreground max-w-[9rem] truncate`}>{f.nombre}</th>
                  {conteo.columnas.map((c) => <td key={c.clave} className={`${celda} ${f.porPlan[c.clave] ? 'text-foreground' : 'text-muted-foreground'}`}>{f.porPlan[c.clave] || 0}</td>)}
                  <td className={`${celda} font-black text-emerald-700 dark:text-emerald-400`}>{f.total}</td>
                  {montos && <td className={`${celda} font-bold`}>{dolares(montos.porFila[f.clave]?.usd)}</td>}
                  {conBs && <td className={celda}>{bolivares(aBs(montos.porFila[f.clave]?.usd, tasa))}</td>}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-input font-black text-foreground">
                <th scope="row" className={`${fija} px-3 py-2 text-left`}>Total</th>
                {conteo.columnas.map((c) => <td key={c.clave} className={celda}>{conteo.totales.porPlan[c.clave] || 0}</td>)}
                <td className={celda}>{conteo.totales.total}</td>
                {montos && <td className={celda}>{dolares(montos.total)}</td>}
                {conBs && <td className={celda}>{bolivares(aBs(montos.total, tasa))}</td>}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
