import { AlarmClock, CalendarClock, FileText } from 'lucide-react';
import { promotoraDeOrden } from '../utils/whatsapp';
import { ESTILO_ESTADO_PROMOTORA } from './estilosInstalacion';
import { atrasoOrden, esAveriaLos, fechaCorta, fechaOrden, textoPlantillaFinal } from '../utils/estadoInstalacion';
import { formatearCedula } from '../utils/cedula';
import { motivoCancelacion } from '../utils/cancelacion';
import { getTipoTrabajoEstilo } from '../utils/ticketDisplay';
import { legible } from '../utils/nombreTecnico';
import { formatoMontoBs, textoMonto } from '../utils/cobro';

// Las mismas órdenes que las tarjetas (TarjetaInstalacion), en modo lista: una fila por orden, más compacta, para ver muchas de un vistazo.
// En pantallas anchas es una tabla; en el celular, filas apiladas con lo esencial. Solo lectura; "Ver plantilla" como en la tarjeta (el copiado está dentro de esa ventana).

const fecha = (ms) => (ms ? new Date(ms).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const BOTON = 'inline-flex items-center justify-center gap-1 text-etiqueta font-bold rounded-boton border border-input px-2.5 py-1 text-foreground hover:bg-secondary transition-colors whitespace-nowrap';
const ENCABEZADOS = ['Código', 'Cliente', 'Dirección', 'Promotor', 'Técnico', 'Estado', 'Fecha', ''];

// Lo que cada fila necesita de una orden, calculado una vez.
function datos(orden, onVerPlantilla, ahora) {
  const { vista } = orden;
  const esLos = esAveriaLos(orden);
  const programada = vista.clave === 'PROGRAMADA' ? fechaCorta(orden.fechaProgramada) : '';
  const cerrada = orden.origen === 'historial' || orden.estado === 'FINALIZADO' || orden.estado === 'CANCELADO';
  const cuando = fechaOrden(orden);
  return {
    vista,
    esLos,
    tipo: getTipoTrabajoEstilo(esLos ? 'AVERÍA' : 'INSTALACIÓN'),
    atraso: atrasoOrden(orden, ahora),
    programada,
    motivo: vista.clave === 'CANCELADA' ? motivoCancelacion(orden) : '',
    cedula: formatearCedula(orden.cedula, orden.tipoDocumento),
    promotor: promotoraDeOrden(orden),
    conPlantilla: Boolean(onVerPlantilla && vista.clave === 'INSTALADA' && textoPlantillaFinal(orden)),
    cuando: cuando ? `${cerrada ? 'Cerrada' : 'Creada'} ${fecha(cuando)}` : '',
  };
}

function Tecnico({ orden, programada }) {
  if (orden.tecnico) return <span>{legible(orden.tecnico)}</span>;
  if (programada) return <span className="text-xs font-bold text-muted-foreground">Por asignar</span>;
  return <span className="text-xs font-bold text-amber-700 dark:text-amber-400">Sin técnico</span>;
}

function Avisos({ d }) {
  return (
    <>
      {d.atraso && (
        <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-etiqueta font-bold ${d.atraso.nivel === 'urgente' ? 'bg-red-100 text-red-900 dark:bg-red-950/60 dark:text-red-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200'}`}>
          <AlarmClock className="w-3 h-3 shrink-0" aria-hidden="true" />
          {d.atraso.que} · {d.atraso.dias === 1 ? '1 día' : `${d.atraso.dias} días`}
        </span>
      )}
      {d.programada && (
        <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-etiqueta font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300">
          <CalendarClock className="w-3 h-3 shrink-0" aria-hidden="true" />
          Programada {d.programada}
        </span>
      )}
    </>
  );
}

function Plantilla({ orden, d, onVerPlantilla }) {
  if (!d.conPlantilla) return null;
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" onClick={() => onVerPlantilla(orden)} className={BOTON}>
        <FileText className="w-3 h-3 shrink-0" aria-hidden="true" /><span>Ver plantilla</span>
      </button>
    </div>
  );
}

export default function ListaInstalaciones({ ordenes, onVerPlantilla, mostrarTipo = false, ahora, className = '' }) {
  const filas = ordenes.map((o) => ({ orden: o, d: datos(o, onVerPlantilla, ahora) }));

  return (
    <div className={className}>
      {/* Celular: filas apiladas. */}
      <ul className="md:hidden rounded-card border border-transparent bg-card divide-y divide-border overflow-hidden shadow-card">
        {filas.map(({ orden, d }) => (
          <li key={orden.id} className="px-3 py-2.5 space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-black text-foreground tabular-nums">{orden.codigo || 'S/C'}</span>
              {mostrarTipo && <span className={`text-etiqueta font-black px-1.5 py-0.5 leading-none rounded-md ${d.tipo.badge}`}>{d.esLos ? 'LOS' : 'INSTALACIÓN'}</span>}
              <span className={`ml-auto shrink-0 text-etiqueta font-bold rounded-full px-2.5 py-1 leading-none ${ESTILO_ESTADO_PROMOTORA[d.vista.clave]}`}>{d.vista.etiqueta}</span>
            </div>
            <p className="text-sm font-bold text-foreground leading-tight break-words">{orden.nombre || 'Sin nombre'}{d.cedula && <span className="font-normal text-xs tabular-nums text-muted-foreground"> · {d.cedula}</span>}</p>
            <p className="text-xs text-muted-foreground line-clamp-1">{orden.direccion || '-'}</p>
            <p className="text-xs text-card-foreground break-words">
              {d.promotor || '-'} · <Tecnico orden={orden} programada={d.programada} />
              {orden.costoInstalacion > 0 && <span className="font-bold text-foreground"> · {textoMonto(formatoMontoBs(orden.costoInstalacion), orden.costoMoneda || 'USD')}</span>}
              {d.cuando && <span className="text-muted-foreground"> · {d.cuando}</span>}
            </p>
            {(d.atraso || d.programada) && <div className="flex flex-wrap gap-1.5"><Avisos d={d} /></div>}
            {d.motivo && <p className="text-etiqueta leading-snug text-red-800 dark:text-red-300 break-words"><span className="font-black">Motivo:</span> {d.motivo}</p>}
            {d.conPlantilla && <Plantilla orden={orden} d={d} onVerPlantilla={onVerPlantilla} />}
          </li>
        ))}
      </ul>

      {/* Pantallas anchas: tabla. */}
      <div className="hidden md:block rounded-card border border-transparent bg-card overflow-x-auto shadow-card">
        <table className="w-full text-sm text-left">
          <thead className="bg-secondary text-etiqueta text-muted-foreground">
            <tr>
              {ENCABEZADOS.map((c, i) => <th key={c || i} scope="col" className="px-3 py-2.5 font-bold">{c || <span className="sr-only">Plantilla</span>}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filas.map(({ orden, d }) => (
              <tr key={orden.id} className="align-top hover:bg-accent/50">
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span className="font-black tabular-nums">{orden.codigo || 'S/C'}</span>
                  {mostrarTipo && <span className={`block mt-1 w-fit text-etiqueta font-black px-1.5 py-0.5 leading-none rounded-md ${d.tipo.badge}`}>{d.esLos ? 'LOS' : 'INSTALACIÓN'}</span>}
                </td>
                <td className="px-3 py-2.5 min-w-[11rem]">
                  <p className="font-bold leading-tight break-words">{orden.nombre || 'Sin nombre'}</p>
                  {d.cedula && <p className="text-xs tabular-nums text-muted-foreground mt-0.5">{d.cedula}</p>}
                  {d.motivo && <p className="mt-1 text-etiqueta leading-snug text-red-800 dark:text-red-300 break-words"><span className="font-black">Motivo:</span> {d.motivo}</p>}
                </td>
                <td className="px-3 py-2.5 min-w-[12rem] text-card-foreground"><span className="line-clamp-2">{orden.direccion || '-'}</span></td>
                <td className="px-3 py-2.5 min-w-[7rem]">
                  <p>{d.promotor || '-'}</p>
                  {orden.costoInstalacion > 0 && (
                    <p className="text-xs font-bold text-muted-foreground mt-0.5">
                      {textoMonto(formatoMontoBs(orden.costoInstalacion), orden.costoMoneda || 'USD')}
                    </p>
                  )}
                </td>
                <td className="px-3 py-2.5 min-w-[7rem]"><Tecnico orden={orden} programada={d.programada} /></td>
                <td className="px-3 py-2.5">
                  <span className={`inline-block text-etiqueta font-bold rounded-full px-2.5 py-1 leading-none ${ESTILO_ESTADO_PROMOTORA[d.vista.clave]}`}>{d.vista.etiqueta}</span>
                  {(d.atraso || d.programada) && <div className="mt-1.5 flex flex-col items-start gap-1"><Avisos d={d} /></div>}
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap text-xs tabular-nums text-muted-foreground">{d.cuando}</td>
                <td className="px-3 py-2.5"><Plantilla orden={orden} d={d} onVerPlantilla={onVerPlantilla} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
