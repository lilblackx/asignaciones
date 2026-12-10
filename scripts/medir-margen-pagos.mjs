// El margen de las reglas de pagos y cobros, regla por regla: cuánto aguanta cada operación de sus pruebas antes del tope de 1.000 expresiones. Para cada bloque `match`, añade comparaciones de más
// solo a sus `allow` (después de la condición) y anota con cuántas deja de pasar cada prueba. Así se ve cuál es la regla apretada y cuánto gana un cambio. Necesita `npm run emulators`.
// No toca firestore.rules ni los datos del emulador (cada corrida usa un proyecto propio).
// Uso: node scripts/medir-margen-pagos.mjs [ruta de las reglas, por defecto firestore.rules] [--json=salida.json] [--permisos] [--claims]
// Con --claims, cada sesión de prueba lleva en su token el rol, el usuario y las casillas del perfil que se sembró (como los pondría el Worker con setCustomUserClaims), para medir reglas que leen el rol del token
// en vez de leer el perfil. Una cuenta deshabilitada o sin rol va sin esos datos. Las pruebas que cambian un perfil a mitad de camino ya no coinciden con su token: se anotan y se dejan fuera de la medición.
// Con --permisos, los perfiles de prueba se siembran además con su lista `permisos` (la del catálogo, src/utils/permisos.js), para medir reglas que comprueban permisos en vez del rol.
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const rutaReglas = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'firestore.rules';
const salidaJson = process.argv.find((a) => a.startsWith('--json='))?.slice(7);
const conPermisos = process.argv.includes('--permisos');
const conClaims = process.argv.includes('--claims');
const SUITES = process.argv.find((a) => a.startsWith('--suites='))?.slice('--suites='.length).split(',') || ['test-pagos-cliente-reglas.mjs', 'test-cobros-clientes-reglas.mjs'];
const lista = (nombre, porDefecto) => process.argv.find((a) => a.startsWith(`--${nombre}=`))?.slice(nombre.length + 3).split(',') || porDefecto;
const BLOQUES = lista('bloques', ['cobrosClientes', 'pagosOrdenes', 'referenciasPago', 'tickets']);
// De comparaciones de más (cada una gasta unas 6,5 expresiones): hasta dónde se busca.
const PASOS = lista('pasos', [1, 2, 3, 4, 6, 8, 12, 16, 24]).map(Number);
const original = readFileSync(rutaReglas, 'utf8').replace(/\r\n/g, '\n');
const marca = `margen-${process.pid}`;
const copiaReglas = `scripts/zz-${marca}.rules`;

// Añade `n` comparaciones a los allow del bloque `match .../<bloque>/{...}`.
function conExtra(bloque, n) {
  const inicio = original.search(new RegExp(`match /artifacts/\\{appId\\}/public/data/${bloque}/\\{\\w+\\} \\{`));
  if (inicio < 0) throw new Error(`No está el bloque ${bloque}`);
  const siguiente = original.indexOf('\n    match /', inicio + 10);
  const fin = siguiente < 0 ? original.length : siguiente;
  const cambiado = original.slice(inicio, fin).replace(/^(\s*allow [a-z, ]+: if )([\s\S]*?);[ \t]*$/gm, (todo, i, c) => (c.trim() === 'false' ? todo : `${i}(${c}) && ${Array(n).fill('request.time != null').join(' && ')};`));
  return original.slice(0, inicio) + cambiado + original.slice(fin);
}

let serie = 0;
function fallan(reglas) {
  writeFileSync(copiaReglas, reglas);
  const todas = new Set();
  let total = 0;
  for (const suite of SUITES) {
    serie += 1;
    let codigo = readFileSync(`scripts/${suite}`, 'utf8')
      .replace(/seguimientons-f2026[A-Za-z0-9-]*/g, `seguimientons-f2026-${marca}-${serie}`)
      .replace(/(readFileSync\()[^)]*?firestore\.rules['"]/g, `$1'${copiaReglas}'`);
    if (conPermisos) {
      codigo = codigo.replace(/^(.*collection\('users'\)\.doc\([^)]*\)\.set\()(\{.*\})(\);\s*)$/gm, '$1conPermisos($2)$3');
      codigo = "import { permisosDe } from '../src/utils/permisos.js';\nconst conPermisos = (p) => ({ ...p, permisos: permisosDe(p) });\n" + codigo;
    }
    if (conClaims) {
      codigo = codigo.replace(/^(.*collection\('users'\)\.doc\(')([^']*)('\)\.set\()(\{.*\})(\);\s*)$/gm, '$1$2$3registraPerfil(\'$2\', $4)$5');
      codigo = codigo.replace(/(conSesionReciente\(testEnv\);\r?\n)/,`$1const __perfiles = {};
const registraPerfil = (uid, p) => { __perfiles[uid] = p; return p; };
const __claimsDe = (uid) => { const p = __perfiles[uid]; return !p || p.disabled === true || !p.role ? {} : { role: p.role, username: p.username ?? '', tecnicoAsociado: p.tecnicoAsociado ?? '', puedeCerrar: p.puedeCerrar === true, puedeCrearVentas: p.puedeCrearVentas === true, puedeVerHistorial: p.puedeVerHistorial === true, verTodasInstalaciones: p.verTodasInstalaciones === true, promotoraClaves: p.promotoraClaves ?? [] }; };
const __auth = testEnv.authenticatedContext.bind(testEnv);
testEnv.authenticatedContext = (uid, opciones) => __auth(uid, { ...__claimsDe(uid), ...(opciones || {}) });
`);
    }
    const copia = `scripts/zz-${marca}-${suite}`;
    writeFileSync(copia, codigo);
    try {
      const r = spawnSync(process.execPath, [copia], { encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 28 });
      const lineas = String(r.stdout).split(/\r?\n/);
      const corridas = lineas.filter((l) => /^(PASS|FAIL) {2}/.test(l)).length;
      if (!corridas) throw new Error(`${suite} no corrió:\n${String(r.stderr).slice(-500)}`);
      total += corridas;
      lineas.filter((l) => l.startsWith('FAIL  ')).forEach((l) => todas.add(l.slice(6)));
    } finally { unlinkSync(copia); }
  }
  return { todas, total };
}

try {
  const base = fallan(original);
  if (base.todas.size && !conClaims && !process.argv.includes('--aflojada')) throw new Error(`Con las reglas sin relleno ya fallan: ${[...base.todas].join(' / ')}`);
  if (base.todas.size) console.log(`Fuera de la medición (ya fallan sin relleno): ${base.todas.size}\n${[...base.todas].map((n) => `  - ${n.slice(0, 150)}`).join('\n')}`);
  const resultado = {};
  for (const bloque of BLOQUES) {
    for (const n of PASOS) {
      for (const nombre of fallan(conExtra(bloque, n)).todas) {
        if (base.todas.has(nombre)) continue;
        resultado[nombre] ||= {};
        resultado[nombre][bloque] ??= n;
      }
    }
    console.log(`  medido ${bloque}`);
  }
  // Las que fallan en cadena fallan "a la vez" en el mismo paso que su origen; se ven todas, ordenadas por lo poco que aguantan.
  const filas = Object.entries(resultado).map(([nombre, porBloque]) => ({ nombre, porBloque, minimo: Math.min(...Object.values(porBloque)) })).sort((a, b) => a.minimo - b.minimo);
  console.log(`\n${base.total} pruebas sin relleno, todas pasan. Comparaciones de más con las que deja de pasar cada una (en blanco: aguanta las ${PASOS.at(-1)}):`);
  console.log(`${BLOQUES.map((b) => b.slice(0, 8).padStart(9)).join('')}  prueba`);
  for (const f of filas.filter((x) => x.minimo <= 12)) console.log(`${BLOQUES.map((b) => String(f.porBloque[b] ?? '').padStart(9)).join('')}  ${f.nombre.slice(0, 110)}`);
  if (salidaJson) writeFileSync(salidaJson, JSON.stringify(resultado, null, 2));
} finally {
  try { unlinkSync(copiaReglas); } catch { /* no llegó a crearse */ }
}
process.exit(0);
