import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownAZ, Building2, CalendarDays, ChevronDown, LayoutGrid, List, Megaphone, SearchX, Tag } from 'lucide-react';
import { ROLES, etiquetaRol } from '../constants';
import BotonExportar from './BotonExportar';
import ListaInstalaciones from './ListaInstalaciones';
import { useToast } from '../hooks/useToast';
import { useTema } from '../hooks/useTema';
import { useAhora } from '../hooks/useAhora';
import { usePreferencia } from '../hooks/usePreferencia';
import { useEstadisticasMes } from '../hooks/useEstadisticasMes';
import { useInstalacionesPromotora } from '../hooks/useInstalacionesPromotora';
import { useHistorialInstalaciones } from '../hooks/useHistorialInstalaciones';
import { useCrearVenta } from '../hooks/useCrearVenta';
import { usePlanes } from '../hooks/usePlanes';
import { DIRECCION_POR_DEFECTO, FILTROS_FECHA, OPCIONES_ORDEN_DIRECCION, ORDEN_ESTADOS_PROMOTORA, ORDEN_POR_DEFECTO, RETENCION_DIAS_HISTORIAL, RETENCION_DIAS_HISTORIAL_VENTAS, algunaOrdenSalio, atrasoOrden, categoriaOrden, claveFiltroFecha, enRangoFecha, etiquetaFiltroEstado, fechaOrden, ordenarOrdenes, resumenPorPromotor, textoPlantillaFinal, unirInstalaciones } from '../utils/estadoInstalacion';
import { etiquetaMes, mesDe, mesesDeTotales, totalesDelMes } from '../utils/totalesMes';
import { claveNombre } from '../utils/promotora';
import { csvDeOrdenes, descargarCsv, nombreArchivoExportacion } from '../utils/exportarOrdenes';
import Toast from './Toast';
import EncabezadoSimple from './EncabezadoSimple';
import PieVersion from './PieVersion';
import TarjetaInstalacion from './TarjetaInstalacion';
import ResumenPromotores from './ResumenPromotores';
import TablaPorPlan from './TablaPorPlan';
import { instaladasPorPlan, tipoConteoValido } from '../utils/ventasPorPlan';
import TotalesMes from './TotalesMes';
import SelectMenu from './SelectMenu';
import Calendario from './Calendario';
import { fechaCorta, fechaISO } from '../utils/calendario';
import PlantillaFinalModal from './modals/PlantillaFinalModal';
import { promotoraDeOrden } from '../utils/whatsapp';
import Spinner from './Spinner';
import Segmentado from './Segmentado';
import Colapsable from './Colapsable';
import BotonFiltros from './BotonFiltros';
import Chip from './Chip';
import Boton from './Boton';
import EstadoVacio from './EstadoVacio';
import Cargando from './Cargando';
import Buscador from './Buscador';

const NuevaVentaModal = lazy(() => import('./modals/NuevaVentaModal'));
const PlanesModal = lazy(() => import('./modals/PlanesModal'));

const nombreMes = (m) => etiquetaMes(m).replace(/^./, (c) => c.toUpperCase());
const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// El número va en un recuadro al lado de la etiqueta, como las insignias del resto de la app ("SIN TÉCNICO 3").
function Contador({ n, tono }) {
  return <span className={`ml-1.5 rounded-md px-1.5 py-0.5 text-etiqueta font-bold leading-none tabular-nums ${tono}`}>{n}</span>;
}

const ETIQUETA_FILTRO = 'text-etiqueta font-bold text-muted-foreground';
const claveDePromotor = (o) => claveNombre(promotoraDeOrden(o)) || '-';

// Pantalla de la PROMOTORA: todas las instalaciones y en qué van. Solo lectura; no ve averías, cobros ni datos técnicos.
// `onAbrirMenu`: cuando un administrador está aquí dentro del menú lateral (solo lectura, ve las de todas las promotoras), el botón ☰ que lo abre en el celular.
export default function PromotoraApp({ auth, onAbrirMenu }) {
  const { firebaseUser, currentUserName, currentUser, role, handleLogout, promotoraClaves, promotoraNombres, verTodasInstalaciones, puedeCrearVentas } = auth;
  // El tema y la categoría elegida se recuerdan en este equipo, por usuario (no cuestan nada en Firebase).
  const [isDarkMode, setIsDarkMode] = useTema(currentUser);
  const { toastMsg, setToastMsg } = useToast();
  const ahora = useAhora();
  // Solo ve las instalaciones de su promotora (los nombres que el administrador le asignó). Sin nombres no ve nada,
  // salvo el perfil de ventas (`verTodasInstalaciones`), que ve las de todas las promotoras.
  const sinNombre = !verTodasInstalaciones && promotoraClaves.length === 0;
  const { tickets, cargado, error } = useInstalacionesPromotora(firebaseUser, promotoraClaves, verTodasInstalaciones);
  const { historial, actualizarCuandoPueda: actualizarHistorial, hayMas: hayMasCerradas, cargarMas: cargarMasCerradas, cargandoMas } = useHistorialInstalaciones(firebaseUser, promotoraClaves, verTodasInstalaciones);
  // Las órdenes abiertas llegan solas en vivo; las cerradas se leen una vez (cuesta lecturas). Cuando una orden sale de la lista en vivo,
  // el cierre del día la pasó al historial: ahí se vuelve a leer lo cerrado, sin que nadie tenga que pedirlo.
  const idsEnVivo = useRef(null);
  useEffect(() => {
    if (!cargado) return;
    if (algunaOrdenSalio(idsEnVivo.current, tickets)) actualizarHistorial();
    idsEnVivo.current = new Set(tickets.map((t) => t.id));
  }, [tickets, cargado, actualizarHistorial]);
  const [filtro, setFiltro] = useState('TODAS');
  // Qué órdenes ver: todo junto, instalaciones, reconexiones o (solo ventas, que ve todas) averías LOS.
  const [categoria, setCategoria] = usePreferencia(`categoria:${currentUser}`, 'TODO', (v) => ['TODO', 'INSTALACION', 'RECONEXION', 'LOS'].includes(v));
  // Cómo se ven las órdenes: tarjetas o lista (se recuerda en este equipo, por usuario).
  const [formato, setFormato] = usePreferencia(`formatoOrdenes:${currentUser}`, 'TARJETAS', (v) => ['TARJETAS', 'LISTA'].includes(v));
  const [busqueda, setBusqueda] = useState('');
  const [fecha, setFecha] = useState('TODAS');
  // Un día elegido en el calendario del filtro de fecha: la fecha del calendario (AAAA-MM-DD); solo filtra cuando se eligió.
  const [dia, setDia] = useState('');
  const [calendarioAbierto, setCalendarioAbierto] = useState(false);
  const claveFecha = claveFiltroFecha(fecha, dia);
  const [promotor, setPromotor] = useState('TODOS');
  const [soloAtrasadas, setSoloAtrasadas] = useState(false);
  const [criterioOrden, setCriterioOrden] = useState(ORDEN_POR_DEFECTO);
  const [direccion, setDireccion] = useState(DIRECCION_POR_DEFECTO);
  const [verResumen, setVerResumen] = useState(false);
  // Ventas: las instaladas del mes por promotor y por plan (instalaciones, reconexiones o ambas; se recuerda en este equipo).
  const [verPorPlan, setVerPorPlan] = useState(false);
  const [tipoPorPlan, setTipoPorPlan] = usePreferencia(`tipoPorPlan:${currentUser}`, 'AMBAS', tipoConteoValido);
  const [verFiltros, setVerFiltros] = useState(false);
  const [creandoVenta, setCreandoVenta] = useState(false);
  // El tabulador de planes lo editan el ADMIN y la usuaria de ventas (la que ve todas). Se escucha solo con una de las dos ventanas abierta.
  const puedeEditarPlanes = role === ROLES.ADMIN || (role === ROLES.PROMOTORA && verTodasInstalaciones);
  const [verPlanes, setVerPlanes] = useState(false);
  const catalogoPlanes = usePlanes(firebaseUser, creandoVenta || verPlanes || verPorPlan, currentUser);
  const crearVenta = useCrearVenta(firebaseUser, { username: currentUser, nombre: currentUserName, verTodas: verTodasInstalaciones, promotoraClaves }, setToastMsg);
  const [mes, setMes] = useState(() => mesDe(ahora));
  // Con un día elegido en el calendario, se leen más cerradas (por páginas) hasta cubrir ese día: si no, el día elegido podría parecer vacío
  // solo porque sus órdenes todavía no se cargaron.
  useEffect(() => {
    if (!claveFecha.startsWith('DIA:') || !hayMasCerradas || cargandoMas) return;
    const [anio, mesDia, diaDelMes] = claveFecha.slice(4).split('-').map(Number);
    const inicioDelDia = new Date(anio, mesDia - 1, diaDelMes).getTime();
    const masVieja = historial.reduce((min, h) => Math.min(min, h.archivadoEn || Infinity), Infinity);
    if (masVieja > inicioDelDia) cargarMasCerradas();
  }, [claveFecha, hayMasCerradas, cargandoMas, historial, cargarMasCerradas]);

  // Ventas: las cerradas llegan por páginas, pero el número de "Finalizadas" del mes sale de los totales de todo el mes. Para que lo que se ve
  // alcance a lo que se cuenta, se siguen leyendo páginas hasta cubrir el inicio del mes elegido (o hasta donde llega el historial, 30 días).
  useEffect(() => {
    if (!verTodasInstalaciones || !hayMasCerradas || cargandoMas) return;
    const inicioDelMes = Date.parse(`${mes}-01T00:00:00-04:00`);
    const masVieja = historial.reduce((min, h) => Math.min(min, h.archivadoEn || Infinity), Infinity);
    if (masVieja > inicioDelMes) cargarMasCerradas();
  }, [verTodasInstalaciones, mes, hayMasCerradas, cargandoMas, historial, cargarMasCerradas]);

  // Instalación finalizada cuya plantilla se está viendo (se guarda la orden; el texto se arma al mostrarla).
  const [plantillaDe, setPlantillaDe] = useState(null);

  // Copia el texto y avisa con el toast (devuelve si pudo, para el visto del botón).
  const copiar = async (texto, mensaje) => {
    try {
      await navigator.clipboard.writeText(texto);
      setToastMsg({ type: 'success', text: mensaje });
      return true;
    } catch {
      setToastMsg({ type: 'error', text: 'No se pudo copiar.' });
      return false;
    }
  };


  // Totales del mes (solo ventas): lo cerrado sale de un documento por mes; lo de hoy, de las órdenes en vivo que ya están cargadas.
  const meses = useMemo(() => mesesDeTotales(ahora), [ahora]);
  const { contador, cargado: totalesCargados, error: errorTotales } = useEstadisticasMes(firebaseUser, verTodasInstalaciones, mes);
  const totales = useMemo(() => (totalesCargados || errorTotales ? totalesDelMes(contador, tickets, mes, ahora) : null), [contador, totalesCargados, errorTotales, tickets, mes, ahora]);

  const todasLasOrdenes = useMemo(() => unirInstalaciones(tickets, historial, ahora), [tickets, historial, ahora]);
  // Ventas: la lista es la del mes elegido arriba, para que sus números sean comparables con los totales del mes: lo cerrado en ese mes y,
  // solo en el mes actual, lo que sigue abierto. Al buscar se ve todo lo cargado, para no perder una orden del mes pasado.
  const mesActual = mesDe(ahora);
  const todas = useMemo(() => (!verTodasInstalaciones || busqueda.trim()
    ? todasLasOrdenes
    : todasLasOrdenes.filter((o) => {
      const cerrada = o.origen === 'historial' || o.estado === 'FINALIZADO' || o.estado === 'CANCELADO';
      return cerrada ? mesDe(fechaOrden(o)) === mes : mes === mesActual;
    })), [todasLasOrdenes, verTodasInstalaciones, busqueda, mes, mesActual]);
  // Las instaladas del mes elegido arriba (lo finalizado en ese mes), aunque se esté buscando algo.
  const porPlan = useMemo(() => (verTodasInstalaciones && verPorPlan
    ? instaladasPorPlan(todasLasOrdenes.filter((o) => mesDe(fechaOrden(o)) === mes), { tipo: tipoPorPlan, planes: catalogoPlanes.planes })
    : null), [verTodasInstalaciones, verPorPlan, todasLasOrdenes, mes, tipoPorPlan, catalogoPlanes.planes]);
  const cuantasPorCategoria = useMemo(() => todas.reduce((acc, o) => ({ ...acc, [categoriaOrden(o)]: (acc[categoriaOrden(o)] || 0) + 1 }), {}), [todas]);
  // Una promotora sin reconexiones ve solo instalaciones, sin selector; ventas lo tiene siempre (por las LOS).
  const conSelector = verTodasInstalaciones || Boolean(cuantasPorCategoria.RECONEXION);
  const vista = !conSelector ? 'INSTALACION' : categoria === 'LOS' && !verTodasInstalaciones ? 'TODO' : categoria;
  // Lo que se ve según el selector de arriba; los demás filtros, el conteo y el buscador trabajan sobre esto.
  const ordenes = useMemo(() => (vista === 'TODO' ? todas : todas.filter((o) => categoriaOrden(o) === vista)), [todas, vista]);
  const porFecha = useMemo(() => ordenes.filter((o) => enRangoFecha(fechaOrden(o), claveFecha, ahora)), [ordenes, claveFecha, ahora]);
  // Los promotores que hay en lo que se está viendo (para el selector y el resumen); el elegido que ya no está en la lista se descarta solo.
  const filasPromotor = useMemo(() => (verTodasInstalaciones ? resumenPorPromotor(porFecha) : []), [porFecha, verTodasInstalaciones]);
  const promotorActivo = filasPromotor.some((f) => (f.clave || '-') === promotor) ? promotor : 'TODOS';
  const base = useMemo(() => (promotorActivo === 'TODOS' ? porFecha : porFecha.filter((o) => claveDePromotor(o) === promotorActivo)), [porFecha, promotorActivo]);
  const conteo = useMemo(() => base.reduce((acc, o) => ({ ...acc, [o.vista.clave]: (acc[o.vista.clave] || 0) + 1 }), {}), [base]);
  const atrasadas = useMemo(() => base.filter((o) => atrasoOrden(o, ahora)).length, [base, ahora]);
  const visibles = useMemo(() => {
    const q = sinTildes(busqueda).trim();
    const lista = base.filter((o) => (filtro === 'TODAS' || o.vista.clave === filtro)
      && (!soloAtrasadas || atrasoOrden(o, ahora))
      && (!q || sinTildes(`${o.nombre} ${o.cedula} ${o.codigo} ${verTodasInstalaciones ? promotoraDeOrden(o) : ''}`).includes(q)));
    return ordenarOrdenes(lista, criterioOrden, ahora, direccion);
  }, [base, filtro, soloAtrasadas, busqueda, verTodasInstalaciones, criterioOrden, direccion, ahora]);

  // Cuántos de los filtros del panel (estado, atrasadas, fecha, promotor y orden) están puestos: se avisa en el botón aunque el panel esté cerrado.
  const filtrosActivos = [filtro !== 'TODAS', soloAtrasadas, claveFecha !== 'TODAS', promotorActivo !== 'TODOS', criterioOrden !== ORDEN_POR_DEFECTO || direccion !== DIRECCION_POR_DEFECTO].filter(Boolean).length;
  const hayFiltros = filtro !== 'TODAS' || busqueda !== '' || fecha !== 'TODAS' || promotorActivo !== 'TODOS' || soloAtrasadas || criterioOrden !== ORDEN_POR_DEFECTO || direccion !== DIRECCION_POR_DEFECTO;
  const limpiarFiltros = () => { setFiltro('TODAS'); setBusqueda(''); setFecha('TODAS'); setDia(''); setCalendarioAbierto(false); setPromotor('TODOS'); setSoloAtrasadas(false); setCriterioOrden(ORDEN_POR_DEFECTO); setDireccion(DIRECCION_POR_DEFECTO); };
  // Baja a Excel (CSV) lo que se ve ahora, con los filtros y el orden elegidos.
  const exportar = () => {
    descargarCsv(csvDeOrdenes(visibles, ahora), nombreArchivoExportacion(ahora));
    setToastMsg({ type: 'success', text: `Se exportaron ${visibles.length} ${visibles.length === 1 ? 'orden' : 'órdenes'}.` });
  };
  // Cualquier opción de la lista olvida el día elegido; el ícono del calendario (dentro del menú de Fecha) abre o cierra el calendario.
  const elegirFecha = (valor) => {
    setFecha(valor);
    setDia('');
    setCalendarioAbierto(false);
  };
  const abrirCalendario = () => {
    if (fecha === 'DIA') { setCalendarioAbierto((v) => !v); return; }
    setFecha('DIA');
    setCalendarioAbierto(true);
  };
  const elegirOrden = (valor) => { const [criterio, sentido] = valor.split(':'); setCriterioOrden(criterio); setDireccion(sentido); };
  const elegirPromotor = (clave) => setPromotor(promotorActivo === clave ? 'TODOS' : clave);

  const chip = (clave, texto, n) => (
    <Chip activo={filtro === clave} tamano="compacto" key={clave} type="button" onClick={() => setFiltro(clave)}>
      <span>{texto}</span>
      <Contador n={n} tono={filtro === clave ? 'bg-black/15' : 'bg-accent'} />
    </Chip>
  );

  // Los desplegables son el menú propio de la app (SelectMenu), como en la pantalla de la oficina.
  // `extra`: { onIconClick, iconLabel, displayLabel } de SelectMenu (el ícono como botón y un texto propio para el valor).
  const selector = (id, etiqueta, icono, valor, alCambiar, opciones, extra = {}) => (
    <div className="flex flex-col gap-1 min-w-0">
      <span className={ETIQUETA_FILTRO}>{etiqueta}</span>
      <SelectMenu id={id} ariaLabel={etiqueta} icon={icono} value={valor} onChange={alCambiar} items={opciones.map(([value, label]) => ({ value, label }))} {...extra} />
    </div>
  );

  return (
    <div className={isDarkMode ? 'dark' : ''}>
      <div className="min-h-dvh bg-fondo text-foreground flex flex-col font-sans transition-colors duration-200">
        <Toast toastMsg={toastMsg} onClose={() => setToastMsg(null)} />
        <EncabezadoSimple onAbrirMenu={onAbrirMenu} titulo={verTodasInstalaciones ? 'Instalaciones y LOS' : 'Instalaciones'} tituloCorto="Instalaciones" icono={Building2} nombre={currentUserName || currentUser} rol={etiquetaRol(role)} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} handleLogout={handleLogout} accion={puedeCrearVentas ? { texto: 'Nuevo', onClick: () => setCreandoVenta(true), deshabilitado: !verTodasInstalaciones && promotoraClaves.length === 0, ayuda: !verTodasInstalaciones && promotoraClaves.length === 0 ? 'Tu usuario todavía no tiene un nombre de promotor asignado' : 'Nueva venta o reconexión' } : null} />

        <main className="p-4 sm:p-6 max-w-[1400px] mx-auto w-full flex-1 space-y-3">
          {verTodasInstalaciones && cargado && <TotalesMes mes={mes} meses={meses} onCambiarMes={setMes} totales={totales} error={errorTotales} />}

          <div className="flex gap-2">
            <Buscador valor={busqueda} onCambiar={setBusqueda} etiqueta={verTodasInstalaciones ? 'Buscar por nombre, cédula, código o promotor' : 'Buscar por nombre, cédula o código'} placeholder={verTodasInstalaciones ? 'Buscar nombre, cédula, código o promotor' : 'Buscar nombre, cédula o código'} className="flex-1 min-w-0" />
            <BotonFiltros abierto={verFiltros} onClick={() => setVerFiltros((v) => !v)} cuenta={filtrosActivos} />
          </div>

          {conSelector && (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-4">
            <div role="group" aria-label="Qué órdenes ver" className="flex gap-1 p-1 rounded-campo bg-muted overflow-x-auto [scrollbar-width:none] md:max-w-xl lg:w-[36rem] lg:shrink-0">
              {[
                ['TODO', 'Todo', 'Todo', 'Todo', todas.length],
                ['INSTALACION', 'Instalaciones', 'Instal.', 'Inst.', cuantasPorCategoria.INSTALACION || 0],
                ['RECONEXION', 'Reconexiones', 'Reconex.', 'Rec.', cuantasPorCategoria.RECONEXION || 0],
                ...(verTodasInstalaciones ? [['LOS', 'LOS', 'LOS', 'LOS', cuantasPorCategoria.LOS || 0]] : []),
              ].map(([clave, texto, corto, minimo, n]) => (
                <button
                  key={clave}
                  type="button"
                  aria-pressed={vista === clave}
                  aria-label={`${texto} (${n})`}
                  onClick={() => { setCategoria(clave); setFiltro('TODAS'); }}
                  className={`flex-1 min-w-fit whitespace-nowrap px-1.5 sm:px-2 py-2 rounded-campo text-xs sm:text-sm font-bold transition-colors ${vista === clave ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  <span className="min-[360px]:hidden">{minimo}</span><span className="hidden min-[360px]:inline sm:hidden">{corto}</span><span className="hidden sm:inline">{texto}</span>
                  <Contador n={n} tono={vista === clave ? 'bg-accent' : 'bg-muted'} />
                </button>
              ))}
            </div>

          {verTodasInstalaciones && (
            <div role="group" aria-label="Ver solo finalizadas o canceladas" className="flex flex-wrap gap-2">
              {[['INSTALADA', 'Finalizadas'], ['CANCELADA', 'Canceladas']].map(([clave, texto]) => (
                <Chip activo={filtro === clave} tamano="compacto" key={clave} type="button" onClick={() => setFiltro(filtro === clave ? 'TODAS' : clave)}>
                  <span>{texto}</span>
                  <Contador n={conteo[clave] || 0} tono={filtro === clave ? 'bg-black/15' : 'bg-accent'} />
                </Chip>
              ))}
            </div>
          )}

          </div>
          )}

          <Colapsable>{verFiltros && (
            <div className="rounded-card border border-transparent bg-card p-3 space-y-4 shadow-card">
              <div className="space-y-1.5">
                <p className={ETIQUETA_FILTRO}>Estado</p>
                <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
                  {chip('TODAS', 'Todas', base.length)}
                  {ORDEN_ESTADOS_PROMOTORA.filter((c) => conteo[c]).map((c) => chip(c, etiquetaFiltroEstado(c, vista), conteo[c]))}
                  {(atrasadas > 0 || soloAtrasadas) && (
                    <Chip activo={soloAtrasadas} tamano="compacto" type="button" onClick={() => setSoloAtrasadas((v) => !v)}>
                      <span>Atrasadas</span>
                      <Contador n={atrasadas} tono={soloAtrasadas ? 'bg-black/15' : 'bg-accent'} />
                    </Chip>
                  )}
                </div>
              </div>

              <div className={`grid gap-2 grid-cols-1 min-[360px]:grid-cols-2 ${verTodasInstalaciones ? 'md:grid-cols-3 md:max-w-2xl' : 'md:max-w-md'}`}>
                {selector('filtro-fecha', 'Fecha', CalendarDays, fecha, elegirFecha, FILTROS_FECHA, {
                  onIconClick: abrirCalendario,
                  iconLabel: 'Elegir una fecha en el calendario',
                  displayLabel: fecha === 'DIA' ? (dia ? fechaCorta(dia) : 'Elegir fecha') : undefined,
                })}
                {verTodasInstalaciones && selector('filtro-promotor', 'Promotor', Megaphone, promotorActivo, setPromotor, [['TODOS', `Todos (${porFecha.length})`], ...filasPromotor.map((f) => [f.clave || '-', `${f.nombre} (${f.total})`])])}
                <div className="min-[360px]:col-span-2 md:col-span-1 min-w-0">{selector('filtro-orden', 'Ordenar por', ArrowDownAZ, `${criterioOrden}:${direccion}`, elegirOrden, OPCIONES_ORDEN_DIRECCION)}</div>
              </div>
              {fecha === 'DIA' && calendarioAbierto && (
                <Calendario valor={dia} max={fechaISO(ahora)} onElegir={(iso) => { setDia(iso); setCalendarioAbierto(false); }} onCerrar={() => setCalendarioAbierto(false)} />
              )}
              {fecha === 'DIA' && <p className="text-etiqueta text-muted-foreground">Las órdenes cerradas se conservan {verTodasInstalaciones ? RETENCION_DIAS_HISTORIAL_VENTAS : RETENCION_DIAS_HISTORIAL} días; de un día anterior solo salen las que siguen abiertas.</p>}

              {verTodasInstalaciones && (
                <div className="flex flex-wrap gap-2 pt-3 border-t border-border">
                  <Boton variante="secundario" tamano="normal" type="button" aria-expanded={verResumen} onClick={() => setVerResumen((v) => !v)}>
                    Resumen por promotor <ChevronDown className={`w-3.5 h-3.5 transition-transform ${verResumen ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </Boton>
                  <Boton variante="secundario" tamano="normal" type="button" aria-expanded={verPorPlan} onClick={() => setVerPorPlan((v) => !v)}>
                    Instaladas por plan <ChevronDown className={`w-3.5 h-3.5 transition-transform ${verPorPlan ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </Boton>
                  <BotonExportar
                    onClick={exportar}
                    disabled={visibles.length === 0}
                    title="Bajar a Excel (CSV) lo que se ve ahora"
                    etiqueta={`Exportar a Excel (${visibles.length})`}
                  />
                </div>
              )}
              <Colapsable>{verTodasInstalaciones && verResumen && <ResumenPromotores filas={filasPromotor} vista={vista} elegida={promotorActivo} onElegir={elegirPromotor} />}</Colapsable>
              <Colapsable>{porPlan && (
                <TablaPorPlan
                  conteo={porPlan}
                  tipo={tipoPorPlan}
                  onTipo={setTipoPorPlan}
                  titulo={`Instaladas por plan · ${nombreMes(mes)}`}
                  nota={hayMasCerradas ? <p className="text-etiqueta text-muted-foreground">Faltan cerradas por cargar: el conteo es de lo cargado.</p> : null}
                />
              )}</Colapsable>
            </div>
          )}</Colapsable>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="text-xs text-muted-foreground font-medium">
              {visibles.length} de {ordenes.length} {vista === 'LOS' ? 'averías LOS' : vista === 'RECONEXION' ? 'reconexiones' : vista === 'TODO' ? 'órdenes' : 'instalaciones'}
              {verTodasInstalaciones && !busqueda.trim() && ` de ${nombreMes(mes)}`}
              {hayMasCerradas && <span className="text-muted-foreground"> · faltan cerradas por cargar</span>}
              {hayFiltros && <Boton variante="enlace" className="ml-2" type="button" onClick={limpiarFiltros}>Limpiar filtros</Boton>}
            </p>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              {puedeEditarPlanes && <Boton variante="secundario" tamano="normal" icono={Tag} className="max-lg:h-11" onClick={() => setVerPlanes(true)}>Planes</Boton>}
              <Segmentado compacto tactil ariaLabel="Cómo ver las órdenes" opciones={[{ id: 'TARJETAS', etiqueta: 'Tarjetas', icono: LayoutGrid }, { id: 'LISTA', etiqueta: 'Lista', icono: List }]} valor={formato} onCambiar={setFormato} />
            </div>
          </div>

          {sinNombre ? (
            <p role="alert" className="text-sm text-amber-700 dark:text-amber-400 text-center py-10 max-w-md mx-auto">Tu usuario todavía no tiene un nombre de promotor asignado, por eso no ves instalaciones. Pídele al administrador que lo agregue en Usuarios.</p>
          ) : error ? (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400 text-center py-10">No se pudieron cargar las instalaciones. Revisa tu conexión e intenta de nuevo.</p>
          ) : !cargado ? (
            <Cargando variante="lista" texto="Cargando instalaciones..." />
          ) : visibles.length === 0 ? (
            ordenes.length === 0
              ? <EstadoVacio titulo={vista === 'LOS' ? 'Todavía no hay averías LOS' : vista === 'RECONEXION' ? 'Todavía no hay reconexiones' : vista === 'TODO' ? 'Todavía no hay órdenes' : 'Todavía no hay instalaciones'} />
              : <EstadoVacio icono={SearchX} titulo="Ninguna orden coincide con los filtros">Prueba quitar algún filtro o cambiar lo que buscas.</EstadoVacio>
          ) : formato === 'LISTA' ? (
            <ListaInstalaciones key={`${categoria}-${vista}-lista`} className="animate-fade-in" ordenes={visibles} onVerPlantilla={setPlantillaDe} mostrarTipo={conSelector} ahora={ahora} />
          ) : (
            <ul key={`${categoria}-${vista}`} className="grid gap-2.5 grid-cols-1 md:grid-cols-2 xl:grid-cols-3 animate-fade-in">
              {visibles.map((o, i) => <TarjetaInstalacion key={o.id} indice={i} orden={o} onVerPlantilla={setPlantillaDe} onCopy={copiar} mostrarTipo={conSelector} ahora={ahora} />)}
            </ul>
          )}

          {hayMasCerradas && cargado && (
            <div className="flex flex-col items-center gap-1.5 pt-1">
              <Boton variante="secundario" tamano="normal" type="button" onClick={cargarMasCerradas} disabled={cargandoMas}>
                {cargandoMas && <Spinner />}{cargandoMas ? 'Cargando...' : 'Cargar más cerradas'}
              </Boton>
              <p className="text-etiqueta text-muted-foreground text-center">Se muestran las cerradas más recientes; los números y filtros son de lo cargado.</p>
            </div>
          )}

          <p className="text-etiqueta text-muted-foreground text-center pt-2">
            {verTodasInstalaciones ? <>Ves las instalaciones y reconexiones de todas las promotoras y las averías LOS. </> : promotoraNombres.length > 0 && <>Ves las instalaciones y reconexiones de: {promotoraNombres.join(', ')}. </>}
            Las terminadas o canceladas se muestran durante {verTodasInstalaciones ? RETENCION_DIAS_HISTORIAL_VENTAS : RETENCION_DIAS_HISTORIAL} días.
          </p>
        </main>
        <PieVersion />

        {creandoVenta && (
          <Suspense fallback={null}>
            <NuevaVentaModal perfil={{ verTodas: verTodasInstalaciones, promotoraNombres, promotoraClaves }} tickets={tickets} catalogoPlanes={catalogoPlanes} onCrear={crearVenta} onClose={() => setCreandoVenta(false)} />
          </Suspense>
        )}

        {verPlanes && puedeEditarPlanes && (
          <Suspense fallback={null}>
            <PlanesModal catalogo={catalogoPlanes} onClose={() => setVerPlanes(false)} />
          </Suspense>
        )}

        {plantillaDe && <PlantillaFinalModal orden={plantillaDe} texto={textoPlantillaFinal(plantillaDe)} onCopy={copiar} onClose={() => setPlantillaDe(null)} />}
      </div>
    </div>
  );
}
