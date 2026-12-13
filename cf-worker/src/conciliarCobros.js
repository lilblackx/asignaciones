// La red de seguridad de Administración, hecha por el servidor (la misma de src/utils/conciliarCobros.js, que la app corre solo mientras alguien tiene Administración abierta):
// cada hora compara los cobros (cobrosClientes) con sus órdenes cerradas y con sus pagos guardados, y corrige los que quedaron distintos:
//   PAGO    el pago del cliente ya está guardado y el cobro no lo muestra
//   ORDEN   la orden finalizada o cancelada pide otro monto, retirar el cobro o avisar del cambio
//   FALTA   una orden finalizada que lleva cobro y no lo tiene
// Un cobro retirado a mano se respeta (lo decide la misma regla de la app). Lo que se escribe queda a nombre de "sistema".
//
// Lecturas por vuelta: las órdenes FINALIZADO y CANCELADO sin archivar (las del día), un cobro por cada una, los cobros pendientes y el pago de los que no lo muestran.
// Las escrituras llevan una condición sobre la versión leída del cobro: si alguien lo cambió mientras tanto, no se escribe y la próxima vuelta lo vuelve a mirar.
// Con "pausar escrituras automáticas" (config/app) la función no hace nada.
import { escrituraDelArreglo, porConciliar } from '../../src/utils/conciliarCobros.js';
import { camposAObjeto } from './materiales-api.js';
import { aValor } from './usoFirestore.js';

export const AUTOR_CONCILIACION = 'sistema';
// Una vez por hora, en el turno de los minutos 10 a 14 (el cron corre cada 5, así que cae en el 10): las otras tareas usan los minutos 0 a 4 y 5, 20, 35 y 50.
const MINUTO_DE_TURNO = 10;
// Cada ejecución del cron tiene un tope de llamadas externas (50 en el plan gratuito): lo que no alcance queda para la hora siguiente.
const MAX_ARREGLOS_POR_VUELTA = 20;
const DOCS_POR_LECTURA = 100;

const idDe = (documento) => String(documento.name).split('/').pop();
const aObjeto = (documento) => ({ ...camposAObjeto(documento.fields), id: idDe(documento) });
const grupos = (ids, tamano) => Array.from({ length: Math.ceil(ids.length / tamano) }, (_, i) => ids.slice(i * tamano, (i + 1) * tamano));

// Documentos de `coleccion` por su id, en grupos de una sola llamada: { id: { doc, datos } } solo con los que existen.
async function leerPorId(env, deps, token, coleccion, ids) {
  const encontrados = {};
  const base = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${deps.rutaDatos(env)}/${coleccion}`;
  for (const grupo of grupos([...new Set(ids)], DOCS_POR_LECTURA)) {
    const res = await fetch(`${deps.docsBase(env)}:batchGet`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ documents: grupo.map((id) => `${base}/${encodeURIComponent(id)}`) }),
    });
    if (!res.ok) throw new Error(`Firestore batchGet de ${coleccion} falló: ${await res.text()}`);
    for (const fila of await res.json()) if (fila.found) encontrados[idDe(fila.found)] = { doc: fila.found, datos: aObjeto(fila.found) };
  }
  return encontrados;
}

// Los cambios de un arreglo como escritura de Firestore: crear el cobro (que no exista) o actualizar solo los campos que cambian (que siga en la versión que se leyó).
export function escrituraDeFirestore(rutaCompleta, id, escritura, cobroLeido) {
  const nombre = `${rutaCompleta}/cobrosClientes/${id}`;
  const campos = (objeto) => aValor(objeto).mapValue.fields;
  if (escritura.crear) return [{ update: { name: nombre, fields: campos(escritura.crear) }, currentDocument: { exists: false } }];
  return [{ update: { name: nombre, fields: campos(escritura.cambios) }, updateMask: { fieldPaths: Object.keys(escritura.cambios) }, currentDocument: { updateTime: cobroLeido.doc.updateTime } }];
}

// Lo que hay que corregir con lo leído, sin escribir nada: [{ arreglo, escritura }]. `ordenes`: { id: orden }, `cobros`: { id: { doc, datos } }, `pagos`: { id: pago }.
export function arreglosPendientes({ ordenes, cobros, pagos }, ahora) {
  const sinCobro = Object.keys(ordenes).filter((id) => !cobros[id]);
  const lista = porConciliar({ cobros: Object.values(cobros).map((c) => c.datos), ordenes, pagos, sinCobro }, { por: AUTOR_CONCILIACION, ahora });
  return lista
    .map((arreglo) => ({ arreglo, escritura: escrituraDelArreglo(arreglo, { cobro: cobros[arreglo.id]?.datos || null, orden: ordenes[arreglo.id] || null, pago: pagos[arreglo.id] || null }, { por: AUTOR_CONCILIACION, ahora }) }))
    .filter((a) => a.escritura);
}

// Cron: una vez por hora (el cron corre cada 5). Devuelve lo que corrigió y lo que no pudo.
export async function conciliarCobros(env, deps, ahoraMs = Date.now()) {
  const nada = { corregidos: [], fallidos: [] };
  const minuto = new Date(ahoraMs).getUTCMinutes();
  if (minuto < MINUTO_DE_TURNO || minuto >= MINUTO_DE_TURNO + 5) return nada;
  const token = await deps.getGoogleAccessToken(env);
  const configApp = await deps.leerConfig(env, token, 'app');
  if (configApp?.pausarAutomaticas === true) return nada;

  const filas = await deps.runQuery(env, token, 'estado', 'IN', { arrayValue: { values: [{ stringValue: 'FINALIZADO' }, { stringValue: 'CANCELADO' }] } }, 'tickets');
  const ordenes = Object.fromEntries(filas.map((d) => [idDe(d), aObjeto(d)]));
  const pendientes = (await deps.runQuery(env, token, 'estado', 'EQUAL', { stringValue: 'PENDIENTE' }, 'cobrosClientes')).map((d) => ({ doc: d, datos: aObjeto(d) }));
  if (Object.keys(ordenes).length === 0 && pendientes.length === 0) return nada;

  // El cobro de cada orden cerrada (los pendientes ya vienen leídos) y el pago de los cobros vigentes que no lo muestran.
  const cobros = Object.fromEntries(pendientes.map((c) => [c.datos.id, c]));
  Object.assign(cobros, await leerPorId(env, deps, token, 'cobrosClientes', Object.keys(ordenes).filter((id) => !cobros[id])));
  const sinPago = Object.values(cobros).filter((c) => !c.datos.anulado && !c.datos.pagoCliente).map((c) => c.datos.id);
  const pagos = Object.fromEntries(Object.entries(await leerPorId(env, deps, token, 'pagosOrdenes', sinPago)).map(([id, p]) => [id, p.datos]));

  const rutaCompleta = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${deps.rutaDatos(env)}`;
  const resultado = { corregidos: [], fallidos: [] };
  for (const { arreglo, escritura } of arreglosPendientes({ ordenes, cobros, pagos }, ahoraMs).slice(0, MAX_ARREGLOS_POR_VUELTA)) {
    try {
      await deps.commitFirestore(env, token, escrituraDeFirestore(rutaCompleta, arreglo.id, escritura, cobros[arreglo.id]));
      resultado.corregidos.push(arreglo);
      console.log(`Cobro ${arreglo.codigo} corregido (${arreglo.tipo}).`);
    } catch (err) {
      // Si alguien lo cambió mientras tanto la condición falla; la vuelta de la próxima hora lo vuelve a mirar.
      resultado.fallidos.push(arreglo);
      console.error(`No se pudo corregir el cobro ${arreglo.codigo} (${arreglo.tipo}):`, err);
    }
  }
  return resultado;
}
