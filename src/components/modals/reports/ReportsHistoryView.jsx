import { Archive, CalendarDays, Eye } from 'lucide-react';
import BotonExportar from '../../BotonExportar';
import AccionesEncabezado from '../../AccionesEncabezado';
import { exportReportToCsv } from '../../../utils/exportReport';
import CierreAutomaticoConfig from './CierreAutomaticoConfig';
import AvisoCargarAnteriores from '../../AvisoCargarAnteriores';
import Boton from '../../Boton';
import EstadoVacio from '../../EstadoVacio';
import ResumenCifras from '../../finanzas/ResumenCifras';
import { TITULO_SECCION } from '../../estilos';
import { oracion } from '../../../utils/oracion';
import { useSoloLectura } from '../../../utils/contextoSoloLectura';

function todayIsoDate() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Un cierre del historial en una fila: fecha y hora, quién lo hizo, cuántas finalizadas y canceladas, el total, ver las órdenes y bajar el CSV.
function FilaCierre({ rep, onViewReport }) {
  const desglose = Object.entries(rep.desglose || {});
  return (
    <li className="flex items-center gap-3 px-4 py-3 min-h-16">
      <span aria-hidden="true" className="max-sm:hidden shrink-0 w-10 h-10 rounded-full bg-secondary inline-flex items-center justify-center text-foreground">
        <CalendarDays className="w-5 h-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-black text-foreground">
          {rep.fechaCierre}
          {rep.horaCierre && <span className="font-bold text-muted-foreground"> · {rep.horaCierre}</span>}
          {rep.tipoReporte === 'CANCELADOS' && <span className="ml-1.5 text-etiqueta font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300">Solo canceladas</span>}
        </p>
        <p className="text-xs font-bold text-muted-foreground">
          {rep.operador ? `Por ${rep.operador}` : 'Cierre'}
          {rep.canceladas !== undefined && (
            <>
              {' · '}<span className="text-emerald-700 dark:text-emerald-400">{plural(rep.finalizadas, 'finalizada', 'finalizadas')}</span>
              {rep.canceladas > 0 && <>{' · '}<span className="text-red-700 dark:text-red-400">{plural(rep.canceladas, 'cancelada', 'canceladas')}</span></>}
            </>
          )}
        </p>
        {desglose.length > 0 && (
          <p className="mt-0.5 text-etiqueta text-muted-foreground truncate">{desglose.map(([tipo, n]) => `${oracion(tipo)} ${n}`).join(' · ')}</p>
        )}
      </div>
      <span className="shrink-0 text-xl font-black tabular-nums text-foreground" title="Órdenes en este cierre">{rep.total}</span>
      <Boton icono={Eye} onClick={() => onViewReport(rep)} aria-label={`Ver las órdenes del cierre del ${rep.fechaCierre}`} className="max-sm:!px-0 max-sm:w-11 shrink-0">
        <span className="max-sm:hidden">Ver órdenes</span>
      </Boton>
      <BotonExportar onClick={() => exportReportToCsv(rep)} title="Descargar CSV" ariaLabel={`Descargar el CSV del cierre del ${rep.fechaCierre}`} className="max-sm:hidden" />
    </li>
  );
}

// La pantalla de Cierre diario: lo que se archivaría ahora (y el botón), el cierre automático y el historial de cierres con su buscador.
//   resumenHoy: { finalizadas, canceladas, porCompletar, abiertas } (utils/resumenCierre). buscador: el campo para buscar en el archivo;
//   resultadosBusqueda: lo que encontró (si hay algo escrito), que ocupa el lugar de la lista de cierres.
export default function ReportsHistoryView({ reports, hasMoreReports, isLoadingReports, onLoadMoreReports, onRequestCierre, onViewReport, isAdmin, usuario, resumenHoy, buscador = null, resultadosBusqueda = null }) {
  const soloLectura = useSoloLectura();
  const hacerCierre = () => onRequestCierre(todayIsoDate());
  const r = resumenHoy || { finalizadas: 0, canceladas: 0, porCompletar: 0, abiertas: 0 };
  return (
    <>
      <section aria-labelledby="cierre-hoy" className="mb-8 space-y-3">
        <h2 id="cierre-hoy" className={TITULO_SECCION}>Lo que se archiva al cerrar</h2>
        <ResumenCifras
          variante="tarjetas"
          items={[
            { etiqueta: 'Finalizadas', valor: r.finalizadas, detalle: 'pasan al historial' },
            { etiqueta: 'Canceladas', valor: r.canceladas, detalle: 'pasan al historial' },
            { etiqueta: 'Por completar', valor: r.porCompletar, detalle: 'falta el pago o las fotos: se quedan' },
            { etiqueta: 'Abiertas', valor: r.abiertas, detalle: 'siguen para mañana' },
          ]}
        />
        {/* En PC el botón está en el encabezado; aquí queda en pantallas angostas. */}
        {!soloLectura && <AccionesEncabezado
          className="w-full"
          encabezado={<Boton variante="principal" icono={Archive} onClick={hacerCierre}>Hacer el cierre</Boton>}
        >
          <Boton variante="principal" tamano="grande" icono={Archive} onClick={hacerCierre} className="w-full">Hacer el cierre</Boton>
        </AccionesEncabezado>}
      </section>

      <CierreAutomaticoConfig isAdmin={isAdmin} usuario={usuario} />

      <section aria-labelledby="cierre-historial" className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <h2 id="cierre-historial" className={TITULO_SECCION}>Historial de cierres</h2>
          {buscador && <div className="w-full sm:max-w-sm">{buscador}</div>}
        </div>

        {resultadosBusqueda || (reports.length === 0 ? (
          <EstadoVacio titulo="Aún no hay cierres">Se guardan aquí cada vez que se hace el cierre del día.</EstadoVacio>
        ) : (
          <ul className="bg-card rounded-card shadow-card divide-y divide-border overflow-hidden">
            {reports.map((rep) => <FilaCierre key={rep.id} rep={rep} onViewReport={onViewReport} />)}
          </ul>
        ))}

        {!resultadosBusqueda && <AvisoCargarAnteriores variante="cierres" hayMas={hasMoreReports} cargando={isLoadingReports} onCargar={onLoadMoreReports} className="mt-4" />}
      </section>
    </>
  );
}
