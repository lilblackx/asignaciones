// Órdenes (colección `tickets`) y reportes de cierre, donde quedan las órdenes archivadas.
import { cambiosDe, MAX_CAMPOS } from './campos.js';

const COBRO = ['cobroTipo', 'cobroBs', 'cobroMoneda', 'cobroAcordado', 'costo', 'costoMoneda'];
// El tipo de visita decide cuánto se le paga al técnico: cuenta como el tipo de trabajo.
const DE_CERRADA = [...COBRO, 'tecnico', 'tipoTrabajo', 'tipoVisita'];
const CERRADOS = ['FINALIZADO', 'CANCELADO'];
const TITULOS = { cancelar: 'Canceló orden', reabrir: 'Reabrió orden', borrar: 'Borró orden', editar: 'Editó orden' };

const solo = (doc, campos) => doc && Object.fromEntries(campos.filter((c) => c in doc).map((c) => [c, doc[c]]));
const nombreDe = (doc, docId) => String(doc.codigo || doc.nombre || docId).slice(0, 100);

export function describirOrden({ docId, antes, despues }) {
  if (!antes) return null;
  let accion = 'editar';
  if (!despues) accion = 'borrar';
  else if (antes.estado !== 'CANCELADO' && despues.estado === 'CANCELADO') accion = 'cancelar';
  else if (CERRADOS.includes(antes.estado) && !CERRADOS.includes(despues.estado)) accion = 'reabrir';
  const campos = accion === 'borrar' ? ['nombre', 'estado', ...DE_CERRADA]
    : [...(accion === 'editar' ? [] : ['estado']), ...(CERRADOS.includes(antes.estado) ? DE_CERRADA : COBRO)];
  let cambios = cambiosDe(solo(antes, campos), solo(despues, campos));
  // Terminar una orden pone su cobro: solo interesa si pisa uno que ya estaba o si la exonera.
  if (accion === 'editar' && antes.estado !== 'FINALIZADO' && despues.estado === 'FINALIZADO' && despues.cobroTipo !== 'EXONERADO') {
    cambios = cambios.filter((c) => c.antes !== '');
  }
  if (accion === 'editar' && cambios.length === 0) return null;
  return { grupo: 'ordenes', accion, titulo: TITULOS[accion], objeto: nombreDe(despues || antes, docId), cambios };
}

const ordenesDe = (reporte) => (Array.isArray(reporte?.ticketsDetalle) ? reporte.ticketsDetalle : []);
const cuantas = (reporte) => `${reporte.total ?? ordenesDe(reporte).length} órdenes`;

export function describirReporte({ docId, antes, despues }) {
  const linea = (accion, titulo, objeto, cambios = []) => ({ grupo: 'ordenes', accion, titulo, objeto, cambios });
  const codigos = (reporte) => ordenesDe(reporte).map((t) => nombreDe(t, String(t.id))).join(', ');
  if (!antes) return despues ? linea('cierre', 'Cerró el día', cuantas(despues), cambiosDe(null, { 'órdenes': codigos(despues) || null })) : null;
  if (!despues) return linea('borrar', 'Borró un reporte de cierre', cuantas(antes));
  const nuevas = new Map(ordenesDe(despues).map((t) => [String(t.id), t]));
  // Primero la fecha, el total y lo añadido: con un reporte reciente que la contenga, el borrado de una orden no se anota.
  const cambios = cambiosDe(solo(antes, ['createdAt', 'total']), solo(despues, ['createdAt', 'total']));
  const tocadas = [];
  const habia = new Set(ordenesDe(antes).map((t) => String(t.id)));
  for (const orden of ordenesDe(despues).filter((t) => !habia.has(String(t.id)))) {
    const nombre = nombreDe(orden, String(orden.id));
    cambios.push({ campo: nombre, antes: '', despues: 'añadida al reporte' });
    tocadas.push(nombre);
  }
  for (const orden of ordenesDe(antes)) {
    const nombre = nombreDe(orden, String(orden.id));
    const nueva = nuevas.get(String(orden.id));
    const propios = nueva
      ? cambiosDe(solo(orden, [...DE_CERRADA, 'estado']), solo(nueva, [...DE_CERRADA, 'estado'])).map((c) => ({ ...c, campo: `${nombre} ${c.campo}` }))
      : [{ campo: nombre, antes: String(orden.estado || ''), despues: 'quitada del reporte' }];
    if (propios.length === 0) continue;
    cambios.push(...propios);
    tocadas.push(nombre);
    if (cambios.length >= MAX_CAMPOS) break;
  }
  if (cambios.length === 0) return null;
  return linea('editar', 'Editó órdenes archivadas', (tocadas.join(', ') || docId).slice(0, 100), cambios.slice(0, MAX_CAMPOS));
}

// El cierre del día borra las órdenes que acaba de archivar: esos borrados no se listan uno por uno.
export const esBorradoDeCierre = (docId, reportes) => reportes.some((r) => ordenesDe(r).some((t) => String(t.id) === String(docId)));

const UN_MINUTO = 60 * 1000;

// Para un cierre de N órdenes se leen los reportes una vez, no N: cada uno pesa lo que todas sus órdenes. Solo se recuerdan los ids, un minuto.
// `leerReportes(desde)`: los reportes creados desde esa hora.
export function crearBuscadorDeCierres(leerReportes, ahora = Date.now) {
  let ids = new Set();
  let leidoEn = 0;
  let enCurso = null;
  const esta = (id) => ahora() - leidoEn < UN_MINUTO && ids.has(id);
  return async (docId, desde) => {
    const id = String(docId);
    if (esta(id)) return true;
    // Una lectura que ya iba pudo salir antes de que existiera el reporte: si no la trae, se lee otra vez.
    if (enCurso) { await enCurso; if (esta(id)) return true; }
    enCurso ??= leerReportes(desde)
      .then((reportes) => { ids = new Set(reportes.flatMap((r) => ordenesDe(r).map((t) => String(t.id)))); leidoEn = ahora(); })
      .finally(() => { enCurso = null; });
    await enCurso;
    return ids.has(id);
  };
}
