import { ChevronDown } from 'lucide-react';
import EstadoVacio from '../../EstadoVacio';

// Una nota larga (cómo se calcula una columna) va plegada para no tapar la tabla; una corta se ve siempre.
const NOTA_LARGA = 110;

// Una tabla de reporte dentro de su tarjeta. columnas: [{ titulo, derecha? }]; filas: arreglos de celdas (texto o elementos). Sin filas, el estado vacío de la app con el texto de `vacio`.
export default function TablaReporte({ titulo, nota, columnas, filas, vacio = 'Sin datos en este periodo. Amplía el rango (7 días, Este mes o Rango).' }) {
  return (
    <section className="bg-card border border-border rounded-card p-4 sm:p-5 shadow-sm mb-4">
      <h3 className="text-sm font-bold text-foreground">{titulo}</h3>
      {nota && (String(nota).length > NOTA_LARGA ? (
        <details className="group mt-1">
          <summary className="inline-flex items-center gap-1 max-lg:min-h-11 text-xs font-bold text-muted-foreground hover:text-foreground cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            Cómo se calcula<ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <p className="text-etiqueta text-muted-foreground mt-1 max-w-prose">{nota}</p>
        </details>
      ) : <p className="text-etiqueta text-muted-foreground mt-1">{nota}</p>)}
      {filas.length === 0 ? (
        <EstadoVacio compacto titulo={vacio} />
      ) : (
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-etiqueta text-muted-foreground border-b border-border">
                {columnas.map(({ titulo: t, derecha }) => <th key={t} className={`py-2 pr-3 font-bold whitespace-nowrap ${derecha ? 'text-right' : 'text-left'}`}>{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {filas.map((fila, i) => (
                <tr key={i} className="border-b border-border/60">
                  {fila.map((celda, j) => <td key={j} className={`py-2 pr-3 ${columnas[j]?.derecha ? 'text-right font-black whitespace-nowrap' : ''} ${columnas[j]?.sinSalto ? 'whitespace-nowrap' : ''} ${j === 0 ? 'font-bold' : ''}`}>{celda}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
