import { useSoloLectura } from '../utils/contextoSoloLectura';
import { useConciliacionCobros } from '../hooks/useConciliacionCobros';
import { TEXTO_ARREGLO } from '../utils/conciliarCobros';
import { useMemo, useState } from 'react';
import { AlertTriangle, Ban, Landmark, Search, SearchX } from 'lucide-react';
import { ROLES, etiquetaRol } from '../constants';
import BotonExportar from './BotonExportar';
import BotonFiltros from './BotonFiltros';
import BotonLimpiarBusqueda from './BotonLimpiarBusqueda';
import Aviso from './Aviso';
import Boton from './Boton';
import Chip from './Chip';
import { legible } from '../utils/nombreTecnico';
import Colapsable from './Colapsable';
import EncabezadoSimple from './EncabezadoSimple';
import NotificationBell from './NotificationBell';
import PieVersion from './PieVersion';
import RangoFechas from './RangoFechas';
import { FilaDeslizable } from './BarraFiltros';
import SelectMenu from './SelectMenu';
import Toast from './Toast';
import CobroModal from './modals/CobroModal';
import PlantillaFinalModal from './modals/PlantillaFinalModal';
import PagoDelCliente from './PagoDelCliente';
import { pagoClienteDe } from '../utils/pagoEnOrden';
import { BUSCADOR } from './estilos';
import { SELECTOR } from './finanzas/estilos';
import { useAhora } from '../hooks/useAhora';
import { useNotifications } from '../hooks/useNotifications';
import { useTema } from '../hooks/useTema';
import { useToast } from '../hooks/useToast';
import { useAvisosCobros, useCobrosAdministracion } from '../hooks/useCobrosClientes';
import { leerOrdenDeCobro, trabajarCobro } from '../lib/cobrosClientes';
import { corregirPagoCliente } from '../lib/pagosOrdenes';
import { useFormasPago } from '../hooks/useFormasPago';
import { normalizarFormasPago } from '../utils/formasPago';
import { fechaCorta, fechaISO } from '../utils/calendario';
import { exportCobrosToCsv } from '../utils/exportReport';
import {
  ESTADO_COBRO, ETIQUETA_ESTADO_COBRO, FILTROS_ESTADO_COBRO, diasEsperando, faltaElPagoDelTecnico, filtrarCobros, ordenarCobros, resumenCobros, textoDeCobro, textoPlantillaDeCobro, tieneCambioDeMonto,
} from '../utils/cobrosClientes';
import { formatoMontoBs, textoMonto } from '../utils/cobro';
import EstadoVacio from './EstadoVacio';
import Cargando from './Cargando';
import { oracion } from '../utils/oracion';

const CLASE_ESTADO = { PENDIENTE: 'bg-amber-400 text-black', CARGADO: 'bg-emerald-700 text-white' };
const ETIQUETA = 'text-etiqueta font-bold text-muted-foreground';
const fechaHora = (ms) => (ms ? new Date(Number(ms)).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' }) : '-');
const monto = (m, moneda) => textoMonto(formatoMontoBs(Number(m) || 0), moneda);
const TIPOS = [{ value: '', label: 'Todas las órdenes' }, { value: 'INSTALACION', label: 'Instalaciones' }, { value: 'OTRAS', label: 'Visitas y otras' }];

// Los períodos del módulo (por el día en que se emitió el cobro).
const PERIODOS = [{ valor: '7', etiqueta: '7 días', dias: 7 }, { valor: '30', etiqueta: '30 días', dias: 30 }, { valor: '90', etiqueta: '90 días', dias: 90 }];
const PERIODO_RANGO = 'RANGO';
const desdeHace = (dias, base) => fechaISO(base - (dias - 1) * 86400000);

// El módulo de ADMINISTRACION: los cobros que se emiten al finalizarse las órdenes, para subirlos a mano al portal de la empresa y marcarlos como cargados (el cliente ve su factura y paga allá). Los
// pendientes y los que tienen un cambio de monto por corregir salen siempre, de cualquier fecha; el resto, del período elegido. Solo escribe los cobros (ver trabajarCobro).
// `onAbrirMenu`: cuando el ADMIN está aquí dentro del menú lateral, el botón ☰ que lo abre en el celular.
export default function AdministracionApp({ auth, onAbrirMenu }) {
  const soloLectura = useSoloLectura();
  const { firebaseUser, currentUserName, currentUser, role, handleLogout } = auth;
  const esAdministracion = role === ROLES.ADMINISTRACION;
  // El ADMIN y ADMINISTRACION corrigen el pago que registró el técnico: necesitan las cuentas de la empresa para el formulario.
  const puedeCorregirPago = role === ROLES.ADMIN || role === ROLES.ADMINISTRACION;
  const { formasPago } = useFormasPago(puedeCorregirPago ? firebaseUser : null);
  const [isDarkMode, setIsDarkMode] = useTema(currentUser);
  const { toastMsg, setToastMsg } = useToast();
  const notifications = useNotifications(esAdministracion ? currentUser : null);
  // Los avisos de cobros nuevos (pantalla, campana y sonido): solo ADMINISTRACION; el ADMIN no los recibe.
  useAvisosCobros({ firebaseUser, usuario: currentUser, activo: esAdministracion, onNotify: notifications.addNotification, setToastMsg });
  const ahora = useAhora();

  const [periodo, setPeriodo] = useState('30');
  const [rango, setRango] = useState(() => ({ desde: desdeHace(7, ahora), hasta: fechaISO(ahora) }));
  const rangoEfectivo = useMemo(
    () => (periodo === PERIODO_RANGO ? rango : { desde: desdeHace(PERIODOS.find((p) => p.valor === periodo)?.dias || 30, ahora), hasta: fechaISO(ahora) }),
    [periodo, rango, ahora],
  );
  const { cobros: cobrosLeidos, cargado, error } = useCobrosAdministracion(firebaseUser, rangoEfectivo);
  // La red de seguridad: lo que haya quedado distinto de su orden o de su pago se corrige al verlo (ver utils/conciliarCobros).
  const conciliacion = useConciliacionCobros({ firebaseUser, cobros: cobrosLeidos, cargado: cargado && !soloLectura, por: currentUser });
  const cobros = conciliacion.cobros;
  const [estado, setEstado] = useState('TODOS');
  const [tecnico, setTecnico] = useState('');
  const [tipo, setTipo] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [abierto, setAbierto] = useState(null); // el id del cobro abierto en la ventana
  const [plantillaModal, setPlantillaModal] = useState(null); // { orden, texto, cargando }

  const filas = useMemo(() => ordenarCobros(filtrarCobros(cobros, { estado, tecnico, tipo, busqueda })), [cobros, estado, tecnico, tipo, busqueda]);
  const resumen = useMemo(() => resumenCobros(filtrarCobros(cobros, { tecnico, tipo, busqueda })), [cobros, tecnico, tipo, busqueda]);
  const tecnicos = useMemo(() => [...new Set(cobros.map((c) => c.tecnico).filter(Boolean))].sort(), [cobros]);
  const cobroAbierto = abierto ? cobros.find((c) => c.id === abierto) || null : null;
  const filtrosActivos = (periodo !== '30' ? 1 : 0) + (tecnico ? 1 : 0) + (tipo ? 1 : 0);
  const etiquetaPeriodo = periodo === PERIODO_RANGO ? `del ${fechaCorta(rango.desde)} al ${fechaCorta(rango.hasta)}` : `últimos ${PERIODOS.find((p) => p.valor === periodo)?.dias || 30} días`;

  const trabajar = async (accion, datos) => {
    try {
      const r = await trabajarCobro(cobroAbierto.id, accion, datos, { por: currentUser });
      if (r?.ok) setToastMsg({ type: 'success', text: accion === 'devolver' ? 'Devuelto a pendiente.' : accion === 'confirmar' ? 'Cambio de monto confirmado.' : 'Marcado como cargado en el portal.' });
      return r;
    } catch (e) {
      console.error('No se pudo trabajar el cobro:', e);
      return { error: 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.' };
    }
  };

  const verPlantilla = async (cobro) => {
    setPlantillaModal({ orden: cobro, texto: '', cargando: true });
    try {
      const ticket = await leerOrdenDeCobro(cobro.ticketId, { emitidoEn: cobro.creadoEn });
      setPlantillaModal({ orden: cobro, texto: textoPlantillaDeCobro(cobro, ticket), cargando: false, sinOrden: !ticket });
    } catch (e) {
      console.error('Error al cargar plantilla de la orden:', e);
      setPlantillaModal({ orden: cobro, texto: textoPlantillaDeCobro(cobro, null), cargando: false, sinOrden: true });
    }
  };

  // El ADMIN corrige (o registra) el pago del cobro abierto: se actualiza el documento de pago y su copia en la orden y en el cobro (ver corregirPagoCliente).
  const corregirPago = async (valor, nota, fotos) => {
    const registraba = pagoClienteDe(cobroAbierto)?.tipo !== 'PAGO';
    try {
      const r = await corregirPagoCliente(cobroAbierto.id, { valor, nota, fotos }, { por: currentUser });
      if (r?.ok) setToastMsg({ type: 'success', text: registraba ? 'Pago registrado.' : 'Pago corregido.' });
      return r;
    } catch (e) {
      console.error('No se pudo corregir el pago:', e);
      return { error: 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.' };
    }
  };

  const chipEstado = ({ valor, etiqueta }) => (
    <Chip activo={estado === valor} tamano="compacto" key={valor} type="button" onClick={() => setEstado(valor)}>{etiqueta}</Chip>
  );
  const tarjetaResumen = (clave, titulo) => {
    const r = resumen[clave];
    const montos = [r.montos.BS > 0 && monto(r.montos.BS, 'BS'), r.montos.USD > 0 && monto(r.montos.USD, 'USD')].filter(Boolean);
    const porCargar = clave === ESTADO_COBRO.PENDIENTE;
    return (
      <button key={clave} type="button" onClick={() => setEstado(estado === clave ? 'TODOS' : clave)} aria-pressed={estado === clave}
        className={`text-left rounded-card border border-transparent p-3 transition-shadow bg-card ${porCargar ? 'col-span-2 lg:col-span-1 ' : ''}${estado === clave || (porCargar && r.cantidad > 0 && estado === 'TODOS') ? 'ring-2 ring-red-600' : 'hover:ring-2 hover:ring-muted-foreground'} shadow-card`}>
        <p className={`font-black tabular-nums ${porCargar ? 'text-4xl' : 'text-2xl'} ${porCargar && r.cantidad > 0 ? 'text-red-700 dark:text-red-400' : ''}`}>{r.cantidad}</p>
        <p className="text-xs font-bold">{titulo}</p>
        {(montos.length > 0 || (porCargar && r.cantidad > 0)) && <p className={`${ETIQUETA} tabular-nums`}>{[...montos, porCargar && r.cantidad > 0 && 'de cualquier fecha'].filter(Boolean).join(' · ')}</p>}
        {porCargar && resumen.sinPago > 0 && <p className="text-etiqueta font-bold text-red-700 dark:text-red-400">{resumen.sinPago} esperan el pago del técnico</p>}
      </button>
    );
  };
  const tarjetaAlertas = (
    <button type="button" onClick={() => setEstado(estado === 'ALERTA' ? 'TODOS' : 'ALERTA')} aria-pressed={estado === 'ALERTA'}
      className={`text-left rounded-card border border-transparent p-3 transition-shadow bg-card ${estado === 'ALERTA' || resumen.alertas > 0 ? 'ring-2 ring-amber-500' : 'hover:ring-2 hover:ring-muted-foreground'} shadow-card`}>
      <p className={`text-2xl font-black tabular-nums ${resumen.alertas > 0 ? 'text-amber-700 dark:text-amber-400' : ''}`}>{resumen.alertas}</p>
      <p className="text-xs font-bold">Con cambio de monto</p>
      {resumen.alertas > 0 && <p className={ETIQUETA}>corrígelos en el portal</p>}
    </button>
  );

  const estadoChip = (c) => <span className={`inline-block whitespace-nowrap text-etiqueta leading-tight font-bold px-2.5 py-0.5 rounded-full ${CLASE_ESTADO[c.estado] || ''}`}>{ETIQUETA_ESTADO_COBRO[c.estado] || c.estado}</span>;
  const alerta = (c) => tieneCambioDeMonto(c) && (
    <span className="inline-flex items-center gap-1 text-etiqueta font-bold text-amber-800 dark:text-amber-300"><AlertTriangle className="w-3 h-3" aria-hidden="true" />Cambió el monto</span>
  );
  // El técnico todavía no registró el pago del cliente: el cobro se ve, pero no se puede marcar como cargado hasta que lo registre (ver faltaElPagoDelTecnico).
  const sinPago = (c) => faltaElPagoDelTecnico(c) && (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-etiqueta leading-tight font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200"><Ban className="w-3 h-3 shrink-0" aria-hidden="true" />Técnico sin registrar el pago</span>
  );
  const esperaPago = (c) => c.estado === ESTADO_COBRO.PENDIENTE && faltaElPagoDelTecnico(c);
  const accionTexto = (c) => (soloLectura ? 'Ver' : tieneCambioDeMonto(c) ? 'Corregir' : esperaPago(c) ? 'Ver' : c.estado === ESTADO_COBRO.PENDIENTE ? 'Cargar' : 'Ver');
  const accionDestacada = (c) => !soloLectura && (tieneCambioDeMonto(c) || (c.estado === ESTADO_COBRO.PENDIENTE && !esperaPago(c)));
  const tipoTexto = (c) => (c.esInstalacion ? 'Instalación' : [oracion(c.tipoTrabajo), c.falla].filter(Boolean).join(' · '));

  const campana = esAdministracion && (
    <NotificationBell
      notifications={notifications.notifications}
      unreadCount={notifications.unreadCount}
      isOpen={notifications.isOpen}
      setIsOpen={notifications.setIsOpen}
      dismissNotification={notifications.dismissNotification}
      clearAll={notifications.clearAll}
      onOpenNotification={() => notifications.setIsOpen(false)}
    />
  );

  return (
    <div className={isDarkMode ? 'dark' : ''}>
      <div className="min-h-dvh bg-fondo text-foreground flex flex-col font-sans transition-colors duration-200">
        <Toast toastMsg={toastMsg} onClose={() => setToastMsg(null)} />
        <EncabezadoSimple onAbrirMenu={onAbrirMenu} titulo="Administración" icono={Landmark} nombre={currentUserName || currentUser} rol={etiquetaRol(role)} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} handleLogout={handleLogout} campana={campana || null} />

        <main className="p-4 sm:p-6 max-w-[1400px] mx-auto w-full flex-1 space-y-3">
          {!cargado && !error ? (
            <Cargando variante="lista" texto="Cargando cobros..." />
          ) : error && !cargado ? (
            <Aviso nivel="error" titulo="No se pudieron cargar los cobros">Revisa tu conexión e intenta de nuevo.</Aviso>
          ) : (
            <>
              {conciliacion.corregidos.length > 0 && (
                <Aviso plegable nivel="atencion" role="status" titulo={`${conciliacion.corregidos.length === 1 ? 'Se corrigió 1 cobro que estaba desactualizado' : `Se corrigieron ${conciliacion.corregidos.length} cobros que estaban desactualizados`}`}>
                  <ul className="space-y-0.5">{conciliacion.corregidos.slice(0, 8).map((a) => <li key={a.marca}><strong>{a.codigo}</strong>: {TEXTO_ARREGLO[a.tipo]}</li>)}</ul>
                  {conciliacion.corregidos.length > 8 && <p>y {conciliacion.corregidos.length - 8} más.</p>}
                </Aviso>
              )}
              {conciliacion.fallidos.length > 0 && (
                <Aviso plegable nivel="error" role="alert" titulo={`${conciliacion.fallidos.length === 1 ? '1 cobro está desactualizado y no se pudo corregir' : `${conciliacion.fallidos.length} cobros están desactualizados y no se pudieron corregir`}`}>
                  {conciliacion.fallidos.map((a) => a.codigo).join(', ')}. Se vuelve a intentar solo; si sigue igual, avisa al administrador antes de cargarlos.
                </Aviso>
              )}
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                {tarjetaResumen(ESTADO_COBRO.PENDIENTE, 'Pendientes por cargar')}
                {tarjetaResumen(ESTADO_COBRO.CARGADO, 'Cargados en el portal')}
                {tarjetaAlertas}
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <input type="search" aria-label="Buscar por código, cliente, cédula o técnico" placeholder="Código, cliente o cédula" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className={BUSCADOR} />
                  <BotonLimpiarBusqueda valor={busqueda} onLimpiar={() => setBusqueda('')} />
                </div>
                <BotonFiltros abierto={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)} cuenta={filtrosActivos} />
                <BotonExportar
                  grande
                  onClick={() => exportCobrosToCsv(filas, [`Período: ${etiquetaPeriodo}`, estado !== 'TODOS' && `Estado: ${estado === 'ALERTA' ? 'Con cambio de monto' : ETIQUETA_ESTADO_COBRO[estado]}`, tecnico && `Técnico: ${tecnico}`, tipo && `Tipo: ${TIPOS.find((t) => t.value === tipo)?.label}`, busqueda.trim() && `Búsqueda: "${busqueda.trim()}"`].filter(Boolean).join(' · '))}
                  disabled={!filas.length}
                  ariaLabel="Exportar a Excel"
                  title="Exportar a Excel"
                  etiqueta="Exportar"
                  etiquetaSoloPc
                />
              </div>

              <Colapsable>{filtersOpen && (
                <div className="rounded-card border border-transparent bg-card p-3 space-y-3 shadow-card">
                  <FilaDeslizable ariaLabel="Estado">{FILTROS_ESTADO_COBRO.map(chipEstado)}</FilaDeslizable>
                  <FilaDeslizable ariaLabel="Período">
                    {[...PERIODOS, { valor: PERIODO_RANGO, etiqueta: 'Rango' }].map(({ valor, etiqueta }) => (
                      <Chip activo={periodo === valor} tamano="compacto" key={valor} type="button" onClick={() => setPeriodo(valor)}>{etiqueta}</Chip>
                    ))}
                  </FilaDeslizable>
                  {periodo === PERIODO_RANGO && <RangoFechas desde={rango.desde} hasta={rango.hasta} onDesde={(v) => setRango((r) => ({ ...r, desde: v }))} onHasta={(v) => setRango((r) => ({ ...r, hasta: v }))} maximo={fechaISO(ahora)} />}
                  <div className="grid grid-cols-2 gap-2">
                    <SelectMenu ariaLabel="Técnico" className={SELECTOR} value={tecnico} onChange={setTecnico} items={[{ value: '', label: 'Todos los técnicos' }, ...tecnicos.map((t) => ({ value: t, label: t }))]} />
                    <SelectMenu ariaLabel="Tipo de orden" className={SELECTOR} value={tipo} onChange={setTipo} items={TIPOS} />
                  </div>
                </div>
              )}</Colapsable>

              <p className="text-xs text-muted-foreground" aria-live="polite">{filas.length} {filas.length === 1 ? 'cobro' : 'cobros'} · {etiquetaPeriodo}</p>

              {!filas.length ? (
                cobros.length
                  ? <EstadoVacio icono={SearchX} titulo="Ningún cobro coincide">Prueba quitar algún filtro o cambiar lo que buscas.</EstadoVacio>
                  : <EstadoVacio icono={Landmark} titulo="Todavía no hay cobros">Aparecen aquí en cuanto se finaliza una orden con cobro o una instalación.</EstadoVacio>
              ) : (
                <>
                  {/* Celular: una tarjeta por cobro. */}
                  <ul className="md:hidden flex flex-col gap-2">
                    {filas.map((c, i) => (
                      <li key={c.id} style={{ '--i': i }} className="entrada-lista rounded-card border border-transparent bg-card p-3 space-y-2 shadow-card">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-black text-sm">{c.codigo || 'S/C'} <span className="font-bold">· {c.nombre}</span></p>
                            <p className="text-xs text-muted-foreground">{tipoTexto(c)} · {fechaHora(c.creadoEn)}</p>
                          </div>
                          {estadoChip(c)}
                        </div>
                        {textoDeCobro(c) && <p className="text-sm font-bold break-words">{textoDeCobro(c)}</p>}
                        <PagoDelCliente orden={c} tamano="grande" />
                        {sinPago(c)}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          {alerta(c)}
                          {c.estado === ESTADO_COBRO.PENDIENTE && <span className={ETIQUETA}>{diasEsperando(c, ahora)} d esperando</span>}
                        </div>
                        <Boton variante={accionDestacada(c) ? 'principal' : 'secundario'} tamano="grande" className="w-full" onClick={() => setAbierto(c.id)}>{accionTexto(c)}</Boton>
                      </li>
                    ))}
                  </ul>

                  {/* Escritorio: tabla. */}
                  <div className="hidden md:block rounded-card border border-transparent bg-card overflow-x-auto shadow-card">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-secondary text-etiqueta text-muted-foreground">
                        <tr>{['Emitido', 'Código', 'Cliente', 'Técnico', 'Trabajo', 'Monto', 'Estado', 'Pago del cliente', ''].map((t, i) => <th key={`${t}${i}`} scope="col" className="px-3 py-2.5 font-bold">{t}</th>)}</tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filas.map((c) => (
                          <tr key={c.id} className="align-top hover:bg-accent/50">
                            <td className="px-3 py-2.5 min-w-[6.5rem]">{fechaHora(c.creadoEn)}{c.estado === ESTADO_COBRO.PENDIENTE && <span className={`block ${ETIQUETA}`}>{diasEsperando(c, ahora)} d esperando</span>}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap font-bold">{c.codigo || 'S/C'}</td>
                            <td className="px-3 py-2.5 min-w-[8rem]">{c.nombre}</td>
                            <td className="px-3 py-2.5 min-w-[7rem]">{legible(c.tecnico)}</td>
                            <td className="px-3 py-2.5 min-w-[8rem] text-card-foreground break-words">{tipoTexto(c)}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap font-bold">{textoDeCobro(c)}{alerta(c) && <span className="block">{alerta(c)}</span>}</td>
                            <td className="px-3 py-2.5"><div className="flex flex-col items-start gap-1">{estadoChip(c)}{sinPago(c)}</div></td>
                            <td className="px-3 py-2.5 min-w-[10rem] max-w-[16rem]">{pagoClienteDe(c) ? <PagoDelCliente orden={c} tamano="compacto" /> : <span className="text-xs text-muted-foreground">-</span>}</td>
                            <td className="px-3 py-2.5"><Boton variante={accionDestacada(c) ? 'principal' : 'secundario'} tamano="compacto" onClick={() => setAbierto(c.id)}>{accionTexto(c)}</Boton></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </main>
        {cobroAbierto && (
          <CobroModal
            key={cobroAbierto.id}
            cobro={cobroAbierto}
            onTrabajar={trabajar}
            onVerPlantilla={verPlantilla}
            correccion={puedeCorregirPago ? { cuentasEmpresa: normalizarFormasPago(formasPago), onCorregir: corregirPago } : null}
            onClose={() => setAbierto(null)}
          />
        )}
        {plantillaModal && (
          <PlantillaFinalModal
            orden={plantillaModal.orden}
            texto={plantillaModal.texto}
            cargando={plantillaModal.cargando}
            titulo={plantillaModal.sinOrden ? 'SIN PLANTILLA: DATOS DEL COBRO' : 'PLANTILLA DE LA ORDEN'}
            zIndexClass="z-[90]"
            onCopy={(t, m) => {
              navigator.clipboard.writeText(t);
              setToastMsg({ type: 'success', text: m });
            }}
            onClose={() => setPlantillaModal(null)}
          />
        )}
        <PieVersion />
      </div>
    </div>
  );
}
