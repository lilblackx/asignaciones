import { observacionParaTecnico } from '../utils/observacion';
import { useRef, useState } from 'react';
import { Ban, Banknote, Camera, CheckCheck, ClipboardCheck, Clock, Edit, ExternalLink, Flag, HardHat, History, MapPinOff, MessageCircle, MessageSquareText, Navigation, Wrench, SearchX } from 'lucide-react';
import { getEnlaceNavegacion, instalacionSinUbicacion } from '../utils/ubicacion';
import { formatCedula, getEstadoPastel, getEtiquetaDia, getTipoTrabajoEstilo, renderCedulaConSaltos, renderProgramadaBadge } from '../utils/ticketDisplay';
import { buildSmartOltUrl } from '../utils/smartolt';
import { esProgramadaFutura } from '../utils/programada';
import RowMenu from './RowMenu';
import { DetalleDevolucion, MarcaDevolucion } from './DevolucionAviso';
import { devolucionPendiente } from '../utils/devolucion';
import NotaTecnico from './NotaTecnico';
import { DetalleConsultaCobro, MarcaConsultaCobro } from './ConsultaCobroAviso';
import { estadoConsulta } from '../utils/consultaCobro';
import { DetalleInfraestructura, MarcaInfraestructura } from './InfraestructuraAviso';
import CancelacionAviso from './CancelacionAviso';
import AvisoRevision from './AvisoRevision';
import CobroAviso from './CobroAviso';
import PagoDelCliente from './PagoDelCliente';
import { PENDIENTE_PAGO, pendienteDelTecnico, puedeCorregirDetalles } from '../utils/detallesOrden';
import FaltaPorCompletar from './FaltaPorCompletar';
import { BotonPrioridad, InsigniaPrioridad } from './PrioridadControl';
import InsigniaVentaTecnico from './InsigniaVentaTecnico';
import InsigniaGarantia from './InsigniaGarantia';
import BotonVerDetalle from './BotonVerDetalle';
import CodigoOrden from './CodigoOrden';
import NombreTecnico from './NombreTecnico';
import ViajeControl, { EtiquetaViaje } from './ViajeControl';
import { estadoViaje } from '../utils/enCamino';
import { esPrioritaria, puedeCambiarPrioridad } from '../utils/prioridad';
import { TEXTO_SIN_PLANTILLA, ordenSinPlantilla } from '../utils/whatsapp';
import { enInfraestructura, puedeEscalar } from '../utils/infraestructura';
import { useDeslizarPreFinalizadas } from '../hooks/useDeslizarPreFinalizadas';
import { esCerrada, fechaCierreTexto } from '../utils/ordenesCerradas';
import { fallaVisible } from '../utils/fallaVisible';
import { oracion } from '../utils/oracion';
import EstadoVacio from './EstadoVacio';

const COLUMNAS = 8;
// Al bajar por la lista quedan a la vista el título de las columnas y el separador del grupo en que vas (PRIORIDAD ALTA, HOY...).
// Se pegan debajo del encabezado de la página (62px, sticky) y el separador debajo del título de columnas (su alto). Si cambia el
// alto de alguno de los dos, hay que ajustar estas dos cifras.
const ALTO_ENCABEZADO_PAGINA = 96;
const ALTO_TITULOS = 37;

export default function TicketsTable({
  filteredTickets,
  canEditTickets,
  soloLectura = false,
  isTecnico = false,
  hasAnyTickets = true,
  sortBy,
  getTecnicoColor,
  onEdit,
  onCancelar,
  onCopyWhatsApp,
  onCopiarMensajeCliente,
  onPegarUbicacion,
  onVerHistorial,
  onVerDetalle,
  onPreFinalizar,
  conBorrador,
  onRegistrarPago,
  onCorregirFotos,
  onAprobarFinalizar,
  onResponderCobro,
  onEscalar,
  onResolverInfra,
  revisando,
  onFinalizar,
  onTogglePrioridad,
  ahora,
  filasCambiadas,
  cerradasEnBusqueda = 0,
  onIniciarViaje,
  onLlegue,
  onCancelarViaje
}) {
  // Una orden que el técnico pre-finaliza sube a su lugar deslizándose (solo en PC).
  const cuerpo = useRef(null);
  useDeslizarPreFinalizadas(cuerpo, filteredTickets);
  // El detalle de una orden devuelta (motivo y nota del técnico) o con consulta de cobro se despliega bajo su fila. El técnico lo ve siempre abierto: es lo que tiene que atender.
  const [desplegadas, setDesplegadas] = useState(() => new Set());
  const devolucionAbierta = (t) => devolucionPendiente(t) && (isTecnico || desplegadas.has(`devolucion-${t.id}`));
  const consultaAbierta = (t) => Boolean(estadoConsulta(t)) && (isTecnico || desplegadas.has(`consulta-${t.id}`));
  const infraAbierta = (t) => enInfraestructura(t) && desplegadas.has(`infra-${t.id}`);
  const alternar = (clave) => setDesplegadas((previas) => { const n = new Set(previas); if (n.has(clave)) n.delete(clave); else n.add(clave); return n; });
  // Con orden "más recientes" o por fecha las órdenes de un mismo día quedan
  // juntas: se agrupan bajo un encabezado. Con otros órdenes la fecha va en la fila.
  const agrupado = sortBy === 'DEFECTO' || sortBy === 'FECHA';
  // Si la búsqueda trae órdenes ya cerradas, van al final en su propio grupo (con encabezado, sea cual sea el orden pedido).
  const enSeccionCerradas = (t) => cerradasEnBusqueda > 0 && esCerrada(t);

  return (
    <div className="hidden lg:block bg-card rounded-card shadow-md dark:shadow-sm border border-transparent overflow-clip transition-colors w-full shadow-card">
      <table className="w-full text-xs text-left table-fixed">
        <thead className="sticky z-[5] text-etiqueta text-muted-foreground bg-secondary" style={{ top: ALTO_ENCABEZADO_PAGINA }}>
          
          <tr>
            <th className="px-3 py-3 w-[8%] min-[1440px]:w-[7%] align-middle text-left">Código</th>
            <th className="px-3 py-3 w-[21%] min-[1440px]:w-[22%] align-middle text-left">Nombre</th>
            <th className="px-3 py-3 w-[10%] align-middle text-left">Cédula</th>
            <th className="px-3 py-3 w-[14%] align-middle text-left">Dirección</th>
            <th className="px-3 py-3 w-[13%] align-middle text-left">Falla / trabajo</th>
            <th className="px-3 py-3 w-[11%] align-middle text-center">Técnico</th>
            <th className="px-3 py-3 w-[13%] min-[1440px]:w-[12%] align-middle text-center">Estado</th>
            <th className="px-2 py-3 align-middle text-center w-[10%]">Acciones</th>
          </tr>
        </thead>
        <tbody ref={cuerpo}>
          {filteredTickets.map((ticket, index) => {
            const tipoEstilo = getTipoTrabajoEstilo(ticket.tipoTrabajo);
            const enlaceNavegacion = getEnlaceNavegacion(ticket.ubicacion);
            const prioritaria = esPrioritaria(ticket);
            const sinPlantilla = ordenSinPlantilla(ticket);
            const enViaje = Boolean(estadoViaje(ticket, ahora));
            // Las órdenes con prioridad alta forman su propio grupo arriba; el resto, un grupo por día.
            const cerrada = enSeccionCerradas(ticket);
            const archivada = Boolean(ticket._archivada);
            const grupoDe = (t) => (enSeccionCerradas(t) ? 'CERRADAS' : esPrioritaria(t) ? 'PRIORIDAD' : t.fecha);
            const anterior = filteredTickets[index - 1];
            const nuevoDia = (agrupado && (index === 0 || grupoDe(anterior) !== grupoDe(ticket))) || (cerrada && (index === 0 || !enSeccionCerradas(anterior)));
            const dia = nuevoDia ? (cerrada ? { texto: `Finalizadas y canceladas (${cerradasEnBusqueda})`, cerradas: true } : prioritaria ? { texto: 'Prioridad alta', prioridad: true } : getEtiquetaDia(ticket.fecha, ticket.estado)) : null;
            return [
              nuevoDia && (
                <tr key={`dia-${ticket._clave || ticket.id}`} className="border-b border-border">
                  <td colSpan={COLUMNAS} style={{ top: ALTO_ENCABEZADO_PAGINA + ALTO_TITULOS }} className={`sticky z-[4] px-3 py-1.5 text-etiqueta font-black ${dia.prioridad ? 'bg-red-600' : dia.cerradas ? 'bg-zinc-700 dark:bg-zinc-800' : 'bg-accent dark:bg-secondary'} ${dia.prioridad || dia.cerradas ? 'text-white' : dia.atrasado ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground'}`}>
                    {dia.prioridad && <Flag className="inline w-3 h-3 mr-1 -mt-0.5 fill-current" aria-hidden="true" />}{dia.texto}
                  </td>
                </tr>
              ),
              <tr key={ticket._clave || ticket.id} data-fila={ticket.id} className={`border-b border-border ${devolucionAbierta(ticket) || consultaAbierta(ticket) || infraAbierta(ticket) ? 'border-b-transparent' : ''} hover:bg-secondary/50 transition-colors ${cerrada ? 'bg-secondary' : prioritaria ? 'bg-red-50 dark:bg-red-950/25' : enViaje ? 'bg-sky-50 dark:bg-sky-950/25' : index % 2 === 0 ? 'bg-card' : 'bg-muted/50'} ${esProgramadaFutura(ticket) ? 'opacity-60 hover:opacity-100' : ''}${filasCambiadas?.has(ticket.id) ? ' animate-destello-fila' : ''}`}>
                <td className={`px-3 py-3 border-l-4 ${cerrada ? (ticket.estado === 'CANCELADO' ? 'border-l-red-700' : 'border-l-emerald-700') : ''} font-bold text-foreground whitespace-normal break-words align-middle`} title={ticket.creado ? `Creada por ${ticket.creado}` : undefined}>
                  <div className="min-h-[2rem] flex flex-col justify-center gap-1">
                    <div className="flex items-center gap-1.5">
                      {canEditTickets && puedeCambiarPrioridad(ticket) && (
                        <BotonPrioridad compacto activa={Boolean(ticket.prioridadAlta)} codigo={ticket.codigo} onClick={() => onTogglePrioridad(ticket)} />
                      )}
                      <CodigoOrden ticket={ticket} onCopiar={onCopiarMensajeCliente} />
                    </div>
                    {/* El aviso "PRIORIDAD ALTA" es para el técnico; la oficina ya la ve con la bandera y el separador de grupo. */}
                    {prioritaria && isTecnico && <InsigniaPrioridad corta />}
                  </div>
                </td>
                <td className="px-3 py-3 whitespace-normal leading-tight align-middle">
                  <div className="flex flex-col justify-center h-full min-h-[2rem] gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium">{ticket.nombre}</span>
                      {(canEditTickets || soloLectura) && onVerDetalle && <BotonVerDetalle ticket={ticket} onClick={onVerDetalle} />}
                    </div>
                    {!agrupado && <span className="text-etiqueta text-muted-foreground">{ticket.fecha}</span>}
                    {ticket.estado === 'PENDIENTE' && renderProgramadaBadge(ticket.fechaProgramada, ticket.tecnico)}
                    <AvisoRevision nombres={revisando?.get(ticket.id)} compact />
                    <MarcaDevolucion ticket={ticket} id={`devolucion-${ticket.id}`} abierto={devolucionAbierta(ticket)} onAlternar={() => alternar(`devolucion-${ticket.id}`)} />
                    <CancelacionAviso ticket={ticket} compact />
                    <CobroAviso ticket={ticket} compact />
                    <MarcaConsultaCobro ticket={ticket} id={`consulta-${ticket.id}`} abierto={consultaAbierta(ticket)} onAlternar={() => alternar(`consulta-${ticket.id}`)} />
                    <MarcaInfraestructura ticket={ticket} id={`infra-${ticket.id}`} abierto={infraAbierta(ticket)} onAlternar={() => alternar(`infra-${ticket.id}`)} />
                    {isTecnico && ticket.estado === 'PENDIENTE' && (
                      <ViajeControl ticket={ticket} ahora={ahora} onIniciar={onIniciarViaje} onLlegue={onLlegue} onCancelar={onCancelarViaje} compact />
                    )}
                    {(isTecnico ? observacionParaTecnico(ticket) : ticket.observacion) && (
                      <span className="flex items-start gap-1 text-etiqueta text-muted-foreground" title={isTecnico ? observacionParaTecnico(ticket) : ticket.observacion}>
                        <MessageSquareText className="w-3 h-3 shrink-0 mt-px" aria-label="Observación" role="img" />
                        <span className="line-clamp-2">{isTecnico ? observacionParaTecnico(ticket) : ticket.observacion}</span>
                      </span>
                    )}
                    {!devolucionPendiente(ticket) && <NotaTecnico texto={ticket.observacionTecnico} compact />}
                    <PagoDelCliente orden={ticket} tamano="compacto" avisarFalta={!isTecnico} />
                  </div>
                </td>
                <td className="px-3 py-3 whitespace-normal align-middle">
                  <div className="flex items-center h-full min-h-[2rem]">
                    {ticket.cedula && !isTecnico ? (
                      <a
                        href={buildSmartOltUrl(ticket.cedula, ticket.tipoDocumento)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Buscar cliente en SmartOLT"
                        aria-label={`Buscar cédula ${ticket.cedula} en SmartOLT`}
                        className="group inline-flex items-center gap-1 underline-offset-2 hover:underline focus-visible:underline hover:text-sky-700 dark:hover:text-sky-400 focus-visible:text-sky-700 dark:focus-visible:text-sky-400"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span>{renderCedulaConSaltos(formatCedula(ticket.cedula, ticket.tipoDocumento))}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity" aria-hidden="true" />
                      </a>
                    ) : renderCedulaConSaltos(formatCedula(ticket.cedula, ticket.tipoDocumento))}
                  </div>
                </td>
                <td className="px-3 py-3 whitespace-normal leading-tight align-middle">
                  <div className="flex items-center h-full min-h-[2rem]"><span className="line-clamp-2" title={ticket.direccion}>{ticket.direccion}</span></div>
                </td>
                <td className="px-3 py-3 whitespace-normal leading-tight font-medium align-middle">
                  <div className="flex flex-col items-start justify-center h-full min-h-[2rem] gap-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className={`inline-block text-etiqueta font-black px-1.5 py-0.5 rounded ${tipoEstilo.badge}`}>{oracion(ticket.tipoTrabajo)}</span>
                      <InsigniaVentaTecnico ticket={ticket} paraTecnico={isTecnico} />
                      {!isTecnico && <InsigniaGarantia ticket={ticket} />}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {fallaVisible(ticket)}
                      {instalacionSinUbicacion(ticket) && (
                        canEditTickets ? (
                          <button type="button" onClick={() => onPegarUbicacion(ticket)} title="Sin ubicación: copia el enlace y haz clic para guardarlo" aria-label="Sin ubicación: pegar el enlace de ubicación" className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full border border-amber-300 dark:border-amber-800 bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-colors">
                            <MapPinOff className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        ) : (
                          <span role="img" title="Sin ubicación" aria-label="Sin ubicación" className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full border border-amber-300 dark:border-amber-800 bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300">
                            <MapPinOff className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                        )
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-2 py-3 text-center align-middle">
                  <div className="flex flex-col items-center justify-center h-full min-h-[2rem] gap-1">
                    {ticket.tecnico && (
                      <NombreTecnico corto nombre={ticket.tecnico} getTecnicoColor={getTecnicoColor} />
                    )}
                    {!isTecnico && <EtiquetaViaje ticket={ticket} ahora={ahora} />}
                  </div>
                </td>
                <td className="px-2 py-3 text-center align-middle">
                  <div className="flex flex-col items-center justify-center h-full min-h-[2rem] gap-0.5">
                    <span className={`inline-flex items-center justify-center whitespace-nowrap px-3 py-1 text-etiqueta font-black rounded-full leading-tight text-center ${getEstadoPastel(ticket.estado)}`}>{oracion(ticket.estado)}</span>
                    {isTecnico && <FaltaPorCompletar ticket={ticket} />}
                    {cerrada && (
                      <span className="text-etiqueta font-medium text-muted-foreground leading-tight">
                        {fechaCierreTexto(ticket)}{archivada && ' · Archivada'}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-1.5 py-2 text-center align-middle">
                  <div className="flex flex-wrap items-center justify-center h-full min-h-[2rem] gap-1">
                    {archivada ? (
                      // Una orden archivada ya no se trabaja: solo se consulta (el ojo junto al nombre abre su detalle).
                      <span className="text-etiqueta text-muted-foreground font-bold" title="Archivada por el cierre del día: solo consulta">-</span>
                    ) : isTecnico ? (
                      <>
                        <button onClick={() => onCopyWhatsApp(ticket)} disabled={sinPlantilla} aria-label={sinPlantilla ? `Copiar plantilla de la orden ${ticket.codigo || ticket.id}: no disponible, falta la plantilla de la promotora` : `Copiar plantilla WhatsApp de orden ${ticket.codigo || ticket.id}`} className="p-1 text-green-700 dark:text-green-500 bg-green-100 dark:bg-green-900/30 hover:bg-green-200 dark:hover:bg-green-900/50 rounded-campo transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-green-100 dark:disabled:hover:bg-green-900/30" title={sinPlantilla ? TEXTO_SIN_PLANTILLA : 'Copiar plantilla WhatsApp'}><MessageCircle className="w-3.5 h-3.5" /></button>
                        {enlaceNavegacion && (
                          <a href={enlaceNavegacion} target="_blank" rel="noopener noreferrer" aria-label={`Cómo llegar a la orden ${ticket.codigo || ticket.id}`} title="Cómo llegar" className="p-1 text-sky-700 dark:text-sky-400 bg-sky-100 dark:bg-sky-900/30 hover:bg-sky-200 dark:hover:bg-sky-900/50 rounded transition-colors"><Navigation className="w-3.5 h-3.5" /></a>
                        )}
                        {ticket.estado === 'PENDIENTE' ? (
                          <button onClick={() => onPreFinalizar(ticket)} aria-label={`${conBorrador?.has(String(ticket.id)) ? 'Continuar el borrador de' : 'Pre-finalizar'} orden ${ticket.codigo || ticket.id}`} className={`p-1 text-black bg-amber-500 hover:bg-amber-400 rounded-campo font-bold transition-colors ${conBorrador?.has(String(ticket.id)) ? 'ring-2 ring-offset-1 ring-amber-300 dark:ring-offset-zinc-900' : ''}`} title={conBorrador?.has(String(ticket.id)) ? 'Continuar borrador guardado' : 'Pre-finalizar orden'}><ClipboardCheck className="w-3.5 h-3.5" /></button>
                        ) : onRegistrarPago && pendienteDelTecnico(ticket) ? (
                          <button onClick={() => onRegistrarPago(ticket.id)} aria-label={`${pendienteDelTecnico(ticket) === PENDIENTE_PAGO ? 'Registrar el pago' : 'Subir los detalles'} de la orden ${ticket.codigo || ticket.id}`} className="p-1 text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/30 hover:bg-emerald-200 dark:hover:bg-emerald-900/50 rounded-campo font-bold transition-colors" title={pendienteDelTecnico(ticket) === PENDIENTE_PAGO ? 'Registrar el pago del cliente' : 'Subir los detalles de la orden (fotos)'}>{pendienteDelTecnico(ticket) === PENDIENTE_PAGO ? <Banknote className="w-3.5 h-3.5" aria-hidden="true" /> : <Camera className="w-3.5 h-3.5" aria-hidden="true" />}</button>
                        ) : ticket.estado === 'PRE-FINALIZADO' ? (
                          <span className="p-1 text-amber-600 dark:text-amber-400 bg-amber-100 dark:bg-amber-950/40 rounded" title="Pre-finalizada: esperando aprobación de administración"><Clock className="w-3.5 h-3.5" /></span>
                        ) : onCorregirFotos && puedeCorregirDetalles(ticket) ? (
                          <button onClick={() => onCorregirFotos(ticket)} aria-label={`Corregir las fotos de la orden ${ticket.codigo || ticket.id}`} className="p-1 text-card-foreground bg-secondary hover:bg-accent rounded-campo transition-colors" title="Corregir las fotos de la orden"><Camera className="w-3.5 h-3.5" aria-hidden="true" /></button>
                        ) : null}
                        {/* Escalar a infraestructura desde el técnico: desactivado por ahora (solo la oficina escala). Para reactivarlo, quitar este
                            comentario, pasar onEscalar también al técnico en App.jsx y volver a permitir la clave 'infraestructura' en las reglas.
                        {onEscalar && puedeEscalar(ticket) && (
                          <button onClick={() => onEscalar(ticket)} aria-label={`Escalar la orden ${ticket.codigo || ticket.id} a infraestructura`} className="p-1 text-orange-700 dark:text-orange-400 bg-orange-100 dark:bg-orange-900/30 hover:bg-orange-200 dark:hover:bg-orange-900/50 rounded-campo transition-colors" title="Escalar a infraestructura"><HardHat className="w-3.5 h-3.5" /></button>
                        )}
                        */}
                      </>
                    ) : soloLectura ? (
                      <button type="button" onClick={() => onVerHistorial(ticket)} aria-label={`Historial de la orden ${ticket.codigo || ticket.id}`} title="Historial" className="p-1 text-card-foreground bg-secondary hover:bg-accent rounded-campo transition-colors"><History className="w-3.5 h-3.5" aria-hidden="true" /></button>
                    ) : (
                      <>
                        <button onClick={() => onCopyWhatsApp(ticket)} disabled={sinPlantilla} aria-label={sinPlantilla ? `Copiar plantilla de la orden ${ticket.codigo || ticket.id}: no disponible, falta la plantilla de la promotora` : `Copiar plantilla WhatsApp de orden ${ticket.codigo || ticket.id}`} className="p-1 text-green-700 dark:text-green-500 bg-green-100 dark:bg-green-900/30 hover:bg-green-200 dark:hover:bg-green-900/50 rounded-campo transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-green-100 dark:disabled:hover:bg-green-900/30" title={sinPlantilla ? TEXTO_SIN_PLANTILLA : 'Copiar plantilla WhatsApp (marca como enviada)'}><MessageCircle className="w-3.5 h-3.5" /></button>
                        {canEditTickets ? (
                          <>
                            {ticket.estado === 'PENDIENTE' && !enInfraestructura(ticket) && (
                              <button onClick={() => onFinalizar(ticket)} aria-label={`Finalizar orden ${ticket.codigo || ticket.id}`} className="p-1 text-white bg-emerald-700 hover:bg-emerald-600 rounded-campo transition-colors" title="Finalizar orden"><ClipboardCheck className="w-3.5 h-3.5" /></button>
                            )}
                            {ticket.estado === 'PRE-FINALIZADO' && (
                              <button onClick={() => onAprobarFinalizar(ticket)} aria-label={`Aprobar y finalizar orden ${ticket.codigo || ticket.id}`} className="p-1 text-blue-700 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/30 hover:bg-blue-200 dark:hover:bg-blue-900/50 rounded-campo transition-colors" title="Aprobar y Finalizar orden"><CheckCheck className="w-3.5 h-3.5" /></button>
                            )}
                            <RowMenu
                              label={`Más acciones de orden ${ticket.codigo || ticket.id}`}
                              items={[
                                ...(onEscalar && puedeEscalar(ticket) ? [{ label: 'Escalar a infraestructura', icon: HardHat, onClick: () => onEscalar(ticket) }] : []),
                                { label: 'Editar', icon: Edit, onClick: () => onEdit(ticket) },
                                { label: 'Historial', icon: History, onClick: () => onVerHistorial(ticket) },
                                ...(ticket.estado !== 'CANCELADO' ? [{ label: 'Cancelar orden', icon: Ban, danger: true, onClick: () => onCancelar(ticket) }] : []),
                              ]}
                            />
                          </>
                        ) : (
                          <span className="text-etiqueta text-muted-foreground font-bold">-</span>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>,
              devolucionAbierta(ticket) && (
                <tr key={`devolucion-${ticket._clave || ticket.id}`} className="border-b border-border">
                  <td colSpan={COLUMNAS} className="px-3 pb-3 pt-0 pl-[8%]">
                    <DetalleDevolucion ticket={ticket} id={`devolucion-${ticket.id}`} />
                  </td>
                </tr>
              ),
              consultaAbierta(ticket) && (
                <tr key={`consulta-${ticket._clave || ticket.id}`} className="border-b border-border">
                  <td colSpan={COLUMNAS} className="px-3 pb-3 pt-0 pl-[8%]">
                    <DetalleConsultaCobro ticket={ticket} id={`consulta-${ticket.id}`} onResponder={onResponderCobro} />
                  </td>
                </tr>
              ),
              infraAbierta(ticket) && (
                <tr key={`infra-${ticket._clave || ticket.id}`} className="border-b border-border">
                  <td colSpan={COLUMNAS} className="px-3 pb-3 pt-0 pl-[8%]">
                    <DetalleInfraestructura ticket={ticket} id={`infra-${ticket.id}`} onResolver={canEditTickets ? onResolverInfra : undefined} />
                  </td>
                </tr>
              )
            ];
          })}
          {filteredTickets.length === 0 && (
            <tr>
              <td colSpan={COLUMNAS} className="px-4">
                {isTecnico && !hasAnyTickets ? (
                  <EstadoVacio icono={Wrench} titulo="No tienes asignaciones en este momento">Cuando te asignen una orden, aparecerá aquí.</EstadoVacio>
                ) : isTecnico ? (
                  <EstadoVacio icono={SearchX} titulo="Ninguna asignación coincide">Quita los filtros para ver todas.</EstadoVacio>
                ) : (
                  <EstadoVacio icono={SearchX} titulo="Ninguna orden activa coincide">Quita los filtros para ver todas, o crea una con Nuevo.</EstadoVacio>
                )}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
