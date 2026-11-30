// Devuelve a la lista de órdenes una orden FINALIZADA que un cierre archivó antes de tiempo (p. ej. una instalación sin sus fotos), para que el técnico la complete. El próximo cierre la vuelve a archivar cuando esté completa.
// En una sola transacción (todo o nada): vuelve a crear la orden en `tickets` con lo que guardó el cierre, la quita del reporte (y de sus cuentas), resta lo que ese cierre sumó a los totales del mes y borra su resumen
// de `historialInstalaciones` (el próximo cierre lo escribe de nuevo). Así no queda repetida ni contada dos veces. No toca pagos, cobros ni envíos al inventario.
// Antes de escribir guarda una copia de cada documento que cambia en respaldos/ (carpeta ignorada por git: tiene datos de clientes).
//
// Por defecto NO escribe nada: muestra lo que haría. Con --aplicar escribe.
//
// Uso (la llave va en tu consola, nunca dentro del repo):
//   node scripts/devolver-orden-archivada.mjs C:\ruta\a\llave-firebase.json IN101 IN65 [--aplicar]
//   o con GOOGLE_APPLICATION_CREDENTIALS=C:\ruta\a\llave-firebase.json en lugar de pasar la ruta.
// Opcional: APP_ID (por defecto "default-app-id"). Con el emulador: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 (no hace falta llave).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { incrementosDeCierre } from '../src/utils/totalesMes.js';
import { faltaElPago } from '../src/utils/pagoCliente.js';
import { faltanDetalles } from '../src/utils/detallesOrden.js';

const aplicar = process.argv.includes('--aplicar');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const llave = args.find((a) => a.toLowerCase().endsWith('.json'));
const codigos = args.filter((a) => a !== llave).map((a) => a.toUpperCase());
if (codigos.length === 0) { console.error('Indica los códigos de las órdenes. Ejemplo: IN101 IN65'); process.exit(1); }
initializeApp(process.env.FIRESTORE_EMULATOR_HOST
  ? { projectId: 'seguimientons-f2026' }
  : { credential: llave ? cert(JSON.parse(readFileSync(llave, 'utf8'))) : applicationDefault(), projectId: 'seguimientons-f2026' });
const db = getFirestore();
const base = `artifacts/${process.env.APP_ID || 'default-app-id'}/public/data`;
const ahora = Date.now();

// Los cierres recientes, del más nuevo al más viejo.
const recientes = (await db.collection(`${base}/reports`).orderBy('createdAt', 'desc').limit(60).get()).docs;
const copia = `respaldos/devolver-orden-${new Date(ahora).toISOString().replace(/[:.]/g, '-')}`;
let fallos = 0;

for (const codigo of codigos) {
  const hallados = recientes.flatMap((r) => (r.data().ticketsDetalle || []).filter((t) => String(t.codigo || '').toUpperCase() === codigo).map((t) => ({ reporte: r.ref, id: String(t.id) })));
  if (hallados.length !== 1) { console.log(`\n${codigo}: ${hallados.length === 0 ? 'no está en los últimos cierres' : `aparece ${hallados.length} veces en los cierres`}: no se toca.`); fallos += 1; continue; }
  const [{ reporte: refReporte, id }] = hallados;
  try {
    await db.runTransaction(async (tx) => {
      const refOrden = db.doc(`${base}/tickets/${id}`);
      const refHistorial = db.doc(`${base}/historialInstalaciones/${id}`);
      const [snapReporte, snapOrden, snapHistorial] = await tx.getAll(refReporte, refOrden, refHistorial);
      if (snapOrden.exists) throw new Error('la orden ya está en la lista');
      const reporte = snapReporte.data();
      const archivada = (reporte.ticketsDetalle || []).find((t) => String(t.id) === id);
      if (!archivada || archivada.estado !== 'FINALIZADO' || reporte.tipoReporte !== 'CIERRE') throw new Error('no es una orden finalizada de un cierre del día');

      // Lo que ese cierre sumó a los totales del mes por esta orden (sin fecha de finalización cuenta en el mes del día cerrado).
      const [dia, mes, anio] = String(reporte.fechaCierre || '').split('/');
      const mediodia = Date.parse(`${anio}-${mes}-${dia}T12:00:00-04:00`);
      const sumado = incrementosDeCierre([archivada], reporte.createdAt, Number.isFinite(mediodia) ? Math.min(mediodia, reporte.createdAt) : reporte.createdAt);
      const refsMes = Object.keys(sumado).map((m) => db.doc(`${base}/estadisticasMensuales/${m}`));
      const snapsMes = refsMes.length ? await tx.getAll(...refsMes) : [];

      const { id: _, ...datos } = archivada;
      const nota = { fecha: new Date(ahora).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Caracas' }), operador: 'corrección', detalle: 'Devuelta a la lista: el cierre la había archivado con datos pendientes' };
      const orden = { ...datos, historialEdiciones: [...(datos.historialEdiciones || []), nota] };
      const quedan = reporte.ticketsDetalle.filter((t) => String(t.id) !== id);
      const tipo = archivada.tipoTrabajo || 'OTRO';
      const desglose = { ...(reporte.desglose || {}) };
      if (desglose[tipo] > 1) desglose[tipo] -= 1; else delete desglose[tipo];
      const cambiosReporte = { ticketsDetalle: quedan, total: quedan.length, finalizadas: quedan.filter((t) => t.estado === 'FINALIZADO').length, desglose };

      console.log(`\n${codigo} · ${archivada.tecnico || 'sin técnico'} · ${tipo}`);
      console.log(`  - vuelve a la lista (tickets/${id}); le falta: ${[faltaElPago(orden) && 'el pago', faltanDetalles(orden) && 'las fotos'].filter(Boolean).join(' y ') || 'NADA (el próximo cierre la archivaría de nuevo)'}`);
      console.log(`  - sale del cierre del ${reporte.fechaCierre} (${reporte.operador}): ${reporte.ticketsDetalle.length} -> ${quedan.length} órdenes`);
      for (const [m, campos] of Object.entries(sumado)) console.log(`  - totales de ${m}: ${Object.entries(campos).map(([k, n]) => `${k} -${n}`).join(', ')}`);
      console.log(`  - historial de instalaciones: ${snapHistorial.exists ? 'se borra su resumen' : 'no tiene resumen'}`);
      if (!aplicar) return;

      mkdirSync(copia, { recursive: true });
      writeFileSync(`${copia}/${codigo}.json`, JSON.stringify({
        reporte: { ruta: refReporte.path, datos: reporte },
        historialInstalaciones: snapHistorial.exists ? { ruta: refHistorial.path, datos: snapHistorial.data() } : null,
        estadisticasMensuales: snapsMes.map((s) => ({ ruta: s.ref.path, datos: s.exists ? s.data() : null })),
      }, null, 2));
      tx.create(refOrden, orden);
      tx.update(refReporte, cambiosReporte);
      for (const [m, campos] of Object.entries(sumado)) {
        tx.set(db.doc(`${base}/estadisticasMensuales/${m}`), Object.fromEntries(Object.entries(campos).map(([k, n]) => [k, FieldValue.increment(-n)])), { merge: true });
      }
      if (snapHistorial.exists) tx.delete(refHistorial);
    });
  } catch (error) {
    console.log(`\n${codigo}: no se tocó (${error.message}).`);
    fallos += 1;
  }
}

console.log(!aplicar ? '\nNo se escribió nada. Con --aplicar se hacen estos cambios.' : codigos.length > fallos ? `\nListo. Copia de lo que había en ${copia}/` : '\nNo se cambió nada.');
process.exit(fallos ? 1 : 0);
