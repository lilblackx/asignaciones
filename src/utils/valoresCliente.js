// Valores de señal del cliente (potencia OLT Rx de 1310 nm y señal ONU Rx de 1490 nm) que guarda la oficina al
// aprobar o finalizar una orden. El técnico los ve junto al cobro resultante. No son los que el técnico captura
// al pre-finalizar (`potenciaDbm`, solo informativos): estos van aparte, en `valoresCliente`.
//
// Son obligatorios en toda orden con cobro y en las instalaciones, salvo las que no tienen una ONU del cliente que medir (Retiro de
// equipo, Validación NAP). En las instalaciones el técnico no pasa por el cobro y nunca ve esta tarjeta, pero la oficina igual debe guardarlos
// (antes eran opcionales ahí; ahora no se cierra una instalación sin ellos).

import { llevaCobro } from './cobro.js';
import { esInstalacion } from './instalacion.js';
import { calidadValor, parsePotencia } from './potencia.js';

const SIN_ONU_QUE_MEDIR = ['RETIRO EQUIPO', 'VALIDACION NAP'];

export const exigeValoresCliente = (t) => Boolean(t) && (llevaCobro(t) || esInstalacion(t.tipoTrabajo)) && !SIN_ONU_QUE_MEDIR.includes(String(t?.tipoTrabajo || '').toUpperCase());

// ¿La oficina guarda los valores en esta orden? En las que los exigen: hoy es lo mismo (antes las instalaciones eran solo opcionales).
export const ofreceValoresCliente = (t) => exigeValoresCliente(t);

// La escala (Bueno, Regular, Crítico) es la de utils/potencia, la misma del campo de potencia de la orden.
export { calidadValor };

// Textos que escribe la oficina -> { valor: { olt1310Dbm, onu1490Dbm } } o { errores: { olt, onu } }.
// Reusa el formato de la potencia óptica: coma o punto, y sin signo se toma como negativa ("19.5" -> -19.5).
export function parseValoresCliente({ olt, onu }) {
  const a = parsePotencia(olt);
  const b = parsePotencia(onu);
  const errores = {
    ...(a.valor === undefined ? { olt: a.error || 'Escribe la potencia OLT Rx (1310 nm).' } : {}),
    ...(b.valor === undefined ? { onu: b.error || 'Escribe la señal ONU Rx (1490 nm).' } : {}),
  };
  if (Object.keys(errores).length > 0) return { errores };
  return { valor: { olt1310Dbm: a.valor, onu1490Dbm: b.valor } };
}

const esNumero = (v) => typeof v === 'number' && Number.isFinite(v);

// ¿La orden ya tiene los dos valores guardados?
export const valoresGuardados = (t) => esNumero(t?.valoresCliente?.olt1310Dbm) && esNumero(t?.valoresCliente?.onu1490Dbm);

export const textoDbm = (valor) => `${valor} dBm`;

// Una línea por valor, con su calidad: "-19.85 dBm (Bueno)".
export const textoValorConCalidad = (valor) => {
  const calidad = calidadValor(valor);
  return `${textoDbm(valor)}${calidad ? ` (${calidad.texto})` : ''}`;
};

// Para el historial de la orden y para copiar todo desde la tarjeta del técnico.
export const detalleValoresCliente = (v) => `OLT Rx 1310 nm: ${textoValorConCalidad(v.olt1310Dbm)} | ONU Rx 1490 nm: ${textoValorConCalidad(v.onu1490Dbm)}`;

export const textoValoresCliente = (v) => `*Valores del cliente*\nOLT Rx (1310 nm): ${textoValorConCalidad(v.olt1310Dbm)}\nONU Rx (1490 nm): ${textoValorConCalidad(v.onu1490Dbm)}`;
