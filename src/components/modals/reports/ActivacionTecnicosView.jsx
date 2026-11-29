import { Activity } from 'lucide-react';
import { useMemo } from 'react';
import NombreTecnico from '../../NombreTecnico';
import { AUTOR_INACTIVIDAD, activacionPorTecnico, formatoDuracion, fraccionDelDia } from '../../../utils/logTecnico';
import { diaLegible } from '../../../utils/periodoReporte';
import { cifrasActivacion } from '../../../utils/modelosReporte';
import { useAhora } from '../../../hooks/useAhora';
import Cifras from './Cifras';
import Aviso from '../../Aviso';
import EstadoVacio from '../../EstadoVacio';
import Cargando from '../../Cargando';
import { legible } from '../../../utils/nombreTecnico';

const HORAS_EJE = [0, 6, 12, 18, 24];
const hora = (ms) => new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(ms));

// Una barra de 24 horas con los tramos en que el técnico estuvo activo ese día.
function BarraDia({ dia, tramos }) {
  return (
    <div className="relative h-3.5 rounded-full bg-accent overflow-hidden" role="img" aria-label={`Activo: ${tramos.map(([i, f]) => `${hora(i)} a ${hora(f)}`).join(', ')}`}>
      {HORAS_EJE.slice(1, -1).map((h) => <span key={h} className="absolute inset-y-0 w-px bg-muted-foreground/40" style={{ left: `${(h / 24) * 100}%` }} aria-hidden="true" />)}
      {tramos.map(([ini, fin]) => (
        <span
          key={ini}
          title={`${hora(ini)} – ${hora(fin)}`}
          className="absolute inset-y-0 bg-emerald-500 rounded-sm"
          style={{ left: `${fraccionDelDia(ini, dia) * 100}%`, width: `max(3px, ${(fraccionDelDia(fin, dia) - fraccionDelDia(ini, dia)) * 100}%)` }}
        />
      ))}
    </div>
  );
}

const FILA = 'grid grid-cols-[1fr_auto] sm:grid-cols-[6.5rem_1fr_6rem] items-center gap-x-3 gap-y-1';

function EjeHoras() {
  return (
    <div className={`${FILA} mb-1`} aria-hidden="true">
      <span className="hidden sm:block" />
      <div className="relative h-3 col-span-2 sm:col-span-1 text-etiqueta text-muted-foreground">
        {HORAS_EJE.map((h) => (
          <span key={h} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${(h / 24) * 100}%` }}>{h}h</span>
        ))}
      </div>
      <span className="hidden sm:block" />
    </div>
  );
}

export default function ActivacionTecnicosView({ eventos, cargando, error, truncado, rango, tecnico, getTecnicoColor }) {
  // Se refresca cada minuto para que la barra de quien sigue activo crezca sola.
  const ahora = useAhora();

  // El cálculo usa todos los movimientos (el estado de un técnico al empezar el rango sale de los anteriores); el filtro solo recorta lo que se muestra.
  const activacion = useMemo(() => activacionPorTecnico(eventos, rango, tecnico, ahora), [eventos, rango, tecnico, ahora]);
  const { tramos, duraciones, tecnicos, movimientos } = activacion;

  return (
    <div>
      {error && <Aviso nivel="error" compact className="mb-4">No se pudo cargar el registro. Intenta actualizar.</Aviso>}
      {truncado && <Aviso nivel="atencion" compact className="mb-4">Solo se leyeron los últimos movimientos; los más antiguos no cuentan.</Aviso>}

      <Cifras items={cifrasActivacion(activacion)} />

      {tecnicos.length === 0 ? (
        <div className="bg-card border border-border rounded-card shadow-sm">
          {cargando
            ? <Cargando variante="linea" texto="Cargando la actividad..." className="w-full p-8 justify-center" />
            : <EstadoVacio icono={Activity} titulo="Sin actividad registrada en este periodo">Solo cuenta desde el primer movimiento registrado de cada técnico.</EstadoVacio>}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {tecnicos.map(({ nombre, dias, total: totalTecnico }) => (
            <section key={nombre} aria-label={nombre} className="bg-card border border-border rounded-card p-4 sm:p-5 shadow-sm">
              <header className="flex items-center justify-between gap-3 mb-3">
                <NombreTecnico nombre={nombre} getTecnicoColor={getTecnicoColor} />
                <span className="text-sm font-black text-foreground">{formatoDuracion(totalTecnico)} <span className="text-etiqueta font-bold text-muted-foreground">en total</span></span>
              </header>
              <EjeHoras />
              <div className="flex flex-col gap-2.5">
                {dias.map((dia) => (
                  <div key={dia} className={FILA}>
                    <span className="text-xs font-bold text-muted-foreground sm:order-1">{diaLegible(dia)}</span>
                    <span className="text-xs font-black text-foreground text-right sm:order-3">{formatoDuracion(duraciones[nombre][dia])}</span>
                    <div className="col-span-2 sm:col-span-1 sm:order-2"><BarraDia dia={dia} tramos={tramos[nombre][dia]} /></div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <details className="group mt-4 bg-card border border-border rounded-card shadow-sm">
        <summary className="cursor-pointer select-none list-none px-4 sm:px-5 py-3 text-sm font-bold text-foreground flex items-center justify-between">
          Movimientos <span className="text-xs font-bold text-muted-foreground">{movimientos.length} · ver detalle</span>
        </summary>
        <div className="px-4 sm:px-5 pb-4">
          {movimientos.length === 0 ? (
            <EstadoVacio compacto titulo="Sin movimientos en este periodo" />
          ) : (
            <ul className="flex flex-col gap-1.5">
              {movimientos.map((m, i) => (
                <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-sunken border border-border rounded-campo px-3 py-2 text-xs">
                  <span className={`text-etiqueta font-black px-1.5 py-0.5 rounded ${m.accion === 'ACTIVADO' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'}`}>{m.accion}</span>
                  <span className="font-bold">{legible(m.tecnico)}</span>
                  <span className="text-muted-foreground">{m.fechaHora}</span>
                  {m.por && <span className="text-muted-foreground ml-auto">{m.por === AUTOR_INACTIVIDAD ? m.por : `por ${m.por}`}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>
    </div>
  );
}
