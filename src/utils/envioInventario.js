// Qué se envía al inventario del otro sistema (Telecom) cuando se aprueba una orden, y cómo. Lo usan la app (para saber si
// hay algo que enviar) y el Worker que hace el envío (cf-worker/src/inventario.js): es una sola lógica, la de aquí.
//
// Cada orden aprobada genera, según su tipo, una "acción" del otro sistema:
//   - Instalación            -> instalacion_nueva: material (drop en metros, conectores APC = verde y UPC = azul) y el serial
//                               de la ONU pasa a "Instalado" en su inventario.
//   - Cambio de equipo       -> cambio_equipo: el serial del equipo nuevo pasa a "Instalado" (no gasta material).
//   - Recableado             -> averia: solo el material (drop y conectores), con el motivo "Recableado - Orden #1234".
//   - Mudanza externa        -> igual que el recableado, con el motivo "Mudanza externa - Orden #1234".
//   - Visita de conector     -> averia: solo el material, con el motivo "Visita de conector externo - Orden #1234".
//   - Recableado + cambio de equipo y Conector interno + cambio de equipo -> averia con serial: el material de la avería y, además, el equipo nuevo pasa a "Instalado".
//   - Reconexión + cambio de equipo -> cambio_equipo (el equipo nuevo pasa a "Instalado"; la reconexión no gasta material), con el motivo "Reconexión - Orden #1234"
//                               para que en el almacén se sepa que el equipo es de una reconexión (igual en un cambio de equipo de una orden RECONEXIÓN).
// El serial se envía como lo ve la OLT (ver utils/serialOlt): el de la caja de TP-Link (GOPN...) se convierte; lo guardado en la orden no cambia.
// Cualquier otra orden (drop atenuado, averías sin material...) no envía nada.
import { conectoresPorColor, esCambioEquipoFinalizado, esInstalacionFinalizada, esRecableadoFinalizado, esVisitaConectorFinalizada } from './consumoMateriales.js';
import { ETIQUETA_RECONEXION, esCambioEquipo, esEquipoDeReconexion, etiquetaTipoVisita } from './tipoVisita.js';
import { serialParaOlt } from './serialOlt.js';

export const ACCION_INSTALACION = 'instalacion_nueva';
export const ACCION_CAMBIO_EQUIPO = 'cambio_equipo';
export const ACCION_AVERIA = 'averia';

// Estados de un envío (colección telecomEnvios, un documento por orden):
//   ENVIADO              ya está en el inventario (no se vuelve a enviar).
//   PENDIENTE            no se pudo llegar al otro sistema (red, clave...); se reintenta solo.
// Los siguientes necesitan que alguien los mire (alerta en la app y aviso push):
//   SERIAL_NO_ENCONTRADO el serial no existe en su inventario: no se envió nada de la orden.
//   SERIAL_YA_INSTALADO  ese equipo ya figura instalado a otro cliente: no se tocó.
//   EQUIPO_NO_ASIGNADO   el equipo no figura "Con Técnico" en su inventario (p. ej. sigue "En Almacén"): solo se descuenta y
//                        pasa a "Instalado" el que ya está asignado a un técnico, así que no se tocó nada de la orden.
//   SIN_SERIAL           la orden no trae serial (órdenes anteriores a que se pidiera): no hay equipo que descontar.
//   TECNICO_NO_VINCULADO el técnico de la orden no tiene elegido su nombre en el inventario (Técnicos > "Nombre en el inventario"):
//                        sin ese nombre el material se descontaría de una cuenta que el inventario no muestra, así que no se envía.
//   TECNICO_NO_ENCONTRADO el nombre elegido ya no existe en la lista de técnicos del inventario (lo borraron o lo cambiaron).
//   TECNICO_INACTIVO     el técnico figura inactivo en el inventario (activo en Asignaciones): no se envía nada hasta confirmarlo allá.
//   EQUIPO_OTRO_TECNICO  el equipo figura asignado a otro técnico en el inventario que el de la orden: no se tocó nada.
//   ERROR                se agotaron los reintentos.
//   DESCARTADO           una alerta que se dio por resuelta sin enviar (queda guardada, no se borra).
export const ESTADO_ENVIADO = 'ENVIADO';
export const ESTADO_PENDIENTE = 'PENDIENTE';
export const ESTADO_DESCARTADO = 'DESCARTADO';
export const ESTADOS_CON_ALERTA = ['SERIAL_NO_ENCONTRADO', 'SERIAL_YA_INSTALADO', 'EQUIPO_NO_ASIGNADO', 'SIN_SERIAL', 'TECNICO_NO_VINCULADO', 'TECNICO_NO_ENCONTRADO', 'TECNICO_INACTIVO', 'EQUIPO_OTRO_TECNICO', 'ERROR'];

export const TEXTO_ESTADO_ENVIO = {
  SERIAL_NO_ENCONTRADO: 'El serial no existe en el inventario del almacén: no se envió nada de esta orden.',
  SERIAL_YA_INSTALADO: 'Ese equipo ya figura instalado a otro cliente en el inventario: no se modificó.',
  EQUIPO_NO_ASIGNADO: 'El equipo no figura "Con Técnico" en el inventario: no se envió nada de esta orden.',
  SIN_SERIAL: 'La orden no tiene serial del equipo: no hay equipo que descontar.',
  TECNICO_NO_VINCULADO: 'El técnico de la orden no tiene elegido su nombre en el inventario: no se envió nada. Elígelo en Técnicos y reintenta.',
  TECNICO_NO_ENCONTRADO: 'El nombre elegido para el técnico no existe en la lista de técnicos del inventario: no se envió nada.',
  TECNICO_INACTIVO: 'El técnico figura inactivo en el inventario: no se envió nada. Confirma con el almacén que esté activo y reintenta.',
  EQUIPO_OTRO_TECNICO: 'El equipo figura con otro técnico en el inventario: no se envió nada de esta orden.',
  ERROR: 'No se pudo enviar después de varios intentos.',
};

// Aviso para la oficina al devolver a PENDIENTE (o PRE-FINALIZADO) una orden finalizada que envía algo al inventario: si ya se había enviado, el almacén tiene lo de antes hasta que se apruebe de nuevo.
// Al aprobarla otra vez, el Worker compara con lo que quedó escrito y corrige allá el equipo y el material que hayan cambiado. Devuelve '' si no corresponde avisar.
export function avisoOrdenReabierta(antes, despues) {
  if (antes?.estado !== 'FINALIZADO' || !['PENDIENTE', 'PRE-FINALIZADO'].includes(despues?.estado) || !payloadEnvioInventario(antes)) return '';
  return 'Esta orden puede estar ya enviada al inventario del almacén: al aprobarla de nuevo, lo que haya cambiado (serial o material) se corrige allá solo.';
}

// ¿Este envío es el equipo de una reconexión? Sale del motivo que guarda el envío.
export const esEnvioDeReconexion = (e) => e?.accion === ACCION_CAMBIO_EQUIPO && String(e?.motivo || '').startsWith(ETIQUETA_RECONEXION);

const soloLetrasYNumeros =(t) => String(t ?? '').replace(/\s+/g, ' ').trim();

// El serial del equipo nuevo de una avería combinada con cambio de equipo (recableado o conector interno); vacío en las demás averías.
const serialDelCambio = (t) => (esCambioEquipo(t.tipoVisita) ? serialParaOlt(soloLetrasYNumeros(t.serialEquipo)) : '');

// Lo que hay que enviar de una orden aprobada, o null si no corresponde enviar nada.
//   { accion, codigo, tecnico, cliente, serial, apc, upc, dropMetros, motivo, finalizadoEn }
export function payloadEnvioInventario(t) {
  if (!t) return null;
  const base = {
    codigo: soloLetrasYNumeros(t.codigo),
    tecnico: soloLetrasYNumeros(t.tecnico),
    cliente: soloLetrasYNumeros(t.nombre),
    finalizadoEn: Number(t.finalizadoEn) || Number(t.createdAt) || 0,
  };
  const orden = `Orden #${base.codigo || 'S/C'}`;
  const { verde, azul } = conectoresPorColor(t);
  const material = { apc: verde, upc: azul };

  if (esCambioEquipoFinalizado(t)) {
    // El equipo de una reconexión lleva la marca en el motivo (su auditoría lo muestra y la pantalla de envíos también).
    return { ...base, accion: ACCION_CAMBIO_EQUIPO, serial: serialParaOlt(soloLetrasYNumeros(t.serialEquipo)), apc: 0, upc: 0, dropMetros: 0, motivo: esEquipoDeReconexion(t) ? `${ETIQUETA_RECONEXION} - ${orden}` : '' };
  }
  if (esInstalacionFinalizada(t)) {
    return { ...base, accion: ACCION_INSTALACION, serial: serialParaOlt(soloLetrasYNumeros(t.instalacion?.serial)), ...material, dropMetros: Number(t.instalacion?.metraje) || 0, motivo: '' };
  }
  if (esRecableadoFinalizado(t)) {
    // Con drop existente y sin conectores ni equipo nuevo no hay nada que descontar.
    if (!Number(t.metrosCable) && !material.apc && !material.upc && !serialDelCambio(t)) return null;
    return { ...base, accion: ACCION_AVERIA, serial: serialDelCambio(t), ...material, dropMetros: Number(t.metrosCable) || 0, motivo: `${etiquetaTipoVisita(t.tipoVisita)} - ${orden}` };
  }
  if (esVisitaConectorFinalizada(t)) {
    return { ...base, accion: ACCION_AVERIA, serial: serialDelCambio(t), ...material, dropMetros: 0, motivo: `Visita de ${etiquetaTipoVisita(t.tipoVisita).toLowerCase()} - ${orden}` };
  }
  return null;
}
