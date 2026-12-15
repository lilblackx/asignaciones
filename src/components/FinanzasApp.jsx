import { useSoloLectura } from '../utils/contextoSoloLectura';
import { etiquetaRol } from '../constants';
import { useMemo, useState } from 'react';
import { Banknote, RefreshCw } from 'lucide-react';
import { useToast } from '../hooks/useToast';
import { useTema } from '../hooks/useTema';
import { useDatosAlmacen } from '../hooks/useDatosAlmacen';
import { faltanCierres, useCargarHastaCubrir } from '../hooks/useCargarHastaCubrir';
import { useFinanzas } from '../hooks/useFinanzas';
import { usePagosFinanzas } from '../hooks/usePagosOrdenes';
import { useAvisosOrdenPagada } from '../hooks/useAvisosOrdenPagada';
import { useCobrosFinanzas } from '../hooks/useCobrosClientes';
import { useTasaDolar } from '../hooks/useTasaDolar';
import { useTasasDolar } from '../hooks/useTasasDolar';
import { etiquetaDia, opcionElegida } from '../utils/tasasDolar';
import { todasLasOrdenes } from '../utils/gestionTecnicos';
import { rangoDe } from '../utils/periodoReporte';
import { diaDe } from '../utils/totalesMes';
import { claveOrden, corteTodaviaNoLlega, textoFechaCorte, pagosDelPeriodo, rangoPagable, rangoPorPagar, ordenesYaPagadas, resumenPagado, resumenPagos, totalesPagados } from '../utils/finanzas';
import { detalleDePagos } from '../utils/detallePagos';
import { avisoCorreoDePago } from '../utils/correoTecnico';
import { puede } from '../utils/permisos';
import { legible } from '../utils/nombreTecnico';
import { enviarPdfDePago } from '../lib/correoPago';
import { itemsParaRevisar, paraFinanzas, revisar } from '../utils/revisionPagos';
import { csvDeDocumento } from '../utils/csvReporte';
import { descargarCsv } from '../utils/exportarOrdenes';
import { exportarDocumento, nombreDeArchivo } from '../utils/exportarDocumento';
import { documentoPagoPromotores, documentoPagosClientes, documentoPagosDetallados, documentoPagosTecnicos, documentoResumenPagos } from '../utils/modelosReporte';
import { usePlanes } from '../hooks/usePlanes';
import { usePreciosPromotores } from '../hooks/usePreciosPromotores';
import { PRECIOS_PROMOTORES_VACIOS, TIPOS_CONTEO, finalizadasEnRango, instaladasPorPlan, montosPromotores } from '../utils/ventasPorPlan';
import TablaPorPlan from './TablaPorPlan';
import TabuladorPromotores from './finanzas/TabuladorPromotores';
import Toast from './Toast';
import EncabezadoSimple from './EncabezadoSimple';
import PieVersion from './PieVersion';
import BarraFinanzas, { AccionesFinanzas } from './finanzas/BarraFinanzas';
import { useEsCelular } from '../hooks/useEsCelular';
import AccionesEncabezado from './AccionesEncabezado';
import MenuExportar from './modals/reports/MenuExportar';
import TasaBcv from './finanzas/TasaBcv';
import TasaAManoModal from './finanzas/TasaAManoModal';
import TecnicosFinanzas from './finanzas/TecnicosFinanzas';
import TamanoLetra from './finanzas/TamanoLetra';
import { useTamanoLetra } from '../hooks/useTamanoLetra';
import ResumenPagado from './finanzas/ResumenPagado';
import PagosClientes from './finanzas/PagosClientes';
import TabuladorPrecios from './finanzas/TabuladorPrecios';
import TabuladorAdicionales from './finanzas/TabuladorAdicionales';
import Aviso from './Aviso';
import Pestanas from './Pestanas';
import Cargando from './Cargando';
import Boton from './Boton';

// "3:45 p. m." (hora de Caracas) de cuando se leyeron las órdenes por última vez.
const horaLegible = (ms) => new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(ms));

// `documento` y `archivo`: lo que se baja con "Exportar" en esa sección (el tabulador no tiene).
// Mientras no está abierta "Pagos de clientes" no se lee nada de pagosOrdenes (un rango vacío no consulta).
const SIN_LEER = { desde: '', hasta: '' };

const SECCIONES = [
  { id: 'PAGOS', nombre: 'Técnicos', corto: 'Técnicos', documento: documentoPagosTecnicos, archivo: 'pago-a-tecnicos' },
  { id: 'PROMOTORES', nombre: 'Promotores', corto: 'Promotores', documento: documentoPagoPromotores, archivo: 'pago-a-promotores' },
  { id: 'CLIENTES', nombre: 'Pagos de clientes', corto: 'Clientes', documento: documentoPagosClientes, archivo: 'pagos-de-clientes' },
  { id: 'PRECIOS', nombre: 'Tabulador de precios', corto: 'Precios' },
  { id: 'REPORTE', nombre: 'Reporte de pagos', corto: 'Reporte', documento: documentoResumenPagos, archivo: 'resumen-de-pagos' },
];

// En "Reporte de pagos" el menú Exportar trae dos reportes: el Resumen de pagos (el de siempre) y los Pagos detallados, que se comparten con cada técnico.
const GRUPOS_REPORTE = [
  { clave: 'resumen', titulo: 'Resumen de pagos', detalle: 'Lo pagado a cada técnico, con los adelantos y descuentos.', formatos: ['pdf', 'docx', 'csv'] },
  { clave: 'detallado', titulo: 'Pagos detallados', detalle: 'Cada pago con sus órdenes, descuentos y bonos. Para compartirlo con un técnico, elígelo antes en el filtro.', formatos: ['pdf', 'docx', 'csv'] },
];

// Pantalla de FINANZAS: pagar a los técnicos, el tabulador de precios y el reporte de lo pagado. No toca las órdenes: lo que guarda va en sus propias colecciones.
// `onAbrirMenu`: cuando un administrador está aquí dentro del menú lateral, el botón ☰ que lo abre en el celular.
export default function FinanzasApp({ auth, onAbrirMenu }) {
  const soloLectura = useSoloLectura();
  const { firebaseUser, currentUserName, currentUser, role, handleLogout } = auth;
  const [isDarkMode, setIsDarkMode] = useTema(currentUser);
  const { toastMsg, setToastMsg } = useToast();
  // Sin listeners en vivo sobre las órdenes (ver useDatosAlmacen): se leen al abrir y con "Actualizar".
  const { tickets, technicians, reports, cargado, error, actualizadoEn, actualizando, actualizar, hayMasReportes, cargandoReportes, cargarReportesAnteriores } = useDatosAlmacen(firebaseUser);

  const [nivelLetra, setNivelLetra] = useTamanoLetra();
  const celular = useEsCelular();
  const [seccion, setSeccion] = useState('PAGOS');
  // Abre en "Por pagar" (solo en Técnicos): todo lo aprobado y sin pagar, de cualquier fecha, sin tener que elegir fechas.
  const [periodo, setPeriodo] = useState('POR_PAGAR');
  const [hoy] = useState(() => diaDe(Date.now()));
  const [personalizado, setPersonalizado] = useState(() => ({ desde: rangoDe('7_DIAS').desde, hasta: hoy }));
  const [tecnico, setTecnico] = useState('');
  const [exportando, setExportando] = useState(null);
  const [errorExportar, setErrorExportar] = useState('');

  const rango = useMemo(() => (periodo === 'POR_PAGAR' ? rangoPorPagar(Date.parse(`${hoy}T12:00:00-04:00`)) : rangoDe(periodo, personalizado)), [periodo, personalizado, hoy]);
  // "Por pagar" solo existe en Técnicos: al pasar a otra sección vuelve a los 7 días de antes.
  const elegirSeccion = (id) => { setSeccion(id); if (id !== 'PAGOS' && periodo === 'POR_PAGAR') setPeriodo('7_DIAS'); };
  // "Por pagar": no se lee por fechas sino lo marcado como aprobado y sin pagar (pendientePago), sea de cuando sea; `rango` (los últimos 35 días) solo sirve ahí para lo ya pagado que se muestra.
  const soloPendientes = periodo === 'POR_PAGAR' && seccion === 'PAGOS';
  const finanzas = useFinanzas({ firebaseUser, rango, usuario: currentUser, setToastMsg, soloPendientes });
  // El rango con que se arman las órdenes: con "Por pagar", del día más antiguo de lo aprobado sin pagar a hoy; en los demás periodos, el elegido.
  const rangoItems = useMemo(() => (soloPendientes ? { desde: finanzas.desdePendientes || hoy, hasta: hoy } : rango), [soloPendientes, finanzas.desdePendientes, hoy, rango]);
  // Para armar esas órdenes hacen falta sus cierres: en Técnicos, con cualquier periodo, se cargan los anteriores hasta cubrir su primer día.
  useCargarHastaCubrir({ activo: seccion === 'PAGOS' || seccion === 'PROMOTORES', reportes: reports, hayMas: hayMasReportes, cargando: cargandoReportes, onCargarMas: cargarReportesAnteriores, desdeDia: rangoItems.desde });
  // Lo que pagaron los clientes por instalaciones y cambios de equipo (lo registra el técnico); solo se lee cuando se abre esa sección.
  const avisosOrdenPagada = useAvisosOrdenPagada({ firebaseUser, usuario: currentUser, setToastMsg });
  const pagosClientes = usePagosFinanzas(firebaseUser, seccion === 'CLIENTES' ? rango : SIN_LEER);
  const cobrosClientes = useCobrosFinanzas(firebaseUser, seccion === 'CLIENTES' ? rango : SIN_LEER);
  // La tasa BCV del dólar, para mostrar los bolívares y pagar (cada pago guarda la de su momento). Se guardan las de los últimos 7 días y se puede pagar con la de un día anterior
  // (el martes con la del lunes): `diaTasa` es el día elegido (null: la más reciente) y `tasa` la de ese día; sin historial (no llegó ni de la API ni de lo guardado) es la de ahora.
  const bcv = useTasaDolar();
  const tasas = useTasasDolar(firebaseUser, currentUser, bcv, soloLectura);
  const [diaTasa, setDiaTasa] = useState(null);
  const [cargandoTasa, setCargandoTasa] = useState(false);
  const tasaElegida = opcionElegida(tasas.opciones, diaTasa);
  const tasa = tasaElegida ? tasaElegida.tasa : bcv.tasa;
  // Lo que se agrega al texto de los bolívares al pagar: de qué día es la tasa, solo si no es la de hoy.
  const etiquetaTasa = tasaElegida && !tasaElegida.esHoy ? `tasa del ${etiquetaDia(tasaElegida.dia)}` : '';
  const ordenes = useMemo(() => todasLasOrdenes(tickets, reports), [tickets, reports]);
  // Pago a promotores: los planes y sus precios se leen solo con el Tabulador o la pestaña Promotores abiertos. La pestaña solo calcula (no registra pagos):
  // las instalaciones y reconexiones finalizadas en el periodo, por promotor y por plan, y lo que suman con los precios.
  const conPromotores = seccion === 'PROMOTORES' || seccion === 'PRECIOS';
  const catalogoPlanes = usePlanes(firebaseUser, conPromotores, currentUser);
  const preciosPromotores = usePreciosPromotores(firebaseUser, conPromotores, currentUser, setToastMsg);
  const [tipoPromotores, setTipoPromotores] = useState('AMBAS');
  const conteoPromotores = useMemo(
    () => (seccion === 'PROMOTORES' ? instaladasPorPlan(finalizadasEnRango(ordenes, rango), { tipo: tipoPromotores, planes: catalogoPlanes.planes }) : null),
    [seccion, ordenes, rango, tipoPromotores, catalogoPlanes.planes],
  );
  const montosDePromotores = useMemo(() => (conteoPromotores ? montosPromotores(conteoPromotores, preciosPromotores.precios || PRECIOS_PROMOTORES_VACIOS) : null), [conteoPromotores, preciosPromotores.precios]);
  const nombresTecnicos = useMemo(() => technicians.map((t) => t.name).filter(Boolean).sort(), [technicians]);
  // El aviso para cargar cierres solo sale si todavía faltan los de las fechas elegidas.
  const historial = { hasMoreReports: faltanCierres(reports, hayMasReportes, rangoItems.desde), isLoadingReports: cargandoReportes, onLoadMoreReports: cargarReportesAnteriores };

  // Lo que se debe cuenta desde la fecha de corte: lo anterior del periodo elegido no se muestra.
  const rangoDeuda = useMemo(() => rangoPagable(rangoItems), [rangoItems]);
  // Finanzas solo ve lo que un administrador aprobó (ver el módulo Revisión de órdenes) y lo que ya se pagó. `revisados` trae todo con su estado de revisión.
  const revisados = useMemo(
    () => revisar(itemsParaRevisar({ ordenes, rango: rangoDeuda, rangoElegido: rangoItems, tecnico, registros: finanzas.registros, tiposMudanza: finanzas.tiposMudanza, tarifas: finanzas.tarifas }), finanzas.revisiones),
    [ordenes, rangoDeuda, rangoItems, tecnico, finanzas.registros, finanzas.tiposMudanza, finanzas.tarifas, finanzas.revisiones],
  );
  const items = useMemo(() => paraFinanzas(revisados, finanzas.idsPagadas), [revisados, finanzas.idsPagadas]);
  // Lo que todavía espera la revisión del administrador (no está aprobado, retenido ni excluido).
  // Con "Por pagar" solo se leen las aprobadas sin pagar: no se sabe cuáles de las demás esperan revisión (están sin leer), así que no se cuentan.
  const esperandoRevision = useMemo(() => (soloPendientes ? 0 : revisados.filter((i) => i.estadoRevision === 'PENDIENTE' && !finanzas.idsPagadas.has(i.clave)).length), [soloPendientes, revisados, finanzas.idsPagadas]);
  // Las aprobadas sin pagar de días anteriores al periodo elegido (del técnico elegido arriba, o de todos): un pago de este periodo no las incluye.
  const fueraDelPeriodo = useMemo(() => finanzas.fueraDelPeriodo.filter((r) => !tecnico || r.tecnico.toUpperCase() === tecnico.toUpperCase()), [finanzas.fueraDelPeriodo, tecnico]);
  // Las originales que tienen una garantía de otro técnico por revisar (todavía sin aprobar): su descuento puede llegar después de pagarlas.
  const garantiasPendientes = useMemo(() => new Set(revisados.filter((i) => i.garantiaDe?.id && i.estadoRevision !== 'APROBADA' && i.estadoRevision !== 'EXCLUIDA').map((i) => i.garantiaDe.id)), [revisados]);
  const sinTipo = [];
  // Los adelantos del técnico elegido arriba (o de todos).
  const adelantosVisibles = useMemo(() => finanzas.adelantos.filter((a) => !tecnico || String(a.tecnico).toUpperCase() === tecnico.toUpperCase()), [finanzas.adelantos, tecnico]);
  // Los descuentos y bonos por órdenes corregidas del técnico elegido (o de todos): entran en su próximo pago.
  const ajustesVisibles = useMemo(() => finanzas.ajustes.filter((a) => !tecnico || String(a.tecnico).toUpperCase() === tecnico.toUpperCase()), [finanzas.ajustes, tecnico]);
  // Los descuentos con motivo del técnico elegido (o de todos): se restan de su próximo pago.
  const descuentosVisibles = useMemo(() => finanzas.descuentos.filter((d) => !tecnico || String(d.tecnico).toUpperCase() === tecnico.toUpperCase()), [finanzas.descuentos, tecnico]);
  // Los pagos adicionales del técnico elegido (o de todos): se suman a su próximo pago.
  const adicionalesVisibles = useMemo(() => finanzas.adicionales.filter((a) => !tecnico || String(a.tecnico).toUpperCase() === tecnico.toUpperCase()), [finanzas.adicionales, tecnico]);
  const filasPagos = useMemo(() => resumenPagos(items, finanzas.tarifas, finanzas.idsPagadas, adelantosVisibles, ajustesVisibles, descuentosVisibles, hoy, adicionalesVisibles), [items, finanzas.tarifas, finanzas.idsPagadas, adelantosVisibles, ajustesVisibles, descuentosVisibles, hoy, adicionalesVisibles]);
  // Lo ya pagado en el periodo (los pagos hechos en esos días), por técnico y en total (respeta el técnico elegido arriba).
  const pagado = useMemo(() => resumenPagado(finanzas.pagos, rango, { tecnico, tasa }), [finanzas.pagos, rango, tecnico, tasa]);
  // Lo ya pagado en el periodo por técnico. Con "Por pagar" no se leen las órdenes pagadas: sale de los pagos hechos en los últimos 35 días.
  const pagadasPorTecnico = useMemo(
    () => {
      if (soloPendientes) return Object.fromEntries(pagado.porTecnico.map((f) => [f.tecnico, { ordenes: f.ordenes, total: f.total, bs: f.bs }]));
      const tasaDe = (pagoId) => finanzas.pagos.find((p) => p.id === pagoId)?.tasa || tasa;
      return totalesPagados(finanzas.pagadas.filter((p) => !tecnico || String(p.tecnico).toUpperCase() === tecnico.toUpperCase()), tasaDe);
    },
    [soloPendientes, pagado, finanzas.pagadas, finanzas.pagos, tecnico, tasa],
  );
  const yaPagadas = useMemo(
    () => ordenesYaPagadas(finanzas.pagadas.filter((p) => !tecnico || String(p.tecnico).toUpperCase() === tecnico.toUpperCase()), items),
    [finanzas.pagadas, items, tecnico],
  );

  const actual = SECCIONES.find((s) => s.id === seccion);
  const tasaNodo = <TasaBcv tasa={tasa} fecha={bcv.fecha} cargando={bcv.cargando} error={bcv.error} onActualizar={() => { bcv.actualizar(); tasas.actualizar(); }} opciones={tasas.opciones} dia={tasaElegida?.dia ?? null} onElegir={(dia) => setDiaTasa(dia === tasas.opciones[0]?.dia ? null : dia)} conBotonActualizar={seccion === 'PRECIOS'} onAMano={!soloLectura && tasas.puedeCargar ? () => setCargandoTasa(true) : undefined} />;
  // "Actualizar" vuelve a leer los pagos y también la tasa del dólar (el Tabulador, que no tiene Actualizar, deja el botón junto a la tasa).
  const actualizarTodo = () => { actualizar(); bcv.actualizar(); tasas.actualizar(); };

  // El cliente de cada orden pagada, si se conoce (las órdenes leídas y las filas del periodo): los Pagos detallados lo ponen junto al código.
  const clientePorClave = useMemo(() => {
    const mapa = new Map();
    for (const o of ordenes) if (o.nombre) mapa.set(claveOrden(o), o.nombre);
    for (const i of items) if (i.orden?.nombre && !mapa.has(i.clave)) mapa.set(i.clave, i.orden.nombre);
    return mapa;
  }, [ordenes, items]);

  // `clave`: qué reporte baja el menú cuando la sección tiene más de uno (ver GRUPOS_REPORTE); sin clave, el de la sección.
  const exportar = async (formato, clave) => {
    setErrorExportar('');
    setExportando(formato);
    try {
      // Los Pagos detallados llevan, pago por pago, las órdenes que entraron y lo que se sumó o descontó: se leen las órdenes de los pagos del periodo que todavía no están leídas (solo al exportar).
      const detallado = seccion === 'REPORTE' && clave === 'detallado';
      let detalle = [];
      if (detallado) {
        const vigentes = pagosDelPeriodo(finanzas.pagos, rango).filter((p) => !p.anulado && (!tecnico || String(p.tecnico).toUpperCase() === tecnico.toUpperCase()));
        const ordenesDeLosPagos = await finanzas.leerOrdenesDePagos(vigentes, finanzas.pagadas);
        detalle = detalleDePagos({ pagos: vigentes, ordenesPagadas: ordenesDeLosPagos, nombreDe: (id) => clientePorClave.get(id) || '', adelantos: finanzas.adelantos, ajustes: finanzas.ajustes, descuentos: finanzas.descuentos, adicionales: finanzas.adicionales, tasa });
      }
      const contexto = { rango, tecnico, ahora: Date.now(), generadoPor: currentUser, pagosClientes: pagosClientes.pagos, cobrosClientes: cobrosClientes.cobros, promotores: { conteo: conteoPromotores, montos: montosDePromotores, tasa, tipoEtiqueta: TIPOS_CONTEO.find((t) => t.id === tipoPromotores)?.etiqueta }, pagosFinanzas: { filas: filasPagos, pagos: finanzas.pagos, pagadasPorTecnico, tasa, adelantos: adelantosVisibles, descuentos: descuentosVisibles, detalle } };
      const documento = (detallado ? documentoPagosDetallados : actual.documento)(contexto);
      if (formato === 'csv') descargarCsv(csvDeDocumento(documento), `${detallado ? nombreDeArchivo(documento, rango) : `${actual.archivo}_${rango.desde}_${rango.hasta}`}.csv`);
      else await exportarDocumento(documento, formato, rango);
    } catch (e) {
      console.error('No se pudo generar el archivo:', e);
      setErrorExportar('No se pudo generar el archivo. Intenta de nuevo.');
    } finally {
      setExportando(null);
    }
  };

  // Con "Enviar el PDF por correo" marcado, al registrar un pago se arma el PDF de los Pagos detallados de ese pago (con las órdenes que ya tiene el pago, sin leer nada)
  // y el Worker se lo manda al correo del técnico. Va después de guardar: si falla, el pago ya quedó y solo sale el aviso.
  const enviarPagoPorCorreo = async ({ pago, ordenes }) => {
    let resultado;
    try {
      const detalle = detalleDePagos({ pagos: [pago], ordenesPagadas: ordenes, nombreDe: (id) => clientePorClave.get(id) || '', adelantos: finanzas.adelantos, ajustes: finanzas.ajustes, descuentos: finanzas.descuentos, adicionales: finanzas.adicionales, tasa });
      const rangoPago = { desde: pago.desde, hasta: pago.hasta };
      const documento = documentoPagosDetallados({ rango: rangoPago, tecnico: pago.tecnico, ahora: Date.now(), generadoPor: currentUser, pagosFinanzas: { detalle } });
      const pdf = await exportarDocumento(documento, 'pdf', rangoPago, { descargar: false });
      resultado = await enviarPdfDePago(firebaseUser, { pagoId: pago.id, pdf, nombreArchivo: `${nombreDeArchivo(documento, rangoPago)}.pdf` });
    } catch (e) {
      console.error('No se pudo armar el PDF del pago:', e);
      resultado = { estado: 'ERROR' };
    }
    setToastMsg(avisoCorreoDePago(resultado, legible(pago.tecnico)));
  };

  // "Reenviar PDF" (Reporte de pagos): el mismo PDF de un pago ya registrado. Sus órdenes se leen por el id del pago si no están leídas. El Worker solo se lo acepta
  // a quien registró el pago o al administrador, hasta 3 veces.
  const reenviarPagoPorCorreo = async (pago) => {
    let ordenesDelPago;
    try {
      ordenesDelPago = await finanzas.leerOrdenesDePagos([pago], finanzas.pagadas);
    } catch (e) {
      console.error('No se pudieron leer las órdenes del pago:', e);
      setToastMsg({ type: 'error', text: 'No se pudieron leer las órdenes de ese pago. Revisa tu conexión e intenta de nuevo.' });
      return;
    }
    await enviarPagoPorCorreo({ pago, ordenes: ordenesDelPago });
  };

  const accionesBarra = {
    cargando: actualizando,
    onRecargar: () => { actualizarTodo(); if (seccion === 'CLIENTES') { pagosClientes.recargar(); cobrosClientes.recargar(); } },
    formatosExportar: ['pdf', 'docx', 'csv'],
    gruposExportar: seccion === 'REPORTE' ? GRUPOS_REPORTE : undefined,
    onExportar: exportar,
    exportando,
  };

  return (
    <div className={isDarkMode ? 'dark' : ''}>
      <div className="min-h-dvh bg-fondo text-foreground flex flex-col font-sans transition-colors duration-200">
        <Toast toastMsg={toastMsg} onClose={() => setToastMsg(null)} />
        {cargandoTasa && <TasaAManoModal hoy={tasas.hoy} opciones={tasas.opciones} onGuardar={tasas.guardarManual} onQuitar={tasas.quitarManual} onElegir={setDiaTasa} onClose={() => setCargandoTasa(false)} />}
        <EncabezadoSimple onAbrirMenu={onAbrirMenu} contexto={cargado ? (error ? 'No se pudo actualizar.' : `Última actualización: ${horaLegible(actualizadoEn)}`) : ''} titulo="Finanzas" icono={Banknote} nombre={currentUserName || currentUser} rol={etiquetaRol(role)} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} handleLogout={handleLogout} />

        {cargado && seccion !== 'PRECIOS' && (
          <AccionesEncabezado
            encabezado={(
              <>
                <Boton variante="encabezado" type="button" onClick={actualizarTodo} disabled={actualizando}>
                  <RefreshCw className={`w-4 h-4 ${actualizando ? 'animate-spin' : ''}`} aria-hidden="true" /> {actualizando ? 'Actualizando...' : 'Actualizar'}
                </Boton>
                <MenuExportar formatos={['pdf', 'docx', 'csv']} grupos={seccion === 'REPORTE' ? GRUPOS_REPORTE : undefined} onElegir={exportar} ocupado={exportando} extra="h-9! px-3! text-xs! border-transparent! shadow-card!" />
              </>
            )}
          />
        )}

        <main className="p-4 sm:p-6 max-w-[1400px] mx-auto w-full flex-1 space-y-3 text-sm">
          <Pestanas ariaLabel="Secciones de Finanzas" opciones={SECCIONES.map(({ id, nombre, corto }) => ({ id, etiqueta: nombre, corto }))} valor={seccion} onCambiar={elegirSeccion} derecha={<div className="hidden lg:block pb-1.5"><TamanoLetra nivel={nivelLetra} onNivel={setNivelLetra} /></div>} />

          {/* En pantallas angostas: la última actualización y, en celular, Actualizar y Exportar (en PC van en el encabezado). */}
          <div className="flex items-center justify-between gap-3 lg:hidden">
            <span role="status" className="text-xs text-muted-foreground">{cargado ? (error ? 'No se pudo actualizar.' : `Última actualización: ${horaLegible(actualizadoEn)}`) : ''}</span>
            {celular && cargado && seccion !== 'PRECIOS' && <AccionesFinanzas {...accionesBarra} />}
          </div>

          {/* La tasa va dentro de la barra de filtros; el Tabulador no tiene barra, así que la muestra sola. */}
          {seccion === 'PRECIOS' && tasaNodo}

          {error && !actualizadoEn ? (
            <p role="alert" className="text-base text-red-700 dark:text-red-400 text-center py-10">No se pudieron cargar los datos. Revisa tu conexión e intenta de nuevo.</p>
          ) : !cargado ? (
            <Cargando />
          ) : (
            <>
              {seccion !== 'PRECIOS' && (
                <BarraFinanzas
                  tasa={tasaNodo}
                  periodo={periodo}
                  onPeriodo={setPeriodo}
                  conPorPagar={seccion === 'PAGOS'}
                  sinTecnico={seccion === 'PROMOTORES'}
                  personalizado={personalizado}
                  onPersonalizado={setPersonalizado}
                  hoy={hoy}
                  tecnico={tecnico}
                  onTecnico={setTecnico}
                  tecnicos={nombresTecnicos}
                  {...accionesBarra}
                />
              )}
              {errorExportar && <Aviso nivel="error">{errorExportar}</Aviso>}
              {finanzas.error && <Aviso nivel="error">No se pudieron leer los datos de Finanzas (tarifas o pagos). Recarga la página.</Aviso>}

              {seccion === 'PAGOS' && corteTodaviaNoLlega() && (
                <p role="status" className="text-sm text-foreground bg-muted border border-input rounded-campo px-4 py-3">
                  Comienza a contar a partir del {textoFechaCorte()}: lo anterior de este periodo no se muestra.
                </p>
              )}
              <div key={seccion} className="animate-fade-in space-y-4">
              {seccion === 'PAGOS' && (
                <TecnicosFinanzas
                  filas={filasPagos}
                  items={items}
                  sinTipo={sinTipo}
                  esperandoRevision={esperandoRevision}
                  fueraDelPeriodo={fueraDelPeriodo}
                  onVerPorPagar={() => setPeriodo('POR_PAGAR')}
                  avisosOrdenPagada={avisosOrdenPagada.avisos}
                  onResolverAviso={avisosOrdenPagada.resolver}
                  onLeerOrdenesDelPago={(pago) => finanzas.leerOrdenesDePagos([pago], finanzas.pagadas)}
                  onAnularOrdenDelPago={finanzas.anularOrdenDelPago}
                  onTipoMudanza={finanzas.guardarTipoMudanza}
                  tarifas={finanzas.tarifas}
                  pagos={finanzas.pagos}
                  adelantos={adelantosVisibles}
                  descuentos={descuentosVisibles}
                  adicionales={adicionalesVisibles}
                  itemsAdicionales={finanzas.itemsPagoAdicional}
                  ajustes={ajustesVisibles}
                  ajustesTodos={finanzas.ajustes}
                  garantiasPendientes={garantiasPendientes}
                  pagadasPorTecnico={pagadasPorTecnico}
                  rango={rango}
                  etiquetaPeriodo={soloPendientes ? 'Por pagar' : undefined}
                  tasa={tasa}
                  etiquetaTasa={etiquetaTasa}
                  ocupado={finanzas.ocupado}
                  historial={historial}
                  onPagar={async (fila, { enviarCorreo = false, ...opciones }) => {
                    let registrado = null;
                    const guardado = await finanzas.pagar(fila, rangoDeuda, { ...opciones, tasa, alGuardar: (r) => { registrado = r; } });
                    if (guardado && enviarCorreo && registrado) enviarPagoPorCorreo(registrado);
                    return guardado;
                  }}
                  onAnular={finanzas.anular}
                  tecnicosTodos={nombresTecnicos}
                  onAdelanto={finanzas.registrarAdelanto}
                  onAnularAdelanto={finanzas.anularAdelanto}
                  onDescuento={finanzas.registrarDescuento}
                  onAnularDescuento={finanzas.anularDescuento}
                  onAdicional={finanzas.registrarAdicional}
                  onAnularAdicional={finanzas.anularAdicional}
                />
              )}
              {seccion === 'PROMOTORES' && (
                !catalogoPlanes.cargado || !preciosPromotores.cargado ? <Cargando /> : (
                  <TablaPorPlan
                    conteo={conteoPromotores}
                    tipo={tipoPromotores}
                    onTipo={setTipoPromotores}
                    montos={montosDePromotores}
                    tasa={tasa}
                    titulo="Pago a promotores"
                    nota={(
                      <>
                        <p className="text-xs text-muted-foreground">Instalaciones y reconexiones finalizadas en el periodo, por promotor y por plan, con los precios de "Pago a promotores" del Tabulador. Es un cálculo: no registra pagos.</p>
                        {historial.hasMoreReports && <Aviso nivel="atencion" compact>Faltan cierres anteriores por cargar: el conteo todavía no cubre todo el periodo.</Aviso>}
                        {montosDePromotores.sinPrecio > 0 && <Aviso nivel="atencion" compact>{montosDePromotores.sinPrecio === 1 ? '1 instalada no suma' : `${montosDePromotores.sinPrecio} instaladas no suman`}: su plan no tiene precio en "Pago a promotores" o no tiene plan.</Aviso>}
                        {(catalogoPlanes.error || preciosPromotores.error) && <Aviso nivel="error" compact>No se pudieron leer los planes o sus precios. Recarga la página.</Aviso>}
                      </>
                    )}
                  />
                )
              )}
              {seccion === 'CLIENTES' && <PagosClientes cobros={cobrosClientes} pagos={pagosClientes} rango={rango} tecnico={tecnico} />}
              {seccion === 'PRECIOS' && (
                <fieldset disabled={soloLectura} className="min-w-0 grid gap-10 xl:grid-cols-2 xl:gap-8 xl:items-start">
                  <TabuladorPrecios tasa={tasa} tarifas={finanzas.tarifas} tarifasCargadas={finanzas.tarifasCargadas} ocupado={finanzas.ocupado} onGuardar={finanzas.guardarTarifas} />
                  <TabuladorAdicionales tasa={tasa} items={finanzas.itemsPagoAdicional} cargado={finanzas.catalogoCargado} ocupado={finanzas.ocupado} onGuardar={finanzas.guardarItemsAdicionales} />
                  <TabuladorPromotores planes={catalogoPlanes.planes} planesCargados={catalogoPlanes.cargado} precios={preciosPromotores.precios} ocupado={preciosPromotores.ocupado} onGuardar={preciosPromotores.guardar} />
                </fieldset>
              )}
              {seccion === 'REPORTE' && <ResumenPagado resumen={pagado} rango={rango} ordenesPagadas={yaPagadas} tarifas={finanzas.tarifas} tasa={tasa} pagos={pagosDelPeriodo(finanzas.pagos, rango).filter((p) => !p.anulado && (p.por === currentUser || puede({ role, username: currentUser }, 'finanzas.correoCualquierPago')))} onReenviar={soloLectura ? undefined : reenviarPagoPorCorreo} />}
              </div>
            </>
          )}
        </main>
        <PieVersion />
      </div>
    </div>
  );
}
