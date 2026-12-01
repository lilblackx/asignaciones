import { useMemo, useState } from 'react';
import { Banknote, Search, SearchX, UserRound } from 'lucide-react';
import { ROLES, etiquetaRol } from '../constants';
import Aviso from './Aviso';
import BotonLimpiarBusqueda from './BotonLimpiarBusqueda';
import Cargando from './Cargando';
import EstadoVacio from './EstadoVacio';
import EncabezadoSimple from './EncabezadoSimple';
import PieVersion from './PieVersion';
import SelectMenu from './SelectMenu';
import Toast from './Toast';
import ResumenCifras from './finanzas/ResumenCifras';
import FilaCaja from './caja/FilaCaja';
import HistorialCaja from './caja/HistorialCaja';
import ConfirmModal from './modals/ConfirmModal';
import RecibirEfectivoModal from './modals/RecibirEfectivoModal';
import { BUSCADOR, CHEVRON_BARRA, SELECTOR_BARRA } from './estilos';
import { useCaja } from '../hooks/useCaja';
import { useSoloLectura } from '../utils/contextoSoloLectura';
import { useTema } from '../hooks/useTema';
import { useToast } from '../hooks/useToast';
import { useAhora } from '../hooks/useAhora';
import { anularRecibo, recibirEfectivo } from '../lib/caja';
import { DIAS_DE_CAJA, filasDeCaja, recibidoDelRecibo, seccionesDeCaja, sumaEfectivo, textoEfectivo } from '../utils/caja';
import { fechaISO } from '../utils/calendario';
import { diaDe } from '../utils/totalesMes';
import { legible } from '../utils/nombreTecnico';

const ordenesTexto = (n) => `${n} ${n === 1 ? 'orden' : 'órdenes'}`;
const VISTAS = [['CAJA', 'Caja'], ['HISTORIAL', 'Historial']];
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

  const [vista, setVista] = useState('CAJA');
  const [filtro, setFiltro] = useState('PENDIENTE');
  const [tecnico, setTecnico] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [abierta, setAbierta] = useState(null);
  const [anulando, setAnulando] = useState(null);

  const todas = useMemo(() => filasDeCaja(pagos, recibos), [pagos, recibos]);
  const tecnicos = useMemo(() => [...new Set([...todas.map((f) => f.pago.tecnico), ...Object.values(recibos).map((r) => r.tecnico)].filter(Boolean))].sort(), [todas, recibos]);
  const delTecnico = useMemo(() => {
    const buscado = sinTildes(busqueda).trim();
    return todas.filter((f) => (!tecnico || f.pago.tecnico === tecnico) && (!buscado || sinTildes([f.pago.codigo, f.pago.nombre, f.pago.tecnico, f.pago.cedula].filter(Boolean).join(' ')).includes(buscado)));
  }, [todas, tecnico, busqueda]);
  const pendientes = delTecnico.filter((f) => f.estado === 'PENDIENTE');
  const recibidas = delTecnico.filter((f) => f.estado === 'RECIBIDO');
  const conDiferencia = recibidas.filter((f) => f.recibo?.diferencia);
  const recibidasHoy = recibidas.filter((f) => diaDe(Number(f.recibo?.en) || 0) === hoy);
  const visibles = filtro === 'PENDIENTE' ? pendientes : filtro === 'RECIBIDO' ? [...recibidasHoy].reverse() : [...conDiferencia].reverse();

  // Una sección por técnico: quien está en caja recibe lo de un técnico junto. Por recibir, primero el que tiene el efectivo más atrasado.
  const secciones = seccionesDeCaja(visibles, { porAtraso: filtro === 'PENDIENTE' });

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

  // Las tres cifras son también el filtro de la lista.
  const cifras = [
    { clave: 'PENDIENTE', etiqueta: 'Por recibir', valor: textoEfectivo(sumaEfectivo(pendientes)), detalle: ordenesTexto(pendientes.length), ancha: true },
    { clave: 'RECIBIDO', etiqueta: 'Recibido hoy', valor: textoEfectivo(sumaEfectivo(recibidasHoy, (f) => recibidoDelRecibo(f.recibo))), detalle: ordenesTexto(recibidasHoy.length) },
    { clave: 'DIFERENCIA', etiqueta: 'Con diferencia', valor: String(conDiferencia.length), detalle: `${ordenesTexto(conDiferencia.length)} en ${DIAS_DE_CAJA} días` },
  ];

  return (
    <div className={isDarkMode ? 'dark' : ''}>
      <div className="min-h-dvh bg-fondo text-foreground flex flex-col font-sans transition-colors duration-200">
        <Toast toastMsg={toastMsg} onClose={() => setToastMsg(null)} />
        <EncabezadoSimple onAbrirMenu={onAbrirMenu} titulo="Caja" icono={Banknote} nombre={currentUserName || currentUser} rol={etiquetaRol(role)} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} handleLogout={handleLogout} />

        <main className="p-4 sm:p-6 max-w-[1400px] mx-auto w-full flex-1 space-y-3">
          {error && <Aviso nivel="error" titulo="No se pudo leer Caja">Revisa tu conexión y recarga la página.</Aviso>}
          {!cargado && !error ? (
            <Cargando variante="lista" texto="Cargando pagos en efectivo..." />
          ) : (
            <>
              <div role="tablist" aria-label="Vistas de Caja" className="flex border-b border-border">
                {VISTAS.map(([id, nombre]) => (
                  <button key={id} type="button" role="tab" aria-selected={vista === id} onClick={() => setVista(id)} className={`flex-1 sm:flex-none h-11 px-5 text-sm font-bold border-b-2 -mb-px transition-colors ${vista === id ? 'border-red-600 text-red-700 dark:text-red-400' : 'border-transparent text-muted-foreground hover:text-foreground hover:border-input'}`}>{nombre}</button>
                ))}
              </div>

              {vista === 'CAJA' && <ResumenCifras variante="tarjetas" items={cifras} elegida={filtro} onElegir={setFiltro} />}

              <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_16rem] gap-2">
                <div className="relative min-w-0">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <input type="search" aria-label="Buscar por código, cliente, cédula o técnico" placeholder="Código, cliente o cédula" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} autoComplete="off" className={BUSCADOR} />
                  <BotonLimpiarBusqueda valor={busqueda} onLimpiar={() => setBusqueda('')} />
                </div>
                <SelectMenu ariaLabel="Técnico" icon={UserRound} className={SELECTOR_BARRA} chevronClassName={CHEVRON_BARRA} value={tecnico} onChange={setTecnico} items={[{ value: '', label: 'Todos los técnicos' }, ...tecnicos.map((t) => ({ value: t, label: legible(t) }))]} />
              </div>

              {vista === 'HISTORIAL' ? (
                <HistorialCaja recibos={recibos} pagos={pagos} hoy={hoy} tecnico={tecnico} busqueda={busqueda} onAnular={esAdmin ? setAnulando : null} />
              ) : secciones.length === 0 ? (
                busqueda.trim() || tecnico
                  ? <EstadoVacio icono={SearchX} titulo="Ninguna orden coincide">Prueba quitar algún filtro o cambiar lo que buscas.</EstadoVacio>
                  : <EstadoVacio icono={Banknote} titulo={filtro === 'PENDIENTE' ? 'No hay efectivo por recibir' : filtro === 'RECIBIDO' ? 'Hoy no se ha recibido nada' : 'No hay recepciones con diferencia'}>{filtro === 'RECIBIDO' ? 'Lo de días anteriores está en Historial.' : `Aquí aparecen las órdenes que se registran como pagadas en efectivo. Lo pendiente sale siempre; lo recibido, de los últimos ${DIAS_DE_CAJA} días.`}</EstadoVacio>
              ) : (
                <div className={`grid gap-3 items-start ${secciones.length > 1 ? 'xl:grid-cols-2' : ''}`}>
                  {secciones.map(([nombre, lista]) => (
                    <section key={nombre} aria-label={legible(nombre)} className="rounded-card bg-card shadow-card overflow-hidden">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-4 py-3">
                        <div className="min-w-0">
                          <h2 className="text-base font-black text-foreground break-words">{legible(nombre)}</h2>
                          <p className="text-xs font-bold text-muted-foreground">{ordenesTexto(lista.length)}</p>
                        </div>
                        <p className="ml-auto text-right">
                          <span className="block text-xs font-bold text-muted-foreground">{filtro === 'PENDIENTE' ? 'Debe entregar' : 'Entregó'}</span>
                          <span className="block text-xl font-black tabular-nums text-foreground">{textoEfectivo(sumaEfectivo(lista, filtro === 'PENDIENTE' ? undefined : (f) => recibidoDelRecibo(f.recibo)))}</span>
                        </p>
                      </div>
                      <ul className="divide-y divide-border">
                        {lista.map((f) => <FilaCaja key={f.id} fila={f} hoy={hoy} onRecibir={soloLectura ? null : setAbierta} onAnular={esAdmin ? setAnulando : null} />)}
                      </ul>
                    </section>
                  ))}
                </div>
              )}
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
