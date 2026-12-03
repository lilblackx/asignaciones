import { ChevronDown } from 'lucide-react';
import EstadoVacio from '../../EstadoVacio';
import { useEsCelular } from '../../../hooks/useEsCelular';
import { legible } from '../../../utils/nombreTecnico';

// Una nota larga (cómo se calcula una columna) va plegada para no tapar la tabla; una corta se ve siempre.
const NOTA_LARGA = 110;

// En celular una tabla de 4 columnas o más no cabe: un resumen (por técnico, por tipo) se pinta como lista, cada fila con su primera celda de título y las demás con su nombre de columna.
const COLUMNAS_QUE_CABEN = 3;

// Los técnicos se guardan en mayúsculas: en pantalla, la columna "Técnico" los muestra con mayúscula inicial. Las exportaciones salen de las filas originales.
const enPantalla = (celda, columna) => (columna?.titulo === 'Técnico' && typeof celda === 'string' && celda === celda.toUpperCase() ? legible(celda) : celda);

// Una tabla de reporte dentro de su tarjeta. columnas: [{ titulo, derecha? }]; filas: arreglos de celdas (texto o elementos). Sin filas, el estado vacío de la app con el texto de `vacio`.
// `columnaFija`: para las listas largas (una fila por orden) y las matrices, que en celular siguen siendo tabla y se deslizan de lado: el número de la columna que se queda a la vista.
export default function TablaReporte({ titulo, nota, columnas, filas: originales, columnaFija = null, vacio = 'Sin datos en este periodo. Amplía el rango (7 días, Este mes o Rango).' }) {
  const celular = useEsCelular();
  const filas = originales.map((fila) => fila.map((celda, j) => enPantalla(celda, columnas[j])));
  const enLista = celular && columnaFija === null && columnas.length > COLUMNAS_QUE_CABEN;
  const fija = (i) => (celular && i === columnaFija ? 'sticky left-0 bg-card border-r border-border pl-1' : '');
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
      ) : enLista ? (
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {filas.map((fila, i) => (
            <li key={i} className="py-3">
              <div className="text-sm font-bold text-foreground">{fila[0]}</div>
              <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2">
                {fila.slice(1).map((celda, j) => (
                  <div key={j} className="min-w-0">
                    <dt className="text-etiqueta text-muted-foreground">{columnas[j + 1].titulo}</dt>
                    <dd className="text-sm font-black text-foreground break-words">{celda === '' || celda == null ? '-' : celda}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-etiqueta text-muted-foreground border-b border-border">
                {columnas.map(({ titulo: t, derecha }, i) => <th key={t} className={`py-2 pr-3 font-bold sm:whitespace-nowrap align-bottom ${derecha ? 'text-right' : 'text-left'} ${fija(i)}`}>{t}</th>)}
              </tr>
            </thead>
            <tbody>
              {filas.map((fila, i) => (
                <tr key={i} className="border-b border-border/60">
                  {fila.map((celda, j) => <td key={j} className={`py-2 pr-3 ${columnas[j]?.derecha ? 'text-right font-black whitespace-nowrap' : ''} ${columnas[j]?.sinSalto ? 'whitespace-nowrap' : ''} ${j === 0 ? 'font-bold' : ''} ${fija(j)}`}>{celda}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
