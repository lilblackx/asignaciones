import { useSoloLectura } from '../../utils/contextoSoloLectura';
import { useRecibosDeCaja } from '../../hooks/useCaja';
import { ALMACEN_RECIBE_EQUIPOS, CAJA_ACTIVA } from '../../constants';
import { useRecibosAlmacen } from '../../hooks/useRecibosAlmacen';
import { useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, RefreshCw } from 'lucide-react';
import Modal, { CENTRADO_AMPLIO, PANEL_COMPLETO } from '../Modal';
import EncabezadoModulo from '../EncabezadoModulo';
import SelectMenu from '../SelectMenu';
import AvisoHistorial from '../modals/reports/AvisoHistorial';
import ConfirmModal from '../modals/ConfirmModal';
import DetalleOrdenFinanzas from '../finanzas/DetalleOrdenFinanzas';
import DetalleOrdenModal from '../modals/DetalleOrdenModal';
import FilaRevision from './FilaRevision';
import RegistrarPagoOficinaModal from './RegistrarPagoOficinaModal';
import ResumenCifras from '../finanzas/ResumenCifras';
import { CHIP, SELECTOR, TARJETA, TEXTO_SUAVE, TITULO_SECCION } from '../finanzas/estilos';
import { DIAS_POR_PAGAR, corteTodaviaNoLlega, textoFechaCorte, SIN_TECNICO, agruparOrdenes, claveOrden, dolares, ordenesPagables, rangoDeLectura, rangoPagable, rangoPorRevisar } from '../../utils/finanzas';
import { ESTADOS_REVISION, ETIQUETA_REVISION, aprobarPendientes, armarRevision, filtrarPorBusqueda, garantiasPorResolver, itemsParaRevisar, motivoSinAlmacen, motivoSinCaja, motivoSinPago, resumenRevision, revisar } from '../../utils/revisionPagos';
import { faltaElPago } from '../../utils/pagoCliente';
import { normalizarFormasPago } from '../../utils/formasPago';
import { leerResumenDePago, registrarPagoPorAdmin } from '../../lib/pagosOrdenes';
import { PERIODOS, diaLegible, etiquetaRango, rangoDe } from '../../utils/periodoReporte';
import { todasLasOrdenes } from '../../utils/gestionTecnicos';
import { diaDe } from '../../utils/totalesMes';
import { useRevisionPagos } from '../../hooks/useRevisionPagos';
import { faltanCierres, useCargarHastaCubrir } from '../../hooks/useCargarHastaCubrir';
import { useTasaDolar } from '../../hooks/useTasaDolar';
import BarraFiltros from '../BarraFiltros';
import Boton from '../Boton';
import Aviso, { AvisosAgrupados } from '../Aviso';
import EstadoVacio from '../EstadoVacio';
import { legible } from '../../utils/nombreTecnico';
import Buscador from '../Buscador';
import CampoFiltros from '../CampoFiltros';
import { SELECTOR_BARRA } from '../estilos';
import { useEsCelular } from '../../hooks/useEsCelular';

// `enPagina`: el mismo contenido como página dentro del marco del administrador (sin ventana ni barra negra propia: el título y el menú los pone la pantalla que la contiene).
// Revisión de órdenes (solo ADMIN): la barrera entre las órdenes y Finanzas. Aquí un administrador revisa lo que se va a pagar y solo lo que aprueba llega a Finanzas. Lo ya pagado no
// aparece. Respeta la misma fecha de corte de Finanzas (lo anterior no se cuenta). Las correcciones de técnico y de concepto valen para Finanzas aunque la orden esté en un cierre.

// Lo que no se aprueba de golpe: las que necesitan una corrección (sin técnico o sin concepto) y las escaladas a infraestructura, que se aprueban una por una.
function textoOmitidas(omitidas, verbo) {
  const escaladas = omitidas.filter((o) => o.escalada).length;
  const sinPago = omitidas.filter((o) => o.sinPago).length;
  const sinDetalles = omitidas.filter((o) => o.sinDetalles).length;
  const sinCaja = omitidas.filter((o) => o.sinCaja).length;
  const sinAlmacen = omitidas.filter((o) => o.sinAlmacen).length;
  const otras = omitidas.length - escaladas - sinPago - sinDetalles - sinCaja - sinAlmacen;
  const partes = [
    sinPago > 0 && `${sinPago} ${sinPago === 1 ? 'espera' : 'esperan'} el pago del cliente (lo registra el técnico o lo registras tú)`,
    sinCaja > 0 && `${sinCaja} ${sinCaja === 1 ? 'está pendiente' : 'están pendientes'} por aprobación de caja (Caja tiene que recibir el efectivo)`,
    sinAlmacen > 0 && `${sinAlmacen} ${sinAlmacen === 1 ? 'está pendiente' : 'están pendientes'} por aprobación de almacén (Almacén tiene que recibir el equipo)`,
    sinDetalles > 0 && `${sinDetalles} ${sinDetalles === 1 ? 'espera' : 'esperan'} los detalles de la orden (fotos del técnico; si no los van a subir, apruébalas una por una con "Aprobar sin detalles" y un motivo)`,
    otras > 0 && `${otras} ${verbo} una corrección primero (sin técnico o sin concepto)`,
    escaladas > 0 && `${escaladas} ${escaladas === 1 ? 'está escalada' : 'están escaladas'} a infraestructura y se ${escaladas === 1 ? 'aprueba' : 'aprueban'} una por una`,
  ].filter(Boolean);
  return partes.length > 0 ? ` ${partes.join('; ')}.` : '';
}

export default function RevisionPagosModal({ technicians, tickets, reports, hasMoreReports, isLoadingReports, onLoadMoreReports, onActualizar, usuario, firebaseUser, formasPago = null, setToastMsg, onClose, enPagina = false }) {
  const soloLectura = useSoloLectura();
  const celular = useEsCelular();
  // Abre en "Pendientes": las órdenes de los últimos 35 días (con tope en el corte), para que ninguna quede sin revisar por no haber elegido fechas.
  const [periodo, setPeriodo] = useState('POR_REVISAR');
  const [hoy] = useState(() => diaDe(Date.now()));
  const [personalizado, setPersonalizado] = useState(() => ({ desde: rangoDe('7_DIAS').desde, hasta: hoy }));
  const [tecnico, setTecnico] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('PENDIENTE');
  const [detalle, setDetalle] = useState(null);
  // La orden abierta en el Detalle de la orden completo (desde el detalle de pago de Revisión).
  const [detalleCompleto, setDetalleCompleto] = useState(null);
  const [aprobando, setAprobando] = useState(null);
  // La orden a la que el administrador le registra el pago a nombre del técnico, y los pagos ya leídos de las órdenes que lo esperaban (id de la orden -> pago, o null si no hay).
  const [registrandoPago, setRegistrandoPago] = useState(null);
  const [pagosLeidos, setPagosLeidos] = useState({});

  const rango = useMemo(() => (periodo === 'POR_REVISAR' ? rangoPorRevisar(Date.parse(`${hoy}T12:00:00-04:00`)) : rangoDe(periodo, personalizado)), [periodo, personalizado, hoy]);
  const rangoRevision = useMemo(() => rangoPagable(rango), [rango]);
  // Lo que se lee de Firestore no cambia al pasar entre Pendientes, Hoy, 7 días y Este mes (cada cambio costaría releer todas las revisiones de la ventana): el periodo se filtra aquí, en pantalla.
  const rangoLectura = useMemo(() => rangoDeLectura(rango, Date.parse(`${hoy}T12:00:00-04:00`)), [rango, hoy]);
  const datos = useRevisionPagos({ firebaseUser, activo: true, rango: rangoLectura, setToastMsg });
  // Hay que ver todas las órdenes del periodo elegido: se cargan los cierres anteriores hasta cubrir su primer día. El aviso para cargarlos solo sale si todavía faltan.
  useCargarHastaCubrir({ activo: true, reportes: reports, hayMas: hasMoreReports, cargando: isLoadingReports, onCargarMas: onLoadMoreReports, desdeDia: rango.desde });
  const faltan = faltanCierres(reports, hasMoreReports, rango.desde);
  const bcv = useTasaDolar();
  const tasa = bcv.tasa;

  const ordenes = useMemo(() => todasLasOrdenes(tickets, reports), [tickets, reports]);
  const nombresTecnicos = useMemo(() => (technicians || []).map((t) => t.name).filter(Boolean).sort(), [technicians]);

  // Todo lo que se revisa (sin lo ya pagado), con su estado. El filtro de técnico se aplica al técnico efectivo (el corregido, si lo hay).
  const sinPagoLeido = useMemo(
    () => revisar(itemsParaRevisar({ ordenes, rango: rangoRevision, rangoElegido: rango, registros: datos.registros, tiposMudanza: datos.tiposMudanza, tarifas: datos.tarifas }), datos.revisiones).filter((i) => !datos.idsPagadas.has(i.clave)),
    [ordenes, rangoRevision, rango, datos.registros, datos.tiposMudanza, datos.tarifas, datos.revisiones, datos.idsPagadas],
  );
  // Las órdenes que esperan el pago: si la oficina ya lo registró y la orden está archivada en un Cierre, su copia no lo trae; se lee del pago guardado (una lectura por orden que lo espera, una sola vez).
  const idsSinPago = useMemo(() => sinPagoLeido.filter((i) => i.orden?.id && faltaElPago(i.orden)).map((i) => String(i.orden.id)), [sinPagoLeido]);
  useEffect(() => {
    const nuevos = idsSinPago.filter((id) => !(id in pagosLeidos)).slice(0, 60);
    if (nuevos.length === 0) return undefined;
    let vigente = true;
    Promise.all(nuevos.map((id) => leerResumenDePago(id).then((r) => [id, r]).catch(() => [id, null]))).then((pares) => {
      if (vigente) setPagosLeidos((previos) => ({ ...previos, ...Object.fromEntries(pares) }));
    });
    return () => { vigente = false; };
  }, [idsSinPago, pagosLeidos]);
  // Las recepciones de Caja de lo que se está revisando: una orden se paga y se recibe después de su día, así que basta con las anotadas desde el primer día de la ventana.
  // Con Caja apagada no se leen sus recepciones.
  const caja = useRecibosDeCaja(firebaseUser, CAJA_ACTIVA ? Date.parse(`${rangoLectura.desde}T00:00:00-04:00`) : NaN);
  const almacen = useRecibosAlmacen(firebaseUser, ALMACEN_RECIBE_EQUIPOS ? Date.parse(`${rangoLectura.desde}T00:00:00-04:00`) : NaN);
  const todos = useMemo(
    () => sinPagoLeido.map((i) => {
      const conPago = pagosLeidos[String(i.orden?.id)] && !i.orden.pagoCliente ? { ...i, orden: { ...i.orden, pagoCliente: pagosLeidos[String(i.orden.id)] } } : i;
      return { ...conPago, caja: caja.mapa[String(conPago.orden?.id)] || null, almacen: almacen.mapa[String(conPago.orden?.id)] || null };
    }),
    [sinPagoLeido, pagosLeidos, caja.mapa, almacen.mapa],
  );
  const esperanCaja = useMemo(() => todos.filter((i) => (!tecnico || i.tecnico === tecnico) && !motivoSinPago(i) && motivoSinCaja(i) && (i.estadoRevision === 'PENDIENTE' || i.estadoRevision === 'RETENIDA')), [todos, tecnico]);
  const esperanAlmacen = useMemo(() => todos.filter((i) => (!tecnico || i.tecnico === tecnico) && motivoSinAlmacen(i) && (i.estadoRevision === 'PENDIENTE' || i.estadoRevision === 'RETENIDA')), [todos, tecnico]);
  // La búsqueda recorta lo mismo que el técnico: las cifras de arriba y los botones de aprobar valen para lo que se busca.
  const delTecnico = useMemo(() => filtrarPorBusqueda(todos.filter((i) => !tecnico || i.tecnico === tecnico), busqueda), [todos, tecnico, busqueda]);
  const buscando = busqueda.trim() !== '';
  // Una orden con descuento no se paga como orden a nadie: solo mueve ese monto de un técnico a otro (se ve en su fila).
  const precio = (i) => (i.concepto && !(i.descuento > 0) ? datos.tarifas[i.concepto] || 0 : 0);
  const resumen = useMemo(() => resumenRevision(delTecnico, precio), [delTecnico, datos.tarifas]); // eslint-disable-line react-hooks/exhaustive-deps
  // Garantías de otro técnico que esperan decisión: no se pueden aprobar hasta decidir si se descuenta de la orden original.
  const porResolver = useMemo(() => garantiasPorResolver(delTecnico), [delTecnico]);
  // Lo escalado a infraestructura que espera revisión: tiene su alerta en la fila y se aprueba una por una.
  const escaladasPendientes = useMemo(() => delTecnico.filter((i) => i.escalada && i.estadoRevision === 'PENDIENTE'), [delTecnico]);
  // Las que esperan el pago del cliente (lo registra el técnico o la oficina por él): no se pueden aprobar todavía.
  const esperanPago = useMemo(() => delTecnico.filter((i) => motivoSinPago(i) && (i.estadoRevision === 'PENDIENTE' || i.estadoRevision === 'RETENIDA')), [delTecnico]);
  const tecnicosSinPago = useMemo(() => [...new Set(esperanPago.map((i) => i.orden.tecnico || i.tecnico).filter(Boolean))], [esperanPago]);

  // La original de una garantía se busca entre todas las órdenes; su técnico es el efectivo en la revisión (el corregido, si lo hay) y su precio, lo que paga el tabulador por ella.
  const tecnicoDe = (o) => datos.revisiones[claveOrden(o)]?.tecnicoCorregido || o.tecnico;
  const porClave = useMemo(() => new Map(ordenes.map((o) => [claveOrden(o), o])), [ordenes]);
  const precioOrigen = (id) => {
    const o = porClave.get(id);
    if (!o) return null;
    const [pagable] = ordenesPagables([o], { desde: '0000-01-01', hasta: '9999-12-31' }, { tarifas: datos.tarifas });
    const concepto = datos.revisiones[id]?.conceptoCorregido || pagable?.concepto || (/INSTAL/i.test(o.tipoTrabajo || '') ? 'INSTALACION' : null);
    return concepto ? datos.tarifas[concepto] || 0 : null;
  };
  const visibles = useMemo(() => delTecnico.filter((i) => filtroEstado === 'TODAS' || i.estadoRevision === filtroEstado), [delTecnico, filtroEstado]);

  // Una sección por técnico (el efectivo), con los sin técnico al final.
  const secciones = useMemo(() => {
    const mapa = new Map();
    for (const i of visibles) {
      if (!mapa.has(i.tecnico)) mapa.set(i.tecnico, []);
      mapa.get(i.tecnico).push(i);
    }
    return [...mapa.entries()].sort(([a], [b]) => (a === SIN_TECNICO) - (b === SIN_TECNICO) || a.localeCompare(b));
  }, [visibles]);

  const accion = async (item, que, extra) => {
    const ahora = Date.now();
    const opciones = { por: usuario, ahora, ...extra };
    if (que === 'CORREGIR') {
      // Una orden aprobada vuelve a pendiente al corregirla, para aprobar lo corregido.
      const r = armarRevision(item, 'PENDIENTE', { ...opciones, correccion: extra.correccion });
      if (r.error) return r.error;
      return (await datos.guardar([r], 'Corrección guardada: queda pendiente para aprobarla.')) === true;
    }
    if (que === 'GARANTIA') {
      // La decisión de la garantía se guarda aparte de aprobar: la orden queda pendiente (resuelta) para aprobarla después; si estaba aprobada, vuelve a pendiente.
      const g = armarRevision(item, 'PENDIENTE', { ...opciones, garantia: extra.garantia });
      if (g.error) return g.error;
      return (await datos.guardar([g], 'Decisión de la garantía guardada: ya se puede aprobar la orden.')) === true;
    }
    const r = armarRevision(item, que === 'APROBAR' ? 'APROBAR' : que, opciones);
    if (r.error) return r.error;
    return (await datos.guardar([r], que === 'APROBAR' ? (r.ajustes.length > 0 ? `Orden aprobada: el descuento y el bono (${dolares(item.descuento)}) ya los ve Finanzas y se avisó a los dos técnicos.` : 'Orden aprobada: ya puede verla Finanzas.') : que === 'RETENER' ? 'Orden retenida.' : 'Orden excluida.')) === true;
  };
  // El administrador registra el pago por el técnico: se guarda y la orden queda lista para aprobarse (el pago leído se actualiza al instante).
  const registrarPago = async (item, { valor = null, nota = '', pagaDespues = false, fotos = [] }) => {
    try {
      const r = await registrarPagoPorAdmin(item.orden, { valor, nota, pagaDespues, fotos }, { por: usuario });
      if (r.repetida) return r;
      setPagosLeidos((previos) => ({ ...previos, [String(item.orden.id)]: r.resumen }));
      setToastMsg?.({ type: 'success', text: pagaDespues ? 'Queda anotado que el cliente paga después: la orden ya se puede aprobar.' : 'Pago registrado a nombre del técnico: la orden ya se puede aprobar.' });
      return { ok: true };
    } catch (error) {
      console.error('No se pudo registrar el pago por el técnico:', error);
      return { error: 'No se pudo guardar el pago. Revisa tu conexión e intenta de nuevo.' };
    }
  };
  const confirmarAprobacion = async () => {
    const { documentos } = aprobando;
    if (documentos.length > 0) await datos.guardar(documentos, `${documentos.length} ${documentos.length === 1 ? 'orden aprobada' : 'órdenes aprobadas'}: ya las ve Finanzas.`);
    setAprobando(null);
  };
  const prepararAprobacion = (lista, titulo) => {
    const r = aprobarPendientes(lista, { por: usuario, ahora: Date.now() });
    setAprobando({ ...r, titulo });
  };

  const copiar = async (texto, mensaje) => {
    try {
      await navigator.clipboard.writeText(texto);
      setToastMsg?.({ type: 'success', text: mensaje });
      return true;
    } catch {
      setToastMsg?.({ type: 'error', text: 'No se pudo copiar.' });
      return false;
    }
  };

  const periodos = [['POR_REVISAR', 'Pendientes'], ...PERIODOS];
  const filtros = {
    periodos,
    periodo,
    onPeriodo: setPeriodo,
    rango: { desde: personalizado.desde, hasta: personalizado.hasta, onDesde: (v) => setPersonalizado({ ...personalizado, desde: v }), onHasta: (v) => setPersonalizado({ ...personalizado, hasta: v }), maximo: hoy, grande: true },
    selector: <SelectMenu id="revision-tecnico" ariaLabel="Técnico" className={SELECTOR} value={tecnico} onChange={setTecnico} items={[{ value: '', label: 'Todos los técnicos' }, ...nombresTecnicos.map((t) => ({ value: t, label: legible(t) }))]} />,
  };
  const actualizar = onActualizar && (
    <Boton variante="secundario" tamano="normal" className="max-sm:px-0 max-sm:w-11 max-sm:shrink-0" type="button" onClick={onActualizar} disabled={isLoadingReports} aria-label="Actualizar"><RefreshCw className={`w-4 h-4 ${isLoadingReports ? 'animate-spin' : ''}`} aria-hidden="true" /> <span className="max-sm:hidden">Actualizar</span></Boton>
  );

  const marco = (hijos) => (enPagina ? <>{hijos}</> : <Modal onClose={onClose} completa>{hijos}</Modal>);

  return marco(
    <>
      <div className={enPagina ? 'w-full flex flex-col' : `bg-card rounded-card shadow-2xl w-full max-w-6xl max-h-[92dvh] overflow-hidden border border-border flex flex-col ${PANEL_COMPLETO}`}>
        {!enPagina && <EncabezadoModulo Icono={ClipboardCheck} titulo="Revisión de órdenes" onClose={onClose} />}

        <div className={enPagina ? 'flex-1 min-w-0 bg-fondo px-4 sm:px-6 py-4 space-y-4 text-sm max-w-[1400px] mx-auto w-full' : `flex-1 min-w-0 overflow-y-auto bg-fondo px-4 sm:px-6 py-4 space-y-4 text-sm ${CENTRADO_AMPLIO}`}>
          <p className={`${TEXTO_SUAVE} max-sm:hidden`}>Aquí se revisa lo que va a llegar a Finanzas: solo lo que apruebes se podrá pagar. Lo ya pagado no aparece.{corteTodaviaNoLlega() ? ` Comienza a contar a partir del ${textoFechaCorte()}.` : ''}</p>

          {/* En celular periodo y técnico van tras un solo campo, igual al buscador; Actualizar pasa junto al título de la lista. */}
          {celular
            ? <CampoFiltros className={`${SELECTOR_BARRA} w-full`} resumen={`${periodos.find(([id]) => id === periodo)?.[1] ?? ''} · ${tecnico ? legible(tecnico) : 'Todos'}`}><BarraFiltros {...filtros} /></CampoFiltros>
            : <BarraFiltros {...filtros} acciones={actualizar} />}

          <Buscador valor={busqueda} onCambiar={setBusqueda} etiqueta="Buscar por código, cliente, cédula o técnico" placeholder="Código, cliente, cédula o técnico" autoComplete="off" />

          {periodo === 'POR_REVISAR' && (
            <p role="status" className={`${TEXTO_SUAVE} max-sm:hidden rounded-campo border border-input bg-muted px-4 py-3`}>
              Pendientes muestra las órdenes de los últimos {DIAS_POR_PAGAR} días (del {diaLegible(rango.desde)} al {diaLegible(rango.hasta)}). Para algo anterior, elige un Rango.
            </p>
          )}

          <ResumenCifras
            items={ESTADOS_REVISION.map((e) => ({ clave: e, etiqueta: e === 'PENDIENTE' ? 'Pendientes' : `${ETIQUETA_REVISION[e]}s`, valor: resumen[e].cantidad, detalle: dolares(resumen[e].total) }))}
            elegida={filtroEstado}
            variante={celular ? 'botones' : 'tarjetas'}
            onElegir={(e) => setFiltroEstado((actual) => (actual === e ? 'TODAS' : e))}
          />

          <AvisosAgrupados total={[porResolver, esperanPago, esperanCaja, esperanAlmacen, escaladasPendientes].filter((a) => a.length > 0).length}>
            {esperanCaja.length > 0 && (
              <Aviso
                plegable
                titulo={`${esperanCaja.length} ${esperanCaja.length === 1 ? 'orden pendiente' : 'órdenes pendientes'} por aprobación de caja`}
                codigos={esperanCaja.map((i) => i.orden.codigo || 'S/C')}
                onElegirCodigo={setBusqueda}
              >
                El cliente pagó en efectivo: no se {esperanCaja.length === 1 ? 'puede' : 'pueden'} aprobar hasta que Caja reciba ese dinero.
              </Aviso>
            )}
            {esperanAlmacen.length > 0 && (
              <Aviso
                plegable
                titulo={`${esperanAlmacen.length} ${esperanAlmacen.length === 1 ? 'orden pendiente' : 'órdenes pendientes'} por aprobación de almacén`}
                codigos={esperanAlmacen.map((i) => i.orden.codigo || 'S/C')}
                onElegirCodigo={setBusqueda}
              >
                Llevan un equipo por entregar: no se {esperanAlmacen.length === 1 ? 'puede' : 'pueden'} aprobar hasta que Almacén lo reciba.
              </Aviso>
            )}
            {porResolver.length > 0 && (
              <Aviso
                plegable
                titulo={`${porResolver.length} ${porResolver.length === 1 ? 'garantía de otro técnico espera' : 'garantías de otro técnico esperan'} tu decisión`}
                codigos={porResolver.map((i) => i.orden.codigo || 'S/C')}
                onElegirCodigo={setBusqueda}
              >
                Descuenta de la orden original o déjala sin descuento. No se pueden aprobar hasta decidir.
              </Aviso>
            )}

            {esperanPago.length > 0 && (
              <Aviso
                plegable
                titulo={`${esperanPago.length} ${esperanPago.length === 1 ? 'orden espera' : 'órdenes esperan'} el pago del cliente`}
                codigos={esperanPago.map((i) => i.orden.codigo || 'S/C')}
                onElegirCodigo={setBusqueda}
              >
                No se {esperanPago.length === 1 ? 'puede' : 'pueden'} aprobar todavía. Lo registra {tecnicosSinPago.length === 1 ? 'el técnico' : 'cada técnico'}{tecnicosSinPago.length > 0 ? ` (${tecnicosSinPago.slice(0, 3).join(', ')}${tecnicosSinPago.length > 3 ? '...' : ''})` : ''}; si no puede, usa "Registrar el pago" en la orden.
              </Aviso>
            )}

            {escaladasPendientes.length > 0 && (
              <Aviso
                plegable
                titulo={`${escaladasPendientes.length} ${escaladasPendientes.length === 1 ? 'orden escalada a infraestructura espera' : 'órdenes escaladas a infraestructura esperan'} tu revisión`}
                codigos={escaladasPendientes.map((i) => i.orden.codigo || 'S/C')}
                onElegirCodigo={setBusqueda}
              >
                Llevan la etiqueta Infraestructura y se aprueban una por una, no con el botón de aprobar todas.
              </Aviso>
            )}
          </AvisosAgrupados>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className={`${TEXTO_SUAVE} max-sm:hidden`}>Pulsa una cifra para ver esas órdenes; vuelve a pulsarla para verlas todas.</p>
            {!soloLectura && resumen.PENDIENTE.cantidad > 0 && (
              <Boton variante="principal" tamano="normal" type="button" onClick={() => prepararAprobacion(delTecnico, buscando ? 'las pendientes de la búsqueda' : 'todas las pendientes')} disabled={datos.ocupado}>{buscando ? 'Aprobar las pendientes de la búsqueda' : 'Aprobar todas las pendientes'} ({resumen.PENDIENTE.cantidad})</Boton>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <h2 className={TITULO_SECCION}>{filtroEstado === 'TODAS' ? 'Todas las órdenes' : filtroEstado === 'PENDIENTE' ? 'Pendientes de revisión' : `${ETIQUETA_REVISION[filtroEstado]}s`} · {etiquetaRango(rango)}</h2>
            {celular && actualizar}
          </div>
          {caja.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">No se pudo leer lo que recibió Caja: las órdenes en efectivo aparecen como pendientes. Recarga la página.</p>}
          {almacen.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">No se pudo leer lo que recibió Almacén: los cambios y retiros de equipo aparecen como pendientes. Recarga la página.</p>}
          {datos.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">No se pudieron leer algunos datos de la revisión. Recarga la página.</p>}

          {secciones.length === 0 && faltan && rangoRevision.desde <= rangoRevision.hasta ? (
            <EstadoVacio titulo="Faltan cierres de estas fechas">Hasta que se carguen no se sabe qué falta por revisar. Si no se cargan solos, usa el botón de abajo.</EstadoVacio>
          ) : secciones.length === 0 ? (
            <EstadoVacio titulo={rangoRevision.desde > rangoRevision.hasta ? 'Este periodo es anterior al corte' : buscando ? (delTecnico.length > 0 ? 'Lo que buscas está en otro estado' : 'Ninguna orden coincide con lo que buscas') : filtroEstado === 'PENDIENTE' ? 'No hay nada pendiente de revisar' : 'No hay órdenes con ese estado'}>
              {rangoRevision.desde > rangoRevision.hasta ? `Se cuenta a partir del ${textoFechaCorte()}.` : buscando ? (delTecnico.length > 0 ? 'Pulsa otra de las cifras de arriba para verlo.' : 'La búsqueda solo recorre el periodo y el técnico elegidos.') : 'En este periodo.'}
            </EstadoVacio>
          ) : secciones.map(([nombre, lista]) => {
            const pendientes = lista.filter((i) => i.estadoRevision === 'PENDIENTE');
            return (
              <section key={nombre} aria-label={legible(nombre)} className={`${TARJETA} p-4 space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="text-lg font-bold text-foreground">{nombre === SIN_TECNICO ? 'Sin técnico en la ficha' : legible(nombre)}</h3>
                    <span className={`${CHIP} bg-card border border-border dark:bg-secondary text-foreground`}>{lista.length} {lista.length === 1 ? 'orden' : 'órdenes'} · {dolares(lista.reduce((s, i) => s + precio(i), 0))}</span>
                  </div>
                  {!soloLectura && pendientes.length > 0 && nombre !== SIN_TECNICO && (
                    <Boton variante="secundario" tamano="normal" type="button" onClick={() => prepararAprobacion(lista, `las pendientes de ${nombre}`)} disabled={datos.ocupado}>Aprobar las {pendientes.length} pendientes</Boton>
                  )}
                </div>
                {agruparOrdenes(lista.map((i) => (i.concepto ? i : { ...i, concepto: 'AVERIA' })), { masNuevasPrimero: true }).map((g) => (
                  <div key={g.id}>
                    <h4 className="flex items-center justify-between gap-3 text-sm font-bold text-foreground pb-1 border-b border-input"><span>{g.titulo} · {g.items.length}</span></h4>
                    <ul className="divide-y divide-border">
                      {g.items.map((item) => (
                        <FilaRevision key={item.clave} item={lista.find((i) => i.clave === item.clave)} precio={precio(item)} tasa={tasa} tecnicos={nombresTecnicos} ocupado={datos.ocupado} onAccion={accion} onDeshacer={(i) => datos.deshacer(i)} ordenesBusqueda={ordenes} precioOrigen={precioOrigen} tecnicoDe={tecnicoDe} onVerOrden={setDetalle} onRegistrarPago={setRegistrandoPago} cierres={{ hayMas: hasMoreReports, cargando: isLoadingReports, onCargar: onLoadMoreReports }} />
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            );
          })}
          <AvisoHistorial hasMoreReports={faltan} isLoadingReports={isLoadingReports} onLoadMoreReports={onLoadMoreReports} />
        </div>
      </div>

      {registrandoPago && (
        <RegistrarPagoOficinaModal
          orden={registrandoPago.orden}
          cuentasEmpresa={normalizarFormasPago(formasPago)}
          onRegistrar={(valor, nota, fotos) => registrarPago(registrandoPago, { valor, nota, fotos })}
          onPagaDespues={({ nota }) => registrarPago(registrandoPago, { nota, pagaDespues: true })}
          onClose={() => setRegistrandoPago(null)}
        />
      )}
      {detalle && <DetalleOrdenFinanzas item={{ ...detalle, concepto: detalle.concepto || detalle.conceptoOriginal || 'AVERIA' }} tarifas={datos.tarifas} tasa={tasa} verTodoPago onVerCompleto={setDetalleCompleto} onClose={() => setDetalle(null)} />}
      {detalleCompleto && <DetalleOrdenModal ticket={detalleCompleto} verCobro verRevision onCopy={copiar} onClose={() => setDetalleCompleto(null)} zIndexClass="z-[80]" />}
      {aprobando && (
        <ConfirmModal
          color="blue"
          title={`¿Aprobar ${aprobando.titulo}?`}
          dato={aprobando.documentos.length > 0 ? `${aprobando.documentos.length} ${aprobando.documentos.length === 1 ? 'orden' : 'órdenes'}` : undefined}
          description={aprobando.documentos.length === 0
            ? `No hay nada que se pueda aprobar ahora.${textoOmitidas(aprobando.omitidas, 'necesitan')}`
            : `Se aprueban ${aprobando.documentos.length} ${aprobando.documentos.length === 1 ? 'orden' : 'órdenes'} y pasan a Finanzas.${textoOmitidas(aprobando.omitidas, 'quedan pendientes porque necesitan')}`}
          confirmLabel={aprobando.documentos.length === 0 ? 'Entendido' : 'Sí, aprobar'}
          processingLabel="Guardando..."
          onCancel={() => setAprobando(null)}
          onConfirm={confirmarAprobacion}
        />
      )}
    </>
  );
}
