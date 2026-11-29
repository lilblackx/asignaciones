import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2, Radio } from 'lucide-react';
import { consultarSenalOnu } from '../../lib/smartolt';
import { onuEnLinea, valorSenal } from '../../utils/senalOnu';
import { calidadValor } from '../../utils/valoresCliente';
import Aviso from '../Aviso';
import DatosDeEquipo from './DatosDeEquipo';
import { masReciente, porAutorizacion, textoEquipo } from '../../utils/onuReciente';

// Calidad con la escala de la empresa (la misma de los campos de valores del cliente), no la de SmartOLT: con dos
// escalas distintas el aviso y el campo se contradecían (SmartOLT decía "Muy buena" y el campo "Regular").
function Calidad({ valor }) {
  const calidad = calidadValor(valor);
  return calidad ? <> · <span className={`font-bold ${calidad.clase}`}>{calidad.texto}</span></> : null;
}

// "Ver valores": el técnico pide la potencia de la ONU del cliente a SmartOLT (solo al
// presionar el botón, nunca sola). El valor de 1310 nm se muestra y queda capturado en el
// campo de potencia por medio de `onCapturar(valor1310, valor1490)` (el de 1490 nm puede
// ser null); el técnico aún puede corregir el de 1310. `onCapturar` devuelve false si no
// escribió el de 1310 porque el campo ya tenía algo escrito: ese valor no se pisa.
// Si el cliente tiene varios servicios, elige cuál es.
// Si la consulta en vivo falló y algún valor es el guardado en SmartOLT (`onu.noEnVivo`, puede ser de antes de una reparación), no se captura solo: se avisa y
// el técnico decide si vuelve a consultar o lo usa.
const FILAS = [['senal1310', 'OLT Rx 1310 nm'], ['senal1490', 'ONU Rx 1490 nm']];

export default function SenalSmartOlt({ ticketId, onCapturar, nota }) {
  const [estado, setEstado] = useState(null); // buscando | listo | opciones | vacio | error
  const controllerRef = useRef(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  // Con varios equipos, cada resultado dice de cuál es.
  const [varios, setVarios] = useState(false);

  const capturar = (onu) => {
    const valor = valorSenal(onu.senal1310);
    const escrita = onCapturar(valor, valorSenal(onu.senal1490));
    setEstado({ tipo: 'listo', onu, valor, conservada: escrita === false });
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
      <button
        type="button"
        onClick={verValores}
        disabled={buscando}
        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-campo border border-input bg-card dark:bg-background text-xs font-bold text-foreground hover:border-amber-500 hover:text-amber-700 dark:hover:text-amber-400 transition-colors disabled:opacity-60"
      >
        {buscando ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Radio className="w-3.5 h-3.5" aria-hidden="true" />}
        {buscando ? 'Consultando SmartOLT...' : 'Ver valores'}
      </button>

      <div role="status" aria-live="polite">
        {estado?.tipo === 'listo' && (
          <div className={`rounded-campo border p-3 text-xs space-y-0.5 ${estado.onu.noEnVivo?.length ? 'border-amber-300 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200' : 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'}`}>
            {estado.onu.noEnVivo?.length > 0 && <p className="font-black">Usaste valores guardados en SmartOLT, no la señal en vivo ({FILAS.filter(([clave]) => estado.onu.noEnVivo.includes(clave)).map(([, etiqueta]) => etiqueta).join(' y ')}).</p>}
            {varios && textoEquipo(estado.onu) && <p className="font-bold break-words">Equipo: {textoEquipo(estado.onu)}</p>}
            {estado.valor !== null
              ? <p><span className="font-bold">OLT Rx · Potencia (1310 nm):</span> <span className="font-black">{estado.valor} dBm</span><Calidad valor={estado.valor} /></p>
              : <p role="alert" className="font-bold text-amber-800 dark:text-amber-300">OLT Rx 1310 nm: SmartOLT no la reportó</p>}
            {valorSenal(estado.onu.senal1490) !== null
              ? <p><span className="font-bold">ONU Rx · Señal (1490 nm):</span> {valorSenal(estado.onu.senal1490)} dBm<Calidad valor={valorSenal(estado.onu.senal1490)} /></p>
              : <p role="alert" className="font-bold text-amber-800 dark:text-amber-300">ONU Rx 1490 nm: SmartOLT no la reportó</p>}
            {estado.conservada
              ? <p className="text-etiqueta font-bold text-amber-800 dark:text-amber-300">No se cambió la potencia del campo porque ya tiene un valor escrito.{valorSenal(estado.onu.senal1490) !== null && ' La señal de 1490 nm sí queda capturada con la orden.'} Para usar la de SmartOLT, borra el campo y consulta de nuevo.</p>
              : <p className="text-etiqueta opacity-80">{nota ?? (estado.valor === null ? 'La señal de 1490 nm queda capturada con la orden. Escribe la potencia de 1310 nm a mano.' : valorSenal(estado.onu.senal1490) !== null ? 'Ambas señales quedan capturadas con la orden (la de 1310 nm en el campo de potencia).' : 'La señal de 1310 nm queda capturada en el campo de potencia.') + (estado.onu.noEnVivo?.length ? ' Puedes corregirla.' : ' Es la última medición de SmartOLT; puedes corregirla.')}</p>}
          </div>
        )}
        {estado?.tipo === 'noEnVivo' && (
          <div className="space-y-2">
            <Aviso nivel="atencion" role="alert" compact titulo="No es la señal en vivo. No se capturó la potencia.">
              {estado.onu.limitado ? 'SmartOLT llegó a su límite de consultas: espera unos minutos antes de volver a consultar.' : 'SmartOLT no entregó la medición de este momento.'} Un valor guardado puede ser de antes de una reparación.
              {varios && textoEquipo(estado.onu) && <span className="block mt-1.5 font-bold break-words">Equipo: {textoEquipo(estado.onu)}</span>}
              <span className="block mt-1.5 font-bold">
                {FILAS.map(([clave, etiqueta]) => <span key={clave} className="block">{etiqueta}: {valorSenal(estado.onu[clave]) !== null ? `${valorSenal(estado.onu[clave])} dBm (${estado.onu.noEnVivo.includes(clave) ? 'guardado' : 'en vivo'})` : 'no reportada'}</span>)}
              </span>
            </Aviso>
            <button type="button" onClick={() => capturar(estado.onu)} className="w-full sm:w-auto inline-flex items-center justify-center min-h-11 px-3 py-2 rounded-campo border border-input bg-card dark:bg-background text-xs font-bold text-foreground hover:border-amber-500 transition-colors">
              Usar estos valores de todos modos
            </button>
          </div>
        )}
        {estado?.tipo === 'fueraDeLinea' && (
          <Aviso nivel="atencion" role="alert" compact titulo={<>La ONU está fuera de línea en SmartOLT ({estado.onu.estado}). No se capturó la potencia.</>}>SmartOLT solo guarda la última señal de cuando estuvo en línea{valorSenal(estado.onu.senal1310) !== null ? ` (${valorSenal(estado.onu.senal1310)} dBm)` : ''}, que no es la actual. Escribe la potencia a mano o vuelve a consultar cuando la ONU esté en línea.</Aviso>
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
