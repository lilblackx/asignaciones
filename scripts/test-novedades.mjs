// Pruebas de las Novedades del administrador (src/utils/novedades.js y cómo se conectan). Uso: npm run test:novedades
import { readFileSync } from 'node:fs';
import { DIAS_SIN_REFERENCIA, MAX_DESPLIEGUES, MAX_NOVEDADES, MODULO_GENERAL, MODULOS, agruparPorModulo, armarNovedades, deLosUltimosDespliegues, moduloDe, novedadesDeCommit, novedadesPendientes, novedadesRecientes, partirTexto, textoParaCopiar } from '../src/utils/novedades.js';

let failures = 0;
function check(name, actual, esperado) {
  const ok = JSON.stringify(actual) === JSON.stringify(esperado);
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `\n      esperado: ${JSON.stringify(esperado)}\n      obtenido: ${JSON.stringify(actual)}`}`);
}
const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
check('novedades-redactadas.json no tiene entradas por redactar (REDACTAR)', leer('../novedades-redactadas.json').includes('REDACTAR'), false);

check('el título es la primera frase y el detalle lo demás', partirTexto('Serial a recibir. Almacén lo ve. Y algo más'), { titulo: 'Serial a recibir', detalle: 'Almacén lo ve. Y algo más' });
check('Auditoría es un módulo conocido', moduloDe('El módulo de auditoría ya está disponible'), 'Auditoría');
check('un punto dentro de un número no corta el título', partirTexto('Tope de 1.000 en la tasa').titulo, 'Tope de 1.000 en la tasa');

check('un commit sin texto redactado ni línea Novedad no tiene novedades (técnico)', novedadesDeCommit('Pruebas: arreglo de reglas. Detalle largo', null), []);
check('la línea "Novedad (Módulo):" del mensaje', novedadesDeCommit('Algo técnico. Detalle\n\nNovedad (almacén): Serial a recibir. Almacén lo ve.\nCo-Authored-By: X', null), [{ modulo: 'Almacén', titulo: 'Serial a recibir', detalle: 'Almacén lo ve.' }]);
check('"Novedad:" sin módulo toma el que nombra el título', novedadesDeCommit('Novedad: Caja más clara', null), [{ modulo: 'Caja', titulo: 'Caja más clara', detalle: '' }]);
check('lo redactado gana sobre el mensaje, y puede ser una lista', novedadesDeCommit('Novedad: otra cosa', [{ modulo: 'Ventas', titulo: 'A', detalle: 'x' }, { modulo: 'Inventado', titulo: 'Tabulador nuevo' }]),
  [{ modulo: 'Ventas', titulo: 'A', detalle: 'x' }, { modulo: 'Finanzas', titulo: 'Tabulador nuevo', detalle: '' }]);

const armados = armarNovedades([
  { h: 'abc1234', f: '2026-12-07', m: 'Algo técnico' },
  { h: 'def5678', f: '2026-12-06', m: 'Pruebas: nada' },
], { abc1234: { modulo: 'Almacén', titulo: 'Serial', detalle: 'Corto.' } });
check('compilación: todos los códigos quedan, sin el mensaje; solo los redactados llevan texto', armados, [{ h: 'abc1234', f: '2026-12-07', n: [{ modulo: 'Almacén', titulo: 'Serial', detalle: 'Corto.' }] }, { h: 'def5678', f: '2026-12-06' }]);
check('el código redactado vale aunque git lo dé más largo', armarNovedades([{ h: 'abc12345', f: 'x', m: '' }], { abc1234: { titulo: 'T' } })[0].n?.length, 1);

const DIA = 86400000;
const base = Date.parse('2026-12-07T12:00:00-04:00');
// Uno de cada dos es técnico (sin texto).
const commits = Array.from({ length: 50 }, (_, i) => ({ h: `c${i}`, f: new Date(base - i * DIA / 2).toISOString(), ...(i % 2 ? {} : { n: [{ modulo: 'Caja', titulo: `Cambio ${i}`, detalle: '' }] }) }));
check('con el último visto: solo las más nuevas que él, sin las técnicas', novedadesPendientes(commits, 'c5').map((c) => c.h), ['c0', 'c2', 'c4']);
check('si ya vio la más nueva, nada', novedadesPendientes(commits, 'c0'), []);
check('si lo nuevo es solo técnico, nada (la ventana no se abre)', novedadesPendientes(commits.slice(1), 'c2'), []);
check(`primera vez: las de los últimos ${DIAS_SIN_REFERENCIA} días, hasta ${MAX_NOVEDADES}`, novedadesPendientes(commits, '').length, Math.min(MAX_NOVEDADES, DIAS_SIN_REFERENCIA + 1));
check(`desde el menú: las últimas, hasta ${MAX_NOVEDADES}`, novedadesRecientes(commits).length, MAX_NOVEDADES);
check('como mucho 6 novedades, las más nuevas', [MAX_NOVEDADES, novedadesRecientes(commits).map((n) => n.h)], [6, ['c0', 'c2', 'c4', 'c6', 'c8', 'c10']]);

// Despliegues: `d` marca el commit etiquetado, el último de cada uno. Se muestran el actual y los dos anteriores.
const conDespliegues = [{ h: 'n1', n: [{ titulo: 'N1' }] }, { h: 'n2', n: [{ titulo: 'N2' }] }, { h: 'e1', d: 1, n: [{ titulo: 'E1' }] }, { h: 'e0', n: [{ titulo: 'E0' }] },
  { h: 'f1', d: 1, n: [{ titulo: 'F1' }] }, { h: 'g1', d: 1, n: [{ titulo: 'G1' }] }, { h: 'g0', n: [{ titulo: 'G0' }] }, { h: 'h1', d: 1, n: [{ titulo: 'H1' }] }];
check(`solo los últimos ${MAX_DESPLIEGUES} despliegues: el actual y los dos anteriores`, novedadesRecientes(conDespliegues).map((n) => n.h), ['n1', 'n2', 'e1', 'e0', 'f1']);
check('con menos etiquetas que despliegues no se corta nada', deLosUltimosDespliegues(conDespliegues.slice(0, 5)).length, 5);
check('sin etiquetas el único tope son las 6 novedades', deLosUltimosDespliegues(commits).length, commits.length);
check('lo que llega al dispositivo conserva la marca del despliegue', armarNovedades([{ h: 'a', f: 'x', m: '', d: true }, { h: 'b', f: 'x', m: '' }]), [{ h: 'a', f: 'x', d: 1 }, { h: 'b', f: 'x' }]);
check('las pendientes también respetan los despliegues', novedadesPendientes(conDespliegues, 'h1').map((n) => n.h), ['n1', 'n2', 'e1', 'e0', 'f1']);
check('sin commits, nada', [novedadesPendientes([], 'x'), novedadesPendientes(null, ''), novedadesRecientes(null)], [[], [], []]);

check('el módulo, si no está escrito, es el que aparece primero en el título', ['Almacén dentro de Infraestructura', 'Infraestructura usa Almacén', 'Arreglo del tema oscuro'].map(moduloDe), ['Almacén', 'Infraestructura', MODULO_GENERAL]);
const grupos = agruparPorModulo([
  { h: 'a', f: '2026-12-07', modulo: 'General', titulo: 'Tema' },
  { h: 'c', f: '2026-12-07', modulo: 'Finanzas', titulo: 'Pago' },
  { h: 'd', f: '2026-12-06', modulo: 'Almacén', titulo: 'Recibe' },
]);
check('agrupadas en el orden de los módulos, con General al final', grupos.map(([m, l]) => [m, l.map((c) => c.h)]), [['Almacén', ['d']], ['Finanzas', ['c']], [MODULO_GENERAL, ['a']]]);

check('copiar: el módulo, y en cada cambio el título y el detalle (sin código)', textoParaCopiar([{ h: 'abc1234', f: '2026-12-07', modulo: 'Almacén', titulo: 'Serial a recibir', detalle: 'Almacén lo ve.' }]), '*— ALMACÉN —*\n\n*Serial a recibir*\nAlmacén lo ve.');

const redactadas = JSON.parse(leer('../novedades-redactadas.json'));
const nombres = new Set([...MODULOS.map(([n]) => n), MODULO_GENERAL]);
const textos = Object.values(redactadas).flat();
check('novedades-redactadas.json: cada una con un módulo conocido y un título', textos.filter((n) => !nombres.has(n.modulo) || !n.titulo?.trim()).map((n) => n.titulo), []);
check('novedades-redactadas.json: títulos cortos (60) y detalles breves (160)', textos.filter((n) => n.titulo.length > 60 || (n.detalle || '').length > 160).map((n) => n.titulo), []);

const app = leer('../src/App.jsx');
const vite = leer('../vite.config.js');
check('solo el rol ADMIN (no el de solo lectura) usa las novedades y las ve en el menú', [
  /useNovedades\(\{ uid, activo: role === ROLES\.ADMIN \}\)/.test(app),
  /\.\.\.\(role === ROLES\.ADMIN \? \{ novedades: novedades\.abrir \} : \{\}\)/.test(app),
  /\{role === ROLES\.ADMIN && novedades\.ventana &&/.test(app),
], [true, true, true]);
check('novedades.json va aparte de la caché de la app, se arma con los textos redactados y solo se pide al cambiar de versión', [
  /fileName: 'novedades\.json'/.test(vite),
  !/globPatterns: \[[^\]]*json/.test(vite),
  /armarNovedades\(commits, redactadas\)/.test(vite),
  /leer\(clave\(uid, 'version'\)\) === __APP_BUILD__\) return/.test(leer('../src/hooks/useNovedades.js')),
], [true, true, true, true]);

console.log(failures ? `\n${failures} prueba(s) fallaron.` : '\nTodas las pruebas pasaron.');
process.exit(failures ? 1 : 0);
