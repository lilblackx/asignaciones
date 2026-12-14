// El script de despliegue (scripts/desplegar.mjs): qué partes elige según lo que cambió, cómo quita y restaura la ruta de la consulta del cliente, y cómo lee las opciones.
// No despliega ni toca la red. Uso: `npm run test:desplegar`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { archivosDeLaCadena, commitPublicado, leerArgumentos, partesPorCambios, sinConsultaCliente } from './desplegar.mjs';

let fallos = 0;
function check(nombre, fn) {
  try { fn(); console.log(`PASS  ${nombre}`); } catch (e) { fallos++; console.log(`FAIL  ${nombre}\n      ${e.message.split('\n')[0]}`); }
}

check('el commit publicado sale de /version.json', () => {
  assert.equal(commitPublicado({ v: 'mxhxqfux-8962e9d' }), '8962e9d');
  assert.equal(commitPublicado({}), '');
  assert.equal(commitPublicado({ v: 'solohora' }), '');
});
check('las partes salen en el orden de despliegue, sin repetir', () => {
  const partes = partesPorCambios(['src/App.jsx', 'firestore.rules', 'firestore.indexes.json', 'functions/index.js', 'cf-worker/src/index.js', 'cf-worker-tomodat/src/index.js', 'src/hooks/useX.js']);
  assert.deepEqual(partes, ['indices', 'reglas', 'funciones', 'worker', 'tomodat', 'app']);
});
check('docs, scripts y pruebas no despliegan nada', () => {
  assert.deepEqual(partesPorCambios(['README.md', 'docs/a.md', 'scripts/test-x.mjs', 'functions/node_modules/a.js', '.github/workflows/ci.yml']), []);
});
check('un archivo de src/ que importa el Worker también lo despliega', () => {
  const delWorker = new Set(['src/utils/conciliarCobros.js']);
  assert.deepEqual(partesPorCambios(['src/utils/conciliarCobros.js'], delWorker), ['worker', 'app']);
  assert.deepEqual(partesPorCambios(['src/utils/otra.js'], delWorker), ['app']);
});
check('la cadena de imports del Worker incluye lo de src/ que usa de verdad', () => {
  const cadena = archivosDeLaCadena('cf-worker/src/index.js');
  for (const esperado of ['cf-worker/src/conciliarCobros.js', 'src/utils/conciliarCobros.js', 'src/utils/cobrosClientes.js', 'src/utils/serialOlt.js']) assert.ok(cadena.has(esperado), `falta ${esperado}`);
  assert.ok(!cadena.has('src/App.jsx'));
});
check('la cadena sigue imports de varias líneas y no se cuelga con ciclos', () => {
  const archivos = { 'a/x.js': "import {\n  uno,\n  dos,\n} from './y.js';\nimport './z.js';", 'a/y.js': "export { a } from './x.js';", 'a/z.js': 'const k = 1;' };
  const cadena = archivosDeLaCadena('a/x.js', (r) => archivos[r], (r) => r in archivos);
  assert.deepEqual([...cadena].sort(), ['a/x.js', 'a/y.js', 'a/z.js']);
});

const indexReal = readFileSync(new URL('../cf-worker/src/index.js', import.meta.url), 'utf8');
check('quita el import y la ruta de la consulta del cliente del index.js real, y nada más', () => {
  const sin = sinConsultaCliente(indexReal);
  assert.ok(!sin.includes('manejarConsultaCliente') && !sin.includes('RUTA_CONSULTA') && !sin.includes('consulta-cliente'));
  assert.ok(sin.includes("pathname === '/api/materiales'") && sin.includes('const origin = request.headers.get'));
  assert.ok(indexReal.length - sin.length < 600);
});
check('si la forma del código cambió, lanza en vez de desplegar a medias', () => {
  assert.throws(() => sinConsultaCliente(indexReal.replace('manejarConsultaCliente(request', 'otraCosa(request')), /consulta del cliente/);
  assert.throws(() => sinConsultaCliente('nada'), /consulta del cliente/);
});
check('las opciones: sin nada es un simulacro; --ejecutar y las partes se leen aparte', () => {
  assert.deepEqual(leerArgumentos([]), { partes: [], ejecutar: false, conConsulta: false, sinPruebas: false, sinLimpio: false });
  const o = leerArgumentos(['worker', 'app', '--ejecutar', '--con-consulta']);
  assert.deepEqual([o.partes, o.ejecutar, o.conConsulta], [['worker', 'app'], true, true]);
  assert.equal(leerArgumentos(['todo']).partes.length, 6);
});
check('una opción o parte desconocida se rechaza (una errata no despliega otra cosa)', () => {
  assert.throws(() => leerArgumentos(['--ejecuta']), /No conozco/);
  assert.throws(() => leerArgumentos(['apps']), /No conozco/);
});

if (fallos) { console.log(`\n${fallos} prueba(s) con fallo.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
