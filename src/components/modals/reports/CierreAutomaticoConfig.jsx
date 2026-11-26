import { useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { useCierreAutomatico } from '../../../hooks/useCierreAutomatico';
import { diaDe } from '../../../utils/totalesMes';
import Spinner from '../../Spinner';
import CampoHora from '../../CampoHora';
import SelectorDias from '../../SelectorDias';
import { DIAS_SEMANA, enOrdenDeSemana, resumenDias } from '../../../utils/diasSemana';
import Interruptor from '../../Interruptor';

const TODOS_LOS_DIAS = DIAS_SEMANA.map(d => d.valor);
const HORA_POR_DEFECTO = '23:30';

// Solo en desarrollo: muestra las notificaciones que manda el Worker al terminar
// el cierre automático (mismos textos), para verlas sin esperar al cron.
const NOTIFICACIONES_DE_PRUEBA = [
  ['Cierre automático', '3 finalizadas y 1 canceladas archivadas.'],
  ['Cierre automático', 'No había órdenes FINALIZADO ni CANCELADO para cerrar.'],
  ['Cierre automático falló', 'No se pudo completar el cierre automático. Se reintentará; si persiste, haz el cierre manual.'],
];

async function simularNotificaciones() {
  if (!('Notification' in window)) return 'Este navegador no soporta notificaciones.';
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') return `Permiso de notificaciones: ${permiso}. Actívalo para este sitio.`;
  NOTIFICACIONES_DE_PRUEBA.forEach(([titulo, body], i) => {
    setTimeout(() => new Notification(titulo, { body, icon: '/icon-192x192.png', badge: '/badge-96x96.png', tag: `sim-cierre-${i}` }), i * 2500);
  });
  return 'Enviadas 3 notificaciones de prueba, una cada 2,5 s. Si no salen, revisa las notificaciones de Windows para tu navegador.';
}

const horaValida = (hora) => /^([01]\d|2[0-3]):[0-5]\d$/.test(hora || '');

function formatoHora12(hora) {
  if (!horaValida(hora)) return hora;
  const [h, m] = hora.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

const faltaAlgo = (v) => (v.activo && v.dias.length === 0 ? 'Elige al menos un día para que se haga solo.'
  : v.activo && !horaValida(v.hora) ? 'Elige una hora válida.'
  : '');

// El cierre automático: el interruptor con su estado en una línea, la hora y los días. Cada cambio se guarda al tocarlo (no hay botón Guardar);
// si falta algo (encendido sin ningún día), no se guarda y se dice qué falta.
export default function CierreAutomaticoConfig({ isAdmin, usuario }) {
  const { config, loading, guardar } = useCierreAutomatico();
  // draft: lo que se está guardando (o lo que no se pudo guardar porque falta algo); null = se ve lo guardado.
  const [draft, setDraft] = useState(null);
  const [hoy] = useState(() => diaDe(Date.now())); // el día en que se abrió la pantalla
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);
  const [mensajeSim, setMensajeSim] = useState('');
  // Si se tocan dos cosas seguidas, solo el último guardado limpia el borrador y el mensaje.
  const ultimoGuardado = useRef(0);

  const guardado = {
    activo: config?.activo === true,
    hora: horaValida(config?.hora) ? config.hora : HORA_POR_DEFECTO,
    dias: Array.isArray(config?.dias) ? config.dias : TODOS_LOS_DIAS,
  };
  const valores = draft ?? guardado;
  const error = faltaAlgo(valores);

  const cambio = async (parcial) => {
    const nuevo = { ...valores, ...parcial };
    setDraft(nuevo);
    setMensaje(null);
    if (faltaAlgo(nuevo)) return;
    const turno = ++ultimoGuardado.current;
    setGuardando(true);
    try {
      await guardar({ ...nuevo, dias: enOrdenDeSemana(nuevo.dias) }, usuario);
      if (turno === ultimoGuardado.current) {
        setDraft(null);
        setMensaje({ tipo: 'ok', texto: 'Guardado.' });
      }
    } catch (err) {
      console.error('No se pudo guardar el cierre automático:', err);
      if (turno === ultimoGuardado.current) setMensaje({ tipo: 'error', texto: 'No se pudo guardar. Vuelve a intentarlo.' });
    } finally {
      if (turno === ultimoGuardado.current) setGuardando(false);
    }
  };
  const toggleDia = (dia) => cambio({ dias: valores.dias.includes(dia) ? valores.dias.filter(d => d !== dia) : [...valores.dias, dia] });

  const ultima = config?.ultimaEjecucionEn
    ? `${new Date(config.ultimaEjecucionEn).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })} · ${config.ultimoResultado || ''}`
    : config?.ultimoResultado || null;

  const hoyCerradoAMano = config?.cierreManualFecha === hoy;
  // El estado en una línea, con lo que de verdad está guardado.
  const estado = loading ? null
    : guardado.activo ? { texto: `Encendido · ${resumenDias(guardado.dias)}, ${formatoHora12(guardado.hora)}`, clase: 'text-emerald-700 dark:text-emerald-400' }
      : { texto: 'Apagado', clase: 'text-muted-foreground' };

  return (
    <section aria-labelledby="cierre-automatico" className="mb-8 p-5 bg-card rounded-card shadow-card">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="shrink-0 w-10 h-10 rounded-full bg-secondary inline-flex items-center justify-center text-foreground">
          <Clock className="w-5 h-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="cierre-automatico" className="text-base font-black text-foreground">Cierre automático</h2>
          {estado && <p className={`mt-0.5 text-sm font-bold ${estado.clase}`}>{estado.texto}</p>}
        </div>
        {isAdmin && (
          <Interruptor activo={valores.activo} onCambiar={(activo) => cambio({ activo })} ariaLabel="Cierre automático" deshabilitado={loading} />
        )}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">Hace el cierre solo, a la hora de Venezuela, y avisa a los administradores y a quien tenga permiso de cierre.</p>

      {isAdmin && (
        <div className="mt-4 pt-4 border-t border-border space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-8">
            <div className="space-y-1.5">
              <label htmlFor="cierre-hora" className="block text-xs font-bold text-muted-foreground">Hora</label>
              <CampoHora id="cierre-hora" ariaLabel="Hora del cierre" valor={valores.hora} onChange={(v) => cambio({ hora: v })} />
            </div>
            <div className="space-y-1.5">
              <p id="cierre-dias" className="text-xs font-bold text-muted-foreground">Días</p>
              <SelectorDias idEtiqueta="cierre-dias" dias={valores.dias} onAlternar={toggleDia} />
            </div>
          </div>
          <p role="status" className="text-xs font-bold">
            {guardando ? <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Spinner />Guardando...</span>
              : error ? <span className="text-red-700 dark:text-red-400">{error}</span>
                : mensaje ? <span className={mensaje.tipo === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>{mensaje.texto}</span>
                  : <span className="font-normal text-muted-foreground">Los cambios se guardan al tocarlos. Si lo enciendes después de la hora de hoy, el primer cierre es el próximo día elegido.</span>}
          </p>
          {import.meta.env.DEV && (
            <div className="pt-2 border-t border-dashed border-border">
              <button type="button" onClick={async () => setMensajeSim(await simularNotificaciones())} className="text-xs font-bold text-red-700 dark:text-red-400 hover:underline">
                Simular notificaciones (solo desarrollo)
              </button>
              {mensajeSim && <p role="status" className="mt-1 text-etiqueta text-muted-foreground">{mensajeSim}</p>}
            </div>
          )}
        </div>
      )}

      {hoyCerradoAMano && (
        <p role="status" className="mt-4 text-xs font-bold text-card-foreground">
          Hoy ya se hizo el cierre a mano: el automático no se hace hoy.
        </p>
      )}

      {ultima && (
        <p className="mt-4 pt-3 border-t border-border text-xs text-muted-foreground">
          <span className="font-bold">Último cierre automático:</span> {ultima}
        </p>
      )}
    </section>
  );
}
