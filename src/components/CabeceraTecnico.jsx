import Interruptor from './Interruptor';

// La cabecera de la lista del técnico en el celular: título, día y cuentas a la izquierda; a la derecha, su interruptor Activo y, si hay, el atajo a la Ruta del día. Va todo en una franja para que la
// primera orden quede arriba. `porCompletar`: las finalizadas a las que les falta el pago o las fotos (siguen en su lista, ver utils/pendientesTecnico). `siempreVisible`: "Ver como técnico" la muestra también en PC.
export default function CabeceraTecnico({ ahora, pendientes = 0, porCompletar = 0, tecnico = null, onToggleActivo, rutaBoton = null, siempreVisible = false }) {
  const dia = new Date(ahora).toLocaleDateString('es-VE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Caracas' });
  const activo = tecnico?.activo !== false;
  return (
    <div className={`${siempreVisible ? '' : 'lg:hidden '}mb-3 px-1`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-black tracking-tight text-foreground">Mis órdenes</h1>
          <p className="text-sm font-medium text-muted-foreground first-letter:uppercase">{dia}</p>
        </div>
        {tecnico && (
          <div className="shrink-0 flex items-center gap-2 min-h-11">
            <span className={`text-sm font-bold ${activo ? 'text-foreground' : 'text-muted-foreground'}`} aria-hidden="true">{activo ? 'Activo' : 'Inactivo'}</span>
            <Interruptor activo={activo} onCambiar={(v) => onToggleActivo(tecnico.id, v)} ariaLabel={activo ? 'Estás activo' : 'Estás inactivo'} titulo={activo ? 'Activo: toca para marcarte inactivo' : 'Inactivo: toca para marcarte activo'} />
          </div>
        )}
      </div>
      {/* Las cuentas y, a su derecha, la Ruta. Sin Ruta tienen todo el ancho; con ella, a 320 px caben en dos renglones sin alargar la franja. */}
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm font-bold text-foreground">
          <span className="whitespace-nowrap">{pendientes === 1 ? '1 pendiente' : `${pendientes} pendientes`}</span>
          {porCompletar > 0 && <> · <span className="whitespace-nowrap text-amber-800 dark:text-amber-300">{porCompletar} por completar</span></>}
        </p>
        {rutaBoton && <div className="shrink-0">{rutaBoton}</div>}
      </div>
    </div>
  );
}
