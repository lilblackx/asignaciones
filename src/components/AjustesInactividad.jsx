import { useState } from 'react';
import SelectMenu from './SelectMenu';
import Interruptor from './Interruptor';
import CampoHora from './CampoHora';
import SelectorDias from './SelectorDias';
import { enOrdenDeSemana } from '../utils/diasSemana';
import { errorHorario, horaDeMinutos, minutosDeHora, opcionesDeTiempo, textoHorario } from '../utils/inactividadTecnicos';

const ETIQUETA = 'block text-xs font-bold text-muted-foreground';

// Los ajustes de "Técnicos inactivos automáticamente": cuánto tiempo, y si ese tiempo solo cuenta fuera del horario laboral (con sus días, entrada y salida). Cada cambio se guarda al tocarlo;
// si el horario queda mal (sin días o con la salida antes de la entrada) no se guarda y se dice qué falta.
//   config: lo guardado (leerInactividad). onCambiar(parcial): guarda y devuelve cuando termina.
export default function AjustesInactividad({ config, deshabilitado, onCambiar }) {
  // El horario que se está escribiendo mientras no se puede guardar (o mientras se guarda); null = se ve lo guardado.
  const [borrador, setBorrador] = useState(null);
  const horario = borrador ?? { horarioDias: config.horarioDias, horarioDesde: config.horarioDesde, horarioHasta: config.horarioHasta };
  const error = errorHorario(horario);

  const cambiarHorario = async (parcial) => {
    const nuevo = { ...horario, ...parcial };
    setBorrador(nuevo);
    if (errorHorario(nuevo)) return;
    await onCambiar(nuevo);
    setBorrador((actual) => (actual === nuevo ? null : actual));
  };
  const alternarDia = (dia) => cambiarHorario({ horarioDias: enOrdenDeSemana(horario.horarioDias.includes(dia) ? horario.horarioDias.filter((d) => d !== dia) : [...horario.horarioDias, dia]) });

  return (
    <div className="space-y-4">
      <div className="max-w-[12rem] space-y-1">
        <label htmlFor="config-inactividadTecnicos-tiempo" className={ETIQUETA}>Tiempo sin usar la app</label>
        <SelectMenu
          id="config-inactividadTecnicos-tiempo"
          ariaLabel="Tiempo sin usar la app"
          value={config.minutos}
          items={opcionesDeTiempo(config.minutos)}
          disabled={deshabilitado}
          onChange={(minutos) => { if (minutos !== config.minutos) onCambiar({ minutos }); }}
        />
      </div>

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground">Contar solo fuera del horario laboral</p>
          <p className="text-xs text-muted-foreground">
            {config.soloFueraDeHorario ? 'En horario laboral nadie queda inactivo. El tiempo empieza a contar al terminar el turno.' : 'El tiempo cuenta a cualquier hora, también en horario laboral.'}
          </p>
        </div>
        <Interruptor activo={config.soloFueraDeHorario} deshabilitado={deshabilitado} onCambiar={(soloFueraDeHorario) => { setBorrador(null); onCambiar({ soloFueraDeHorario }); }} ariaLabel="Contar solo fuera del horario laboral" />
      </div>

      {config.soloFueraDeHorario && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <p id="config-horario-dias" className={ETIQUETA}>Días laborales</p>
            <SelectorDias idEtiqueta="config-horario-dias" dias={horario.horarioDias} onAlternar={alternarDia} disabled={deshabilitado} />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            <div className="space-y-1.5">
              <label htmlFor="config-horario-desde" className={ETIQUETA}>Entrada</label>
              <CampoHora id="config-horario-desde" ariaLabel="Hora de entrada" disabled={deshabilitado} valor={horaDeMinutos(horario.horarioDesde)} onChange={(v) => cambiarHorario({ horarioDesde: minutosDeHora(v) })} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="config-horario-hasta" className={ETIQUETA}>Salida</label>
              <CampoHora id="config-horario-hasta" ariaLabel="Hora de salida" disabled={deshabilitado} valor={horaDeMinutos(horario.horarioHasta)} onChange={(v) => cambiarHorario({ horarioHasta: minutosDeHora(v) })} />
            </div>
          </div>
          <p role="status" className={`text-xs font-bold ${error ? 'text-red-700 dark:text-red-400' : 'text-muted-foreground'}`}>
            {error || `Horario laboral: ${textoHorario(horario)} (hora de Venezuela).`}
          </p>
        </div>
      )}
    </div>
  );
}
