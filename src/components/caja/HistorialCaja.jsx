import { useMemo, useState } from 'react';
import { AlertTriangle, History, SearchX } from 'lucide-react';
import Boton from '../Boton';
import Chip from '../Chip';
import EstadoVacio from '../EstadoVacio';
import { FilaDeslizable } from '../BarraFiltros';
import ResumenCifras from '../finanzas/ResumenCifras';
import { DIAS_DE_CAJA, PERIODOS_DE_HISTORIAL, desdeDelHistorial, esperadoDelRecibo, historialDeCaja, horaDeCaja, recibidoDelRecibo, tituloDelDia, textoEfectivo } from '../../utils/caja';
import { legible } from '../../utils/nombreTecnico';

// El historial de lo que Caja ha recibido, del día más nuevo al más viejo, con el total de cada día. Sale de las recepciones que la pantalla ya tiene leídas (los últimos DIAS_DE_CAJA días):
// no pide nada más a la base de datos. `tecnico` y `busqueda`: los filtros de arriba. `onAnular(fila)`: sin él (no es administrador) no sale "Anular".
export default function HistorialCaja({ recibos, pagos, hoy, tecnico, busqueda, onAnular = null }) {
  const [periodo, setPeriodo] = useState('7_DIAS');
  const [soloDiferencia, setSoloDiferencia] = useState(false);
  const { dias, filas, total, diferencias } = useMemo(
    () => historialDeCaja(recibos, pagos, { desde: desdeDelHistorial(periodo, hoy), hasta: hoy, tecnico, busqueda, soloDiferencia }),
    [recibos, pagos, periodo, hoy, tecnico, busqueda, soloDiferencia],
  );
  const filtrando = Boolean(tecnico || busqueda.trim() || soloDiferencia);

  return (
    <div className="space-y-3">
      <FilaDeslizable ariaLabel="Periodo del historial">
        {PERIODOS_DE_HISTORIAL.map(([valor, etiqueta]) => <Chip activo={periodo === valor} tamano="compacto" key={valor} onClick={() => setPeriodo(valor)}>{etiqueta}</Chip>)}
        <Chip activo={soloDiferencia} tamano="compacto" onClick={() => setSoloDiferencia((v) => !v)}>Solo con diferencia</Chip>
      </FilaDeslizable>

      <ResumenCifras items={[
        { etiqueta: 'Recibido', valor: textoEfectivo(total) },
        { etiqueta: filas.length === 1 ? 'Recepción' : 'Recepciones', valor: filas.length },
        { etiqueta: 'Con diferencia', valor: diferencias },
      ]} />

      {dias.length === 0 ? (
        <EstadoVacio icono={filtrando ? SearchX : History} titulo={filtrando ? 'Ninguna recepción coincide' : 'No se recibió nada en este periodo'}>
          {filtrando ? 'Prueba quitar algún filtro o elegir un periodo más largo.' : `Elige un periodo más largo. El historial llega hasta los últimos ${DIAS_DE_CAJA} días.`}
        </EstadoVacio>
      ) : dias.map((d) => (
        <section key={d.dia} aria-label={tituloDelDia(d.dia, hoy)} className="rounded-card bg-card shadow-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <h2 className="text-base font-black text-foreground">{tituloDelDia(d.dia, hoy)}</h2>
              <p className="text-xs font-bold text-muted-foreground">{d.filas.length} {d.filas.length === 1 ? 'recepción' : 'recepciones'}</p>
            </div>
            <p className="ml-auto text-right">
              <span className="block text-xs font-bold text-muted-foreground">Total del día</span>
              <span className="block text-xl font-black tabular-nums text-foreground">{textoEfectivo(d.total)}</span>
            </p>
          </div>
          <ul className="divide-y divide-border">
            {d.filas.map((f) => (
              <li key={f.id} className={`grid grid-cols-[minmax(0,1fr)_auto] ${onAnular ? 'sm:grid-cols-[minmax(0,1fr)_auto_7.5rem]' : ''} items-center gap-x-3 gap-y-2 px-4 py-3`}>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm text-foreground break-words"><span className="font-black">{f.codigo}</span>{f.nombre ? <span className="font-bold"> · {f.nombre}</span> : null}</p>
                  <p className="text-xs text-muted-foreground">{horaDeCaja(f.recibo.en)} · de {legible(f.tecnico)} · recibió {f.recibo.por}</p>
                  {f.recibo.diferencia && (
                    <p className="flex items-start gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 break-words">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" />
                      <span>Se registró {textoEfectivo(esperadoDelRecibo(f.recibo))}. Motivo: {f.recibo.motivo}</span>
                    </p>
                  )}
                  {f.cambioDespues && <p className="text-xs font-bold text-amber-800 dark:text-amber-300">El pago se corrigió después: está otra vez por recibir.</p>}
                </div>
                <p className="justify-self-end self-start sm:self-center text-right text-lg font-black tabular-nums text-foreground whitespace-nowrap">{textoEfectivo(recibidoDelRecibo(f.recibo))}</p>
                {onAnular && !f.cambioDespues && <Boton variante="discreto" tamano="normal" className="col-span-2 sm:col-span-1 justify-self-end sm:w-full" onClick={() => onAnular({ id: f.id, pago: { codigo: f.codigo } })} aria-label={`Anular la recepción de la orden ${f.codigo}`}>Anular</Boton>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
