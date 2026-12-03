// Prueba la devolución de órdenes, NAP/puerto y la potencia de SmartOLT (utils + Worker
// con SmartOLT simulado). No necesita el emulador ni la llave. Uso: `npm run test:visita`.
import { masReciente, porAutorizacion, textoEquipo } from '../src/utils/onuReciente.js';
import { readFileSync } from 'node:fs';
import { devolucionPendiente, reporteTecnicoInicial } from '../src/utils/devolucion.js';
import { separarNapPuerto, unirNapPuerto } from '../src/utils/napPuerto.js';
import { calidadSenal, valorSenal } from '../src/utils/senalOnu.js';
import { ErrorSmartOlt, buscarOnus, completarSenal, completarSenales, estadoParaApp, mapearOnu, mapearSenal, puertoDeOdb, resumirVecinos, senalDeCliente } from '../cf-worker-tomodat/src/index.js';
import { compararConNap } from '../src/utils/compararNap.js';
import { camposDeOnu, napDeOnu } from '../src/utils/clienteSmartolt.js';
import { extraerCodigoNap } from '../src/utils/codigoNap.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}, llegó ${a}`); }
}

const devuelta = { tipo: 'devuelto', motivo: 'falta potencia', operador: 'admin', fecha: '1/1' };
const pre = { tipo: 'prefinalizado', detalle: 'x' };
check('devolución vigente: PENDIENTE con "devuelto" después de pre-finalizar',
  devolucionPendiente({ estado: 'PENDIENTE', historialEdiciones: [pre, devuelta] }), { motivo: 'falta potencia', operador: 'admin', fecha: '1/1' });
check('al pre-finalizar de nuevo la devolución desaparece', devolucionPendiente({ estado: 'PENDIENTE', historialEdiciones: [devuelta, pre] }), null);
check('solo cuenta en PENDIENTE', devolucionPendiente({ estado: 'PRE-FINALIZADO', historialEdiciones: [devuelta] }), null);
check('sin historial no hay devolución', devolucionPendiente({ estado: 'PENDIENTE' }), null);

// El reporte del técnico al volver a pre-finalizar: si le devolvieron la orden empieza vacío, para no mezclarlo con el anterior.
const reporte = { observacionTecnico: 'Se cambió el conector.' };
check('con la orden devuelta el reporte nuevo empieza vacío', reporteTecnicoInicial({ estado: 'PENDIENTE', ...reporte, historialEdiciones: [pre, devuelta] }), '');
check('sin devolución se conserva lo escrito', reporteTecnicoInicial({ estado: 'PENDIENTE', ...reporte, historialEdiciones: [] }), 'Se cambió el conector.');
check('si ya volvió a pre-finalizar tras la devolución, se conserva su último reporte', reporteTecnicoInicial({ estado: 'PENDIENTE', ...reporte, historialEdiciones: [devuelta, pre] }), 'Se cambió el conector.');
check('sin reporte guardado empieza vacío', [reporteTecnicoInicial({ estado: 'PENDIENTE', historialEdiciones: [] }), reporteTecnicoInicial(null)], ['', '']);

check('une NAP y puerto', unirNapPuerto(' NAP 08 ', '3'), 'NAP 08 - Puerto 3');

// --- Puerto de la NAP que trae SmartOLT (odb_port) junto con la NAP (odb_name) ---
check('el puerto de SmartOLT es un número mayor a 0', ['3', 3, 'Port 12', ' 7 ', '0', '', null, undefined, '-', 'sin puerto'].map(puertoDeOdb), ['3', '3', '12', '7', null, null, null, null, null, null]);
check('la ONU trae NAP y puerto', (({ nap, puerto }) => [nap, puerto])(mapearOnu({ odb_name: 'O10H37', odb_port: '5' })), ['O10H37', '5']);
check('sin puerto en SmartOLT la ONU trae solo la NAP', (({ nap, puerto }) => [nap, puerto])(mapearOnu({ odb_name: 'O10H37', odb_port: '' })), ['O10H37', null]);
check('la orden nueva lleva la NAP con su puerto, igual que el formulario de NAP y puerto', camposDeOnu({ nap: 'o10h37', puerto: '5' }, '123').nap, 'O10H37 - Puerto 5');
check('el texto se separa de nuevo en NAP y puerto (el técnico lo recibe ya lleno)', separarNapPuerto(napDeOnu({ nap: 'o10h37', puerto: '5' })), { nap: 'O10H37', puerto: '5' });
check('sin puerto queda solo la NAP, y sin NAP no se escribe un puerto suelto', [napDeOnu({ nap: 'O10H37' }), napDeOnu({ puerto: '5' })], ['O10H37', '']);
check('el código de la NAP se sigue encontrando con el puerto al lado (coordenadas de Tomodat)', extraerCodigoNap(napDeOnu({ nap: 'O10H37', puerto: '5' })), 'O10H37');
check('separa NAP y puerto', separarNapPuerto('NAP 08 - Puerto 3'), { nap: 'NAP 08', puerto: '3' });
check('separa aunque la NAP lleve guion', separarNapPuerto('NAP O07D05-2 - puerto 12'), { nap: 'NAP O07D05-2', puerto: '12' });
check('texto libre queda entero en la NAP', separarNapPuerto('caja de la esquina'), { nap: 'caja de la esquina', puerto: '' });

check('valor de señal con unidad y 3 decimales', valorSenal('-24.134 dBm'), '-24.13');
check('valor de señal con coma', valorSenal('-19,5'), '-19.5');
check('señal vacía o sin número', [valorSenal(null), valorSenal('N/A')], [null, null]);

// El campo de potencia lo escribe el técnico: "Ver valores" ya no lo llena (solo guarda con la orden la señal de 1490 nm).
const prefinalizar = readFileSync(new URL('../src/components/modals/PreFinalizarModal.jsx', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
check('Ver valores no escribe el campo de potencia', prefinalizar.includes("const capturarSenal = (_v1310, v1490) => setPotencia1490(v1490 ?? '');"), true);
check('calidad en español', [calidadSenal('Very good'), calidadSenal('Warning'), calidadSenal('Critical')], ['Muy buena', 'Advertencia', 'Crítica']);

// Worker con SmartOLT simulado: pide los campos de señal y filtra por cédula exacta.
const pedidos = [];
globalThis.fetch = async (url) => {
  pedidos.push(new URL(url));
  const onus = [
    { unique_external_id: 'A', name: 'JUAN PEREZ CI 12.345.678', address: 'Calle 1', zone_name: 'Z1', status: 'Power fail', signal: 'Very good', signal_1310: '-19.456', signal_1490: null },
    { unique_external_id: 'B', name: 'OTRO CI 912.345.678', zone_name: 'Z2', signal: 'Warning', signal_1310: '-28' },
  ];
  return new Response(JSON.stringify({ status: true, onus }), { status: 200 });
};
const env = { SMARTOLT_API_KEY: 'k', SMARTOLT_BASE_URL: 'https://smartolt.test' };
const CAMPOS = 'unique_external_id,name,address,zone_name,status,signal,signal_1310,signal_1490';
const res = await buscarOnus(env, '12345678', CAMPOS, mapearSenal);
check('solo la ONU con esa cédula, con su señal',
  res, [{ idExterno: 'A', nombre: 'JUAN PEREZ CI 12.345.678', direccion: 'Calle 1', zona: 'Z1', estado: 'Power fail', senal1310: '-19.456', senal1490: null, calidad: 'Very good', serial: null, autorizado: null }]);
check('pide los campos de señal a SmartOLT', pedidos[0].searchParams.get('fields'), CAMPOS);

// --- Señal en vivo: con la ONU en línea SIEMPRE manda la consulta en vivo de SmartOLT; el listado solo es respaldo (guarda la última medición, no la actual) ---
let vivo; let llamadasVivo; // vivo: lista de respuestas (o 'error') que se van entregando
globalThis.fetch = async (url) => {
  const u = String(url);
  if (!u.includes('/get_onu_signal/')) throw new Error(`Llamada inesperada: ${u}`);
  llamadasVivo.push(decodeURIComponent(u.split('/get_onu_signal/')[1]));
  const r = vivo.length > 1 ? vivo.shift() : vivo[0];
  if (r === 'error') return new Response('boom', { status: 500 });
  return new Response(JSON.stringify({ status: true, response_code: 'success', ...r }), { status: 200 });
};
const base = { idExterno: 'ONU1', estado: 'Online', senal1310: '-27.8', senal1490: null, calidad: 'Very good' };
const completar = (onu, respuestas) => { vivo = respuestas; llamadasVivo = []; return completarSenal(env, onu, { pausa: 0 }); };
const OK = { onu_signal_1310: '-27.8 dBm', onu_signal_1490: '-22.84 dBm' };
const NADA = { onu_signal_1310: '-', onu_signal_1490: '-' };

let o = await completar(base, [OK]);
check('al listado le falta el 1490: se completa con la consulta en vivo', [o.senal1310, o.senal1490, llamadasVivo], ['-27.8', '-22.84', ['ONU1']]);
check('lo demás de la ONU no cambia', [o.calidad, o.estado, o.idExterno], ['Very good', 'Online', 'ONU1']);
// El caso real (cliente 23.740.228): el listado seguía con la señal de antes de reparar el drop (-28.61 / -35.22) y en vivo era otra (-23.89 / -22.67).
o = await completar({ ...base, senal1310: '-28.61', senal1490: '-35.22' }, [{ onu_signal_1310: '-23.89 dBm', onu_signal_1490: '-22.67 dBm' }]);
check('aunque el listado traiga los dos valores, manda la señal en vivo (el listado puede ser de antes de la reparación)', [o.senal1310, o.senal1490, llamadasVivo.length], ['-23.89', '-22.67', 1]);
o = await completar({ ...base, senal1490: '-23.1' }, [OK]);
check('con los dos valores en el listado también se consulta en vivo y se usa lo de en vivo', [o.senal1310, o.senal1490, llamadasVivo.length], ['-27.8', '-22.84', 1]);
o = await completar({ ...base, senal1310: null, senal1490: '-22.1' }, [OK]);
check('también completa el 1310 si es el que falta', [o.senal1310, o.senal1490], ['-27.8', '-22.84']);
o = await completar(base, [NADA, OK]);
check('si responde "-" reintenta una vez y lo completa', [o.senal1490, llamadasVivo.length], ['-22.84', 2]);
o = await completar({ ...base, senal1490: '-23.1' }, [NADA]);
check('si en vivo siempre responde "-" se queda el valor del listado (3 intentos)', [o.senal1310, o.senal1490, llamadasVivo.length], ['-27.8', '-23.1', 3]);
o = await completar(base, [NADA]);
check('sin valor en el listado y en "-" en vivo, queda vacío (3 intentos)', [o.senal1310, o.senal1490, llamadasVivo.length], ['-27.8', null, 3]);
o = await completar({ ...base, senal1490: '-23.1' }, ['error']);
check('si SmartOLT falla no se rompe: devuelve lo del listado', [o.senal1310, o.senal1490, llamadasVivo.length], ['-27.8', '-23.1', 3]);
o = await completar(base, ['error', OK]);
check('un fallo y luego respuesta buena: se completa', o.senal1490, '-22.84');
o = await completar({ ...base, estado: 'Power fail', senal1310: null }, [OK]);
check('ONU fuera de línea: no se consulta (la app ya lo avisa)', [o.senal1490, llamadasVivo.length], [null, 0]);
o = await completar({ ...base, idExterno: null }, [OK]);
check('sin id de ONU no se puede consultar', llamadasVivo.length, 0);
o = await completar({ ...base, estado: null }, [OK]);
check('sin dato de estado se asume en línea (igual que la app)', o.senal1490, '-22.84');
o = await completar(base, [{ onu_signal_1310: '-27.8 dBm', onu_signal_1490: '-' }, OK]);
check('si en vivo falta el 1490 reintenta hasta tenerlo', [o.senal1490, llamadasVivo.length], ['-22.84', 2]);
o = await completar(base, [NADA, NADA, OK]);
check('puede necesitar hasta el tercer intento', [o.senal1490, llamadasVivo.length], ['-22.84', 3]);
o = await completar({ ...base, senal1310: null, senal1490: null }, [OK]);
check('si faltan los dos se completan los dos', [o.senal1310, o.senal1490], ['-27.8', '-22.84']);
o = await completar({ ...base, senal1310: '-28.61', senal1490: '-35.22' }, [{ onu_signal_1310: '-23.89 dBm', onu_signal_1490: '-' }]);
check('si en vivo solo llega un valor, ese reemplaza al del listado y el otro se queda', [o.senal1310, o.senal1490], ['-23.89', '-35.22']);

// --- Cuando SmartOLT falla: un tropiezo rápido se reintenta una vez; el resto se explica en palabras claras ---
const ONU_OK = { unique_external_id: 'A', name: 'JUAN PEREZ CI 12.345.678', signal_1310: '-19.4', signal_1490: '-22.1' };
let respuestasSmartOlt; let llamadasSmartOlt;
globalThis.fetch = async () => {
  llamadasSmartOlt++;
  const r = respuestasSmartOlt.shift();
  return r === 'ok' ? new Response(JSON.stringify({ status: true, onus: [ONU_OK] }), { status: 200 }) : new Response('', { status: r });
};
const intentar = async (respuestas) => {
  respuestasSmartOlt = [...respuestas]; llamadasSmartOlt = 0;
  const t0 = Date.now();
  try { return { onus: await buscarOnus(env, '12345678', CAMPOS, mapearSenal), llamadas: llamadasSmartOlt, ms: Date.now() - t0 }; }
  catch (err) { return { error: err.message, claro: err instanceof ErrorSmartOlt, llamadas: llamadasSmartOlt, ms: Date.now() - t0 }; }
};
let r = await intentar([503, 'ok']);
check('un 503 de un momento se reintenta una vez y sale bien', [r.onus?.length, r.llamadas], [1, 2]);
r = await intentar([502, 504]);
check('si el reintento también falla, avisa con palabras claras (sin repetir en bucle)', [r.error, r.claro, r.llamadas], ['SmartOLT no está respondiendo en este momento (error 504). Intenta en unos minutos.', true, 2]);
r = await intentar([522, 'ok']);
check('un 522 (SmartOLT no contestó) no se reintenta: cada intento tardaría otro tanto', [r.error, r.claro, r.llamadas], ['SmartOLT no está respondiendo en este momento (error 522). Intenta en unos minutos.', true, 1]);
r = await intentar([524]);
check('tampoco el 524', [r.llamadas, r.claro], [1, true]);
r = await intentar([404]);
check('un error del lado nuestro (4xx) no se dice "SmartOLT no responde" y no se reintenta', [r.error, r.claro, r.llamadas], ['SmartOLT respondió 404', false, 1]);
r = await intentar(['ok']);
check('con SmartOLT bien no se demora ni se repite nada', [r.onus?.length, r.llamadas, r.ms < 500], [1, 1, true]);

// --- Los fallos lentos no se repiten en ningún lado: ni el Worker ni la app ---
const estadoDe = async (respuesta) => {
  respuestasSmartOlt = [respuesta, respuesta]; llamadasSmartOlt = 0;
  try { await buscarOnus(env, '12345678', CAMPOS, mapearSenal); return 200; } catch (err) { return estadoParaApp(err); }
};
check('522 y 524 llegan a la app como 504 (no los repite)', [await estadoDe(522), await estadoDe(524)], [504, 504]);
check('los demás fallos siguen como 502 (la app los repite una vez)', [await estadoDe(503), await estadoDe(500)], [502, 502]);
check('la espera agotada también es 504', estadoParaApp(Object.assign(new Error('x'), { name: 'TimeoutError' })), 504);
const integraciones = readFileSync(new URL('../src/lib/integraciones.js', import.meta.url), 'utf8');
const workerSmartOlt = readFileSync(new URL('../cf-worker-tomodat/src/index.js', import.meta.url), 'utf8');
const msDe = (texto, nombre) => Number(texto.match(new RegExp(`const ${nombre} = (\\d+);`))?.[1]);
check('la app solo repite los 502', integraciones.includes('servicioFallo: res.status === 502'), true);
check('la app espera más que el Worker: la respuesta del Worker alcanza a llegar', msDe(integraciones, 'TIMEOUT_MS') > msDe(workerSmartOlt, 'SMARTOLT_TIMEOUT_MS'), true);

let intentosVivo = 0;
globalThis.fetch = async () => { intentosVivo++; return new Response('', { status: 522 }); };
await completarSenal(env, { idExterno: 'A', estado: 'Online', senal1310: '-20', senal1490: null }, { pausa: 0 });
check('en vivo, un 522 no se reintenta', intentosVivo, 1);
intentosVivo = 0;
globalThis.fetch = async () => { intentosVivo++; throw Object.assign(new Error('agotado'), { name: 'TimeoutError' }); };
await completarSenal(env, { idExterno: 'A', estado: 'Online', senal1310: '-20', senal1490: null }, { pausa: 0 });
check('ni la espera agotada', intentosVivo, 1);

// --- La señal que no es en vivo se marca ---
const GUARDADA = { idExterno: 'A', estado: 'Online', senal1310: '-28.61', senal1490: '-35.22' };
const VIVA = { onu_signal_1310: '-23.89 dBm', onu_signal_1490: '-22.67 dBm', status: true };
const responderEnVivo = (...respuestas) => {
  let i = 0; const inicios = [];
  globalThis.fetch = async () => {
    inicios.push(Date.now());
    const r = respuestas[Math.min(i++, respuestas.length - 1)];
    return typeof r === 'number' ? new Response('', { status: r }) : new Response(JSON.stringify(r), { status: 200 });
  };
  return inicios;
};
const silencio = async (fn) => { const antes = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = antes; } };
const rapido = { pausa: 0, intervalo: 0 };
responderEnVivo(VIVA);
let m = await completarSenal(env, GUARDADA, rapido);
check('con los dos valores en vivo no se marca nada', [m.senal1310, 'noEnVivo' in m, 'limitado' in m], ['-23.89', false, false]);
responderEnVivo(500);
m = await silencio(() => completarSenal(env, GUARDADA, rapido));
check('si la consulta en vivo falla, los dos valores del listado quedan marcados', [m.senal1310, m.noEnVivo], ['-28.61', ['senal1310', 'senal1490']]);
responderEnVivo({ onu_signal_1310: '-23.89 dBm', onu_signal_1490: '-', status: true });
m = await completarSenal(env, GUARDADA, rapido);
check('si en vivo solo llega uno, se marca el otro', m.noEnVivo, ['senal1490']);
responderEnVivo(500);
m = await silencio(() => completarSenal(env, { ...GUARDADA, senal1490: null }, rapido));
check('un valor que no existe no se marca (la app ya lo da por no reportado)', m.noEnVivo, ['senal1310']);
m = await completarSenal(env, { ...GUARDADA, idExterno: null }, rapido);
check('en línea sin identificador: no se puede pedir en vivo, se marca', m.noEnVivo, ['senal1310', 'senal1490']);
m = await completarSenal(env, { ...GUARDADA, estado: 'LOS' }, rapido);
check('fuera de línea no se marca: la app ya avisa con el estado', 'noEnVivo' in m, false);

// --- Ráfagas: las llamadas en vivo salen separadas y ante un límite no se insiste ---
const equipos = (n) => Array.from({ length: n }, (_, i) => ({ ...GUARDADA, idExterno: `E${i}` }));
let inicios = responderEnVivo(VIVA);
await completarSenales(env, equipos(10), { pausa: 0 });
const maxPorSegundo = (marcas) => Math.max(...marcas.map((t) => marcas.filter((u) => u >= t && u < t + 1000).length));
check('con 10 equipos salen las 10 consultas, nunca más de 7 en un segundo', [inicios.length, maxPorSegundo(inicios) <= 7], [10, true]);
inicios = responderEnVivo({ onu_signal_1310: '-', onu_signal_1490: '-', status: true });
await completarSenales(env, equipos(5), { pausa: 0 });
check('con reintentos tampoco', [inicios.length, maxPorSegundo(inicios) <= 7], [15, true]);
inicios = responderEnVivo(429);
let varios = await silencio(() => completarSenales(env, equipos(10), { pausa: 0, intervalo: 20 }));
check('ante un 429 no se reintenta ni se sigue con los demás equipos', inicios.length <= 2, true);
check('todos quedan marcados como no en vivo y limitados', varios.every((o) => o.noEnVivo?.length === 2 && o.limitado === true), true);
inicios = responderEnVivo(522);
varios = await silencio(() => completarSenales(env, equipos(10), { pausa: 0, intervalo: 20 }));
check('tras un fallo lento tampoco se sigue, y no se dice que es por el límite', [inicios.length <= 2, varios.every((o) => o.noEnVivo && !('limitado' in o))], [true, true]);

// --- La app avisa antes de usar un valor que no es en vivo ---
const pantalla = readFileSync(new URL('../src/components/modals/SenalSmartOlt.jsx', import.meta.url), 'utf8').replaceAll('\r\n', '\n');
check('con valores no vivos no se usan solos: aviso y botón para usarlos', [/if \(onu\.noEnVivo\?\.length\) \{\s*setEstado\(\{ tipo: 'noEnVivo', onu \}\);\s*return;/.test(pantalla), pantalla.includes('No es la señal en vivo'), pantalla.includes('Usar estos valores de todos modos')], [true, true, true]);
check('el límite de consultas se explica y la lista de equipos marca lo guardado', [pantalla.includes('llegó a su límite de consultas'), pantalla.includes(' (guardado)')], [true, true]);

// --- Cuál es el equipo nuevo cuando el cliente tiene varios con los mismos datos ---
const viejo = { idExterno: 'V', serial: 'HWTC00000001', autorizado: '2023-06-28 12:11:29' };
const nuevo = { idExterno: 'N', serial: 'VSOL001838D9', autorizado: '2026-11-29 08:05:00' };
check('el más reciente es el de la autorización más nueva, venga en el orden que venga', [masReciente([viejo, nuevo])?.idExterno, masReciente([nuevo, viejo])?.idExterno], ['N', 'N']);
check('la lista va del más nuevo al más antiguo', porAutorizacion([viejo, nuevo]).map((o) => o.idExterno), ['N', 'V']);
check('sin certeza no se marca ninguno: uno solo, alguno sin fecha o la misma fecha', [masReciente([nuevo]), masReciente([nuevo, { ...viejo, autorizado: null }]), masReciente([nuevo, { ...viejo, autorizado: nuevo.autorizado }])], [null, null, null]);
check('se muestra el serial, sin la fecha de autorización', textoEquipo(nuevo), 'SN VSOL001838D9');
check('sin serial (Worker anterior) no se muestra nada', textoEquipo({}), '');
check('el Worker trae el serial y la fecha, también al buscar el cliente', [mapearOnu({ sn: 'A1', authorization_date: '2026-01-02 03:04:05' }), mapearSenal({ sn: 'A1', authorization_date: '2026-01-02 03:04:05' })].map((o) => [o.serial, o.autorizado]), [['A1', '2026-01-02 03:04:05'], ['A1', '2026-01-02 03:04:05']]);
const pedidas = [];
globalThis.fetch = async (u) => {
  pedidas.push(String(u));
  return new Response(JSON.stringify({ status: true, onus: Array.from({ length: 12 }, (_, i) => ({ unique_external_id: `E${i}`, name: 'JUAN CI 12.345.678', authorization_date: `2026-01-${String(i + 1).padStart(2, '0')} 10:00:00` })) }), { status: 200 });
};
const doce = await buscarOnus(env, '12345678', CAMPOS, mapearSenal);
check('con más de 10 equipos quedan los 10 más nuevos', [doce.length, doce[0].idExterno, doce.some((o) => o.idExterno === 'E0')], [10, 'E11', false]);
const lista = readFileSync(new URL('../src/components/modals/ClienteSmartOltField.jsx', import.meta.url), 'utf8');
const marca = readFileSync(new URL('../src/components/modals/DatosDeEquipo.jsx', import.meta.url), 'utf8');
check('las dos listas de equipos (ver valores y crear la orden) llevan la marca', [pantalla.includes('<DatosDeEquipo'), lista.includes('<DatosDeEquipo'), marca.includes('Más reciente')], [true, true, true]);
check('al usar valores guardados el resultado lo sigue diciendo', pantalla.includes('Usaste valores guardados en SmartOLT, no la señal en vivo'), true);

// --- El registro de fallos no lleva datos del cliente ni la llave ---
const anotado = [];
const errorOriginal = console.error;
console.error = (...a) => anotado.push(a.join(' '));
globalThis.fetch = async () => new Response('', { status: 522 });
await estadoDe(522);
console.error = errorOriginal;
check('de un fallo se anota la consulta, el código y la duración', [anotado.length, /"consulta":"buscar-cliente","codigo":522,"ms":\d+/.test(anotado[0] || '')], [1, true]);
check('sin la cédula, la dirección consultada ni la llave', anotado.some((l) => /12345678|12\.345\.678|get_all_onus|X-Token/.test(l) || (env.SMARTOLT_API_KEY && l.includes(env.SMARTOLT_API_KEY))), false);

// --- Comparación con los vecinos de la NAP ---
const vecino = (id, s1310, s1490, extra = {}) => ({ unique_external_id: id, status: 'Online', signal_1310: s1310, signal_1490: s1490, odb_name: 'O10H37', olt_name: 'OLT1', ...extra });
const mismaNap = { nap: 'o10h37', olt: 'OLT1', propias: new Set(['YO']) };
const TRES = [vecino('A', '-23', '-20'), vecino('B', '-24', '-21'), vecino('C', '-28', '-23')];
check('la mediana de los vecinos en línea', resumirVecinos(TRES, mismaNap), { senal1310: -24, senal1490: -21 });
check('no cuentan el propio cliente, los de fuera de línea, otra NAP ni otra OLT',
  resumirVecinos([...TRES, vecino('YO', '-40', '-40'), vecino('D', '-40', '-40', { status: 'LOS' }), vecino('E', '-40', '-40', { odb_name: 'OTRA' }), vecino('F', '-40', '-40', { olt_name: 'OLT2' })], mismaNap), { senal1310: -24, senal1490: -21 });
check('con menos de 3 vecinos con valor no se compara esa señal', [resumirVecinos(TRES.slice(0, 2), mismaNap), resumirVecinos([...TRES.slice(0, 2), vecino('C', '-28', '-')], mismaNap)], [null, { senal1310: -24, senal1490: null }]);

const NAP_OK = { senal1310: -26.42, senal1490: -22.94 };
const comparar = (senal1310, senal1490, extra = {}) => compararConNap({ senal1310, senal1490, resumenNap: NAP_OK, ...extra });
check('3 dB o más por debajo en cualquiera de las dos: se puede mejorar', [comparar('-29.75', '-26.58').texto, comparar('-24', '-25.94').tipo, comparar('-29.42', '-22').tipo],
  ['Se puede mejorar', 'mejorable', 'mejorable']);
check('parecido a los vecinos', comparar('-28.54', '-23.19').texto, 'Igual que los demás de la NAP');
check('3 dB o más por encima en alguna (y ninguna por debajo): mejor que los vecinos', [comparar('-23.15', '-22.68').texto, comparar('-24', '-19.94').tipo, comparar('-23.43', '-22').tipo, comparar('-23', '-26.58').tipo],
  ['Está mejor que los vecinos', 'mejor', 'igual', 'mejorable']);
check('el cliente y la mediana en regular: la NAP completa llega baja', compararConNap({ senal1310: '-29.5', senal1490: '-22', resumenNap: { senal1310: -29, senal1490: -22 } }).texto, 'La NAP completa llega baja');
check('un valor que no es en vivo no se compara', [comparar('-29.75', '-23', { noEnVivo: ['senal1310'] }).tipo, comparar('-29.75', '-26.58', { noEnVivo: ['senal1310', 'senal1490'] })], ['igual', null]);
check('sin resumen de la NAP o sin señal no hay mensaje', [compararConNap({ senal1310: '-20' }), comparar(null, '-')], [null, null]);

const consultas = [];
let falloNap = false;
globalThis.fetch = async (url) => {
  const u = new URL(url);
  consultas.push(u);
  if (u.pathname.includes('/get_onu_signal/')) return new Response(JSON.stringify({ status: true, onu_signal_1310: '-29.75 dBm', onu_signal_1490: '-26.58 dBm' }), { status: 200 });
  if (u.searchParams.has('odb')) return falloNap ? new Response('', { status: 429 }) : new Response(JSON.stringify({ status: true, onus: TRES }), { status: 200 });
  const yo = { unique_external_id: 'YO', name: 'JUAN CI 12.345.678', status: 'Online', odb_name: 'O10H37', olt_name: 'OLT1' };
  return new Response(JSON.stringify({ status: true, onus: [yo, { ...yo, unique_external_id: 'YO2' }] }), { status: 200 });
};
let cliente = await senalDeCliente(env, '12345678', { intervalo: 0, pausa: 0 });
check('la consulta trae el resumen de la NAP junto a la señal en vivo', [cliente[0].senal1490, cliente[0].resumenNap], ['-26.58', { senal1310: -24, senal1490: -21 }]);
check('dos equipos en la misma NAP: una sola consulta de vecinos', consultas.filter((u) => u.searchParams.has('odb')).length, 1);
check('no se piden datos que identifiquen a los vecinos', consultas.find((u) => u.searchParams.has('odb')).searchParams.get('fields'), 'unique_external_id,status,signal_1310,signal_1490,odb_name,olt_name');
check('el nombre de la NAP y de la OLT no salen del Worker', ['nap' in cliente[0], 'olt' in cliente[0]], [false, false]);
falloNap = true;
cliente = await senalDeCliente(env, '12345678', { intervalo: 0, pausa: 0 });
check('si falla la consulta de la NAP, la señal llega igual y sin comparación', [cliente[0].senal1490, 'resumenNap' in cliente[0]], ['-26.58', false]);

if (failures > 0) { console.log(`\n${failures} prueba(s) fallaron.`); process.exit(1); }
console.log('\nTodas las pruebas pasaron.');
