// El borrador de Novedades (scripts/novedades-borrador.mjs): cómo clasifica los commits y cómo agrega los esqueletos sin tocar el resto del archivo.
// No usa git ni la red. Uso: `npm run test:novedadesborrador`.
import assert from 'node:assert/strict';
import { MARCA_PENDIENTE, agregarEntradas, asuntoDe, clasificarCommits, esqueleto, estadoDeCommit, hayMarcasPendientes, tipoDeCommit } from './novedades-borrador.mjs';

let fallos = 0;
function check(nombre, fn) {
  try { fn(); console.log(`PASS  ${nombre}`); } catch (e) { fallos++; console.log(`FAIL  ${nombre}\n      ${e.message.split('\n')[0]}`); }
}

check('tipo: lo que solo toca herramientas, pruebas o documentos es interno', () => {
  assert.equal(tipoDeCommit(['scripts/test-x.mjs', 'docs/a.md', 'package.json', 'README.md']), 'interno');
  assert.equal(tipoDeCommit(['novedades-redactadas.json']), 'interno');
});
check('tipo: pantallas, hooks y estilos son probablemente visibles', () => {
  assert.equal(tipoDeCommit(['src/components/CajaApp.jsx', 'scripts/test-caja.mjs']), 'probable');
  assert.equal(tipoDeCommit(['src/hooks/useX.js']), 'probable');
  assert.equal(tipoDeCommit(['src\\index.css']), 'probable');
});
check('tipo: lógica, Worker, reglas y funciones quedan como dudosos', () => {
  assert.equal(tipoDeCommit(['src/utils/cobro.js', 'scripts/test-cobro.mjs']), 'dudoso');
  assert.equal(tipoDeCommit(['cf-worker/src/index.js']), 'dudoso');
  assert.equal(tipoDeCommit(['firestore.rules']), 'dudoso');
});
check('estado: con texto redactado, con línea Novedad, marcado como no novedad o sin decidir', () => {
  const c = (h, mensaje = 'Algo técnico', archivos = ['src/components/A.jsx']) => ({ h, mensaje, archivos });
  const redactadas = { abc1234: { modulo: 'Caja', titulo: 'T', detalle: '' }, def5678: [] };
  assert.deepEqual(estadoDeCommit(c('abc1234'), redactadas), { estado: 'listo' });
  assert.deepEqual(estadoDeCommit(c('abc12345'), redactadas), { estado: 'listo' });
  assert.deepEqual(estadoDeCommit(c('def5678'), redactadas), { estado: 'descartado' });
  assert.deepEqual(estadoDeCommit(c('zzz9999', 'Algo.\n\nNovedad (Caja): Más clara.'), redactadas), { estado: 'listo' });
  assert.deepEqual(estadoDeCommit(c('zzz9999'), redactadas), { estado: 'falta', tipo: 'probable' });
});
check('clasificarCommits agrupa por lo que falta decidir', () => {
  const g = clasificarCommits([
    { h: 'a1', mensaje: 'x', archivos: ['src/components/A.jsx'] }, { h: 'a2', mensaje: 'x', archivos: ['src/utils/a.js'] },
    { h: 'a3', mensaje: 'x', archivos: ['scripts/a.mjs'] }, { h: 'a4', mensaje: 'x', archivos: ['src/hooks/a.js'] },
  ], { a4: [] });
  assert.deepEqual([g.probable, g.dudoso, g.interno, g.descartado].map((l) => l.map((c) => c.h)), [['a1'], ['a2'], ['a3'], ['a4']]);
});
check('el asunto es la primera frase, corta', () => {
  assert.equal(asuntoDe('Módulo Caja más claro. Detalle largo que sigue.\nOtra línea'), 'Módulo Caja más claro');
  assert.ok(asuntoDe('a'.repeat(200)).length <= 90);
});
check('el esqueleto adivina el módulo y deja REDACTAR en título y detalle', () => {
  const e = esqueleto({ mensaje: 'Estaciones ahora las ve todo administrador. Detalle.' });
  assert.equal(e.modulo, 'Estaciones');
  assert.ok(e.titulo.startsWith(`${MARCA_PENDIENTE}: `));
  assert.equal(e.detalle, MARCA_PENDIENTE);
});
check('agregar entradas conserva el archivo, su fin de línea y el formato de cada línea', () => {
  const original = '{\r\n  "a1": { "modulo": "Caja", "titulo": "T", "detalle": "D" }\r\n}\r\n';
  const nuevo = agregarEntradas(original, { b2: { modulo: 'Ventas', titulo: 'X: y', detalle: 'Z' } });
  assert.ok(nuevo.startsWith('{\r\n  "a1": { "modulo": "Caja", "titulo": "T", "detalle": "D" },\r\n'));
  assert.ok(nuevo.includes('  "b2": { "modulo": "Ventas", "titulo": "X: y", "detalle": "Z" }\r\n}'));
  assert.equal(Object.keys(JSON.parse(nuevo)).length, 2);
  assert.equal(agregarEntradas(original, {}), original);
});
check('también funciona sobre un archivo vacío y con fin de línea simple', () => {
  const nuevo = agregarEntradas('{\n}\n', { a1: { modulo: 'General', titulo: 'T', detalle: '' } });
  assert.deepEqual(Object.keys(JSON.parse(nuevo)), ['a1']);
});
check('las marcas pendientes se detectan', () => {
  assert.equal(hayMarcasPendientes('{ "a": { "titulo": "REDACTAR: algo" } }'), true);
  assert.equal(hayMarcasPendientes('{ "a": { "titulo": "Listo" } }'), false);
});

if (fallos) { console.log(`\n${fallos} prueba(s) con fallo.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
