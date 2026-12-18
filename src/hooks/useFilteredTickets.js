import { useMemo, useState } from 'react';
import { instalacionSinUbicacion } from '../utils/ubicacion';
import { categoriaProgramada, esProgramadaFutura, mananaISO } from '../utils/programada';
import { prioritariasPrimero } from '../utils/prioridad';
import { preFinalizadasPrimero } from '../utils/preFinalizadas';
import { estaEnCamino, estaEnSitio } from '../utils/enCamino';
import { enInfraestructura } from '../utils/infraestructura';
import { codigosAnteriores } from '../utils/correlativo';
import { fechaDeOrden } from '../utils/fechaOrden';
import { buscaEnCerradas, buscarCerradas, esCerrada } from '../utils/ordenesCerradas';
import { esPendienteDelTecnico, pendientesDelTecnicoPrimero } from '../utils/pendientesTecnico';
import { trabajandoYDevueltasPrimero } from '../utils/ordenTecnico';

const PAGE_SIZE = 50;

function parseFecha(fechaStr) {
  const [day, month, year] = String(fechaStr || '').split('/');
  return new Date(year, (month || 1) - 1, day).getTime() || 0;
}

// ocultarProgramadasFuturas: el técnico no ve en "Activas" las órdenes cuya
// fecha programada aún no llega (las encuentra en el filtro "Programadas").
// preFinalizadasArriba: la oficina ve primero lo que el técnico pre-finalizó, para aprobarlo sin buscarlo (con otro orden pedido, ese orden manda).
// incluirPendientesDelTecnico: el técnico sigue viendo en "Activas" (arriba de todas) sus órdenes finalizadas a las que les falta el pago del cliente o las fotos; sin esto salen de la lista al finalizarse y no hay nada que le diga que le queda algo por hacer.
// incluirCerradas: al buscar (3 letras o más) con el filtro en "Activas", debajo de las activas salen también las finalizadas y canceladas de hoy y las
// ya archivadas por el cierre (`archivados`, las de los reportes cargados). Solo se leen datos que la app ya tiene.
export function useFilteredTickets(tickets, { ocultarProgramadasFuturas = false, preFinalizadasArriba = false, incluirPendientesDelTecnico = false, incluirCerradas = false, archivados = [], ahora } = {}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('TODOS');
  const [tipoFilter, setTipoFilter] = useState('TODOS');
  const [sortBy, setSortBy] = useState('DEFECTO');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const filteredTickets = useMemo(() => {
    const searchLower = searchTerm.toLowerCase();
    const coincideBusqueda = (t) => String(t.nombre || '').toLowerCase().includes(searchLower) ||
                            String(t.codigo || '').toLowerCase().includes(searchLower) ||
                            (searchLower.length >= 3 && codigosAnteriores(t).some((c) => c.toLowerCase().includes(searchLower))) ||
                            String(t.cedula || '').toLowerCase().includes(searchLower);

    let result = tickets.filter(t => {
      const matchesSearch = coincideBusqueda(t);

      const matchesStatus = statusFilter === 'TODOS' ? ((t.estado === 'PENDIENTE' || t.estado === 'PRE-FINALIZADO' || t.estado === 'PRE-FINALIZADA') && !(ocultarProgramadasFuturas && esProgramadaFutura(t))) || (incluirPendientesDelTecnico && esPendienteDelTecnico(t))
        : statusFilter === 'PROG_HOY' ? t.estado === 'PENDIENTE' && ['hoy', 'vencida'].includes(categoriaProgramada(t.fechaProgramada))
        : statusFilter === 'PROG_MANANA' ? t.estado === 'PENDIENTE' && t.fechaProgramada === mananaISO()
        : statusFilter === 'PROG_FUTURAS' ? esProgramadaFutura(t)
        : statusFilter === 'PRE-FINALIZADO' ? (t.estado === 'PRE-FINALIZADO' || t.estado === 'PRE-FINALIZADA')
        : statusFilter === 'EN_CAMINO' ? estaEnCamino(t, ahora)
        : statusFilter === 'EN_SITIO' ? estaEnSitio(t, ahora)
        : statusFilter === 'EN_INFRAESTRUCTURA' ? enInfraestructura(t)
        : statusFilter === 'INSTALACION_SIN_UBICACION' ? instalacionSinUbicacion(t)
        : statusFilter === 'PENDIENTE_SIN_TECNICO' ? t.estado === 'PENDIENTE' && (!t.tecnico || t.tecnico.trim() === '')
        : t.estado?.toUpperCase() === statusFilter;
      return matchesSearch && matchesStatus;
    });

    if (sortBy.startsWith('TEC:')) {
      const selectedTech = sortBy.substring(4);
      result = result.filter(t => t.tecnico === selectedTech);
    }

    if (tipoFilter !== 'TODOS') {
      result = result.filter(t => String(t.tipoTrabajo || '').toUpperCase() === tipoFilter);
    }

    if (sortBy === 'TECNICO') {
      result.sort((a, b) => {
        const techA = (a.tecnico || 'ZZZ').toUpperCase();
        const techB = (b.tecnico || 'ZZZ').toUpperCase();
        return techA.localeCompare(techB);
      });
    } else if (sortBy === 'TIPO_TRABAJO') {
      result.sort((a, b) => {
        const tipoA = (a.tipoTrabajo || '').toUpperCase();
        const tipoB = (b.tipoTrabajo || '').toUpperCase();
        return tipoA.localeCompare(tipoB);
      });
    } else if (sortBy === 'PROGRAMADA') {
      // Las que tienen fecha programada primero (la más próxima arriba); el resto al final.
      result.sort((a, b) => (a.fechaProgramada || '9999-99-99').localeCompare(b.fechaProgramada || '9999-99-99'));
    } else if (sortBy === 'FECHA') {
      result.sort((a, b) => parseFecha(b.fecha) - parseFecha(a.fecha));
    } else if (statusFilter === 'FINALIZADO') {
      // En Finalizados la lista va en el orden en que se cerraron (la última finalizada arriba), no en el que se crearon.
      result.sort((a, b) => fechaDeOrden(b) - fechaDeOrden(a));
    }

    // Las órdenes con prioridad alta van primero, salvo que se haya pedido otro orden (técnico, tipo o programadas).
    if (!['TECNICO', 'TIPO_TRABAJO', 'PROGRAMADA'].includes(sortBy)) {
      result = prioritariasPrimero(result);
      if (preFinalizadasArriba) result = preFinalizadasPrimero(result);
      // El técnico ve primero lo que tiene en marcha (en camino o en sitio) y luego lo que le devolvieron.
      if (incluirPendientesDelTecnico) result = trabajandoYDevueltasPrimero(result, ahora);
      if (incluirPendientesDelTecnico && statusFilter === 'TODOS') result = pendientesDelTecnicoPrimero(result);
    }

    // Las cerradas van al final, aparte, y no cambian el orden de las activas.
    if (incluirCerradas && statusFilter === 'TODOS' && buscaEnCerradas(searchTerm)) {
      result = [...result, ...buscarCerradas({
        vivas: tickets,
        archivadas: archivados,
        coincide: coincideBusqueda,
        tipo: tipoFilter,
        tecnico: sortBy.startsWith('TEC:') ? sortBy.substring(4) : ''
      })];
    }

    return result;
  }, [tickets, searchTerm, statusFilter, tipoFilter, sortBy, ocultarProgramadasFuturas, preFinalizadasArriba, incluirPendientesDelTecnico, incluirCerradas, archivados, ahora]);

  // Cuántas de las órdenes de la lista son de la sección de cerradas (0 si la búsqueda no la muestra). En "Activas" una cerrada solo llega por ahí.
  const cantidadCerradas = incluirCerradas && statusFilter === 'TODOS' ? filteredTickets.filter(esCerrada).length : 0;

  const visibleTickets = filteredTickets.slice(0, visibleCount);
  const hasMore = filteredTickets.length > visibleCount;
  const loadMore = () => setVisibleCount(c => c + PAGE_SIZE);

  const setSearchTermAndReset = (v) => { setVisibleCount(PAGE_SIZE); setSearchTerm(v); };
  const setStatusFilterAndReset = (v) => { setVisibleCount(PAGE_SIZE); setStatusFilter(v); };
  const setTipoFilterAndReset = (v) => { setVisibleCount(PAGE_SIZE); setTipoFilter(v); };
  const setSortByAndReset = (v) => { setVisibleCount(PAGE_SIZE); setSortBy(v); };

  return {
    searchTerm, setSearchTerm: setSearchTermAndReset,
    statusFilter, setStatusFilter: setStatusFilterAndReset,
    tipoFilter, setTipoFilter: setTipoFilterAndReset,
    sortBy, setSortBy: setSortByAndReset,
    filteredTickets,
    cantidadCerradas,
    visibleTickets,
    hasMore,
    loadMore
  };
}
