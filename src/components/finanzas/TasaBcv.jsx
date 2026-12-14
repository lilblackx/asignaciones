import { CircleDollarSign, PencilLine, RefreshCw, TriangleAlert } from 'lucide-react';
import SelectMenu from '../SelectMenu';
import { fechaHoraLegible } from '../../utils/formatoFecha';
import { etiquetaDiaLarga, opcionElegida } from '../../utils/tasasDolar';
import { claseSelector, SELECTOR_ABIERTO } from '../estilos';
import BotonIcono from '../BotonIcono';
import { useEsCelular } from '../../hooks/useEsCelular';

// La tasa BCV del dólar con que se muestran los bolívares y se paga. Con el historial de los últimos 7 días (`opciones`, ver utils/tasasDolar.js) se elige con cuál: por defecto la más reciente, pero se
// puede pagar con la de un día anterior (los pagos son semanales y a veces se pagan el martes con la tasa del lunes); si no es la más reciente, lo dice. Sin historial muestra la tasa de ahora y cuándo la
// actualizó el BCV. Sin conexión a la API avisa, y si ya tenía una tasa la conserva.
const NUMERO = { minimumFractionDigits: 2, maximumFractionDigits: 2 };

export default function TasaBcv({ tasa, fecha, cargando, error, onActualizar, opciones = [], dia = null, onElegir, conBotonActualizar = true, onAMano }) {
  // En celular el signo va dentro del selector, para que el campo empiece y termine donde los demás.
  const celular = useEsCelular();
  const elegida = opcionElegida(opciones, dia);
  const masReciente = opciones[0] || null;
  const viejo = elegida && masReciente && elegida.dia !== masReciente.dia;
  const botonActualizar = (
    <BotonIcono icono={RefreshCw} etiqueta="Actualizar la tasa BCV" tono="borde" girando={cargando} onClick={onActualizar} disabled={cargando} />
  );
  const botonAMano = onAMano && <BotonIcono icono={PencilLine} etiqueta="Cargar la tasa a mano" tono="borde" onClick={onAMano} />;
  return (
    <div className="space-y-1.5">
      <div className={`flex items-center gap-x-3 gap-y-1.5 text-sm ${elegida ? '' : 'flex-wrap'}`}>
        {elegida ? (
          <>
            {!celular && (
              <span className="inline-flex items-center gap-2 font-bold text-foreground">
                <CircleDollarSign className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
                <label htmlFor="finanzas-tasa-dia" className="max-sm:sr-only" title="Tasa BCV para los pagos">Tasa BCV</label>
              </span>
            )}
            <div className="min-w-0 flex-1 sm:flex-none sm:w-72 flex items-center gap-2">
              <div className="min-w-0 flex-1">
              <SelectMenu id="finanzas-tasa-dia" icon={celular ? CircleDollarSign : undefined} ariaLabel="Tasa BCV para los pagos" className={`${claseSelector('normal')} ${SELECTOR_ABIERTO} tabular-nums`} value={elegida.dia} onChange={onElegir} items={opciones.map((o) => ({ value: o.dia, label: o.texto }))} />
              </div>
              {botonAMano}
              {conBotonActualizar && botonActualizar}
            </div>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-2 font-bold text-foreground">
              <CircleDollarSign className="w-5 h-5 text-red-600" aria-hidden="true" />
              {tasa ? (
                <>Tasa BCV: <span className="tabular-nums text-sm font-bold text-foreground">{tasa.toLocaleString('es-VE', NUMERO)}</span> Bs por dólar</>
              ) : cargando ? 'Consultando la tasa BCV...' : 'Sin tasa BCV'}
            </span>
            {tasa && fecha && <span className="text-muted-foreground">actualizada {fechaHoraLegible(fecha)}</span>}
          </>
        )}
        {error && <span role="alert" className="font-bold text-amber-800 dark:text-amber-300">{tasa ? 'No se pudo actualizar la tasa.' : 'No se pudo consultar la tasa: los bolívares no se muestran.'}</span>}
        {!elegida && botonAMano}
        {!elegida && conBotonActualizar && botonActualizar}
      </div>
      {viejo && (
        <p role="status" className="flex items-start gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300">
          <TriangleAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Estás usando la tasa del {etiquetaDiaLarga(elegida.dia)} ({elegida.tasa.toLocaleString('es-VE', NUMERO)} Bs), no la más reciente ({masReciente.tasa.toLocaleString('es-VE', NUMERO)} Bs del {etiquetaDiaLarga(masReciente.dia)}). Los bolívares y los pagos nuevos salen con esa tasa.</span>
        </p>
      )}
    </div>
  );
}
