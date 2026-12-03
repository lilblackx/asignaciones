import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2, Radio } from 'lucide-react';
import { consultarSenalOnu } from '../../lib/smartolt';
import { onuEnLinea, valorSenal } from '../../utils/senalOnu';
import { compararConNap } from '../../utils/compararNap';
import { calidadValor } from '../../utils/valoresCliente';
import Aviso from '../Aviso';
import DatosDeEquipo from './DatosDeEquipo';
import { masReciente, porAutorizacion, textoEquipo } from '../../utils/onuReciente';
import Boton from '../Boton';

// "Ver valores": se pide a SmartOLT la potencia de la ONU del cliente (solo al presionar el botón, nunca sola) y se muestra junto a la de sus
// vecinos de NAP. `onCapturar(valor1310, valor1490)` entrega los valores a quien usa el componente (cualquiera puede ser null): la oficina llena
// con ellos sus campos y el técnico solo guarda el de 1490 nm con la orden (su campo de potencia lo escribe él).
// Si el cliente tiene varios servicios, elige cuál es.
// Si la consulta en vivo falló y algún valor es el guardado en SmartOLT (`onu.noEnVivo`, puede ser de antes de una reparación), no se usa solo: se avisa y
// se decide si volver a consultar o usarlo.
const FILAS = [['senal1310', 'OLT Rx 1310 nm'], ['senal1490', 'ONU Rx 1490 nm']];
const CORTAS = [['senal1310', 'OLT 1310'], ['senal1490', 'ONU 1490']];

const NOTA = 'Valores en dBm. Escribe la potencia en el campo.';

// La calidad es la de la escala de la empresa (la misma de los campos de valores del cliente), no la de SmartOLT: con dos escalas distintas se contradecían.
function Resultado({ onu, equipo, nota }) {
  const comparacion = compararConNap(onu);
  const buena = ['igual', 'mejor'].includes(comparacion?.tipo);
  const guardadas = FILAS.filter(([clave]) => onu.noEnVivo?.includes(clave)).map(([, etiqueta]) => etiqueta);
  return (
    <div className="rounded-campo border border-border bg-card overflow-hidden text-xs">
      {comparacion && <p className={`px-3 py-1.5 text-center font-black ${buena ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'}`}>{comparacion.texto}</p>}
      <div className="px-3 py-1">
        {guardadas.length > 0 && <p className="py-1 text-etiqueta font-black text-amber-800 dark:text-amber-300">Usaste valores guardados en SmartOLT, no la señal en vivo ({guardadas.join(' y ')}).</p>}
        {equipo && <p className="py-1 text-etiqueta font-bold text-foreground break-words">Equipo: {equipo}</p>}
        <table className="w-full">
          <thead>
            <tr className="text-etiqueta text-muted-foreground">
              <th scope="col"><span className="sr-only">Señal</span></th>
              <th scope="col" className="text-right font-bold">Cliente</th>
              {comparacion && <th scope="col" className="pl-4 text-right font-bold">Vecinos</th>}
            </tr>
          </thead>
          <tbody>
            {CORTAS.map(([clave, etiqueta]) => {
              const valor = valorSenal(onu[clave]);
              const calidad = calidadValor(valor);
              return (
                <tr key={clave} className="border-t border-border">
                  <th scope="row" className="py-1 text-left font-bold text-foreground">
                    <span className="whitespace-nowrap">{etiqueta}</span>{' '}
                    <span className={`font-black ${calidad ? calidad.clase : 'text-amber-800 dark:text-amber-300'}`}>{calidad ? calidad.texto : 'No reportada'}</span>
                  </th>
                  <td className="py-1 text-right text-base font-black text-foreground tabular-nums whitespace-nowrap">{valor ?? '—'}</td>
                  {comparacion && <td className="py-1 pl-4 text-right font-bold text-muted-foreground tabular-nums whitespace-nowrap">{onu.resumenNap[clave] ?? '—'}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-border px-3 py-1 text-center text-etiqueta text-muted-foreground">{nota ?? NOTA}</p>
    </div>
  );
}

export default function SenalSmartOlt({ ticketId, onCapturar, nota }) {
  const [estado, setEstado] = useState(null); // buscando | listo | opciones | vacio | error
  const controllerRef = useRef(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  // Con varios equipos, cada resultado dice de cuál es.
  const [varios, setVarios] = useState(false);

  const capturar = (onu) => {
    onCapturar(valorSenal(onu.senal1310), valorSenal(onu.senal1490));
    setEstado({ tipo: 'listo', onu });
  };

  const mostrar = (onu) => {
    if (!onuEnLinea(onu.estado)) {
      setEstado({ tipo: 'fueraDeLinea', onu });
      return;
    }
    const valor = valorSenal(onu.senal1310);
    const valor1490 = valorSenal(onu.senal1490);
    if (valor === null && valor1490 === null) {
      setEstado({ tipo: 'sinSenal', onu });
      return;
    }
    if (onu.noEnVivo?.length) {
      setEstado({ tipo: 'noEnVivo', onu });
      return;
    }
    capturar(onu);
  };

  const verValores = async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setEstado({ tipo: 'buscando' });
    try {
      const resultados = await consultarSenalOnu(ticketId, controller.signal);
      if (resultados.length === 0) setEstado({ tipo: 'vacio' });
      else if (resultados.length === 1) mostrar(resultados[0]);
      else setEstado({ tipo: 'opciones', opciones: porAutorizacion(resultados), reciente: masReciente(resultados) });
      setVarios(resultados.length > 1);
    } catch (err) {
      if (err.name !== 'AbortError') setEstado({ tipo: 'error', mensaje: err.message });
    }
  };

  const buscando = estado?.tipo === 'buscando';

  return (
    <div className="space-y-2">
      <Boton tamano="compacto" className="w-full sm:w-auto" type="button" onClick={verValores} disabled={buscando}>
        {buscando ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Radio className="w-3.5 h-3.5" aria-hidden="true" />}
        {buscando ? 'Consultando SmartOLT...' : 'Ver valores'}
      </Boton>

      <div role="status" aria-live="polite">
        {estado?.tipo === 'listo' && <Resultado onu={estado.onu} equipo={varios ? textoEquipo(estado.onu) : ''} nota={nota} />}
        {estado?.tipo === 'noEnVivo' && (
          <div className="space-y-2">
            <Aviso nivel="atencion" role="alert" compact titulo="No es la señal en vivo.">
              {estado.onu.limitado ? 'SmartOLT llegó a su límite de consultas: espera unos minutos antes de volver a consultar.' : 'SmartOLT no entregó la medición de este momento.'} Un valor guardado puede ser de antes de una reparación.
              {varios && textoEquipo(estado.onu) && <span className="block mt-1.5 font-bold break-words">Equipo: {textoEquipo(estado.onu)}</span>}
              <span className="block mt-1.5 font-bold">
                {FILAS.map(([clave, etiqueta]) => <span key={clave} className="block">{etiqueta}: {valorSenal(estado.onu[clave]) !== null ? `${valorSenal(estado.onu[clave])} dBm (${estado.onu.noEnVivo.includes(clave) ? 'guardado' : 'en vivo'})` : 'no reportada'}</span>)}
              </span>
            </Aviso>
            <Boton tamano="bloque" className="w-full sm:w-auto text-xs" type="button" onClick={() => capturar(estado.onu)}>
              Usar estos valores de todos modos
            </Boton>
          </div>
        )}
        {estado?.tipo === 'fueraDeLinea' && (
          <Aviso nivel="atencion" role="alert" compact titulo={<>La ONU está fuera de línea en SmartOLT ({estado.onu.estado}).</>}>SmartOLT solo guarda la última señal de cuando estuvo en línea{valorSenal(estado.onu.senal1310) !== null ? ` (${valorSenal(estado.onu.senal1310)} dBm)` : ''}, que no es la actual. Escribe la potencia a mano o vuelve a consultar cuando la ONU esté en línea.</Aviso>
        )}
        {estado?.tipo === 'sinSenal' && (
          <p className="text-etiqueta font-bold text-amber-700 dark:text-amber-400 ml-1">SmartOLT no tiene una señal registrada para esta ONU (¿apagada o sin sincronizar?). Escríbela a mano.</p>
        )}
        {estado?.tipo === 'vacio' && (
          <p className="text-etiqueta font-bold text-amber-700 dark:text-amber-400 ml-1">No se encontró un cliente con esta cédula en SmartOLT. Escribe la potencia a mano.</p>
        )}
        {estado?.tipo === 'error' && (
          <p role="alert" className="text-etiqueta font-bold text-red-700 dark:text-red-400 ml-1">{estado.mensaje} Escribe la potencia a mano.</p>
        )}
        {estado?.tipo === 'opciones' && (
          <div role="group" aria-label="Varias ONU con esta cédula, elige una" className="rounded-campo border border-border bg-sunken p-2">
            <p className="flex items-center gap-1.5 text-etiqueta font-bold text-foreground mb-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-600 dark:text-red-500" aria-hidden="true" />
              Esta cédula tiene {estado.opciones.length} servicios. Elige cuál es:
            </p>
            <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto">
              {estado.opciones.map((onu) => (
                <button
                  key={onu.idExterno || onu.nombre}
                  type="button"
                  onClick={() => mostrar(onu)}
                  className="w-full text-left rounded-card border border-border bg-card px-2.5 py-1.5 hover:border-amber-500 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 shadow-card"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-foreground truncate">{onu.zona || onu.nombre || 'Servicio'}</span>
                    <span className="shrink-0 text-xs font-black text-muted-foreground">{valorSenal(onu.senal1310) !== null ? `${valorSenal(onu.senal1310)} dBm${onu.noEnVivo?.includes('senal1310') ? ' (guardado)' : ''}` : 'sin señal'}</span>
                  </span>
                  {onu.direccion && <span className="block mt-0.5 text-etiqueta leading-snug font-medium text-muted-foreground">{onu.direccion}</span>}
                  <DatosDeEquipo onu={onu} reciente={onu === estado.reciente} />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
