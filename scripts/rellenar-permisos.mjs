// Guarda en cada perfil de usuario el campo `permisos` (la lista que calcula el catálogo, src/utils/permisos.js, a partir de su rol, sus casillas y su nombre de usuario). Paso 3 de la migración a RBAC:
// nada lo lee todavía, así que no cambia lo que nadie puede hacer; solo deja el dato listo. Se puede correr varias veces: solo escribe los perfiles cuya lista no es la correcta.
//
// Por defecto SOLO MUESTRA lo que haría (no escribe nada). Con --aplicar: primero guarda un respaldo de los perfiles que va a tocar (sin los tokens de avisos), después escribe SOLO el campo `permisos`
// y al final lo comprueba: vuelve a leer, exige que ningún perfil quede con la lista mal y que ningún otro campo haya cambiado. Se deshace borrando el campo.
//
// Uso (con la llave de una cuenta de servicio con permiso de lectura y escritura en Firestore, nunca dentro del repo):
//   node scripts/rellenar-permisos.mjs C:\ruta\a\llave.json [--aplicar] [--respaldo=carpeta]
//   o con el emulador: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/rellenar-permisos.mjs [--aplicar]
// Opcional: APP_ID (por defecto "default-app-id").
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { permisosDe } from '../src/utils/permisos.js';

const args = process.argv.slice(2);
const llave = args.find((a) => a.toLowerCase().endsWith('.json'));
const aplicar = args.includes('--aplicar');
const carpetaRespaldo = args.find((a) => a.startsWith('--respaldo='))?.slice('--respaldo='.length) || 'respaldos';
const enEmulador = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
initializeApp(enEmulador
  ? { projectId: 'seguimientons-f2026' }
  : { credential: llave ? cert(JSON.parse(readFileSync(llave, 'utf8'))) : applicationDefault(), projectId: 'seguimientons-f2026' });

const db = getFirestore();
const coleccion = db.collection(`artifacts/${process.env.APP_ID || 'default-app-id'}/public/data/users`);
// Los tokens de avisos no se copian al respaldo ni se muestran.
const sinTokens = ({ fcmTokens, ...resto }) => resto;
const leerTodos = async () => (await coleccion.get()).docs.map((d) => ({ id: d.id, datos: d.data() }));
const iguales = (a, b) => Array.isArray(a) && a.length === b.length && a.every((p, i) => p === b[i]);

const antes = await leerTodos();
const calculados = antes.map(({ id, datos }) => ({ id, usuario: datos.username || id, rol: datos.role || '(sin rol)', deshabilitada: datos.disabled === true, permisos: permisosDe(datos), actuales: datos.permisos }));
const aEscribir = calculados.filter((c) => !iguales(c.actuales, c.permisos));

console.log(`${enEmulador ? 'EMULADOR' : 'PRODUCCIÓN'} · perfiles: ${calculados.length} · ya correctos: ${calculados.length - aEscribir.length} · a escribir: ${aEscribir.length}`);
for (const c of aEscribir) console.log(`  ${c.usuario.padEnd(16)} ${c.rol.padEnd(16)} ${c.deshabilitada ? 'deshabilitada' : 'activa'.padEnd(13)} ${c.permisos.length} permisos${c.actuales === undefined ? '' : ' (corrige los que tenía)'}`);
const sinRol = calculados.filter((c) => c.rol === '(sin rol)');
if (sinRol.length) console.log(`AVISO: ${sinRol.length} perfil(es) sin rol (quedan con lista vacía): ${sinRol.map((c) => c.usuario).join(', ')}`);

if (!aplicar) { console.log('\nNo se escribió nada. Para aplicarlo, repite el comando con --aplicar.'); process.exit(0); }
if (aEscribir.length === 0) { console.log('\nNada que escribir.'); process.exit(0); }

const ids = new Set(aEscribir.map((c) => c.id));
mkdirSync(carpetaRespaldo, { recursive: true });
const archivo = join(carpetaRespaldo, `perfiles-antes-de-permisos-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
writeFileSync(archivo, JSON.stringify(antes.filter((p) => ids.has(p.id)).map((p) => ({ id: p.id, datos: sinTokens(p.datos) })), null, 2));
console.log(`\nRespaldo de los ${ids.size} perfiles a tocar: ${archivo}`);

for (let i = 0; i < aEscribir.length; i += 400) {
  const lote = db.batch();
  for (const { id, permisos } of aEscribir.slice(i, i + 400)) lote.update(coleccion.doc(id), { permisos });
  await lote.commit();
}

// Comprobación: ningún perfil con la lista mal, ningún perfil nuevo o borrado, y ningún otro campo cambiado.
const despues = await leerTodos();
const mal = despues.filter(({ datos }) => !iguales(datos.permisos, permisosDe(datos))).map((p) => p.datos.username || p.id);
const otroCampo = despues.filter((p) => {
  const previo = antes.find((a) => a.id === p.id);
  if (!previo) return true;
  const { permisos: _a, ...resto } = sinTokens(previo.datos);
  const { permisos: _b, ...restoDespues } = sinTokens(p.datos);
  return JSON.stringify(resto) !== JSON.stringify(restoDespues);
}).map((p) => p.datos.username || p.id);
const distintos = antes.length !== despues.length;
console.log(`Comprobación: perfiles con la lista mal ${mal.length} (debe ser 0) · con otro campo cambiado ${otroCampo.length} (debe ser 0) · cambió la cantidad de perfiles: ${distintos ? 'SÍ' : 'no'}`);
if (mal.length || otroCampo.length || distintos) { console.log(`REVISAR: ${[...mal, ...otroCampo].join(', ')}`); process.exit(1); }
console.log(`Listo: se escribió \`permisos\` en ${aEscribir.length} perfiles. Para deshacerlo, borrar ese campo (o restaurar desde ${archivo}).`);
process.exit(0);
