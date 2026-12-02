import { useSoloLectura } from '../utils/contextoSoloLectura';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileText, Network, RefreshCw, Search, SearchX } from 'lucide-react';
import { etiquetaRol } from '../constants';
import BotonExportar from './BotonExportar';
import BotonLimpiarBusqueda from './BotonLimpiarBusqueda';
import Colapsable from './Colapsable';
import { useToast } from '../hooks/useToast';
import { useTema } from '../hooks/useTema';
import { useAhora } from '../hooks/useAhora';
import { useInstalacionesInfra } from '../hooks/useInstalacionesInfra';
import { PERIODOS_INFRAESTRUCTURA, PERIODO_RANGO, desdePeriodo, FILTROS_ANOTADA, filtrarInstalaciones, filtrarPorAnotada, limitesRango } from '../utils/instalacionesInfra';
import { fechaCorta, fechaISO } from '../utils/calendario';
import { exportInstalacionesToCsv } from '../utils/exportReport';
import { tiempoTranscurrido } from '../utils/enCamino';
import Toast from './Toast';
import PlantillaFinalModal from './modals/PlantillaFinalModal';
import EncabezadoSimple from './EncabezadoSimple';
import PieVersion from './PieVersion';
import BotonFiltros from './BotonFiltros';
import { BUSCADOR } from './estilos';
import Chip from './Chip';
import Boton from './Boton';
import RangoFechas from './RangoFechas';
import { FilaDeslizable } from './BarraFiltros';
import HistorialInfra from './HistorialInfra';
import PagoAdicionalInfra from './PagoAdicionalInfra';
import Pestanas from './Pestanas';
import { usePagoAdicionalInfra } from '../hooks/usePagoAdicionalInfra';
import EstadoVacio from './EstadoVacio';
import Cargando from './Cargando';
import { legible } from '../utils/nombreTecnico';

const fechaHora = (ms) => (ms ? new Date(ms).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' }) : '-');
const dato = (valor) => valor || '-';
// La salida suave de una fila solo en la tabla (pantalla mediana o grande) y sin "reducir movimiento"; en el celular la fila se va al instante.
const filasAnimadas = () => window.matchMedia('(min-width: 768px) and (prefers-reduced-motion: no-preference)').matches;
const SIN = (obj, id) => { const copia = { ...obj }; delete copia[id]; return copia; };
const ETIQUETA = 'text-etiqueta font-bold text-muted-foreground';

// Pantalla de INFRAESTRUCTURA: las instalaciones realizadas, con la NAP y el puerto donde quedó conectado cada cliente nuevo. Solo lee las órdenes; lo único que escribe es el check de "ya la anoté".
// `onAbrirMenu`: cuando un administrador está aquí dentro del menú lateral, el botón ☰ que lo abre en el celular.
export default function InfraestructuraApp({ auth, onAbrirMenu }) {
  const soloLectura = useSoloLectura();
  const { firebaseUser, currentUserName, currentUser, role, handleLogout, puedeVerHistorial, puedeAgregarPagos } = auth;
  // Con el permiso de historial hay dos pestañas: Instalaciones y el historial de órdenes (que se lee la primera vez que se abre y queda montado). Con el de pagos adicionales, una más: Pago adicional.
  const [pestana, setPestana] = useState('instalaciones');
  const [historialAbierto, setHistorialAbierto] = useState(false);
  const [ranuraHistorial, setRanuraHistorial] = useState(null);
  const verHistorial = puedeVerHistorial === true && pestana === 'historial';
  const verPagos = puedeAgregarPagos === true && pestana === 'pagos';
  const hayPestanas = puedeVerHistorial === true || puedeAgregarPagos === true;
  const opcionesPestanas = [
    { id: 'instalaciones', etiqueta: 'Instalaciones' },
    ...(puedeVerHistorial === true ? [{ id: 'historial', etiqueta: 'Historial' }] : []),
    ...(puedeAgregarPagos === true ? [{ id: 'pagos', etiqueta: 'Pago adicional' }] : []),
  ];
  const elegirPestana = (valor) => { setPestana(valor); if (valor === 'historial') setHistorialAbierto(true); };
  const [isDarkMode, setIsDarkMode] = useTema(currentUser);
  const { toastMsg, setToastMsg } = useToast();
  const pago = usePagoAdicionalInfra({ firebaseUser: puedeAgregarPagos === true ? firebaseUser : null, usuario: currentUser, activo: verPagos, setToastMsg });
  const ahora = useAhora();
  const { instalaciones, marcas, marcar, cargado, error, actualizadoEn, actualizando, actualizar } = useInstalacionesInfra(firebaseUser);
  const [periodo, setPeriodo] = useState('30');
  const [busqueda, setBusqueda] = useState('');
  const [anotada, setAnotada] = useState('TODAS');
  // Las que se acaban de marcar (rebote de la casilla) y las que se van de la lista por el filtro: 'espera' (se ve
  // un instante lo que pasó) y 'sale' (se encoge).
  const [recien, setRecien] = useState({});
  const [saliendo, setSaliendo] = useState({});
  const temporizadores = useRef([]);
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);
  const luego = (fn, ms) => { temporizadores.current.push(setTimeout(fn, ms)); };
  // El rango de fechas ("Rango"): al elegirlo empieza con la última semana y se ajusta con los dos calendarios.
  const [rango, setRango] = useState(() => ({ desde: fechaISO(desdePeriodo('7')), hasta: fechaISO(Date.now()) }));
  const limites = limitesRango(ahora);
  const [plantillaDe, setPlantillaDe] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtrosActivos = (periodo !== '30' ? 1 : 0) + (anotada !== 'TODAS' ? 1 : 0);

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

  const filas = useMemo(() => {
    const base = filtrarInstalaciones(instalaciones, { periodo, busqueda, desde: rango.desde, hasta: rango.hasta });
    const pasan = new Set(filtrarPorAnotada(base, marcas, anotada).map((f) => f.id));
    // La fila que acaba de dejar de cumplir el filtro se queda mientras sale.
    return base.filter((f) => pasan.has(f.id) || saliendo[f.id]);
  }, [instalaciones, marcas, periodo, busqueda, rango, anotada, saliendo]);
  const etiquetaPeriodo = periodo === PERIODO_RANGO
    ? `del ${fechaCorta(rango.desde)} al ${fechaCorta(rango.hasta)}`
    : PERIODOS_INFRAESTRUCTURA.find((p) => p.valor === periodo)?.etiqueta || '';

  const botonPlantilla = (f, clase) => (
    <Boton variante="secundario" tamano="normal" icono={FileText} className={clase} type="button" onClick={() => setPlantillaDe(f)} disabled={!f.plantilla} title={f.plantilla ? `Ver la plantilla final de ${f.codigo}` : 'Esta orden no tiene plantilla final'} aria-label={`Ver plantilla final de ${f.codigo}`}>
      Plantilla
    </Boton>
  );

  const alMarcar = async (f, valor) => {
    if (valor) {
      setRecien((r) => ({ ...r, [f.id]: true }));
      luego(() => setRecien((r) => SIN(r, f.id)), 1800);
    }
    // En "Por anotar" la que se marca (o en "Anotadas" la que se desmarca) deja de cumplir el filtro: se ve un instante y sale encogiéndose.
    if (filasAnimadas() && ((valor && anotada === 'POR_ANOTAR') || (!valor && anotada === 'ANOTADAS'))) {
      setSaliendo((s) => ({ ...s, [f.id]: 'espera' }));
      luego(() => setSaliendo((s) => (s[f.id] ? { ...s, [f.id]: 'sale' } : s)), 700);
      luego(() => setSaliendo((s) => SIN(s, f.id)), 1000);
    }
    if (!(await marcar(f, valor, currentUserName || currentUser))) {
      setRecien((r) => SIN(r, f.id));
      setSaliendo((s) => SIN(s, f.id));
      setToastMsg({ type: 'error', text: 'No se pudo guardar la marca. Intenta de nuevo.' });
    }
  };

  // El check de "ya la anoté": en el celular con letra y casilla grandes; en la tabla, solo la casilla.
  const checkAnotada = (f, conTexto) => {
    const marca = marcas[f.id];
    return (
      <label className={`inline-flex items-center gap-2.5 cursor-pointer ${conTexto ? 'min-h-[44px] w-full text-sm font-bold' : 'p-1 max-lg:p-2.5'}`}>
        <input type="checkbox" disabled={soloLectura} checked={Boolean(marca)} onChange={(e) => alMarcar(f, e.target.checked)} aria-label={`Ya anoté la instalación ${f.codigo}`} className={`w-6 h-6 shrink-0 accent-red-600 cursor-pointer ${recien[f.id] ? 'animate-pulso-numero' : ''}`} />
        {conTexto && <span>{marca ? <>Anotada{marca.por ? ` por ${marca.por}` : ''}<span className="block text-xs font-normal text-muted-foreground">{fechaHora(marca.en)}</span></> : 'Ya la anoté'}</span>}
      </label>
    );
  };

  const chipAnotada = ({ valor, etiqueta }) => (
    <Chip activo={anotada === valor} tamano="compacto" key={valor} type="button" onClick={() => setAnotada(valor)}>
      {etiqueta}
    </Chip>
  );

  const chip = ({ valor, etiqueta }) => (
    <Chip activo={periodo === valor} tamano="compacto" key={valor} type="button" onClick={() => setPeriodo(valor)}>
      {etiqueta}
    </Chip>
  );

  return (
    <div className={isDarkMode ? 'dark' : ''}>
      {/* Con el historial a la vista la pantalla es una columna de alto fijo: la lista del historial es la que se desplaza, con la búsqueda y las pestañas siempre arriba. */}
      <div className={`${verHistorial ? 'h-dvh overflow-hidden' : 'min-h-dvh'} bg-fondo text-foreground flex flex-col font-sans transition-colors duration-200`}>
        <Toast toastMsg={toastMsg} onClose={() => setToastMsg(null)} />
        <EncabezadoSimple onAbrirMenu={onAbrirMenu} titulo="Infraestructura" icono={Network} nombre={currentUserName || currentUser} rol={etiquetaRol(role)} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} handleLogout={handleLogout} />

        {hayPestanas && (
          <div className="px-4 sm:px-6 pt-2 max-w-[1400px] mx-auto w-full shrink-0">
            {/* `derecha`: hueco a la derecha de las pestañas; el historial pinta aquí "Actualizado hace…" y su botón Actualizar. */}
            <Pestanas ariaLabel="Sección" opciones={opcionesPestanas} valor={pestana} onCambiar={elegirPestana} derecha={puedeVerHistorial === true ? <div ref={setRanuraHistorial} className="min-w-0 flex items-center gap-3 pb-1.5" /> : null} />
          </div>
        )}
        {puedeVerHistorial === true && historialAbierto && <HistorialInfra auth={auth} visible={verHistorial} copiar={copiar} setToastMsg={setToastMsg} ranura={ranuraHistorial} />}

        {puedeAgregarPagos === true && (
          <main className={`p-4 sm:p-6 max-w-[1400px] mx-auto w-full flex-1${verPagos ? '' : ' hidden'}`}>
            {verPagos && <PagoAdicionalInfra pago={pago} />}
          </main>
        )}

        <main className={`p-4 sm:p-6 max-w-[1400px] mx-auto w-full flex-1 space-y-3${verHistorial || verPagos ? ' hidden' : ''}`}>
          {!cargado ? (
            <Cargando variante="lista" texto="Cargando instalaciones..." />
          ) : error && !actualizadoEn ? (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400 text-center py-10">No se pudieron cargar las instalaciones. Revisa tu conexión e intenta de nuevo.</p>
          ) : (
            <>
              <div className="flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Buscar por cliente, código, técnico o NAP"
                    placeholder="Cliente, código o NAP"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    className={BUSCADOR}
                  />
                  <BotonLimpiarBusqueda valor={busqueda} onLimpiar={() => setBusqueda('')} />
                </div>
                <BotonFiltros abierto={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)} cuenta={filtrosActivos} />
                <BotonExportar
                  grande
                  onClick={() => exportInstalacionesToCsv(filas, `${etiquetaPeriodo}${busqueda.trim() ? ` · "${busqueda.trim()}"` : ''}`)}
                  disabled={!filas.length}
                  ariaLabel="Exportar a Excel"
                  title="Exportar a Excel"
                  etiqueta="Exportar"
                  etiquetaSoloPc
                />
              </div>

              <Colapsable>{filtersOpen && (
                <div className="rounded-card border border-transparent bg-card p-3 shadow-card">
                  <div className="space-y-2">
                    <FilaDeslizable ariaLabel="Período">{[...PERIODOS_INFRAESTRUCTURA, { valor: PERIODO_RANGO, etiqueta: 'Rango' }].map(chip)}</FilaDeslizable>
                    {periodo === PERIODO_RANGO && (
                      <RangoFechas desde={rango.desde} hasta={rango.hasta} onDesde={(v) => setRango((r) => ({ ...r, desde: v }))} onHasta={(v) => setRango((r) => ({ ...r, hasta: v }))} minimo={limites.min} maximo={limites.max} />
                    )}
                    <FilaDeslizable ariaLabel="Anotadas">{FILTROS_ANOTADA.map(chipAnotada)}</FilaDeslizable>
                  </div>
                </div>
              )}</Colapsable>

              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground min-w-0" aria-live="polite">
                  <span className="font-bold text-foreground">{filas.length} {filas.length === 1 ? 'instalación' : 'instalaciones'}</span> · {error ? 'No se pudo actualizar.' : `Actualizado ${tiempoTranscurrido(actualizadoEn, ahora)}.`}
                </p>
                <Boton variante="secundario" tamano="normal" icono={RefreshCw} girando={actualizando} onClick={actualizar} disabled={actualizando} aria-label="Actualizar" title="Actualizar" className="shrink-0 max-sm:!px-0 max-sm:w-11">
                  <span className="max-sm:hidden">{actualizando ? 'Actualizando...' : 'Actualizar'}</span>
                </Boton>
              </div>

              {!filas.length ? (
                instalaciones.length
                  ? <EstadoVacio icono={SearchX} titulo="Ninguna instalación coincide">Prueba quitar algún filtro o cambiar lo que buscas.</EstadoVacio>
                  : <EstadoVacio titulo="Todavía no hay instalaciones realizadas">Aparecen aquí cuando el técnico las termina.</EstadoVacio>
              ) : (
                <>
                  {/* Celular: una tarjeta por instalación. */}
                  <ul className="md:hidden flex flex-col gap-2">
                    {filas.map((f) => (
                      <li key={f.id} className="rounded-card border border-transparent bg-card p-3 space-y-2 shadow-card">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-sm break-words">{f.cliente || 'Sin nombre'}</p>
                            <p className="text-xs text-muted-foreground">{dato(f.codigo)} · {fechaHora(f.fecha)}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 rounded-campo bg-secondary p-2">
                          <div className="min-w-0"><p className={ETIQUETA}>NAP</p><p className="text-sm font-black break-words">{dato(f.nap)}</p></div>
                          <div className="min-w-0"><p className={ETIQUETA}>Puerto</p><p className="text-sm font-black">{dato(f.puerto)}</p></div>
                        </div>
                        {f.direccion && <p className="text-xs text-card-foreground break-words">{f.direccion}</p>}
                        <p className="text-xs text-muted-foreground">Técnico: {dato(legible(f.tecnico || ''))} · Puertos libres: {dato(f.puertosDisponibles)}</p>
                        {botonPlantilla(f, 'w-full')}
                        <div className="border-t border-border pt-1">{checkAnotada(f, true)}</div>
                      </li>
                    ))}
                  </ul>

                  {/* Escritorio: tabla. */}
                  <div className="hidden md:block rounded-card border border-transparent bg-card overflow-x-auto shadow-card">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-secondary text-etiqueta text-muted-foreground">
                        <tr>
                          {['Fecha', 'Código', 'Cliente', 'Dirección', 'Técnico', 'NAP', 'Puerto', 'Puertos libres', 'Plantilla', 'Anotada'].map((c) => <th key={c} scope="col" className="px-3 py-2.5 font-bold">{c}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filas.map((f) => (
                          <tr key={f.id} className={`align-top hover:bg-secondary transition-opacity duration-500 ${marcas[f.id] ? 'opacity-60' : ''}${saliendo[f.id] === 'sale' ? ' fila-saliendo' : ''}`}>
                            <td className="px-3 py-2.5 min-w-[6.5rem]">{fechaHora(f.fecha)}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap font-bold">{dato(f.codigo)}</td>
                            <td className="px-3 py-2.5 min-w-[8rem]">{dato(f.cliente)}</td>
                            <td className="px-3 py-2.5 min-w-[10rem] text-card-foreground">{dato(f.direccion)}</td>
                            <td className="px-3 py-2.5 min-w-[7rem]">{dato(legible(f.tecnico || ''))}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap font-black">{dato(f.nap)}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap font-black">{dato(f.puerto)}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">{dato(f.puertosDisponibles)}</td>
                            <td className="px-3 py-2.5">{botonPlantilla(f, '')}</td>
                            <td className="px-3 py-2.5 text-center" title={marcas[f.id] ? `Anotada por ${marcas[f.id].por || '-'} · ${fechaHora(marcas[f.id].en)}` : 'Marca cuando la hayas anotado'}>{checkAnotada(f, false)}</td>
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
        {plantillaDe && <PlantillaFinalModal orden={{ codigo: plantillaDe.codigo, nombre: plantillaDe.cliente }} texto={plantillaDe.plantilla} onCopy={copiar} onClose={() => setPlantillaDe(null)} />}
        {/* En el Historial el pie va al final de la lista (ver ContenidoConPie): aquí quedaría siempre a la vista. */}
        {!verHistorial && <PieVersion />}
      </div>
    </div>
  );
}
