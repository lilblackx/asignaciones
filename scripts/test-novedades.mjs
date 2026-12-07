// Pruebas de las Novedades del administrador (src/utils/novedades.js y cómo se conectan). Uso: npm run test:novedades
import { readFileSync } from 'node:fs';
import { DIAS_SIN_REFERENCIA, MAX_NOVEDADES, MODULO_GENERAL, MODULO_INTERNO, agruparPorModulo, moduloDe, novedadesPendientes, partirMensaje, textoParaCopiar } from '../src/utils/novedades.js';

let failures = 0;
function check(name, actual, esperado) {
  const ok = JSON.stringify(actual) === JSON.stringify(esperado);
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      esperado: ${JSON.stringify(esperado)}\n      obtenido: ${JSON.stringify(actual)}`}`);
}
const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');

check('el título es la primera frase y el detalle lo demás', partirMensaje('Serial a recibir en Almacén. Al crear una orden se guarda el serial. Sin cambio en reglas'), { titulo: 'Serial a recibir en Almacén', detalle: 'Al crear una orden se guarda el serial. Sin cambio en reglas' });
check('un punto dentro de un nombre de archivo o un número no corta el título', partirMensaje('Arreglo en almacen.js y 1.006 de la tasa. Detalle').titulo, 'Arreglo en almacen.js y 1.006 de la tasa');
check('mensaje con varias líneas: la primera es el título y el cuerpo va al detalle', partirMensaje('fix: botón de cobro\n\nEl botón no respondía.'), { titulo: 'fix: botón de cobro', detalle: 'El botón no respondía.' });
check('las firmas (Co-Authored-By, Signed-off-by) no salen', partirMensaje('Algo nuevo. Detalle.\n\nCo-Authored-By: Alguien <a@b.c>\nSigned-off-by: X').detalle, 'Detalle.');
check('sin detalle', partirMensaje('Solo título'), { titulo: 'Solo título', detalle: '' });

const DIA = 86400000;
const base = Date.parse('2026-12-07T12:00:00-04:00');
const commits = Array.from({ length: 50 }, (_, i) => ({ h: `c${i}`, f: new Date(base - i * DIA / 2).toISOString(), m: `Cambio ${i}. Detalle ${i}` }));
check('con el último visto: solo las más nuevas que él', novedadesPendientes(commits, 'c3').map((c) => c.h), ['c0', 'c1', 'c2']);
check('si ya vio la más nueva, nada', novedadesPendientes(commits, 'c0'), []);
check(`primera vez (o el visto ya no está): las de los últimos ${DIAS_SIN_REFERENCIA} días, hasta ${MAX_NOVEDADES}`, novedadesPendientes(commits, '').length, Math.min(MAX_NOVEDADES, DIAS_SIN_REFERENCIA * 2 + 1));
check('sin commits, nada', [novedadesPendientes([], 'x'), novedadesPendientes(null, '')], [[], []]);

check('el módulo es el que aparece primero en el título', [
  'Serial a recibir en Almacén, tomado de SmartOLT al agendar la orden',
  'Almacén dentro de Infraestructura: vistas en un selector y "Recibidos"',
  'Infraestructura con permiso de historial usa el módulo de Almacén completo',
  'Promotores: reconexión y pago',
  'Pruebas: envio-inventario buscaba en las reglas el texto de antes',
  'Equipo de reconexión marcado en el almacén',
  'Arreglo del tema oscuro',
].map(moduloDe), ['Almacén', 'Almacén', 'Infraestructura', 'Ventas', MODULO_INTERNO, 'Almacén', MODULO_GENERAL]);
const grupos = agruparPorModulo([
  { h: 'a', f: '2026-12-07', m: 'Arreglo del tema oscuro' },
  { h: 'b', f: '2026-12-07', m: 'Pruebas: algo' },
  { h: 'c', f: '2026-12-07', m: 'Finanzas: pago a promotores' },
  { h: 'd', f: '2026-12-06', m: 'Almacén recibe equipos' },
]);
check('agrupadas en el orden de los módulos, con General e Interno al final', grupos.map(([m, l]) => [m, l.map((c) => c.h)]), [['Almacén', ['d']], ['Finanzas', ['c']], [MODULO_GENERAL, ['a']], [MODULO_INTERNO, ['b']]]);

const texto = textoParaCopiar([{ h: 'abc1234', f: '2026-12-07T16:00:00-04:00', m: 'Serial a recibir en Almacén. Detalle largo' }]);
check('copiar: el módulo, y en cada cambio título, fecha y código, y el detalle', texto, '*— ALMACÉN —*\n\n*Serial a recibir en Almacén*\n07/12/2026 · abc1234\nDetalle largo');

const app = leer('../src/App.jsx');
const vite = leer('../vite.config.js');
check('solo el rol ADMIN (no el de solo lectura) usa las novedades y las ve en el menú', [
  /useNovedades\(\{ uid, activo: role === ROLES\.ADMIN \}\)/.test(app),
  /\.\.\.\(role === ROLES\.ADMIN \? \{ novedades: novedades\.abrir \} : \{\}\)/.test(app),
  /\{role === ROLES\.ADMIN && novedades\.ventana &&/.test(app),
], [true, true, true]);
check('novedades.json va aparte de la caché de la app (los técnicos no lo bajan) y solo se pide al cambiar de versión', [
  /fileName: 'novedades\.json'/.test(vite),
  !/globPatterns: \[[^\]]*json/.test(vite),
  /leer\(clave\(uid, 'version'\)\) === __APP_BUILD__\) return/.test(leer('../src/hooks/useNovedades.js')),
], [true, true, true]);

console.log(failures ? `\n${failures} prueba(s) fallaron.` : '\nTodas las pruebas pasaron.');
process.exit(failures ? 1 : 0);
