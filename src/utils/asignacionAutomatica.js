// Asignación automática de instalaciones y ventas con el turno semanal. El ADMIN la enciende con un interruptor en el panel "Turno para instalaciones" (Técnicos);
// nace APAGADA. Se guarda en config/turnoInstalaciones, junto al orden del turno:
//   asignacionAutomatica        true la enciende; sin el campo, o con otro valor, está apagada
//   asignacionAutomaticaDesde   cuándo se encendió: solo se asignan las instalaciones creadas después (las que ya estaban sin técnico siguen a mano)
//   asignacionAutomaticaPor / asignacionAutomaticaEn   quién y cuándo la cambió
// Qué se asigna: una instalación PENDIENTE, sin técnico y que nunca lo tuvo (no pisa una venta del técnico ni una orden que la oficina dejó sin técnico a propósito), creada después de encender la función, que lleve más de ESPERA_ANTES_DE_ASIGNAR_MS (para que la oficina,
// si la está atendiendo, la asigne primero) y que tenga teléfono y ubicación (lo mismo que exige Editar). Se le da el técnico del turno, y el turno avanza como
// siempre. La hace la sesión de un ADMIN con la app abierta (ver hooks/useAsignacionAutomatica).
import { tieneTelefono } from './telefono.js';
import { SIN_ASIGNAR } from './historial.js';

export const ESPERA_ANTES_DE_ASIGNAR_MS = 60 * 1000;

// Cómo queda anotada en el historial de la orden (historialEdiciones): a nombre del sistema y diciéndolo en el detalle, para que una auditoría no la confunda con una asignación de la oficina.
export const OPERADOR_AUTOMATICO = 'Sistema (asignación automática)';
export const DETALLE_AUTOMATICO = 'Asignado automáticamente por el turno semanal';

// ¿Alguna vez tuvo técnico? Una venta del técnico nace asignada a él, y una orden que la oficina asignó y luego dejó sin técnico se queda como está: la asignación
// automática solo toma las que nunca lo tuvieron. Lo dicen las horas de asignación o, en las que nacieron con técnico, el historial ("Técnico: Sin asignar → X").
export function yaTuvoTecnico(orden) {
  if (orden?.asignadoEn || orden?.primerAsignadoEn) return true;
  const historial = Array.isArray(orden?.historialEdiciones) ? orden.historialEdiciones : [];
  return historial.some((h) => String(h?.detalle || '').split('|').some((linea) => {
    const m = /^\s*Técnico:\s*(.+?)\s*$/.exec(linea);
    // "A → B" (de quién a quién) o, en las entradas viejas, solo el técnico nuevo.
    return Boolean(m) && m[1].split('→').some((t) => t.trim() && t.trim() !== SIN_ASIGNAR);
  }));
}

export const esInstalacionDeTurno = (orden) => String(orden?.tipoTrabajo || '').toUpperCase().includes('INSTAL');

export function leerAsignacionAutomatica(datos) {
  const d = datos && typeof datos === 'object' ? datos : {};
  const activa = d.asignacionAutomatica === true;
  return { activa, desde: activa ? Number(d.asignacionAutomaticaDesde) || 0 : 0 };
}

// Los campos que se escriben al cambiar el interruptor.
export const cambioDeAsignacionAutomatica = (valor, usuario, ahora = Date.now()) => ({
  asignacionAutomatica: valor === true,
  asignacionAutomaticaDesde: valor === true ? ahora : 0,
  asignacionAutomaticaPor: String(usuario || '').slice(0, 80),
  asignacionAutomaticaEn: ahora,
});

// Por qué una instalación no se puede asignar sola, o '' si se puede.
export function motivoSinAsignar(orden) {
  if (!tieneTelefono(orden?.telefono)) return 'falta el teléfono del cliente';
  if (!String(orden?.ubicacion || '').trim()) return 'falta la ubicación del cliente';
  return '';
}

// Lo que toca asignar con lo que hay a la vista: `listas` (de la más vieja a la más nueva), `sinPoder` (cumplen todo menos teléfono o ubicación, con su motivo) y
// `proximaEn` (cuándo cumple la espera la primera que aún no la cumple, o null).
export function ordenesPorAsignar(tickets, { desde, ahora, esperaMs = ESPERA_ANTES_DE_ASIGNAR_MS }) {
  const candidatas = (Array.isArray(tickets) ? tickets : [])
    .filter((t) => desde > 0 && t.estado === 'PENDIENTE' && esInstalacionDeTurno(t) && !String(t.tecnico || '').trim() && !yaTuvoTecnico(t) && Number(t.createdAt) >= desde)
    .sort((a, b) => Number(a.createdAt) - Number(b.createdAt));
  const listas = [];
  const sinPoder = [];
  let proximaEn = null;
  for (const t of candidatas) {
    const cumple = Number(t.createdAt) + esperaMs;
    if (cumple > ahora) { proximaEn = proximaEn === null ? cumple : Math.min(proximaEn, cumple); continue; }
    const motivo = motivoSinAsignar(t);
    if (motivo) sinPoder.push({ orden: t, motivo }); else listas.push(t);
  }
  return { listas, sinPoder, proximaEn };
}
