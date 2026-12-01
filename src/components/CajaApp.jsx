import { useMemo, useState } from 'react';
import { Banknote, Search, SearchX } from 'lucide-react';
import { ROLES, etiquetaRol } from '../constants';
import Aviso from './Aviso';
import Boton from './Boton';
import Chip from './Chip';
import BotonLimpiarBusqueda from './BotonLimpiarBusqueda';
import Cargando from './Cargando';
import EstadoVacio from './EstadoVacio';
import EncabezadoSimple from './EncabezadoSimple';
import PieVersion from './PieVersion';
import SelectMenu from './SelectMenu';
import Toast from './Toast';
import { FilaDeslizable } from './BarraFiltros';
import ConfirmModal from './modals/ConfirmModal';
import RecibirEfectivoModal from './modals/RecibirEfectivoModal';
import { BUSCADOR } from './estilos';
import { SELECTOR } from './finanzas/estilos';
import { useCaja } from '../hooks/useCaja';
import { useSoloLectura } from '../utils/contextoSoloLectura';
import { useTema } from '../hooks/useTema';
import { useToast } from '../hooks/useToast';
import { useAhora } from '../hooks/useAhora';
import { anularRecibo, recibirEfectivo } from '../lib/caja';
import { DIAS_DE_CAJA, esperadoDelRecibo, filasDeCaja, recibidoDelRecibo, sumaEfectivo, textoEfectivo } from '../utils/caja';
import { fechaISO } from '../utils/calendario';
import { diaDe } from '../utils/totalesMes';
import { legible } from '../utils/nombreTecnico';
import { oracion } from '../utils/oracion';

const FILTROS = [['PENDIENTE', 'Por recibir'], ['RECIBIDO', 'Recibidos'], ['DIFERENCIA', 'Con diferencia']];
const fechaHora = (ms) => (ms ? new Date(Number(ms)).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' }) : '-');
const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// El módulo de Caja (rol CAJA, y el ADMIN desde su menú): el efectivo que los técnicos tienen que entregar. Por cada orden pagada en efectivo se anota lo recibido; mientras falte, la orden aparece en
// Revisión como "Pendiente por aprobación de caja". Solo escribe las recepciones (ver lib/caja). `onAbrirMenu`: cuando el ADMIN está aquí dentro del menú lateral.
export default function CajaApp({ auth, onAbrirMenu }) {
  const { firebaseUser, currentUserName, currentUser, role, handleLogout } = auth;
  const esAdmin = role === ROLES.ADMIN;
  const soloLectura = useSoloLectura();
  const [isDarkMode, setIsDarkMode] = useTema(currentUser);
  const { toastMsg, setToastMsg } = useToast();
  const ahora = useAhora();
  // Por día, para no volver a suscribirse a cada minuto.
  const hoy = fechaISO(ahora);
  const { pagos, recibos, cargado, error } = useCaja(firebaseUser, { hoy, usuario: currentUser, sinGuardar: soloLectura });

  const [filtro, setFiltro] = useState('PENDIENTE');
  const [tecnico, setTecnico] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [abierta, setAbierta] = useState(null);
  const [anulando, setAnulando] = useState(null);

  const todas = useMemo(() => filasDeCaja(pagos, recibos), [pagos, recibos]);
  const tecnicos = useMemo(() => [...new Set(todas.map((f) => f.pago.tecnico).filter(Boolean))].sort(), [todas]);
  const delTecnico = useMemo(() => {
    const buscado = sinTildes(busqueda).trim();
    return todas.filter((f) => (!tecnico || f.pago.tecnico === tecnico) && (!buscado || sinTildes([f.pago.codigo, f.pago.nombre, f.pago.tecnico, f.pago.cedula].filter(Boolean).join(' ')).includes(buscado)));
  }, [todas, tecnico, busqueda]);
  const pendientes = delTecnico.filter((f) => f.estado === 'PENDIENTE');
  const recibidas = delTecnico.filter((f) => f.estado === 'RECIBIDO');
  const conDiferencia = recibidas.filter((f) => f.recibo?.diferencia);
  const recibidasHoy = recibidas.filter((f) => diaDe(Number(f.recibo?.en) || 0) === hoy);
  const visibles = filtro === 'PENDIENTE' ? pendientes : filtro === 'RECIBIDO' ? [...recibidas].reverse() : [...conDiferencia].reverse();

  // Una sección por técnico: quien está en caja recibe lo de un técnico junto.
  const porTecnico = new Map();
  for (const f of visibles) {
    const nombre = f.pago.tecnico || 'Sin técnico';
    if (!porTecnico.has(nombre)) porTecnico.set(nombre, []);
    porTecnico.get(nombre).push(f);
  }
  const secciones = [...porTecnico.entries()].sort(([a], [b]) => a.localeCompare(b));

  const recibir = async (escrito) => {
    try {
      const r = await recibirEfectivo(abierta.id, escrito, { por: currentUser });
      if (r?.ok) setToastMsg({ type: 'success', text: r.recibo.diferencia ? 'Recibido con diferencia: la orden pasa a Revisión marcada.' : 'Efectivo recibido: la orden ya sigue a Revisión.' });
      return r;
    } catch (e) {
      console.error('No se pudo anotar la recepción:', e);
      return { error: 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.' };
    }
  };
  const anular = async () => {
    try {
      await anularRecibo(anulando.id);
      setToastMsg({ type: 'success', text: 'Recepción anulada: vuelve a estar por recibir.' });
    } catch (e) {
      console.error('No se pudo anular la recepción:', e);
      setToastMsg({ type: 'error', text: 'No se pudo anular. Revisa tu conexión e intenta de nuevo.' });
    }
    setAnulando(null);
  };

  const tarjeta = (titulo, cantidad, detalle, destacar = false) => (
    <div className={`rounded-card bg-card p-3 shadow-card ${destacar ? 'col-span-2 lg:col-span-1 ring-2 ring-red-600' : ''}`}>
      <p className={`font-black tabular-nums break-words ${destacar ? 'text-3xl text-red-700 dark:text-red-400' : 'text-xl'}`}>{detalle}</p>
      <p className="text-xs font-bold">{titulo}</p>
      <p className="text-etiqueta font-bold text-muted-foreground">{cantidad} {cantidad === 1 ? 'orden' : 'órdenes'}</p>
    </div>
  );

  return (
    <div className={isDarkMode ? 'dark' : ''}>
      <div className="min-h-dvh bg-fondo text-foreground flex flex-col font-sans transition-colors duration-200">
        <Toast toastMsg={toastMsg} onClose={() => setToastMsg(null)} />
        <EncabezadoSimple onAbrirMenu={onAbrirMenu} titulo="Caja" icono={Banknote} nombre={currentUserName || currentUser} rol={etiquetaRol(role)} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} handleLogout={handleLogout} />

        <main className="p-4 sm:p-6 max-w-[1100px] mx-auto w-full flex-1 space-y-3">
          {error && <Aviso nivel="error" titulo="No se pudo leer Caja">Revisa tu conexión y recarga la página.</Aviso>}
          {!cargado && !error ? (
            <Cargando variante="lista" texto="Cargando pagos en efectivo..." />
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
                {tarjeta('Por recibir', pendientes.length, textoEfectivo(sumaEfectivo(pendientes)), pendientes.length > 0)}
                {tarjeta('Recibido hoy', recibidasHoy.length, textoEfectivo(sumaEfectivo(recibidasHoy, (f) => recibidoDelRecibo(f.recibo))))}
                {tarjeta('Con diferencia', conDiferencia.length, String(conDiferencia.length))}
              </div>

              <FilaDeslizable ariaLabel="Qué se ve">
                {FILTROS.map(([valor, etiqueta]) => <Chip activo={filtro === valor} tamano="compacto" key={valor} type="button" onClick={() => setFiltro(valor)}>{etiqueta}</Chip>)}
              </FilaDeslizable>

              <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_16rem] gap-2">
                <div className="relative min-w-0">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <input type="search" aria-label="Buscar por código, cliente, cédula o técnico" placeholder="Código, cliente o cédula" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} autoComplete="off" className={BUSCADOR} />
                  <BotonLimpiarBusqueda valor={busqueda} onLimpiar={() => setBusqueda('')} />
                </div>
                <SelectMenu ariaLabel="Técnico" className={SELECTOR} value={tecnico} onChange={setTecnico} items={[{ value: '', label: 'Todos los técnicos' }, ...tecnicos.map((t) => ({ value: t, label: legible(t) }))]} />
              </div>

              {secciones.length === 0 ? (
                busqueda.trim() || tecnico
                  ? <EstadoVacio icono={SearchX} titulo="Ninguna orden coincide">Prueba quitar algún filtro o cambiar lo que buscas.</EstadoVacio>
                  : <EstadoVacio icono={Banknote} titulo={filtro === 'PENDIENTE' ? 'No hay efectivo por recibir' : filtro === 'RECIBIDO' ? 'Todavía no se ha recibido nada' : 'No hay recepciones con diferencia'}>Aquí aparecen las órdenes que se registran como pagadas en efectivo. Lo pendiente sale siempre; lo recibido, de los últimos {DIAS_DE_CAJA} días.</EstadoVacio>
              ) : secciones.map(([nombre, lista]) => (
                <section key={nombre} aria-label={legible(nombre)} className="space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <h2 className="text-base font-black text-foreground">{legible(nombre)}</h2>
                    <p className="text-sm font-bold text-card-foreground tabular-nums">{filtro === 'PENDIENTE' ? 'Debe entregar ' : 'Entregó '}{textoEfectivo(sumaEfectivo(lista, filtro === 'PENDIENTE' ? undefined : (f) => recibidoDelRecibo(f.recibo)))}</p>
                  </div>
                  <ul className="grid gap-2 md:grid-cols-2">
                    {lista.map((f) => (
                      <li key={f.id} className="rounded-card bg-card p-3 space-y-2 shadow-card">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-black break-words">{f.pago.codigo || 'S/C'} <span className="font-bold">· {f.pago.nombre}</span></p>
                            <p className="text-xs text-muted-foreground">{[oracion(f.pago.tipoTrabajo), `registrado el ${fechaHora(f.pago.registradoEn)}`].filter(Boolean).join(' · ')}</p>
                          </div>
                          <p className="shrink-0 max-w-[45%] text-right text-lg font-black tabular-nums break-words">{textoEfectivo(f.efectivo)}</p>
                        </div>
                        {f.pago.aNombreDelTecnico && <p className="text-xs font-bold text-muted-foreground">Pago registrado por la oficina ({f.pago.registradoPor}) a nombre del técnico.</p>}
                        {f.estado === 'PENDIENTE' && f.recibo && <Aviso nivel="atencion" compact>El pago se corrigió después de recibirlo (antes {textoEfectivo(esperadoDelRecibo(f.recibo))}): recíbelo otra vez.</Aviso>}
                        {f.estado === 'RECIBIDO' && f.recibo && (
                          <div className={`rounded-campo border px-3 py-2 text-xs ${f.recibo.diferencia ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30' : 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30'}`}>
                            <p className="font-black text-foreground">Recibido {textoEfectivo(recibidoDelRecibo(f.recibo))}{f.recibo.diferencia ? ` de ${textoEfectivo(esperadoDelRecibo(f.recibo))}` : ''}</p>
                            {f.recibo.diferencia && <p className="mt-0.5 text-card-foreground break-words">Motivo: {f.recibo.motivo}</p>}
                            <p className="mt-0.5 text-card-foreground">{f.recibo.por} · {fechaHora(f.recibo.en)}</p>
                          </div>
                        )}
                        {!soloLectura && f.estado === 'PENDIENTE' && <Boton variante="principal" tamano="grande" className="w-full" onClick={() => setAbierta(f)}>Recibir efectivo</Boton>}
                        {f.estado === 'RECIBIDO' && esAdmin && <Boton variante="secundario" tamano="grande" className="w-full" onClick={() => setAnulando(f)}>Anular recepción</Boton>}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          )}
        </main>

        {abierta && <RecibirEfectivoModal key={abierta.id} fila={abierta} onRecibir={recibir} onClose={() => setAbierta(null)} />}
        {anulando && (
          <ConfirmModal
            color="blue"
            title="¿Anular esta recepción?"
            description={`La orden ${anulando.pago.codigo || 'S/C'} vuelve a estar por recibir en Caja. Si ya estaba aprobada en Revisión, sigue aprobada: revísala allí.`}
            confirmLabel="Sí, anular"
            processingLabel="Anulando..."
            onCancel={() => setAnulando(null)}
            onConfirm={anular}
          />
        )}
        <PieVersion />
      </div>
    </div>
  );
}
