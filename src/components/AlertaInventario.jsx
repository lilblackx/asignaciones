import { useSoloLectura } from '../utils/contextoSoloLectura';
import { useEffect, useState } from 'react';
import { Bell, ChevronDown, ClipboardCopy, PackageCheck, PackageX, Pencil, RefreshCw, Search, Send, Unlock } from 'lucide-react';
import Modal, { CENTRADO_AMPLIO, CENTRADO_ESTRECHO, PANEL_COMPLETO, PANEL_PAGINA } from './Modal';
import EncabezadoModulo from './EncabezadoModulo';
import Colapsable from './Colapsable';
import PieVersion from './PieVersion';
import BotonLimpiarBusqueda from './BotonLimpiarBusqueda';
import { ESTADOS_CON_ALERTA, TEXTO_ESTADO_ENVIO } from '../utils/envioInventario';
import Spinner from './Spinner';
import BotonFiltros from './BotonFiltros';
import { BUSCADOR, TITULO_SECCION } from './estilos';
import ChipFiltro from './Chip';
import Boton from './Boton';
import CorregirEnvioModal from './modals/CorregirEnvioModal';
import Aviso from './Aviso';
import EstadoVacio from './EstadoVacio';
import { legible } from '../utils/nombreTecnico';

const ETIQUETA_ESTADO = {
  SERIAL_NO_ENCONTRADO: 'Serial no existe',
  SERIAL_YA_INSTALADO: 'Ya instalado',
  EQUIPO_NO_ASIGNADO: 'No está con técnico',
  SIN_SERIAL: 'Sin serial',
  TECNICO_NO_VINCULADO: 'Técnico sin vincular',
  TECNICO_NO_ENCONTRADO: 'Técnico no existe',
  TECNICO_INACTIVO: 'Técnico inactivo',
  EQUIPO_OTRO_TECNICO: 'Equipo de otro técnico',
  ERROR: 'Error al enviar',
  ENVIADO: 'Enviado',
  PENDIENTE: 'Pendiente',
  DESCARTADO: 'Descartada',
};
const ESTILO_ESTADO = {
  ENVIADO: 'bg-emerald-700 text-white',
  PENDIENTE: 'bg-amber-500 text-black',
  DESCARTADO: 'bg-zinc-400 dark:bg-zinc-600 text-white',
};
const ESTILO_ALERTA = 'bg-red-600 text-white';
const ETIQUETA_ACCION = { instalacion_nueva: 'Instalación', cambio_equipo: 'Cambio de equipo', averia: 'Material de avería' };
const fechaHora = (ms) => (ms ? new Date(ms).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' }) : '-');

// Aviso en la pantalla principal, solo para los usuarios del módulo: hay órdenes aprobadas que no se pudieron descontar del
// inventario del almacén.
export function AvisoInventario({ cantidad, pendientes = 0, onAbrir }) {
  // Lo que necesita a alguien (rojo) manda sobre lo que se reintenta solo (ámbar).
  const urgente = cantidad > 0;
  return (
    <Colapsable>
      {(cantidad > 0 || pendientes > 0) && (
        <Aviso
          className="mb-3"
          nivel={urgente ? 'error' : 'atencion'}
          role="alert"
          icono={PackageX}
          titulo={urgente
            ? `${cantidad === 1 ? '1 orden aprobada no se envió' : `${cantidad} órdenes aprobadas no se enviaron`} al inventario del almacén.`
            : `${pendientes === 1 ? '1 orden espera' : `${pendientes} órdenes esperan`} para enviarse al inventario (se reintenta sola cada 15 minutos).`}
          accion={{ etiqueta: 'Ver', onClick: onAbrir }}
        />
      )}
    </Colapsable>
  );
}

function Chip({ estado }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-etiqueta font-black ${ESTILO_ESTADO[estado] || ESTILO_ALERTA}`}>{ETIQUETA_ESTADO[estado] || estado}</span>;
}

function Detalle({ envio }) {
  return (
    <p className="text-etiqueta text-muted-foreground">
      {ETIQUETA_ACCION[envio.accion] || 'Orden'}{envio.tecnico || envio.tecnicoOrden ? ` · ${legible(envio.tecnico || envio.tecnicoOrden)}` : ''} · {fechaHora(envio.actualizadoEn)}
    </p>
  );
}

function Serial({ serial }) {
  if (!serial) return null;
  return (
    <p className="text-etiqueta text-muted-foreground">
      Serial: <span className="font-mono font-bold text-foreground break-all">{serial}</span>
    </p>
  );
}

function TarjetaAlerta({ envio, onReintentar, onReenviarAviso, onDescartar, onCorregir, onLiberar }) {
  const soloLectura = useSoloLectura();
  const [ocupado, setOcupado] = useState(false);
  const [avisando, setAvisando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [confirmandoLiberar, setConfirmandoLiberar] = useState(false);
  const motivo = envio.mensaje || TEXTO_ESTADO_ENVIO[envio.estado] || '';

  const reintentar = async () => {
    setOcupado(true);
    await onReintentar(envio);
    setOcupado(false);
  };
  const reenviarAviso = async () => {
    setAvisando(true);
    await onReenviarAviso(envio);
    setAvisando(false);
  };
  // "Ya instalado": el equipo quedó ocupado por un envío anterior de otra orden. El Worker comprueba que sea así antes de liberarlo.
  const liberar = async () => {
    setOcupado(true);
    await onLiberar(envio);
    setOcupado(false);
    setConfirmandoLiberar(false);
  };
  const descartar = async () => {
    setOcupado(true);
    const ok = await onDescartar(envio);
    if (!ok) { setOcupado(false); setConfirmando(false); }
  };

  return (
    <li className="bg-card border-2 border-red-200 dark:border-red-900/50 rounded-card p-3 space-y-2 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-black text-foreground break-words">{envio.codigo || 'S/C'}{envio.cliente ? ` - ${envio.cliente}` : ''}</p>
          <Detalle envio={envio} />
        </div>
        <Chip estado={envio.estado} />
      </div>
      <Serial serial={envio.serial} />
      {motivo && <p className="text-xs text-red-700 dark:text-red-300 leading-snug">{motivo}</p>}
      <div className={soloLectura ? 'hidden' : 'flex flex-wrap gap-2 pt-1'}>
        <Boton variante="principal" tamano="grande" className="flex-1 min-w-[8rem]" type="button" onClick={reintentar} disabled={ocupado}>
          <RefreshCw className={`w-3.5 h-3.5 ${ocupado ? 'animate-spin' : ''}`} aria-hidden="true" /> {ocupado ? 'Enviando...' : 'Reintentar'}
        </Boton>
        {confirmando ? (
          <div className="flex-1 min-w-[8rem] flex gap-2">
            <Boton variante="principal" tamano="grande" className="flex-1" type="button" onClick={descartar} disabled={ocupado}>Sí, descartar</Boton>
            <Boton variante="secundario" tamano="grande" type="button" onClick={() => setConfirmando(false)} disabled={ocupado}>No</Boton>
          </div>
        ) : (
          <Boton variante="secundario" tamano="grande" className="flex-1 min-w-[8rem]" type="button" onClick={() => setConfirmando(true)} disabled={ocupado}>
            Descartar
          </Boton>
        )}
        {envio.estado === 'SERIAL_YA_INSTALADO' && onLiberar && (confirmandoLiberar ? (
          <div className="w-full rounded-campo border border-amber-500 bg-amber-50 dark:bg-amber-950/30 p-2.5 space-y-2">
            <p className="text-xs text-amber-900 dark:text-amber-100 leading-snug">Se comprueba que ese equipo quedó ocupado por un envío anterior de otra orden del cliente que figura (que después se envió con otro serial). Si es así, el equipo vuelve a «Con Técnico», se devuelve el material duplicado de ese envío viejo y se reintenta esta orden. Si no se puede comprobar, no se cambia nada.</p>
            <div className="flex gap-2">
              <Boton variante="principal" tamano="grande" className="flex-1" type="button" onClick={liberar} disabled={ocupado}>{ocupado ? 'Liberando...' : 'Sí, liberar y reintentar'}</Boton>
              <Boton variante="secundario" tamano="grande" type="button" onClick={() => setConfirmandoLiberar(false)} disabled={ocupado}>No</Boton>
            </div>
          </div>
        ) : (
          <Boton variante="secundario" tamano="compacto" className="w-full" type="button" onClick={() => setConfirmandoLiberar(true)} disabled={ocupado}>
            <Unlock className="w-3.5 h-3.5" aria-hidden="true" /> Liberar equipo y reintentar
          </Boton>
        ))}
        <Boton variante="secundario" tamano="compacto" className="w-full" type="button" onClick={() => onCorregir(envio)} disabled={ocupado}>
          <Pencil className="w-3.5 h-3.5" aria-hidden="true" /> Corregir la orden (serial, metraje, conectores)
        </Boton>
        <Boton variante="secundario" tamano="compacto" className="w-full" type="button" onClick={reenviarAviso} disabled={ocupado || avisando}>
          <Bell className="w-3.5 h-3.5" aria-hidden="true" /> {avisando ? 'Reenviando aviso...' : 'Reenviar aviso a la app del almacén'}
        </Boton>
      </div>
    </li>
  );
}

const unidad = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Lo que se envió de una orden, en líneas (lo mismo que se copia).
function lineasEnvio(e) {
  const lineas = [
    `${e.codigo || 'S/C'}${e.cliente ? ` - ${e.cliente}` : ''}`,
    `${ETIQUETA_ACCION[e.accion] || 'Orden'}${e.tecnico || e.tecnicoOrden ? ` · ${e.tecnico || e.tecnicoOrden}` : ''}`,
    `Estado: ${ETIQUETA_ESTADO[e.estado] || e.estado}${e.intentos ? ` (${unidad(e.intentos, 'intento', 'intentos')})` : ''}`,
  ];
  if (e.serial) lineas.push(`Serial: ${e.serial}`);
  if (e.accion !== 'cambio_equipo') lineas.push(`Material: ${e.apc || 0} APC, ${e.upc || 0} UPC, ${Number(e.dropMetros) || 0} m de drop`);
  if (e.motivo) lineas.push(`Motivo: ${e.motivo}`);
  if (e.mensaje) lineas.push(`Detalle: ${e.mensaje}`);
  lineas.push(e.enviadoEn ? `Enviado: ${fechaHora(e.enviadoEn)}` : `Actualizado: ${fechaHora(e.actualizadoEn)}`);
  return lineas;
}

// Una orden que espera su reintento automático: se puede reintentar ya, sin esperar los 15 minutos.
function FilaPendiente({ envio, onReintentar }) {
  const soloLectura = useSoloLectura();
  const [ocupado, setOcupado] = useState(false);
  const reintentar = async () => {
    setOcupado(true);
    await onReintentar(envio);
    setOcupado(false);
  };
  return (
    <li className="px-3 py-2 space-y-1.5">
      <p className="text-xs font-bold text-foreground truncate">{envio.codigo || 'S/C'}{envio.cliente ? ` - ${envio.cliente}` : ''}</p>
      <p className="text-etiqueta text-muted-foreground break-words">{unidad(envio.intentos, 'intento', 'intentos')} · {envio.mensaje || 'No se pudo llegar al inventario.'}</p>
      {!soloLectura && <Boton variante="principal" tamano="compacto" type="button" onClick={reintentar} disabled={ocupado}>
        <RefreshCw className={`w-3 h-3 ${ocupado ? 'animate-spin' : ''}`} aria-hidden="true" /> {ocupado ? 'Enviando...' : 'Reintentar ahora'}
      </Boton>}
    </li>
  );
}

// Las columnas de la actividad reciente en la página en PC (los títulos y cada fila usan las mismas) y el ancho de la última, la del estado.
const COLUMNAS = 'lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.2fr)_minmax(0,1.1fr)]';
const ANCHO_ESTADO = 'lg:w-48 lg:shrink-0';

function FilaReciente({ envio, columnas = false, onReintentar, onReenviar, onReenviarAviso, onCorregir }) {
  const soloLectura = useSoloLectura();
  const [abierta, setAbierta] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [avisando, setAvisando] = useState(false);
  const [reenviando, setReenviando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const lineas = lineasEnvio(envio);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(lineas.join('\n'));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch { /* sin permiso del portapapeles: el detalle sigue a la vista para copiarlo a mano */ }
  };
  const reintentar = async () => {
    setOcupado(true);
    await onReintentar(envio);
    setOcupado(false);
  };
  const reenviarAviso = async () => {
    setAvisando(true);
    await onReenviarAviso(envio);
    setAvisando(false);
  };
  const reenviar = async () => {
    setReenviando(true);
    await onReenviar(envio);
    setReenviando(false);
  };

  return (
    <li>
      <button type="button" onClick={() => setAbierta((v) => !v)} aria-expanded={abierta} className={`w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-secondary ${columnas ? 'lg:items-center' : ''}`}>
        <div className={`min-w-0 flex-1 ${columnas ? `lg:grid lg:gap-x-4 lg:items-center ${COLUMNAS}` : ''}`}>
          <p className={`text-sm font-bold text-foreground break-words ${columnas ? 'lg:truncate' : ''}`}>{envio.codigo || 'S/C'}{envio.cliente ? ` - ${envio.cliente}` : ''}</p>
          {/* En pantallas angostas (y en la ventana) los datos van en líneas; en la página en PC, cada uno en su columna. */}
          <div className={columnas ? 'lg:hidden' : ''}>
            <Detalle envio={envio} />
            <Serial serial={envio.serial} />
            {/* En el celular la etiqueta va debajo: al lado, una larga ("Equipo de otro técnico") aplastaba el nombre. */}
            <div className="sm:hidden pt-1"><Chip estado={envio.estado} /></div>
          </div>
          {columnas && (
            <>
              <span className="max-lg:hidden text-sm text-muted-foreground truncate">{ETIQUETA_ACCION[envio.accion] || 'Orden'}</span>
              <span className="max-lg:hidden text-sm font-bold text-foreground truncate">{legible(envio.tecnico || envio.tecnicoOrden || '') || '-'}</span>
              <span className="max-lg:hidden text-xs font-mono font-bold text-foreground break-all">{envio.serial || '-'}</span>
              <span className="max-lg:hidden text-sm text-muted-foreground tabular-nums">{fechaHora(envio.actualizadoEn)}</span>
            </>
          )}
        </div>
        <div className={`flex items-center justify-between gap-1.5 shrink-0 ${columnas ? ANCHO_ESTADO : ''}`}>
          <span className="max-sm:hidden"><Chip estado={envio.estado} /></span>
          <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${abierta ? 'rotate-180' : ''}`} aria-hidden="true" />
        </div>
      </button>
      <Colapsable>
        {abierta && (
          <div className="px-3 pb-3 space-y-2">
            <dl className="rounded-campo bg-secondary/60 p-2.5 text-etiqueta leading-relaxed text-foreground space-y-0.5">
              {lineas.slice(2).map((l) => <dd key={l} className="break-words">{l}</dd>)}
            </dl>
            <div className={soloLectura ? 'hidden' : 'flex flex-wrap gap-2'}>
              <Boton variante="secundario" tamano="compacto" type="button" onClick={copiar}>
                <ClipboardCopy className="w-3 h-3" aria-hidden="true" /> {copiado ? 'Copiado' : 'Copiar resumen'}
              </Boton>
              {envio.estado === 'ENVIADO' && (
                <>
                  <Boton variante="secundario" tamano="compacto" type="button" onClick={() => onCorregir(envio)}>
                    <Pencil className="w-3 h-3" aria-hidden="true" /> Corregir
                  </Boton>
                  <Boton variante="principal" tamano="compacto" type="button" onClick={reenviar} disabled={reenviando}>
                    <Send className={`w-3 h-3 ${reenviando ? 'animate-pulse' : ''}`} aria-hidden="true" /> {reenviando ? 'Reenviando...' : 'Reenviar'}
                  </Boton>
                </>
              )}
              {ESTADOS_CON_ALERTA.includes(envio.estado) && (
                <Boton variante="secundario" tamano="compacto" type="button" onClick={reenviarAviso} disabled={avisando}>
                  <Bell className="w-3 h-3" aria-hidden="true" /> {avisando ? 'Reenviando aviso...' : 'Reenviar aviso'}
                </Boton>
              )}
              {(envio.estado === 'DESCARTADO' || envio.estado === 'PENDIENTE') && (
                <Boton variante="principal" tamano="compacto" type="button" onClick={reintentar} disabled={ocupado}>
                  <RefreshCw className={`w-3 h-3 ${ocupado ? 'animate-spin' : ''}`} aria-hidden="true" /> {ocupado ? 'Enviando...' : envio.estado === 'PENDIENTE' ? 'Reintentar ahora' : 'Reabrir y reintentar'}
                </Boton>
              )}
            </div>
          </div>
        )}
      </Colapsable>
    </li>
  );
}

const FILTROS = [
  { clave: 'TODOS', etiqueta: 'Todos', coincide: () => true },
  { clave: 'ENVIADO', etiqueta: 'Enviados', coincide: (e) => e.estado === 'ENVIADO' },
  { clave: 'PENDIENTE', etiqueta: 'Pendientes', coincide: (e) => e.estado === 'PENDIENTE' },
  { clave: 'ALERTA', etiqueta: 'Con alerta', coincide: (e) => ESTADOS_CON_ALERTA.includes(e.estado) },
  { clave: 'DESCARTADO', etiqueta: 'Descartadas', coincide: (e) => e.estado === 'DESCARTADO' },
];
const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Módulo "Envíos al inventario" (solo para los usuarios de utils/accesoInventario): arriba, las órdenes aprobadas que no se
// pudieron descontar del inventario del almacén, con "Reintentar" (por ejemplo, después de que el almacén ingresó el serial)
// y "Descartar" (se da por resuelta sin enviar; queda guardada); abajo, la actividad reciente de los envíos.
export default function EnviosInventarioModal({ envios, pendientes = [], recientes, cargando, hayMas, onCargar, onCargarMas, onActualizar, onReintentar, onReenviar, onLiberar, onReenviarAviso, onReintentarTodas, onBuscar, onDescartar, onClose, usuario = '', enPagina = false }) {
  const soloLectura = useSoloLectura();
  useEffect(() => { onCargar(); }, [onCargar]);
  const [filtro, setFiltro] = useState('TODOS');
  const [texto, setTexto] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [encontrados, setEncontrados] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [buscado, setBuscado] = useState('');
  const [reintentandoTodas, setReintentandoTodas] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState(null);

  const porReintentar = [...envios, ...pendientes];
  const reintentarTodas = async () => {
    setReintentandoTodas(true);
    await onReintentarTodas(porReintentar);
    setReintentandoTodas(false);
  };

  // Lo ya cargado se filtra aquí, sin leer nada; lo encontrado en el historial se suma sin repetir.
  const consulta = normalizar(texto).trim();
  const coincideFiltro = FILTROS.find((f) => f.clave === filtro).coincide;
  const todos = [...recientes, ...encontrados.filter((x) => !recientes.some((r) => r.id === x.id))];
  const visibles = todos.filter((e) => coincideFiltro(e) && (!consulta || normalizar(`${e.codigo} ${e.cliente} ${e.serial} ${e.tecnico}`).includes(consulta)));

  const buscarEnHistorial = async () => {
    setBuscando(true);
    setEncontrados(await onBuscar(texto));
    setBuscado(texto.trim());
    setBuscando(false);
  };
  const puedeBuscar = Boolean(consulta) && buscado !== texto.trim();

  return (
    <Modal enPagina={enPagina} onClose={onClose} zIndexClass="z-50" completa>
      <div className={enPagina ? PANEL_PAGINA : `bg-card rounded-card shadow-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto border border-border ${PANEL_COMPLETO}`}>
        <EncabezadoModulo Icono={PackageCheck} titulo="Envíos al inventario" onClose={onClose} enPagina={enPagina} />
        <div className={`p-4 sm:p-6 space-y-6 ${enPagina ? CENTRADO_AMPLIO : CENTRADO_ESTRECHO}`}>
          <p className="text-sm text-muted-foreground max-w-3xl">
            Cada orden aprobada que instala un equipo o usa material se descuenta del inventario del almacén. Aquí ves lo que no se pudo enviar y lo que se envió.
          </p>

          {pendientes.length > 0 && (
            <section aria-labelledby="envios-pendientes" className="space-y-3">
              <div>
                <h3 id="envios-pendientes" className={TITULO_SECCION}>Esperando para enviarse ({pendientes.length})</h3>
                <p className="text-xs text-muted-foreground">Se reintentan solas cada 15 minutos.</p>
              </div>
              <ul className="border border-amber-300 dark:border-amber-900/60 rounded-card divide-y divide-amber-200 dark:divide-amber-900/40 bg-amber-50 dark:bg-amber-950/20">
                {pendientes.map((e) => <FilaPendiente key={e.id} envio={e} onReintentar={onReintentar} />)}
              </ul>
            </section>
          )}

          <section aria-labelledby="envios-por-revisar" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 id="envios-por-revisar" className={TITULO_SECCION}>Por revisar ({envios.length})</h3>
              {!soloLectura && porReintentar.length > 1 && (
                <Boton variante="principal" tamano="normal" className="max-lg:h-11" type="button" onClick={reintentarTodas} disabled={reintentandoTodas}>
                  <RefreshCw className={`w-3.5 h-3.5 ${reintentandoTodas ? 'animate-spin' : ''}`} aria-hidden="true" /> {reintentandoTodas ? 'Enviando...' : `Reintentar todas (${porReintentar.length})`}
                </Boton>
              )}
            </div>
            {envios.length === 0 ? (
              <div className="bg-card rounded-card shadow-card">
                <EstadoVacio compacto icono={PackageCheck} titulo="No hay órdenes pendientes de revisar">Aquí salen las que no se puedan descontar del inventario.</EstadoVacio>
              </div>
            ) : (
              <ul className={`grid gap-3 ${enPagina ? 'lg:grid-cols-2 min-[1500px]:grid-cols-3 lg:items-start' : ''}`}>
                {envios.map((e) => <TarjetaAlerta key={e.id} envio={e} onReintentar={onReintentar} onReenviarAviso={onReenviarAviso} onDescartar={onDescartar} onCorregir={setCorrigiendo} onLiberar={onLiberar} />)}
              </ul>
            )}
          </section>

          <section aria-labelledby="envios-recientes" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 id="envios-recientes" className={TITULO_SECCION}>Actividad reciente</h3>
              <Boton variante="secundario" tamano="normal" className="max-lg:h-11" type="button" onClick={onActualizar} disabled={cargando}>
                <RefreshCw className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`} aria-hidden="true" /> Actualizar
              </Boton>
            </div>

            <div className="flex gap-2">
              <label className="relative block flex-1 min-w-0">
                <span className="sr-only">Buscar por código, cliente, serial o técnico</span>
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder="Código, cliente, serial o técnico"
                  className={BUSCADOR}
                />
                <BotonLimpiarBusqueda valor={texto} onLimpiar={() => setTexto('')} />
              </label>
              <BotonFiltros abierto={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)} cuenta={(filtro !== 'TODOS' ? 1 : 0)} />
            </div>
            <Colapsable>{filtersOpen && (
              <div className="rounded-card border border-transparent bg-card p-3 shadow-card">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por estado">
                {FILTROS.map((f) => (
                  <ChipFiltro activo={filtro === f.clave} tamano="compacto" key={f.clave} type="button" onClick={() => setFiltro(f.clave)}>
                    {f.etiqueta}
                  </ChipFiltro>
                ))}
              </div>
              </div>
            )}</Colapsable>

            {visibles.length === 0 ? (
              <div className="bg-card rounded-card shadow-card">
                <EstadoVacio compacto titulo={recientes.length === 0 && !consulta && filtro === 'TODOS' ? 'Todavía no hay envíos registrados' : 'Ningún envío coincide con lo cargado'} />
              </div>
            ) : (
              <div className="bg-card rounded-card shadow-card overflow-hidden">
                {/* Los títulos de las columnas, solo en la página en PC: cada fila dice lo mismo con sus datos. */}
                {enPagina && (
                  <div aria-hidden="true" className="max-lg:hidden flex gap-3 px-4 py-2.5 border-b border-border text-etiqueta font-bold text-muted-foreground">
                    <div className={`flex-1 min-w-0 grid gap-x-4 ${COLUMNAS}`}>
                      <span>Orden y cliente</span><span>Trabajo</span><span>Técnico</span><span>Serial</span><span>Fecha</span>
                    </div>
                    <span className={ANCHO_ESTADO}>Estado</span>
                  </div>
                )}
                <ul className="divide-y divide-border">
                  {visibles.map((e) => <FilaReciente key={e.id} envio={e} columnas={enPagina} onReintentar={onReintentar} onReenviar={onReenviar} onReenviarAviso={onReenviarAviso} onCorregir={setCorrigiendo} />)}
                </ul>
              </div>
            )}

            {(puedeBuscar || hayMas) && (
              <div className="flex flex-col sm:flex-row sm:justify-center gap-2">
                {puedeBuscar && (
                  <Boton variante="secundario" tamano="grande" className="w-full sm:w-auto" type="button" onClick={buscarEnHistorial} disabled={buscando}>
                    {buscando ? 'Buscando...' : `Buscar "${texto.trim()}" como código o serial en todo el historial`}
                  </Boton>
                )}
                {hayMas && (
                  <Boton variante="secundario" tamano="grande" className="w-full sm:w-auto sm:min-w-64" type="button" onClick={onCargarMas} disabled={cargando}>
                    {cargando && <Spinner />}{cargando ? 'Cargando...' : 'Cargar más'}
                  </Boton>
                )}
              </div>
            )}
          </section>
        </div>
        {enPagina && <PieVersion className="mt-auto shrink-0" />}
      </div>
      {corrigiendo && <CorregirEnvioModal envio={corrigiendo} usuario={usuario} onReenviar={onReenviar} onClose={() => setCorrigiendo(null)} />}
    </Modal>
  );
}
