// Prueba la pantalla de Auditoría: quién la ve, grupos, fechas, textos y cómo se conecta en la app. No necesita el emulador.
import { existsSync, readFileSync } from 'node:fs';
import { GRUPOS_AUDITORIA, fechaCaracas, nombreCampo, rangoDeFechas, valorVisible, veAuditoria } from '../src/utils/auditoria.js';
import { COLECCIONES } from '../functions/src/colecciones.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}, llegó ${a}`); }
}
const fuente = (ruta) => {
  const url = new URL(`../src/${ruta}`, import.meta.url);
  return existsSync(url) ? readFileSync(url, 'utf8') : '';
};

check('solo ADMIN', ['ADMIN', 'ADMIN_LECTURA', 'USUARIO', 'TECNICO', undefined].map(veAuditoria), [true, false, false, false, false]);
check('los grupos coinciden con los del servidor', GRUPOS_AUDITORIA.map((g) => g.id).sort(), [...new Set([...Object.values(COLECCIONES).map((c) => c.grupo), 'ordenes'])].sort());
check('un día completo en Caracas', rangoDeFechas('2026-12-10', '2026-12-10'), { desdeMs: Date.parse('2026-12-10T00:00:00-04:00'), hastaMs: Date.parse('2026-12-10T23:59:59.999-04:00') });
check('sin fechas no se acota', rangoDeFechas('', ''), { desdeMs: null, hastaMs: null });
check('la hora es la de Caracas', /^10\/12\/2026,? 12:05/.test(fechaCaracas(Date.parse('2026-12-10T16:05:00Z'))), true);
check('un campo conocido se lee en español', [nombreCampo('puedeCerrar'), nombreCampo('IN7 cobroBs'), nombreCampo('otraCosa')], ['Puede cerrar', 'IN7 Cobro', 'otraCosa']);
check('vacío y verdadero o falso se entienden', [valorVisible(''), valorVisible('true'), valorVisible('false'), valorVisible('5')], ['(vacío)', 'Sí', 'No', '5']);

check('un mapa se lee sin llaves ni comillas, y sin su sello de quién y cuándo', valorVisible('{"modo":"OTRO_MONTO","monto":"25","por":"ana","en":1765382700000}'), 'modo: OTRO_MONTO · monto: 25');
check('un texto recortado o raro se deja tal cual', [valorVisible('{"modo":"OTRO…'), valorVisible('[1,2]')], ['{"modo":"OTRO…', '[1,2]']);

const hook = fuente('hooks/useAuditoria.js');
check('el hook lee de a 50 y no deja escucha en vivo', [/onSnapshot/.test(hook), hook.includes('limit(PAGINA)'), /PAGINA = 50\b/.test(hook)], [false, true, true]);

// La conexión en la app: solo el ADMIN tiene la entrada del menú y la pantalla.
const app = fuente('App.jsx');
const menu = fuente('components/Sidebar.jsx');
check('App.jsx monta la pantalla solo para quien la ve', /veAuditoria\(role\) && moduloActivo === 'AUDITORIA' && enMarco\('Auditoría'/.test(app), true);
check('el menú tiene la entrada y se marca al abrirla', [/veAuditoria \? \[\{ id: 'auditoria'/.test(menu), /AUDITORIA: 'auditoria'/.test(app), /veAuditoria=\{veAuditoria\(role\)\}/.test(app)], [true, true, true]);

check('la pantalla pone su propio pie: el marco no añade otro', /CON_PIE_DENTRO = \[[^\]]*'Auditoría'/.test(app), true);

console.log(failures ? `\n${failures} FALLARON` : '\nTodo bien');
process.exit(failures ? 1 : 0);
