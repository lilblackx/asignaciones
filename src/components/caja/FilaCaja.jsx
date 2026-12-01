import { AlertTriangle, Banknote, CheckCircle2 } from 'lucide-react';
import Aviso from '../Aviso';
import Boton from '../Boton';
import { CHIP } from '../estilos';
import { antiguedadDeCaja, esperadoDelRecibo, recibidoDelRecibo, textoEfectivo } from '../../utils/caja';
import { formatoMontoBs, textoMonto } from '../../utils/cobro';
import { partesDePago } from '../../utils/pagoCliente';
import { oracion } from '../../utils/oracion';

// Una orden dentro de la tarjeta de su técnico en Caja: qué orden es, cuánto efectivo y qué hacer con ella. `fila`: la de filasDeCaja; `hoy`: "AAAA-MM-DD".
// `onRecibir(fila)` y `onAnular(fila)`: sin ellos no sale el botón (solo lectura, o quien no puede anular).
export default function FilaCaja({ fila, hoy, onRecibir = null, onAnular = null }) {
  const { pago, recibo, estado, efectivo } = fila;
  const recibida = estado === 'RECIBIDO' && Boolean(recibo);
  const { cuando, dias } = antiguedadDeCaja(pago.registradoEn, hoy);
  const otras = partesDePago(pago).filter((p) => p.forma !== 'Efectivo');
  const codigo = pago.codigo || 'S/C';

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_auto_7.5rem] items-center gap-x-3 gap-y-2 px-4 py-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-sm text-foreground break-words"><span className="font-black">{codigo}</span> <span className="font-bold">· {pago.nombre}</span></p>
        <p className="text-xs text-muted-foreground">{[oracion(pago.tipoTrabajo), cuando].filter(Boolean).join(' · ')}</p>
        {otras.length > 0 && <p className="text-xs text-muted-foreground">Pago mixto: aparte, {otras.map((p) => `${textoMonto(formatoMontoBs(Number(p.monto) || 0), p.moneda)} por ${p.forma}`).join(' y ')}</p>}
        {pago.aNombreDelTecnico && <p className="text-xs text-muted-foreground">Lo registró la oficina ({pago.registradoPor}) a nombre del técnico</p>}
        {recibida && (
          <p className={`flex items-start gap-1.5 text-xs font-bold break-words ${recibo.diferencia ? 'text-amber-800 dark:text-amber-300' : 'text-emerald-800 dark:text-emerald-300'}`}>
            {recibo.diferencia ? <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" /> : <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" />}
            <span>Recibió {recibo.por} · {antiguedadDeCaja(recibo.en, hoy).cuando}</span>
          </p>
        )}
        {recibida && recibo.diferencia && <p className="text-xs text-card-foreground break-words">Se registró {textoEfectivo(esperadoDelRecibo(recibo))}. Motivo: {recibo.motivo}</p>}
      </div>

      <p className="justify-self-end self-start sm:self-center text-right text-lg font-black tabular-nums text-foreground whitespace-nowrap">{textoEfectivo(recibida ? recibidoDelRecibo(recibo) : efectivo)}</p>

      {/* En celular, la antigüedad y el botón comparten una fila debajo; en PC el botón va en su columna, alineado en todas las órdenes. */}
      <div className="col-span-2 sm:col-span-1 flex items-center justify-between gap-2 sm:justify-end empty:hidden">
        {estado === 'PENDIENTE' && dias > 0 && <span className={`${CHIP} sm:hidden bg-amber-400 text-black`}>{dias === 1 ? 'Desde ayer' : `Hace ${dias} días`}</span>}
        {estado === 'PENDIENTE' && onRecibir && <Boton variante="secundario" tamano="normal" icono={Banknote} className="ml-auto w-32 sm:w-full" onClick={() => onRecibir(fila)} aria-label={`Recibir el efectivo de la orden ${codigo}`}>Recibir</Boton>}
        {recibida && onAnular && <Boton variante="discreto" tamano="normal" className="ml-auto sm:w-full" onClick={() => onAnular(fila)} aria-label={`Anular la recepción de la orden ${codigo}`}>Anular</Boton>}
      </div>

      {estado === 'PENDIENTE' && dias > 0 && <p className="hidden sm:block col-span-3 -mt-1"><span className={`${CHIP} bg-amber-400 text-black`}>{dias === 1 ? 'Desde ayer' : `Hace ${dias} días`}</span></p>}
      {estado === 'PENDIENTE' && recibo && <Aviso nivel="atencion" compact plegable className="col-span-2 sm:col-span-3" titulo="Recibir otra vez">El pago se corrigió después de recibirlo (antes {textoEfectivo(esperadoDelRecibo(recibo))}).</Aviso>}
    </li>
  );
}
