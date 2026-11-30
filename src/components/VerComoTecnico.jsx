import { useMemo } from 'react';
import { Eye } from 'lucide-react';
import Modal from './Modal';
import BotonCerrar from './BotonCerrar';
import FiltersBar from './FiltersBar';
import TechnicianWorkload from './TechnicianWorkload';
import TicketsMobileList from './TicketsMobileList';
import TituloLista from './TituloLista';
import { useFilteredTickets } from '../hooks/useFilteredTickets';
import { ordenesDelTecnico } from '../utils/ordenesDelTecnico';
import { esProgramadaFutura } from '../utils/programada';
import { legible } from '../utils/nombreTecnico';

// La lista de órdenes tal como la ve un técnico, para el administrador. Es de SOLO LECTURA: la sesión sigue siendo la del administrador (que sí
// puede escribir), así que aquí no se monta nada de lo que corre en el teléfono del técnico (actividad, ubicación, avisos, borradores) y toda
// acción de las tarjetas termina en `onSoloLectura`. Los datos son las órdenes que la oficina ya tiene en vivo: no lee nada más.
export default function VerComoTecnico({ tecnico, tickets, getTecnicoColor, ahora, onSoloLectura, onClose }) {
  const nombre = tecnico.name;
  const suyas = useMemo(() => ordenesDelTecnico(tickets, nombre), [tickets, nombre]);
  const { searchTerm, setSearchTerm, statusFilter, setStatusFilter, tipoFilter, setTipoFilter, sortBy, setSortBy, filteredTickets, visibleTickets, hasMore, loadMore } = useFilteredTickets(suyas, { ocultarProgramadasFuturas: true, incluirPendientesDelTecnico: true, ahora });
  const tieneActivas = suyas.some((t) => (t.estado === 'PENDIENTE' && !esProgramadaFutura(t)) || t.estado === 'PRE-FINALIZADO' || t.estado === 'PRE-FINALIZADA');

  return (
    <Modal onClose={onClose} zIndexClass="z-[65]">
      {/* En el celular ocupa la pantalla entera; en pantallas más anchas, una columna del ancho de un teléfono. */}
      <div className="shrink-0 w-screen h-dvh sm:w-[430px] sm:h-[92dvh] sm:rounded-card sm:border sm:border-border overflow-hidden bg-fondo text-foreground flex flex-col shadow-2xl">
        <div className="shrink-0 flex items-center gap-3 px-4 py-3 bg-amber-100 dark:bg-amber-950 text-amber-900 dark:text-amber-200 border-b border-amber-400 dark:border-amber-700">
          <Eye className="w-5 h-5 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black leading-tight break-words">Viendo como {legible(nombre)}</h2>
            <p className="text-xs font-bold">Solo lectura</p>
          </div>
          <BotonCerrar onClick={onClose} grande title="Salir" />
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          <TituloLista siempreVisible titulo="Mis órdenes" ahora={ahora} pendientes={suyas.filter((t) => t.estado === 'PENDIENTE').length} />
          <FiltersBar
            prefijoId="ver-como-"
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            tipoFilter={tipoFilter}
            setTipoFilter={setTipoFilter}
            sortBy={sortBy}
            setSortBy={setSortBy}
            technicians={[]}
            isTecnico
          />
          <TechnicianWorkload tickets={suyas} technicians={[tecnico]} getTecnicoColor={getTecnicoColor} canEditTickets={false} isTecnico onToggleActivo={onSoloLectura} ahora={ahora} />
          <p className="text-xs text-muted-foreground mb-3 font-medium">{visibleTickets.length} de {filteredTickets.length} registros</p>
          <TicketsMobileList
            siempreVisible
            filteredTickets={visibleTickets}
            canEditTickets={false}
            isTecnico
            hasAnyTickets={tieneActivas}
            getTecnicoColor={getTecnicoColor}
            onCopyWhatsApp={onSoloLectura}
            onPreFinalizar={onSoloLectura}
            onRegistrarPago={onSoloLectura}
            onCorregirFotos={onSoloLectura}
            onIniciarViaje={onSoloLectura}
            onLlegue={onSoloLectura}
            onCancelarViaje={onSoloLectura}
            ahora={ahora}
          />
          {hasMore && (
            <div className="flex justify-center mt-4">
              <button type="button" onClick={loadMore} className="min-h-11 px-6 py-2.5 bg-card border-2 border-input text-card-foreground font-bold rounded-card hover:bg-secondary transition-colors text-sm shadow-card">
                Cargar más ({filteredTickets.length - visibleTickets.length} restantes)
              </button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
