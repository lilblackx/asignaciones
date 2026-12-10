// La línea que se guarda en `auditoria`. El id sale del evento: si Firebase lo entrega dos veces, queda una sola.
export const idEntrada = (eventId) => String(eventId).replace(/\//g, '_');

export function armarEntrada({ descripcion, quien, coleccion, docId, enMs }) {
  const { grupo, accion, titulo, objeto, cambios } = descripcion;
  return { en: enMs, ...quien, grupo, accion, titulo, objeto, coleccion, docId, cambios };
}
