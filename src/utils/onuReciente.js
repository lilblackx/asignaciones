// Cuando un cliente tiene varios equipos con los mismos datos en SmartOLT (p. ej. se autorizó uno nuevo y el anterior sigue ahí), la fecha de autorización dice cuál es el nuevo.
// `autorizado` es el texto de SmartOLT ("2026-11-29 12:11:29"): se compara tal cual lo guarda SmartOLT.
const FORMA = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::\d{2})?/;
const clave = (onu) => (FORMA.test(onu?.autorizado || '') ? String(onu.autorizado).replace('T', ' ') : '');

// Del más recién autorizado al más antiguo; los que no traen fecha quedan al final, en el orden en que venían.
export const porAutorizacion = (onus) => [...(onus || [])].sort((a, b) => clave(b).localeCompare(clave(a)));

// El equipo autorizado más recientemente, o null si no se puede saber con certeza: hay uno solo, alguno no trae fecha o los dos últimos tienen la misma.
export function masReciente(onus) {
  if (!Array.isArray(onus) || onus.length < 2 || onus.some((o) => !clave(o))) return null;
  const [primero, segundo] = porAutorizacion(onus);
  return clave(primero) === clave(segundo) ? null : primero;
}

// "SN VSOL001838D9": lo que distingue un equipo de otro a la vista; '' sin serial. La fecha de autorización solo se usa para la marca, no se muestra.
export const textoEquipo = (onu) => (onu?.serial ? `SN ${onu.serial}` : '');
