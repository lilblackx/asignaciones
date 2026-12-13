// La conciliación de cobros del servidor (cf-worker/src/conciliarCobros.js) con un Firestore simulado: cuándo corre, qué lee, qué corrige y cómo lo escribe.
// No necesita el emulador. Uso: `npm run test:conciliarworker`.
import assert from 'node:assert/strict';
import { armarCobro } from '../src/utils/cobrosClientes.js';
import { aValor } from '../cf-worker/src/usoFirestore.js';
import { AUTOR_CONCILIACION, arreglosPendientes, conciliarCobros, escrituraDeFirestore } from '../cf-worker/src/conciliarCobros.js';

let fallos = 0;
async function check(nombre, fn) {
  try {
    await fn();
    console.log(`PASS  ${nombre}`);
  } catch (e) {
    fallos++;
    console.log(`FAIL  ${nombre}\n      ${e.message.split('\n')[0]}`);
  }
}

const AHORA = Date.parse('2026-12-13T10:10:00Z'); // minuto 10 del turno
const RUTA = 'projects/p/databases/(default)/documents/artifacts/a/public/data';
const env = { FIREBASE_PROJECT_ID: 'p', APP_ID: 'a' };
const orden = (id, extra = {}) => ({ id, codigo: id.toUpperCase(), nombre: `Cliente ${id}`, tecnico: 'GERARDO', tipoTrabajo: 'AVERÍA', tipoVisita: 'CONECTOR', cobroBs: '5.000', estado: 'FINALIZADO', finalizadoEn: AHORA - 3600000, ...extra });
const PAGO = { pago: { moneda: 'USD', forma: 'Zelle', monto: 20, banco: 'Banco', titular: 'Ana', cuentaEmpresa: 'x', referencia: 'Z1', pagadoEn: AHORA }, nota: '', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'gerardo', registradoEn: AHORA };
const cobroDe = (o) => ({ id: o.id, ...armarCobro(o, { por: 'usuario', ahora: AHORA - 7200000 }) });

const aDoc = (coleccion, id, datos, updateTime = '2026-12-13T09:00:00.000000Z') => {
  const { id: _quitado, ...resto } = datos;
  return { name: `${RUTA}/${coleccion}/${id}`, fields: aValor(resto).mapValue.fields, updateTime };
};

// Un Firestore de mentira: tickets, cobros y pagos; anota las llamadas y los commits.
function simulado({ tickets = [], cobros = [], pagos = [], config = null }) {
  const llamadas = { consultas: [], lecturas: [], commits: [] };
  const docs = {
    tickets: Object.fromEntries(tickets.map((t) => [t.id, aDoc('tickets', t.id, t)])),
    cobrosClientes: Object.fromEntries(cobros.map((c) => [c.id, aDoc('cobrosClientes', c.id, c)])),
    pagosOrdenes: Object.fromEntries(pagos.map((p) => [p.id, aDoc('pagosOrdenes', p.id, p)])),
  };
  const deps = {
    docsBase: () => 'https://firestore.test/v1/projects/p/databases/(default)/documents',
    rutaDatos: () => 'artifacts/a/public/data',
    getGoogleAccessToken: async () => 'token',
    leerConfig: async () => config,
    runQuery: async (_env, _token, campo, op, valor, coleccion) => {
      llamadas.consultas.push({ coleccion, campo, op });
      return Object.values(docs[coleccion]).filter((d) => {
        const v = d.fields[campo]?.stringValue;
        return op === 'IN' ? valor.arrayValue.values.some((x) => x.stringValue === v) : v === valor.stringValue;
      });
    },
    commitFirestore: async (_env, _token, writes) => { llamadas.commits.push(writes); },
  };
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = async (url, opciones) => {
    assert.ok(String(url).endsWith(':batchGet'));
    const nombres = JSON.parse(opciones.body).documents;
    llamadas.lecturas.push(nombres.map((n) => n.split('/').slice(-2).join('/')));
    const filas = nombres.map((n) => { const [coleccion, id] = n.split('/').slice(-2); return docs[coleccion][id] ? { found: docs[coleccion][id] } : { missing: n }; });
    return { ok: true, json: async () => filas, text: async () => '' };
  };
  return { deps, llamadas, restaurar: () => { globalThis.fetch = fetchOriginal; } };
}
async function correr(datos, ahora = AHORA) {
  const f = simulado(datos);
  try { return { ...(await conciliarCobros(env, f.deps, ahora)), ...f.llamadas }; } finally { f.restaurar(); }
}

await check('solo corre en el turno de la hora (minutos 10 a 14) y no lee nada en los demás', async () => {
  const fuera = await correr({ tickets: [orden('a1')] }, Date.parse('2026-12-13T10:20:00Z'));
  assert.deepEqual([fuera.consultas, fuera.lecturas, fuera.commits], [[], [], []]);
  const dentro = await correr({ tickets: [orden('a1')] }, Date.parse('2026-12-13T10:12:00Z'));
  assert.ok(dentro.consultas.length > 0);
});
await check('con las escrituras automáticas pausadas no lee órdenes ni escribe', async () => {
  const r = await correr({ tickets: [orden('a1')], config: { pausarAutomaticas: true } });
  assert.deepEqual(r.consultas, []);
  assert.deepEqual(r.commits, []);
});
await check('sin órdenes cerradas ni cobros pendientes no hay lecturas de más', async () => {
  const r = await correr({});
  assert.deepEqual(r.lecturas, []);
  assert.deepEqual(r.commits, []);
});
await check('un cobro al día con su orden y su pago no se toca', async () => {
  const o = orden('a1');
  const c = { ...cobroDe(o), pagoCliente: { tipo: 'pago' } };
  const r = await correr({ tickets: [o], cobros: [c] });
  assert.deepEqual(r.commits, []);
});
await check('el pago que no se copió se agrega al cobro, a nombre de sistema, con la condición de versión', async () => {
  const o = orden('a1');
  const r = await correr({ tickets: [o], cobros: [cobroDe(o)], pagos: [{ id: 'a1', ...PAGO }] });
  assert.equal(r.corregidos.length, 1);
  assert.equal(r.corregidos[0].tipo, 'PAGO');
  const [escritura] = r.commits[0];
  assert.equal(escritura.currentDocument.updateTime, '2026-12-13T09:00:00.000000Z');
  assert.deepEqual(escritura.updateMask.fieldPaths.sort(), ['actualizadoEn', 'historial', 'pagoCliente']);
  assert.equal(escritura.update.name, `${RUTA}/cobrosClientes/a1`);
  const historial = escritura.update.fields.historial.arrayValue.values;
  assert.equal(historial[historial.length - 1].mapValue.fields.por.stringValue, AUTOR_CONCILIACION);
});
await check('la orden finalizada sin cobro lo recibe (creado solo si no existe)', async () => {
  const r = await correr({ tickets: [orden('a2')] });
  assert.equal(r.corregidos[0].tipo, 'FALTA');
  const [escritura] = r.commits[0];
  assert.deepEqual(escritura.currentDocument, { exists: false });
  assert.equal(escritura.updateMask, undefined);
  assert.equal(escritura.update.fields.ticketId.stringValue, 'a2');
  assert.equal(escritura.update.fields.creadoPor.stringValue, AUTOR_CONCILIACION);
});
await check('una orden cancelada retira su cobro pendiente', async () => {
  const o = orden('a3');
  const r = await correr({ tickets: [{ ...o, estado: 'CANCELADO' }], cobros: [{ ...cobroDe(o), pagoCliente: { tipo: 'pago' } }] });
  assert.equal(r.corregidos[0].tipo, 'ORDEN');
  assert.equal(r.commits[0][0].update.fields.anulado.booleanValue, true);
});
await check('un cobro retirado a mano no se reactiva', async () => {
  const o = orden('a4');
  const retirado = { ...cobroDe(o), anulado: true, historial: [{ en: 1, por: 'adm', detalle: 'Retirado a mano: ya se cobró' }] };
  const r = await correr({ tickets: [o], cobros: [retirado] });
  assert.deepEqual(r.commits, []);
});
await check('un cobro pendiente de una orden ya archivada sin pago copiado también se corrige', async () => {
  const c = cobroDe(orden('a5'));
  const r = await correr({ cobros: [c], pagos: [{ id: 'a5', ...PAGO }] });
  assert.deepEqual(r.corregidos.map((a) => [a.id, a.tipo]), [['a5', 'PAGO']]);
});
await check('no vuelve a leer los cobros pendientes que ya trajo la consulta', async () => {
  const o = orden('a6');
  const r = await correr({ tickets: [o], cobros: [{ ...cobroDe(o), pagoCliente: { tipo: 'pago' } }] });
  assert.deepEqual(r.lecturas, []);
});
await check('corrige como mucho 20 por vuelta y el resto queda para la hora siguiente', async () => {
  const r = await correr({ tickets: Array.from({ length: 25 }, (_, i) => orden(`b${i}`)) });
  assert.equal(r.commits.length, 20);
});
await check('si un commit falla (cobro cambiado mientras tanto) sigue con los demás', async () => {
  const f = simulado({ tickets: [orden('c1'), orden('c2')] });
  let primera = true;
  const original = f.deps.commitFirestore;
  f.deps.commitFirestore = async (...a) => { if (primera) { primera = false; throw new Error('FAILED_PRECONDITION'); } return original(...a); };
  try {
    const r = await conciliarCobros(env, f.deps, AHORA);
    assert.equal(r.fallidos.length, 1);
    assert.equal(r.corregidos.length, 1);
  } finally { f.restaurar(); }
});
await check('arreglosPendientes y escrituraDeFirestore: la actualización lleva solo los campos que cambian', () => {
  const o = orden('d1');
  const datos = cobroDe(o);
  const lista = arreglosPendientes({ ordenes: { d1: o }, cobros: { d1: { doc: { updateTime: 'T' }, datos } }, pagos: { d1: PAGO } }, AHORA);
  assert.equal(lista.length, 1);
  const [w] = escrituraDeFirestore(RUTA, 'd1', lista[0].escritura, { doc: { updateTime: 'T' } });
  assert.equal(w.currentDocument.updateTime, 'T');
  assert.ok(!('ticketId' in w.update.fields));
});

if (fallos) { console.log(`\n${fallos} prueba(s) con fallo.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
