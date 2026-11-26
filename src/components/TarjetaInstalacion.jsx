import { AlarmClock, CalendarClock, FileText } from 'lucide-react';
import { promotoraDeOrden } from '../utils/whatsapp';
import { ESTILO_ESTADO_PROMOTORA } from './estilosInstalacion';
import { legible } from '../utils/nombreTecnico';
import { atrasoOrden, esAveriaLos, fechaCorta, fechaOrden, textoPlantillaFinal } from '../utils/estadoInstalacion';
import { formatearCedula } from '../utils/cedula';
import { motivoCancelacion } from '../utils/cancelacion';
import { getTipoTrabajoEstilo } from '../utils/ticketDisplay';
import { formatoMontoBs, textoMonto } from '../utils/cobro';
import BotonCopiar from './BotonCopiar';
import { useCopiado } from '../hooks/useCopiado';

// Una orden vista por ventas o por la promotora: quién es el cliente, dónde, y en qué va. Solo lectura. En las finalizadas,
// "Ver plantilla" (`onVerPlantilla`) abre la plantilla final ya llena por el técnico; ahí mismo está el botón para copiarla.
// Usa el lenguaje de la oficina: etiquetas en minúscula, estados en pastel
// (ver estilosInstalacion) y la etiqueta de tipo de la tabla (ticketDisplay); tarjeta con rounded-card y shadow-card, sin íconos delante de los datos.

const fecha = (ms) => (ms ? new Date(ms).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const ETIQUETA = 'text-etiqueta font-bold text-muted-foreground';
const VALOR = 'text-sm text-foreground mt-0.5 break-words';
const BOTON = 'inline-flex items-center justify-center gap-1 text-etiqueta font-bold rounded-boton border border-input px-2.5 py-1 text-foreground hover:bg-secondary transition-colors';

// `onCopy(texto, mensaje)` (opcional) copia y avisa con el toast; con él, el nombre del cliente lleva su botón de copiar.
export default function TarjetaInstalacion({ orden, onVerPlantilla, onCopy, mostrarTipo = false, ahora, indice = 0 }) {
  const { copiado, copiar } = useCopiado(onCopy);
  const { vista } = orden;
  const esLos = esAveriaLos(orden);
  const tipo = getTipoTrabajoEstilo(esLos ? 'AVERÍA' : 'INSTALACIÓN');
  const atraso = atrasoOrden(orden, ahora);
  const cerrada = orden.origen === 'historial' || orden.estado === 'FINALIZADO' || orden.estado === 'CANCELADO';
  const cuando = fechaOrden(orden);
  const conPlantilla = Boolean(onVerPlantilla && vista.clave === 'INSTALADA' && textoPlantillaFinal(orden));
  const cedula = formatearCedula(orden.cedula, orden.tipoDocumento);
  const promotor = promotoraDeOrden(orden);
  const programada = vista.clave === 'PROGRAMADA' ? fechaCorta(orden.fechaProgramada) : '';
  const motivo = vista.clave === 'CANCELADA' ? motivoCancelacion(orden) : '';

  return (
    <li style={{ '--i': indice }} className="entrada-lista h-full flex flex-col min-w-0 rounded-card border border-transparent bg-card overflow-hidden shadow-card">
      {/* Igual que la tarjeta de la oficina: el código y debajo su tipo, y el estado a la derecha; todo con los mismos márgenes de 20 px. */}
      <div className="px-5 pt-5 pb-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xl font-black text-foreground tabular-nums leading-none">{orden.codigo || 'S/C'}</span>
          {mostrarTipo && <div className="mt-2"><span className={`text-etiqueta font-black px-1.5 py-0.5 leading-none rounded-md ${tipo.badge}`}>{esLos ? 'LOS' : 'INSTALACIÓN'}</span></div>}
        </div>
        <span className={`shrink-0 text-etiqueta font-bold rounded-full px-3 py-1 leading-none ${ESTILO_ESTADO_PROMOTORA[vista.clave]}`}>{vista.etiqueta}</span>
      </div>

      {atraso && (
        <div className={`w-full px-5 py-1.5 flex items-center gap-1.5 text-etiqueta font-bold ${atraso.nivel === 'urgente' ? 'bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'}`}>
          <AlarmClock className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>{atraso.que} · {atraso.dias === 1 ? '1 día' : `${atraso.dias} días`}</span>
        </div>
      )}

      {programada && (
        <div className="w-full px-5 py-1.5 flex items-center gap-1.5 text-etiqueta font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
          <CalendarClock className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Programada para el {programada}</span>
        </div>
      )}

      {motivo && (
        <div className="w-full px-5 py-1.5 bg-red-100 text-red-900 dark:bg-red-950/40 dark:text-red-200 text-etiqueta leading-snug">
          <p className="font-black">Motivo de la cancelación</p>
          <p className="break-words whitespace-pre-wrap">{motivo}</p>
        </div>
      )}

      <div className="px-5 pb-4 pt-1 flex-1 flex flex-col gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-bold text-foreground leading-tight break-words min-w-0">{orden.nombre || 'Sin nombre'}</h3>
            {onCopy && orden.nombre && (
              <BotonCopiar
                copiado={copiado === 'nombre'}
                onClick={() => copiar('nombre', orden.nombre, 'Nombre copiado.')}
                etiqueta={`Copiar el nombre de ${orden.nombre}`}
                titulo="Copiar nombre"
                className="shrink-0 p-1 -my-1 rounded-md"
                tono="text-muted-foreground hover:text-foreground hover:bg-accent"
                tonoCopiado="text-emerald-600 dark:text-emerald-400"
                iconoClase="w-3.5 h-3.5"
              />
            )}
          </div>
          {cedula && <p className="text-xs tabular-nums text-muted-foreground mt-0.5">{cedula}</p>}
        </div>

        <div>
          <p className={ETIQUETA}>Dirección</p>
          <p className={`${VALOR} line-clamp-2`}>{orden.direccion || '-'}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 mt-auto">
          <div className="min-w-0">
            <p className={ETIQUETA}>Promotor</p>
            <p className={VALOR}>{promotor || '-'}</p>
          </div>
          <div className="min-w-0">
            <p className={ETIQUETA}>Técnico</p>
            {orden.tecnico
              ? <p className={VALOR}>{legible(orden.tecnico)}</p>
              : programada
                ? <p className="mt-0.5 text-xs font-bold text-muted-foreground">Por asignar</p>
                : <p className="mt-0.5 text-xs font-bold text-amber-700 dark:text-amber-400">Sin técnico</p>}
          </div>
          {orden.costoInstalacion > 0 && (
            <div className="min-w-0 col-span-2">
              <p className={ETIQUETA}>Costo de instalación</p>
              <p className={`${VALOR} font-bold text-emerald-800 dark:text-emerald-300`}>
                {textoMonto(formatoMontoBs(orden.costoInstalacion), orden.costoMoneda || 'USD')}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-border px-5 py-2 min-h-11 flex items-center justify-between gap-2">
        <span className={`${ETIQUETA} tabular-nums`}>{cuando ? `${cerrada ? 'Cerrada' : 'Creada'} ${fecha(cuando)}` : ''}</span>
        {conPlantilla && (
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => onVerPlantilla(orden)} className={BOTON}>
              <FileText className="w-3 h-3 shrink-0" aria-hidden="true" /><span>Ver plantilla</span>
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
