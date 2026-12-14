// Despliegue en un solo comando, con el orden y las comprobaciones de siempre.
//   npm run desplegar                      muestra el plan: qué cambió desde lo último publicado, qué se desplegaría y qué saldría en Novedades. No toca nada.
//   npm run desplegar -- app worker        el plan, pero solo para esas partes
//   npm run desplegar -- --ejecutar        lo despliega (con las partes del plan, o las que se nombren)
// Partes, en el orden en que se despliegan: indices, reglas, funciones, worker, tomodat, app. `todo` las nombra todas.
// Sin partes se eligen solas, según los archivos que cambiaron desde la versión publicada (su commit va en /version.json); el Worker cuenta también si cambió
// algún archivo de src/ que él importa.
// Otras opciones:
//   --con-consulta   no quita del Worker la ruta de la consulta del cliente (por defecto se quita al desplegar y se restaura, mientras no se pida subirla)
//   --sin-pruebas    salta lint y pruebas (la compilación se hace siempre que se despliega la app)
//   --sin-limpio     deja pasar con cambios sin commit (por defecto se rechaza: lo que se publica debe estar en un commit)
// Al publicar la app deja una etiqueta de git `despliegue-AAAA-MM-DD-commit` (local; súbela con `git push --tags` si quieres): Novedades solo muestra los últimos tres despliegues.
// Antes de desplegar de verdad: rama main, árbol limpio, lint, pruebas sin emulador y compilación. Se detiene en el primer fallo. Al final deja los datos para la vuelta atrás.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { motivoDeBloqueo, ramaActual } from './bloquear-rama.mjs';
import { armarNovedades } from '../src/utils/novedades.js';
import { MARCA_PENDIENTE, asuntoDe, clasificarCommits, commitsDesde, hayMarcasPendientes, leerRedactadas } from './novedades-borrador.mjs';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const URL_VERSION = 'https://seguimientons-f2026.web.app/version.json';
const URL_WORKER = 'https://asignaciones-notify.soportenetworkspeed.workers.dev';
export const PARTES = ['indices', 'reglas', 'funciones', 'worker', 'tomodat', 'app'];
const DESCRIPCION = {
  indices: 'Índices de Firestore', reglas: 'Reglas de Firestore', funciones: 'Cloud Functions (auditoría, con --force)',
  worker: 'Worker asignaciones-notify', tomodat: 'Worker asignaciones-tomodat', app: 'App (compilar y publicar en Hosting)',
};

// --- Lo que se decide con texto (se prueba en scripts/test-desplegar.mjs) ---

// El commit de la compilación publicada: /version.json lleva `{"v":"<hora>-<commit>"}`.
export const commitPublicado = (version) => String(version?.v || '').split('-').slice(1).join('-') || '';

// Las rutas (con / y desde la raíz) de los archivos que importa `entrada`, y los que importan esos, solo los relativos y de código del proyecto.
export function archivosDeLaCadena(entrada, leer = (ruta) => readFileSync(join(RAIZ, ruta), 'utf8'), existe = (ruta) => existsSync(join(RAIZ, ruta))) {
  const vistos = new Set();
  const pendientes = [entrada];
  while (pendientes.length) {
    const ruta = pendientes.pop();
    if (vistos.has(ruta) || !existe(ruta)) continue;
    vistos.add(ruta);
    for (const [, deImport, deEfecto] of leer(ruta).matchAll(/(?:^|\n)\s*(?:import|export)\s[^'";]*?from\s+['"](\.[^'"]+)['"]|(?:^|\n)\s*import\s+['"](\.[^'"]+)['"]/g)) {
      pendientes.push(resolve('/', dirname(ruta), deImport || deEfecto).replace(/^[A-Za-z]:/, '').replace(/\\/g, '/').slice(1));
    }
  }
  return vistos;
}

const ES_DE_LA_APP = /^(src\/|public\/|index\.html$|vite\.config\.js$|novedades-redactadas\.json$|firebase\.json$|package\.json$|package-lock\.json$|postcss\.config|tailwind|components\.json$)/;

// Qué partes se despliegan según los archivos que cambiaron. `delWorker`: los archivos del Worker y los que importa (archivosDeLaCadena).
export function partesPorCambios(archivos, delWorker = new Set()) {
  const partes = new Set();
  for (const a of archivos.map((x) => x.replace(/\\/g, '/'))) {
    if (a === 'firestore.indexes.json') partes.add('indices');
    if (a === 'firestore.rules') partes.add('reglas');
    if (a.startsWith('functions/') && !a.includes('node_modules/')) partes.add('funciones');
    if (a.startsWith('cf-worker-tomodat/') && !a.includes('node_modules/')) partes.add('tomodat');
    if ((a.startsWith('cf-worker/') && !a.includes('node_modules/')) || delWorker.has(a)) partes.add('worker');
    if (ES_DE_LA_APP.test(a)) partes.add('app');
  }
  return PARTES.filter((p) => partes.has(p));
}

const IMPORT_CONSULTA = /import \{ manejarConsultaCliente, RUTA_CONSULTA \} from '\.\/consulta-cliente\.js';\r?\n/g;
const RUTA_CONSULTA = /\r?\n    \/\/ Consulta del cliente en la web[^\n]*\n    if \(new URL\(request\.url\)\.pathname === RUTA_CONSULTA\) \{\r?\n[^\n]*manejarConsultaCliente[^\n]*\n    \}\r?\n/g;

// El index.js del Worker sin la ruta de la consulta del cliente (import y ruta), o lanza si no encuentra exactamente una de cada una.
export function sinConsultaCliente(texto) {
  if ((texto.match(IMPORT_CONSULTA) || []).length !== 1 || (texto.match(RUTA_CONSULTA) || []).length !== 1) {
    throw new Error('No encontré la ruta de la consulta del cliente en cf-worker/src/index.js con la forma de siempre: despliega a mano o usa --con-consulta.');
  }
  return texto.replace(IMPORT_CONSULTA, '').replace(RUTA_CONSULTA, '\n');
}

export function leerArgumentos(argv) {
  const banderas = new Set(argv.filter((a) => a.startsWith('--')));
  const nombres = argv.filter((a) => !a.startsWith('--'));
  const desconocidas = [...banderas].filter((b) => !['--ejecutar', '--con-consulta', '--sin-pruebas', '--sin-limpio'].includes(b));
  const malas = nombres.filter((n) => n !== 'todo' && !PARTES.includes(n));
  if (desconocidas.length || malas.length) throw new Error(`No conozco: ${[...desconocidas, ...malas].join(', ')}. Partes: ${PARTES.join(', ')}, todo.`);
  const partes = nombres.includes('todo') ? [...PARTES] : PARTES.filter((p) => nombres.includes(p));
  return { partes, ejecutar: banderas.has('--ejecutar'), conConsulta: banderas.has('--con-consulta'), sinPruebas: banderas.has('--sin-pruebas'), sinLimpio: banderas.has('--sin-limpio') };
}

// --- El resto necesita git, la red y las herramientas: solo corre al llamar el script ---

const git = (...args) => execFileSync('git', args, { cwd: RAIZ, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 50 * 1024 * 1024 }).toString('utf8').trim();
const linea = (texto = '') => console.log(texto);
const titulo = (texto) => console.log(`\n== ${texto}`);

function correr(descripcion, comando, args, { cwd = RAIZ, capturar = false } = {}) {
  titulo(descripcion);
  const r = spawnSync(comando, args, { cwd, shell: true, stdio: capturar ? ['inherit', 'pipe', 'pipe'] : 'inherit', encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  if (capturar) { process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || ''); }
  if (r.status !== 0) throw new Error(`Falló: ${descripcion}. No se siguió con lo que faltaba.`);
  return `${r.stdout || ''}${r.stderr || ''}`;
}

async function versionPublicada() {
  const res = await fetch(`${URL_VERSION}?t=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } });
  if (!res.ok) throw new Error(`/version.json respondió ${res.status}`);
  return (await res.json()).v;
}

function novedadesDesde(commit) {
  const rango = commit ? `${commit}..HEAD` : '-30';
  const salida = git('log', ...(commit ? [rango] : ['-30']), '--no-merges', '--format=%h%x1f%cI%x1f%B%x1e');
  const commits = salida.split('\x1e').map((r) => r.trim()).filter(Boolean).map((r) => { const [h, f, m] = r.split('\x1f'); return { h, f, m: (m || '').trim() }; });
  let redactadas = {};
  try { redactadas = JSON.parse(readFileSync(join(RAIZ, 'novedades-redactadas.json'), 'utf8')); } catch { /* sin textos redactados */ }
  return armarNovedades(commits, redactadas);
}

function mostrarNovedades(commit) {
  const lista = novedadesDesde(commit);
  titulo(`Commits desde lo publicado${commit ? ` (${commit})` : ' (los últimos 30)'}: ${lista.length}`);
  const con = lista.filter((c) => c.n?.length);
  for (const c of lista.filter((x) => !x.n?.length)) linea(`   ${c.h}  sin novedad (no sale en Novedades)`);
  titulo('Saldría en Novedades (confirma estos textos antes de desplegar la app)');
  if (!con.length) linea('   Nada: ningún commit lleva texto para Novedades.');
  for (const c of con) for (const n of c.n) linea(`   [${n.modulo}] ${n.titulo}${n.detalle ? `: ${n.detalle}` : ''}   (${c.h})`);
  // Lo que toca pantallas y no tiene texto: probablemente falta una novedad (npm run novedades lo detalla y arma el esqueleto).
  const sinTexto = clasificarCommits(commitsDesde(commit), leerRedactadas());
  if (sinTexto.probable.length) {
    titulo('Probablemente visibles y SIN texto (¿falta una novedad? npm run novedades)');
    sinTexto.probable.forEach((c) => linea(`   ${c.h}  ${asuntoDe(c.mensaje)}`));
  }
  if (hayMarcasPendientes(readFileSync(join(RAIZ, 'novedades-redactadas.json'), 'utf8'))) {
    titulo(`OJO: novedades-redactadas.json todavía tiene "${MARCA_PENDIENTE}" por redactar; no se puede desplegar así.`);
  }
  return lista;
}

function revisarGit({ sinLimpio }) {
  const motivo = motivoDeBloqueo(ramaActual(RAIZ));
  if (motivo) throw new Error(motivo);
  const sucio = git('status', '--porcelain');
  if (sucio && !sinLimpio) throw new Error(`Hay cambios sin commit:\n${sucio}\nHaz commit antes de desplegar (o usa --sin-limpio).`);
  if (sucio) linea('   OJO: hay cambios sin commit; lo que se publica no coincide con ningún commit.');
  try {
    const adelante = Number(git('rev-list', '--count', '@{u}..HEAD'));
    if (adelante > 0) linea(`   Aviso: hay ${adelante} commit(s) sin subir a GitHub (git push).`);
  } catch { /* sin rama remota */ }
}

// El Worker sin la ruta de la consulta mientras dura el despliegue; el archivo vuelve a quedar como estaba pase lo que pase.
async function conWorkerSinConsulta(conConsulta, fn) {
  if (conConsulta) return fn();
  const ruta = join(RAIZ, 'cf-worker', 'src', 'index.js');
  const original = readFileSync(ruta, 'utf8');
  const restaurar = () => { if (readFileSync(ruta, 'utf8') !== original) writeFileSync(ruta, original); };
  writeFileSync(ruta, sinConsultaCliente(original));
  process.once('exit', restaurar);
  try { return await fn(); } finally { restaurar(); process.removeListener('exit', restaurar); }
}

async function comprobarConsultaApagada() {
  const res = await fetch(`${URL_WORKER}/consulta/estado`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  linea(`   POST /consulta/estado respondió ${res.status} (con la consulta apagada debe ser 401)`);
  if (res.status !== 401) console.error('   ATENCIÓN: la consulta del cliente parece estar activa.');
}

async function principal() {
  const opciones = leerArgumentos(process.argv.slice(2));
  titulo('Estado');
  revisarGit(opciones);
  const publicada = await versionPublicada().catch((e) => { linea(`   No pude leer la versión publicada: ${e.message}`); return ''; });
  const base = commitPublicado({ v: publicada });
  linea(`   Publicado ahora: ${publicada || 'desconocido'}`);
  linea(`   Local (HEAD): ${git('rev-parse', '--short', 'HEAD')} en ${ramaActual(RAIZ)}`);

  let partes = opciones.partes;
  if (partes.length === 0) {
    if (!base) throw new Error('No sé qué se publicó por última vez: nombra las partes (por ejemplo: npm run desplegar -- app).');
    const cambiados = git('diff', '--name-only', `${base}..HEAD`).split('\n').filter(Boolean);
    partes = partesPorCambios(cambiados, archivosDeLaCadena('cf-worker/src/index.js'));
    linea(`   Archivos que cambiaron desde ${base}: ${cambiados.length}`);
  }
  titulo('Plan');
  if (partes.length === 0) { linea('   Nada que desplegar.'); return; }
  partes.forEach((p, i) => linea(`   ${i + 1}. ${DESCRIPCION[p]}`));
  if (partes.includes('worker') && !opciones.conConsulta) linea('   (el Worker se despliega sin la ruta de la consulta del cliente; usa --con-consulta para subirla)');
  if (partes.includes('reglas')) linea('   Reglas: sus pruebas necesitan el emulador (npm run test:rules, con Java 21) y aquí no se corren; pruébalas antes.');
  const lista = mostrarNovedades(base);

  if (!opciones.ejecutar) {
    titulo('Simulacro');
    linea('   No se desplegó nada. Para hacerlo, con el visto bueno de las novedades:');
    linea(`   npm run desplegar -- ${partes.join(' ')} --ejecutar`);
    return;
  }

  if (hayMarcasPendientes(readFileSync(join(RAIZ, 'novedades-redactadas.json'), 'utf8'))) throw new Error(`novedades-redactadas.json todavía tiene "${MARCA_PENDIENTE}": redacta esas novedades (o pon [] si no lo son) antes de desplegar.`);
  if (!opciones.sinPruebas) {
    correr('Lint', 'npm', ['run', 'lint']);
    correr('Pruebas (sin emulador)', 'node', ['scripts/correr-pruebas.mjs', '--sin-emulador']);
  }
  const antes = { app: publicada, commit: base, reglas: base ? `git show ${base}:firestore.rules` : '' };
  const resultado = {};
  for (const parte of partes) {
    if (parte === 'indices') correr(DESCRIPCION.indices, 'npx', ['firebase', 'deploy', '--only', 'firestore:indexes']);
    if (parte === 'reglas') correr(DESCRIPCION.reglas, 'npx', ['firebase', 'deploy', '--only', 'firestore:rules']);
    if (parte === 'funciones') correr(DESCRIPCION.funciones, 'npx', ['firebase', 'deploy', '--only', 'functions:auditoria', '--force']);
    if (parte === 'worker') {
      const salida = await conWorkerSinConsulta(opciones.conConsulta, async () => correr(DESCRIPCION.worker, 'npm', ['run', 'deploy'], { cwd: join(RAIZ, 'cf-worker'), capturar: true }));
      resultado.worker = /Current Version ID:\s*(\S+)/.exec(salida)?.[1] || 'desconocida';
      if (!opciones.conConsulta) await comprobarConsultaApagada();
    }
    if (parte === 'tomodat') {
      const salida = correr(DESCRIPCION.tomodat, 'npm', ['run', 'deploy'], { cwd: join(RAIZ, 'cf-worker-tomodat'), capturar: true });
      resultado.tomodat = /Current Version ID:\s*(\S+)/.exec(salida)?.[1] || 'desconocida';
    }
    if (parte === 'app') {
      correr('Compilación', 'npm', ['run', 'build']);
      correr(DESCRIPCION.app, 'npx', ['firebase', 'deploy', '--only', 'hosting']);
      resultado.app = await versionPublicada();
      linea(`   /version.json ahora: ${resultado.app}`);
      if (resultado.app === publicada) console.error('   ATENCIÓN: la versión publicada no cambió.');
      // La etiqueta marca dónde termina este despliegue: la ventana de Novedades solo muestra los últimos tres (ver src/utils/novedades.js). No se sube sola.
      const etiqueta = `despliegue-${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Caracas' })}-${git('rev-parse', '--short', 'HEAD')}`;
      try { git('tag', etiqueta); resultado.etiqueta = etiqueta; } catch { linea(`   No pude crear la etiqueta ${etiqueta} (¿ya existe?): sin ella Novedades no corta aquí.`); }
    }
  }

  titulo('Listo. Para la nota del despliegue');
  linea(`   Commit: ${git('rev-parse', '--short', 'HEAD')}   (antes ${base || 'desconocido'})`);
  for (const [clave, valor] of Object.entries(resultado)) linea(`   ${clave}: ${valor}`);
  linea(`   Novedades que salieron: ${lista.flatMap((c) => c.n || []).length}`);
  titulo('Vuelta atrás');
  if (partes.includes('reglas') && base) linea(`   Reglas: ${antes.reglas}`);
  if (partes.includes('funciones')) linea('   Funciones: npx firebase functions:delete auditoria  (o volver al commit anterior y desplegar de nuevo)');
  if (partes.includes('worker') || partes.includes('tomodat')) linea('   Workers: en el panel de Cloudflare, Deployments, "Rollback" a la versión anterior.');
  if (partes.includes('app')) linea(`   App: la versión ${antes.app || 'anterior'} desde el historial de Hosting (Firebase, Hosting, Releases, Rollback).`);
}

const comoScript = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (comoScript) {
  principal().catch((e) => {
    console.error(`\n${e.message}`);
    process.exit(1);
  });
}