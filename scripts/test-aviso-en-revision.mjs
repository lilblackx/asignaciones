// Prueba cuándo sale el push "Orden en revisión" al técnico (src/utils/avisoEnRevision.js) y que la app lo conecta bien. No necesita el emulador.
import { readFileSync } from 'node:fs';
import { ESPERA_AVISO_REVISION_MS, claveAviso, debeAvisarRevision, textoAvisoRevision } from '../src/utils/avisoEnRevision.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}, llegó ${a}`); }
}

const orden = (extra = {}) => ({ id: 'a', estado: 'PRE-FINALIZADO', tecnico: 'Gerardo', codigo: 'IN123', nombre: 'Ana Pérez', prefinalizadoEn: 1000, ...extra });
const debe = (extra = {}) => debeAvisarRevision({ rol: 'ADMIN', orden: orden(), ...extra });

check('ADMIN y USUARIO avisan; nadie más', ['ADMIN', 'USUARIO', 'ADMIN_LECTURA', 'TECNICO', 'FINANZAS', undefined].map((rol) => debe({ rol })), [true, true, false, false, false, false]);
check('solo una orden pre-finalizada y con técnico', [debe(), debe({ orden: orden({ estado: 'PENDIENTE' }) }), debe({ orden: orden({ estado: 'FINALIZADO' }) }), debe({ orden: orden({ tecnico: '' }) }), debe({ orden: null })], [true, false, false, false, false]);
check('si otra persona ya la tenía abierta, ella avisa: esta no', [debe({ otrosRevisando: [] }), debe({ otrosRevisando: ['Ana'] })], [true, false]);
check('no avisa dos veces la misma pre-finalización', debe({ yaAvisadas: new Set([claveAviso(orden())]) }), false);
check('si la devuelven y la vuelve a pre-finalizar, avisa de nuevo', debe({ yaAvisadas: new Set([claveAviso(orden())]), orden: orden({ prefinalizadoEn: 2000 }) }), true);
check('el modal debe seguir abierto un rato antes de avisar', ESPERA_AVISO_REVISION_MS >= 10000 && ESPERA_AVISO_REVISION_MS <= 30000, true);
check('el texto lleva el código y el cliente', textoAvisoRevision(orden()), { title: 'Orden en revisión', body: 'Están revisando tu orden IN123 · Ana Pérez. Te avisamos cuando esté lista.' });
check('sin código ni nombre el texto no se rompe', textoAvisoRevision({}).body, 'Están revisando tu orden S/C. Te avisamos cuando esté lista.');

// La conexión: el hook manda el push directo (sin el aviso rojo), con el tipo que la app sabe abrir, y App.jsx lo usa con el modal de aprobar.
const fuente = (ruta) => readFileSync(new URL(`../src/${ruta}`, import.meta.url), 'utf8');
const hook = fuente('hooks/useAvisoRevision.js');
const app = fuente('App.jsx');
check('el hook manda un push al técnico con tipo enRevision y el id de la orden', /sendPush\(usuario, \{ target: \{ type: 'tecnico', name: ahora\.tecnico \}[^}]*tipo: 'enRevision', ticketId: ahora\.id/.test(hook), true);
check('App.jsx lo usa con la orden abierta para aprobar y quiénes más la tienen abierta', /useAvisoRevision\(\{[^}]*orden: aprobarTarget[^}]*otrosRevisando: aprobarTarget \? revisando\.get\(aprobarTarget\.id\)/.test(app), true);
check('al tocar el aviso la app abre la orden', /case 'prioridad':\s*case 'enRevision':\s*if \(ticket\) mostrarOrden\(ticket\)/.test(app), true);

if (failures > 0) { console.log(`\n${failures} prueba(s) fallaron.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
