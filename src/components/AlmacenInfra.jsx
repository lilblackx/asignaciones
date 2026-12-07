import { RefreshCw } from 'lucide-react';
import { useAhora } from '../hooks/useAhora';
import { useDatosAlmacen } from '../hooks/useDatosAlmacen';
import { tiempoTranscurrido } from '../utils/enCamino';
import Boton from './Boton';
import Cargando from './Cargando';
import ModuloAlmacen from './almacen/ModuloAlmacen';

// La pestaña Almacén de INFRAESTRUCTURA con permiso de historial: el mismo módulo que usa el rol ALMACEN (Equipos, Historial y Materiales), y recibe equipos
// como él. Anular una recepción sigue siendo solo del ADMIN. Se monta la primera vez que se abre la pestaña y lee igual que la pantalla de Almacén (sin listeners
// de órdenes; se actualiza con el botón). `visible`: si la pestaña está a la vista (oculta, queda montada para no volver a leer).
export default function AlmacenInfra({ auth, visible, setToastMsg }) {
  const { firebaseUser, currentUser } = auth;
  const ahora = useAhora();
  const { tickets, technicians, reports, cargado, error, actualizadoEn, actualizando, actualizar, hayMasReportes, cargandoReportes, cargarReportesAnteriores } = useDatosAlmacen(firebaseUser);

  return (
    <main className={`flex-1 w-full${visible ? '' : ' hidden'}`}>
      {cargado && (
        <div className="px-4 sm:px-6 pt-3 max-w-[1400px] mx-auto w-full flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span aria-live="polite">{error ? 'No se pudo actualizar.' : `Actualizado ${tiempoTranscurrido(actualizadoEn, ahora)}.`}</span>
          <Boton variante="secundario" tamano="normal" icono={RefreshCw} girando={actualizando} onClick={actualizar} disabled={actualizando} aria-label="Actualizar" title="Actualizar" className="shrink-0 max-sm:!px-0 max-sm:w-11">
            <span className="max-sm:hidden">{actualizando ? 'Actualizando...' : 'Actualizar'}</span>
          </Boton>
        </div>
      )}
      {error && !actualizadoEn ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400 text-center py-10">No se pudieron cargar los datos. Revisa tu conexión e intenta de nuevo.</p>
      ) : !cargado ? (
        <Cargando texto="Cargando almacén..." />
      ) : (
        <ModuloAlmacen
          firebaseUser={firebaseUser}
          usuario={currentUser}
          tickets={tickets}
          reports={reports}
          hasMoreReports={hayMasReportes}
          isLoadingReports={cargandoReportes}
          onLoadMore={cargarReportesAnteriores}
          setToastMsg={setToastMsg}
          materiales={{ tickets, reports, technicians, hasMoreReports: hayMasReportes, isLoadingReports: cargandoReportes, onLoadMore: cargarReportesAnteriores }}
        />
      )}
    </main>
  );
}
