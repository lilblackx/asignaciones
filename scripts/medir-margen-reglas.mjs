// Mide cuánto margen les queda a las operaciones válidas antes del tope de 1.000 expresiones que Firestore evalúa por solicitud (al pasarlo, niega aunque haya permiso).
//
// Cómo: a una copia de las reglas le añade relleno DESPUÉS de cada condición `allow` (`(condición) && relleno()`), así solo se gasta cuando la operación iba a pasar, y corre con ella las pruebas de
// reglas que ya existen (datos de tamaño real). Sube el relleno por niveles: la primera vez que una operación válida falla por el tope dice cuánto margen tenía. El relleno se calibra antes contra el
// emulador, así que el margen se da en porcentaje del tope.
//
// No toca firestore.rules ni los datos del emulador: cada copia usa un proyecto propio. Necesita `npm run emulators` encendido.
// Uso: node scripts/medir-margen-reglas.mjs [--sesion-larga] [--niveles=5,10,20] [--control]
//   --sesion-larga: los técnicos de las pruebas llevan 6 días con la sesión abierta (el caso que más gasta de los que ocurren de verdad).
import { readFileSync, writeFileSync, unlinkSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { initializeTestEnvironment, assertSucceeds } from '@firebase/rules-unit-testing';

const carpeta = dirname(fileURLToPath(import.meta.url));
const raiz = join(carpeta, '..');
const PREFIJO = 'zz-margen-';
const PROYECTO = 'seguimientons-f2026-margen';
const sesionLarga = process.argv.includes('--sesion-larga');
// El control: el mismo relleno escrito en las reglas, pero que nunca se evalúa. Si con él todo pasa, lo que falla sin él falla solo por el gasto de expresiones.
const control = process.argv.includes('--control');
// `--niveles=` vacío: solo corre las baterías contra las reglas tal como están.
const niveles = (process.argv.find((a) => a.startsWith('--niveles='))?.slice(10) ?? '2,5,10,15,20,30,40,50').split(',').filter(Boolean).map(Number);

// --- El relleno: `n` comparaciones que el emulador no puede ahorrarse, repartidas en funciones cortas ---
const POR_FUNCION = 20;
function funcionesDeRelleno(n) {
  const grupos = [];
  for (let i = 0; i < n; i += POR_FUNCION) grupos.push(Math.min(POR_FUNCION, n - i));
  const partes = grupos.map((cuantas, i) => `    function relleno${i}() { return ${Array(cuantas).fill('request.time != null').join(' && ')}; }`);
  const llamadas = grupos.map((_, i) => `relleno${i}()`).join(' && ') || 'true';
  return `${partes.join('\n')}\n    function relleno() { return ${llamadas}; }\n`;
}

// --- Calibrar: cuántas unidades de relleno caben en una solicitud sin nada más ---
let calibraciones = 0;
async function cabe(n) {
  calibraciones += 1;
  const reglas = `rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n${funcionesDeRelleno(n)}    match /x/{id} { allow create: if relleno(); }\n  }\n}\n`;
  const env = await initializeTestEnvironment({ projectId: `${PROYECTO}-calibre-${calibraciones}`, firestore: { rules: reglas, host: '127.0.0.1', port: 8080 } });
  try { await assertSucceeds(env.unauthenticatedContext().firestore().collection('x').doc(`a-${Date.now()}-${calibraciones}`).set({ a: 1 })); return true; } catch { return false; } finally { await env.cleanup(); }
}
async function capacidad() {
  let bajo = 0;
  let alto = 1200;
  while (alto - bajo > 1) {
    const medio = Math.floor((bajo + alto) / 2);
    if (await cabe(medio)) bajo = medio; else alto = medio;
  }
  return bajo;
}

// --- Las reglas con relleno: solo se añade al final de cada `allow ... : if <condición>;` ---
function reglasConRelleno(original, unidades) {
  let cuantas = 0;
  // La condición termina en el primer ';' que cierra la línea (los comentarios van antes, nunca dentro de la condición con ';' al final de línea).
  const conAllow = original.replace(/\r\n/g, '\n').replace(/^(\s*allow [a-z, ]+: if )([\s\S]*?);[ \t]*$/gm, (todo, inicio, condicion) => {
    if (condicion.trim() === 'false') return todo;
    cuantas += 1;
    return `${inicio}(${condicion}) && ${control ? '(request.time != null || relleno())' : 'relleno()'};`;
  });
  const marca = 'match /databases/{database}/documents {\n';
  if (!conAllow.includes(marca)) throw new Error('No se encontró el inicio de las reglas');
  return { reglas: conAllow.replace(marca, `${marca}${funcionesDeRelleno(unidades)}`), cuantas };
}

// --- Las pruebas de reglas que ya existen ---
const SUITES = readdirSync(carpeta).filter((f) => /^test-.*\.mjs$/.test(f) && f !== 'test-permisos-reglas.mjs')
  .filter((f) => { const t = readFileSync(join(carpeta, f), 'utf8'); return t.includes('initializeTestEnvironment') && /readFileSync\([^)]*firestore\.rules/.test(t); });

function correr(suite, rutaReglas, nivel, intento = 1) {
  let codigo = readFileSync(join(carpeta, suite), 'utf8')
    // Un proyecto por prueba y por nivel: ninguna ve lo que dejó otra, y ninguna toca el proyecto de los datos sembrados.
    .replace(/seguimientons-f2026[A-Za-z0-9-]*/g, `${PROYECTO}-${nivel}-${SUITES.indexOf(suite)}-${intento}`)
    .replace(/(readFileSync\()[^)]*?firestore\.rules['"](\s*,\s*import\.meta\.url\))?/g, `$1${JSON.stringify(rutaReglas.replace(/\\/g, '/'))}`);
  // El motivo (el tope) viene en la segunda línea del error y las pruebas solo imprimen la primera: la copia lo imprime entero.
  codigo = codigo.replace(/\.message\.split\('\n'\)\[0\]/g, ".message.replace(/\s+/g, ' ')");
  if (sesionLarga) {
    // Los técnicos que la prueba crea, con la sesión iniciada hace 6 días.
    const tecnicos = [...codigo.matchAll(/(?:doc\(|usuario\()'([^']+)'(?:\)\.set\(\{|,)\s*(?:role: )?'?TECNICO/g)].map((m) => m[1]);
    codigo = codigo.replace(/^conSesionReciente\(testEnv\);$/m, `conSesionReciente(testEnv);
{ const previo = testEnv.authenticatedContext.bind(testEnv); const viejos = new Set(${JSON.stringify(tecnicos)}); testEnv.authenticatedContext = (uid, claims) => previo(uid, claims ?? (viejos.has(uid) ? { auth_time: Math.floor(Date.now() / 1000) - 6 * 86400 } : undefined)); }`);
  }
  const copia = join(carpeta, `${PREFIJO}${suite}`);
  writeFileSync(copia, codigo);
  try {
    const r = spawnSync(process.execPath, [copia], { cwd: raiz, encoding: 'utf8', timeout: 8 * 60 * 1000, maxBuffer: 256 * 1024 * 1024 });
    const lineas = String(r.stdout || '').split(/\r?\n/);
    const fallos = [];
    lineas.forEach((l, i) => { if (l.startsWith('FAIL  ')) fallos.push({ nombre: l.slice(6), detalle: (lineas[i + 1] || '').trim() }); });
    const pasan = lineas.filter((l) => l.startsWith('PASS  ')).length;
    // Si se cortó antes de terminar (el emulador a veces cancela el borrado inicial), lo contado no vale.
    const incompleta = !String(r.stdout || '').match(/Todas las pruebas pasaron|prueba\(s\) fall|pasaron|fallaron/i);
    return { codigo: r.status, pasan, fallos, error: incompleta && r.status !== 0 ? String(r.stderr || '').split('\n').filter((l) => !/GrpcConnection/.test(l)).join('\n').slice(-900) : '' };
  } finally {
    unlinkSync(copia);
  }
}
function correrConReintento(suite, rutaReglas, nivel) {
  const primero = correr(suite, rutaReglas, nivel);
  return primero.error ? correr(suite, rutaReglas, nivel, 2) : primero;
}

const original = readFileSync(join(raiz, 'firestore.rules'), 'utf8');
const maximo = await capacidad();
if (maximo < 50 || maximo > 1000) { console.error(`La calibración no tiene sentido (${maximo} unidades): no se mide nada.`); process.exit(1); }
console.log(`Calibrado: en una solicitud vacía caben ${maximo} unidades de relleno (= el tope de 1.000 expresiones, así que cada 1% son ${(maximo / 100).toFixed(1)} unidades).`);
console.log(`Suites: ${SUITES.join(', ')}${sesionLarga ? ' · técnicos con sesión de 6 días' : ''}\n`);

const rutaReglas = join(carpeta, `${PREFIJO}reglas.rules`);
const primeraVez = new Map();
const base = new Map();
try {
  for (const nivel of [0, ...niveles]) {
    const unidades = Math.round((maximo * nivel) / 100);
    const { reglas, cuantas } = reglasConRelleno(original, unidades);
    // El nivel 0 son las reglas tal como están, sin añadir nada: sirve también para correr todas las baterías contra una versión nueva.
    writeFileSync(rutaReglas, nivel === 0 && !control ? original : reglas);
    let nuevos = 0;
    let pasan = 0;
    for (const suite of SUITES) {
      const r = correrConReintento(suite, rutaReglas, nivel);
      pasan += r.pasan;
      if (r.error) throw new Error(`${suite} no corrió con relleno ${nivel}%:\n${r.error}`);
      if (nivel === 0) {
        base.set(suite, new Set(r.fallos.map((f) => f.nombre)));
        r.fallos.forEach((f) => console.log(`  ya falla sin relleno: ${suite} · ${f.nombre} · ${f.detalle.slice(0, 150)}`));
        continue;
      }
      for (const f of r.fallos) {
        const clave = `${suite} · ${f.nombre}`;
        if (base.get(suite).has(f.nombre) || primeraVez.has(clave)) continue;
        const clase = /maximum of 1000/.test(f.detalle) ? 'tope' : /PERMISSION_DENIED|permission[-_ ]denied|evaluation error|false for/i.test(f.detalle) ? 'negada' : 'cadena';
        primeraVez.set(clave, { nivel, clase, detalle: f.detalle });
        nuevos += 1;
      }
    }
    console.log(`relleno ${String(nivel).padStart(2)}% (${unidades} unidades en ${cuantas} reglas): ${pasan} pasan${nivel ? `, ${nuevos} nueva(s) falla(n)` : ''}`);
  }
} finally {
  try { unlinkSync(rutaReglas); } catch { /* no llegó a crearse */ }
}

console.log('\nOperaciones por margen (la primera cifra de relleno con la que fallan; tienen menos margen que eso):');
let anterior = 0;
for (const nivel of niveles) {
  const de = [...primeraVez.entries()].filter(([, v]) => v.nivel === nivel && v.clase !== 'cadena');
  if (de.length) {
    console.log(`\nMargen entre ${anterior}% y ${nivel}% (${de.length}):`);
    for (const [clave, v] of de.slice(0, 14)) console.log(`  ${clave}`);
    if (de.length > 14) console.log(`  ... y ${de.length - 14} más`);
  }
  anterior = nivel;
}
if (!primeraVez.size) console.log(`Ninguna: todas tienen más de ${niveles.at(-1)}% de margen.`);
const cuenta = (c) => [...primeraVez.values()].filter((v) => v.clase === c).length;
console.log(`
Fallas nuevas: ${cuenta('tope')} dicen que es el tope, ${cuenta('negada')} negadas sin decirlo y ${cuenta('cadena')} en cadena (dependían de una que falló antes).`);
// Se exporta el resultado completo para revisarlo sin volver a medir.
writeFileSync(join(raiz, `margen-reglas${sesionLarga ? '-sesion-larga' : ''}${control ? '-control' : ''}.json`), JSON.stringify([...primeraVez.entries()].map(([op, v]) => ({ op, ...v })), null, 2));
process.exit(0);
