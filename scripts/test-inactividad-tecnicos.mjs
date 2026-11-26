// Prueba los técnicos inactivos automáticos: la configuración y cada cuánto anota actividad la app (src/utils/inactividadTecnicos.js),
// a quién desactiva el Worker y qué escribe (cf-worker/src/inactividad.js) con un Firestore simulado, y cómo sale en el reporte de activación.
// No necesita el emulador (las reglas las prueba test-rules.mjs). Uso: `npm run test:inactividad`.
import { readFileSync } from 'node:fs';
import {
  ENTRE_ANOTACIONES_MS, MINUTOS_MAXIMOS, MINUTOS_MINIMOS, cambioDeInactividad, debeAnotarActividad, enHorarioLaboral, errorHorario, etiquetaTiempo, finDelUltimoTurno, leerInactividad, minutosValidos, opcionesDeTiempo, textoHorario,
} from '../src/utils/inactividadTecnicos.js';
import { actividadDeDoc, conUsuarioHabilitado, desactivarTecnicosInactivos, escriturasDeDesactivacion, tecnicoDeDoc, tecnicosPorDesactivar } from '../cf-worker/src/inactividad.js';
import { AUTOR_INACTIVIDAD, activacionPorTecnico, csvActivacionTecnicos, eventoActivacion, filasLogTecnico } from '../src/utils/logTecnico.js';
import { documentoActivacion } from '../src/utils/modelosReporte.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}
const lanza = (fn) => { try { fn(); return false; } catch { return true; } };

const MIN = 60000;
const AHORA = Date.parse('2026-11-26T23:05:30-04:00'); // un turno del cron (minuto 5) y de noche en Caracas (ya es el 27 en UTC)

// --- Configuración ---
check('sin documento: apagada, con 2 horas y contando solo fuera de lun a sáb de 8 a 6', leerInactividad(null), { activa: false, minutos: 120, soloFueraDeHorario: true, horarioDias: [1, 2, 3, 4, 5, 6], horarioDesde: 480, horarioHasta: 1080, activadaEn: 0, actualizadoPor: '', actualizadoEn: 0 });
check('solo true la enciende y un tiempo mal guardado vuelve a 2 horas', [leerInactividad({ activa: 'true', minutos: 29 }).activa, leerInactividad({ minutos: 29 }).minutos, leerInactividad({ minutos: '60' }).minutos, leerInactividad({ minutos: 60.5 }).minutos], [false, 120, 120, 120]);
check('de 30 a 1440 minutos, enteros', [MINUTOS_MINIMOS, MINUTOS_MAXIMOS, ...[29, 30, 1440, 1441, 45.5, '60'].map(minutosValidos)], [30, 1440, false, true, true, false, false, false]);
check('no se guarda un tiempo fuera de rango', [lanza(() => cambioDeInactividad(null, { activa: true, minutos: 15 }, 'a', 5)), lanza(() => cambioDeInactividad(null, { activa: false, minutos: 2000 }, 'a', 5))], [true, true]);

check('al encenderla el reloj arranca ahora; van las claves que aceptan las reglas', cambioDeInactividad(null, { activa: true, minutos: 120 }, 'admin', 500),
  { activa: true, minutos: 120, soloFueraDeHorario: true, horarioDias: [1, 2, 3, 4, 5, 6], horarioDesde: 480, horarioHasta: 1080, activadaEn: 500, actualizadoPor: 'admin', actualizadoEn: 500 });
const encendida = { activa: true, minutos: 120, activadaEn: 500 };
check('cambiar el tiempo estando encendida reinicia el reloj', cambioDeInactividad(encendida, { activa: true, minutos: 60 }, 'admin', 900).activadaEn, 900);
check('guardar lo mismo no lo reinicia', cambioDeInactividad(encendida, { activa: true, minutos: 120 }, 'admin', 900).activadaEn, 500);
check('apagarla conserva el valor anterior', cambioDeInactividad(encendida, { activa: false, minutos: 120 }, 'admin', 900).activadaEn, 500);
check('cambiar el tiempo apagada no arranca el reloj (0 si nunca se encendió)', [cambioDeInactividad(null, { activa: false, minutos: 60 }, 'admin', 900).activadaEn, cambioDeInactividad({ ...encendida, activa: false }, { activa: false, minutos: 60 }, 'admin', 900).activadaEn], [0, 500]);
check('volver a encenderla reinicia el reloj', cambioDeInactividad({ ...encendida, activa: false }, { activa: true, minutos: 120 }, 'admin', 900).activadaEn, 900);

check('opciones del selector', opcionesDeTiempo(120).map((o) => o.label), ['30 min', '1 h', '1 h 30', '2 h', '3 h', '4 h', '6 h', '8 h', '12 h', '24 h']);
check('los valores van en minutos', opcionesDeTiempo(120).map((o) => o.value), [30, 60, 90, 120, 180, 240, 360, 480, 720, 1440]);
check('un tiempo guardado fuera de la lista se agrega en su lugar', opcionesDeTiempo(45).slice(0, 3), [{ value: 30, label: '30 min' }, { value: 45, label: '45 min' }, { value: 60, label: '1 h' }]);
check('etiqueta de un tiempo', [etiquetaTiempo(30), etiquetaTiempo(120), etiquetaTiempo(150)], ['30 min', '2 h', '2 h 30']);

// --- Cada cuánto anota actividad la app ---
check('se anota como mucho cada 10 minutos', [ENTRE_ANOTACIONES_MS, debeAnotarActividad(AHORA - 10 * MIN + 1, AHORA), debeAnotarActividad(AHORA - 10 * MIN, AHORA)], [10 * MIN, false, true]);
check('sin anotación previa (o ilegible) se anota', [0, undefined, NaN, null].map((u) => debeAnotarActividad(u, AHORA)), [true, true, true, true]);
check('si la guardada quedó en el futuro (reloj atrasado) se anota', debeAnotarActividad(AHORA + MIN, AHORA), true);

// --- A quién desactiva el Worker ---
const config = { activa: true, minutos: 120, activadaEn: AHORA - 1000 * MIN };
const tec = (name, extra = {}) => ({ id: name, name, activo: true, activoUpdatedAt: 0, ...extra });
const cuales = (extra) => tecnicosPorDesactivar({ config, configApp: null, tecnicos: [], actividades: [], ahora: AHORA, ...extra }).map((t) => t.name);

check('justo al cumplir el tiempo se desactiva; un milisegundo antes, no', cuales({
  tecnicos: [tec('JUSTO'), tec('CASI')],
  actividades: [{ tecnico: 'JUSTO', en: AHORA - 120 * MIN }, { tecnico: 'CASI', en: AHORA - 120 * MIN + 1 }],
}), ['JUSTO']);
check('cuenta lo más reciente de los tres: actividad, cambio de estado y encendido de la función', cuales({
  tecnicos: [tec('USO', { activoUpdatedAt: AHORA - 500 * MIN }), tec('REACTIVADO', { activoUpdatedAt: AHORA - 5 * MIN }), tec('NADA', { activoUpdatedAt: AHORA - 500 * MIN })],
  actividades: [{ tecnico: 'USO', en: AHORA - 5 * MIN }, { tecnico: 'REACTIVADO', en: AHORA - 500 * MIN }, { tecnico: 'NADA', en: AHORA - 500 * MIN }],
}), ['NADA']);
check('recién encendida la función nadie queda inactivo', cuales({ config: { ...config, activadaEn: AHORA - MIN }, tecnicos: [tec('A')] }), []);
check('un cambio de estado muy en el futuro no cuenta: con actividad vieja se desactiva', cuales({
  tecnicos: [tec('A', { activoUpdatedAt: AHORA + 1000 * 24 * 60 * MIN })], actividades: [{ tecnico: 'A', en: AHORA - 500 * MIN }],
}), ['A']);
check('2 minutos adelantado todavía cuenta', cuales({ tecnicos: [tec('A', { activoUpdatedAt: AHORA + 2 * MIN })], actividades: [{ tecnico: 'A', en: AHORA - 500 * MIN }] }), []);
check('el margen es de 5 minutos: justo en el límite cuenta, un milisegundo más no', cuales({
  tecnicos: [tec('LIMITE', { activoUpdatedAt: AHORA + 5 * MIN }), tec('PASADO', { activoUpdatedAt: AHORA + 5 * MIN + 1 })],
}), ['PASADO']);
check('una actividad o un alta muy en el futuro tampoco cuentan', cuales({
  tecnicos: [tec('ACTIVIDAD'), tec('ALTA', { creadoEn: AHORA + 60 * MIN })], actividades: [{ tecnico: 'ACTIVIDAD', en: AHORA + 60 * MIN }],
}), ['ACTIVIDAD', 'ALTA']);
check('al reanudar las automáticas (o con cualquier cambio de config/app) el reloj arranca de nuevo', [
  cuales({ configApp: { pausarAutomaticas: false, actualizadoEn: AHORA - MIN }, tecnicos: [tec('A')], actividades: [{ tecnico: 'A', en: AHORA - 500 * MIN }] }),
  cuales({ configApp: { pausarAutomaticas: false, actualizadoEn: AHORA - 120 * MIN }, tecnicos: [tec('A')] }),
], [[], ['A']]);
check('un config/app sin fecha o con una ilegible no cuenta', [null, 'ayer', undefined].map((actualizadoEn) => cuales({ configApp: { actualizadoEn }, tecnicos: [tec('A')] })), [['A'], ['A'], ['A']]);
check('las horas del ADMIN adelantadas se recortan a ahora (no se ignoran): nadie queda inactivo de golpe', [
  cuales({ config: { ...config, activadaEn: AHORA + 60 * MIN }, tecnicos: [tec('A')] }),
  cuales({ configApp: { actualizadoEn: AHORA + 60 * MIN }, tecnicos: [tec('A')] }),
], [[], []]);
check('recortadas a ahora, no valen más que eso: pasado el tiempo desde la hora adelantada se desactiva', cuales({
  config: { ...config, activadaEn: AHORA + 60 * MIN }, tecnicos: [tec('A')], ahora: AHORA + 180 * MIN,
}), ['A']);
check('un técnico recién creado tiene el tiempo completo; pasado ese tiempo, ya no', cuales({
  tecnicos: [tec('NUEVO', { creadoEn: AHORA - 119 * MIN }), tec('ANTIGUO', { creadoEn: AHORA - 120 * MIN })],
}), ['ANTIGUO']);
check('sin documento de actividad valen el cambio de estado y el encendido', cuales({ tecnicos: [tec('VIEJO'), tec('NUEVO', { activoUpdatedAt: AHORA - 30 * MIN })] }), ['VIEJO']);
check('la actividad de otro no cuenta', cuales({ tecnicos: [tec('A')], actividades: [{ tecnico: 'B', en: AHORA }] }), ['A']);
check('quien ya está inactivo (o sin nombre) se ignora', cuales({ tecnicos: [tec('A', { activo: false }), tec('', { id: 'x' })] }), []);
check('función apagada o sin configurar: nadie', [cuales({ config: { ...config, activa: false }, tecnicos: [tec('A')] }), cuales({ config: null, tecnicos: [tec('A')] })], [[], []]);
check('con las escrituras automáticas pausadas: nadie', cuales({ configApp: { pausarAutomaticas: true }, tecnicos: [tec('A')] }), []);
check('config/app sin la pausa no frena nada', cuales({ configApp: { pausarAutomaticas: false }, tecnicos: [tec('A')] }), ['A']);

// --- Solo fuera del horario laboral ---
const caracas = (iso) => Date.parse(`${iso}-04:00`);
const jornada = leerInactividad(null);
check('es horario laboral desde la entrada hasta antes de la salida, de lunes a sábado (hora de Caracas)', [
  '2026-11-26T07:59:00', '2026-11-26T08:00:00', '2026-11-26T17:59:00', '2026-11-26T18:00:00', '2026-11-28T12:00:00', '2026-11-29T12:00:00',
].map((h) => enHorarioLaboral(jornada, caracas(h))), [false, true, true, false, true, false]);
check('el último turno terminó hoy si ya salieron; si no, el día laboral anterior (el lunes temprano, el sábado)', [
  '2026-11-26T20:00:00', '2026-11-26T07:00:00', '2026-11-30T07:00:00', '2026-11-29T12:00:00',
].map((h) => finDelUltimoTurno(jornada, caracas(h))), ['2026-11-26T18:00:00', '2026-11-25T18:00:00', '2026-11-28T18:00:00', '2026-11-28T18:00:00'].map(caracas));
const sinUso = (hora, extra = {}) => cuales({ config: { activa: true, minutos: 120, activadaEn: caracas('2026-11-01T00:00:00'), ...extra }, tecnicos: [tec('A')], actividades: [{ tecnico: 'A', en: caracas('2026-11-26T10:00:00') }], ahora: caracas(hora) });
check('en horario laboral nadie queda inactivo, por más tiempo que lleve sin usar la app', sinUso('2026-11-26T17:00:00'), []);
check('el tiempo empieza a contar al salir: quien no volvió a usarla queda inactivo 2 h después de la salida, no antes', [sinUso('2026-11-26T19:59:00'), sinUso('2026-11-26T20:00:00')], [[], ['A']]);
check('con la opción apagada cuenta a cualquier hora', sinUso('2026-11-26T13:00:00', { soloFueraDeHorario: false }), ['A']);
check('quien usó la app después de salir tiene el tiempo completo desde ese uso', cuales({ config, tecnicos: [tec('A')], actividades: [{ tecnico: 'A', en: AHORA - 60 * MIN }] }), []);
check('un horario mal guardado vuelve al normal', [leerInactividad({ horarioDias: [], horarioDesde: 480, horarioHasta: 1080 }).horarioDias, leerInactividad({ horarioDias: [1], horarioDesde: 600, horarioHasta: 600 }).horarioHasta], [[1, 2, 3, 4, 5, 6], 1080]);
check('qué le falta a un horario', [errorHorario(jornada), errorHorario({ ...jornada, horarioDias: [] }), errorHorario({ ...jornada, horarioHasta: 480 })], ['', 'Elige al menos un día laboral.', 'La salida debe ser después de la entrada.']);
check('no se guarda un horario que no sirve', lanza(() => cambioDeInactividad(null, { horarioDias: [] }, 'a', 5)), true);
check('cambiar el horario estando encendida reinicia el reloj; los días van en orden de lunes a domingo', [cambioDeInactividad(encendida, { horarioHasta: 1020 }, 'admin', 900).activadaEn, cambioDeInactividad(encendida, { soloFueraDeHorario: false }, 'admin', 900).activadaEn, cambioDeInactividad(null, { horarioDias: [0, 5, 1] }, 'admin', 900).horarioDias], [900, 900, [1, 5, 0]]);
check('el horario en texto', textoHorario(jornada), 'lun a sáb, de 8:00 a. m. a 6:00 p. m.');

// --- Documentos de la API REST ---
const BASE = 'projects/p/databases/(default)/documents/artifacts/a/public/data';
const docTecnico = (name, extra = {}) => ({ name: `${BASE}/technicians/${name}`, updateTime: '2026-11-26T10:00:00.000001Z', fields: { name: { stringValue: name }, activo: { booleanValue: true }, ...extra } });
const docActividad = (name, en) => ({ name: `${BASE}/actividadTecnicos/${name}`, fields: { tecnico: { stringValue: name }, en: { timestampValue: new Date(en).toISOString() }, uid: { stringValue: 'u' } } });
check('lee cuándo se creó el técnico', tecnicoDeDoc({ ...docTecnico('G'), createTime: '2026-11-26T14:00:00.123456Z' }).creadoEn, Date.parse('2026-11-26T14:00:00.123Z'));
check('lee un técnico', tecnicoDeDoc(docTecnico('GERARDO', { activoUpdatedAt: { integerValue: '77' } })),
  { id: 'GERARDO', docName: `${BASE}/technicians/GERARDO`, updateTime: '2026-11-26T10:00:00.000001Z', name: 'GERARDO', activo: true, activoUpdatedAt: 77, creadoEn: 0 });
check('lee una actividad', actividadDeDoc(docActividad('GERARDO', 99)), { tecnico: 'GERARDO', en: 99 });
check('la hora del servidor llega como timestamp, con microsegundos', actividadDeDoc({ name: 'x/G', fields: { en: { timestampValue: '2026-11-26T14:00:00.123456Z' } } }), { tecnico: 'G', en: Date.parse('2026-11-26T14:00:00.123Z') });
check('sin hora o con algo que no es un timestamp, cuenta como sin actividad', [{}, { en: { integerValue: '99' } }, { en: { timestampValue: 'x' } }].map((fields) => actividadDeDoc({ name: 'x/G', fields }).en), [0, 0, 0]);

// --- Solo los técnicos con usuario ---
const docUsuario = (tecnicoAsociado, extra = {}) => ({ name: `${BASE}/users/u-${tecnicoAsociado}`, fields: { role: { stringValue: 'TECNICO' }, tecnicoAsociado: { stringValue: tecnicoAsociado }, ...extra } });
const conUsuario = (usuarios) => conUsuarioHabilitado([tec('A')], usuarios).map((t) => t.name);
check('con un usuario TECNICO habilitado (con disabled false o sin el campo)', [conUsuario([docUsuario('A')]), conUsuario([docUsuario('A', { disabled: { booleanValue: false } })])], [['A'], ['A']]);
check('sin usuario, con el usuario de otro, deshabilitado o de otro rol: no se toca', [
  conUsuario([]), conUsuario([docUsuario('B')]), conUsuario([docUsuario('A', { disabled: { booleanValue: true } })]), conUsuario([docUsuario('A', { role: { stringValue: 'USUARIO' } })]),
], [[], [], [], []]);
check('basta con que uno de sus usuarios esté habilitado', conUsuario([docUsuario('A', { disabled: { booleanValue: true } }), docUsuario('A')]), ['A']);

// --- Lo que escribe ---
const [cambio, asiento] = escriturasDeDesactivacion(BASE, tecnicoDeDoc(docTecnico('GERARDO')), AHORA, 'log-1');
check('el técnico: solo esos cuatro campos, y solo si no cambió desde que se leyó', cambio, {
  update: { name: `${BASE}/technicians/GERARDO`, fields: { activo: { booleanValue: false }, activoUpdatedBy: { stringValue: 'sistema' }, activoUpdatedByRole: { stringValue: 'SISTEMA' }, activoUpdatedAt: { integerValue: String(AHORA) } } },
  updateMask: { fieldPaths: ['activo', 'activoUpdatedBy', 'activoUpdatedByRole', 'activoUpdatedAt'] },
  currentDocument: { updateTime: '2026-11-26T10:00:00.000001Z' },
});
check('el asiento es un documento nuevo del registro', [asiento.update.name, asiento.currentDocument], [`${BASE}/technicianLog/log-1`, { exists: false }]);
const valores = Object.fromEntries(Object.entries(asiento.update.fields).map(([k, v]) => [k, v.integerValue !== undefined ? Number(v.integerValue) : Object.values(v)[0]]));
check('con los mismos campos que escribe la app y el día de Caracas', [valores, Object.keys(valores)], [
  { tecnicoId: 'GERARDO', tecnico: 'GERARDO', activo: false, en: AHORA, dia: '2026-11-26', por: 'sistema', rol: 'SISTEMA' },
  Object.keys(eventoActivacion({ tecnicoId: 'G', tecnico: 'G', activo: false }, AHORA)),
]);

// --- El cron completo, con un Firestore simulado ---
function simular({ configs, tecnicos = [], actividades = [], usuarios = tecnicos.map((t) => docUsuario(t.fields.name.stringValue)), fallaCommitDe = '', fallaAviso = false }) {
  const registro = { lecturasConfig: [], consultas: [], listados: [], commits: [], avisos: [], orden: [] };
  globalThis.fetch = async (url) => {
    registro.listados.push(url);
    // Dos páginas, para comprobar que se leen todas.
    const segunda = url.includes('pageToken=');
    const mitad = Math.ceil(actividades.length / 2);
    return { ok: true, json: async () => (segunda ? { documents: actividades.slice(mitad) } : { documents: actividades.slice(0, mitad), nextPageToken: actividades.length > 1 ? 'sig' : undefined }) };
  };
  const deps = {
    getGoogleAccessToken: async () => 'token',
    leerConfig: async (_e, _t, nombre) => { registro.lecturasConfig.push(nombre); return configs[nombre] ?? null; },
    runQuery: async (_e, _t, ...resto) => { registro.consultas.push(resto); return resto[3] === 'users' ? usuarios : tecnicos; },
    docsBase: () => 'https://fs/documents', rutaDatos: () => 'artifacts/a/public/data',
    commitFirestore: async (_e, _t, writes) => {
      if (fallaCommitDe && writes[0].update.name.endsWith(`/${fallaCommitDe}`)) throw new Error('FAILED_PRECONDITION');
      registro.commits.push(writes); registro.orden.push('commit');
    },
    avisarTecnico: async (_e, _t, ...resto) => { registro.orden.push('aviso'); if (fallaAviso) throw new Error('FCM'); registro.avisos.push(resto); },
  };
  return { registro, deps };
}
const env = { FIREBASE_PROJECT_ID: 'p' };
const consola = { log: console.log, error: console.error };
const callado = async (fn) => {
  const anotado = [];
  console.log = (...a) => anotado.push(a.join(' '));
  console.error = (...a) => anotado.push(a.join(' '));
  try { return { resultado: await fn(), anotado }; } finally { Object.assign(console, consola); }
};

{
  const { registro, deps } = simular({ configs: { inactividadTecnicos: config }, tecnicos: [docTecnico('A')] });
  await desactivarTecnicosInactivos(env, deps, Date.parse('2026-11-26T23:00:30-04:00'));
  await desactivarTecnicosInactivos(env, deps, Date.parse('2026-11-26T23:10:30-04:00'));
  check('fuera de su turno no lee nada', registro.lecturasConfig, []);
  const turnos = [];
  for (let m = 0; m < 60; m += 5) {
    registro.lecturasConfig.length = 0;
    await callado(() => desactivarTecnicosInactivos(env, deps, Date.parse(`2026-11-26T10:${String(m).padStart(2, '0')}:30-04:00`)));
    if (registro.lecturasConfig.length) turnos.push(m);
  }
  check('corre cada 15 minutos', turnos, [5, 20, 35, 50]);
}
{
  const { registro, deps } = simular({ configs: { inactividadTecnicos: config }, tecnicos: [docTecnico('A')] });
  await desactivarTecnicosInactivos(env, deps, caracas('2026-11-26T10:05:30'));
  check('en horario laboral el Worker solo lee la configuración', [registro.lecturasConfig, registro.consultas.length, registro.commits.length], [['inactividadTecnicos'], 0, 0]);
}
for (const [nombre, configs] of [['sin configurar', {}], ['apagada', { inactividadTecnicos: { ...config, activa: false } }]]) {
  const { registro, deps } = simular({ configs, tecnicos: [docTecnico('A')] });
  await desactivarTecnicosInactivos(env, deps, AHORA);
  check(`función ${nombre}: una sola lectura y nada más`, [registro.lecturasConfig, registro.consultas.length, registro.listados.length, registro.commits.length], [['inactividadTecnicos'], 0, 0, 0]);
}
{
  const { registro, deps } = simular({ configs: { inactividadTecnicos: config, app: { pausarAutomaticas: true } }, tecnicos: [docTecnico('A')] });
  await desactivarTecnicosInactivos(env, deps, AHORA);
  check('pausadas las automáticas: no consulta ni escribe', [registro.lecturasConfig, registro.consultas.length, registro.commits.length], [['inactividadTecnicos', 'app'], 0, 0]);
}
{
  const { registro, deps } = simular({
    configs: { inactividadTecnicos: config },
    tecnicos: [docTecnico('A'), docTecnico('B'), docTecnico('C'), docTecnico('D')],
    actividades: [docActividad('A', AHORA - 500 * MIN), docActividad('D', AHORA - MIN)],
    fallaCommitDe: 'B',
  });
  const { resultado, anotado } = await callado(() => desactivarTecnicosInactivos(env, deps, AHORA));
  check('consulta los técnicos activos y, habiendo vencidos, los usuarios TECNICO (una sola vez)', registro.consultas, [['activo', 'EQUAL', { booleanValue: true }, 'technicians'], ['role', 'EQUAL', { stringValue: 'TECNICO' }, 'users']]);
  check('lee todas las páginas de actividad (D usó la app hace un minuto y se queda activo)', [registro.listados.length, registro.listados[0].startsWith('https://fs/documents/artifacts/a/public/data/actividadTecnicos?')], [2, true]);
  check('un commit por técnico, y el que cambió mientras tanto no frena a los demás', [resultado.desactivados, registro.commits.length, registro.commits.every((w) => w.length === 2)], [['A', 'C'], 2, true]);
  check('cada asiento del registro es un documento distinto', new Set(registro.commits.map((w) => w[1].update.name)).size, 2);
  check('avisa solo a los desactivados, después de todos los cambios', [registro.avisos.map((a) => a[0]), registro.orden], [['A', 'C'], ['commit', 'commit', 'aviso', 'aviso']]);
  check('el aviso dice el tiempo configurado', registro.avisos[0].slice(1, 3), ['Quedaste inactivo', 'Pasaron 2 h sin usar la app fuera del horario laboral. Para recibir órdenes, actívate de nuevo.']);
  check('una línea en la consola por cada desactivado', anotado.filter((l) => l.includes('marcado como inactivo')).length, 2);
}
{
  const { registro, deps } = simular({ configs: { inactividadTecnicos: config }, tecnicos: [docTecnico('A')], actividades: [docActividad('A', AHORA - MIN)] });
  await desactivarTecnicosInactivos(env, deps, AHORA);
  check('sin nadie vencido no consulta los usuarios', [registro.consultas.map((c) => c[3]), registro.commits.length], [['technicians'], 0]);
}
{
  const { registro, deps } = simular({
    configs: { inactividadTecnicos: config }, tecnicos: [docTecnico('A'), docTecnico('SINUSUARIO'), docTecnico('DESHABILITADO')],
    usuarios: [docUsuario('A'), docUsuario('DESHABILITADO', { disabled: { booleanValue: true } })],
  });
  const { resultado } = await callado(() => desactivarTecnicosInactivos(env, deps, AHORA));
  check('solo desactiva y avisa al que tiene un usuario habilitado', [resultado.desactivados, registro.commits.length, registro.avisos.map((a) => a[0])], [['A'], 1, ['A']]);
}
{
  const { deps } = simular({ configs: { inactividadTecnicos: config }, tecnicos: [docTecnico('A')], fallaAviso: true });
  const { resultado } = await callado(() => desactivarTecnicosInactivos(env, deps, AHORA));
  check('si el aviso falla, el cron no falla', resultado.desactivados, ['A']);
}

// --- Conectado al cron y a la app ---
const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
check('el interruptor y su script anotan cuándo cambió config/app', [leer('../src/utils/interruptorRemoto.js').includes('actualizadoEn: ahora'), leer('./control-remoto.mjs').includes('actualizadoEn: Date.now()')], [true, true]);
check('el cron del Worker lo corre', leer('../cf-worker/src/index.js').includes('desactivarTecnicosInactivos(env, depsInactividad, event.scheduledTime)'), true);
check('la app del técnico anota por el mecanismo de escrituras automáticas (lo frena el interruptor remoto)', /ejecutarAutomatica\(`actividad:/.test(leer('../src/hooks/useActividadTecnico.js')), true);
check('la hora de la actividad la pone el servidor, no el teléfono', leer('../src/hooks/useActividadTecnico.js').includes('{ tecnico, en: serverTimestamp(), uid }'), true);
check('solo la monta el TECNICO', leer('../src/App.jsx').includes('useActividadTecnico({ firebaseUser, tecnico: tecnicoAsociado, activo: isTecnico })'), true);

// --- El reporte de activación ---
const eventos = [
  { tecnico: 'G', activo: true, en: AHORA - 200 * MIN, dia: '2026-11-26', por: 'gerardo', rol: 'TECNICO' },
  { ...eventoActivacion({ tecnicoId: 'G', tecnico: 'G', activo: false, por: 'sistema', rol: 'SISTEMA' }, AHORA - 60 * MIN) },
];
check('en las filas, el apagado del sistema se dice automático; lo de una persona, con su usuario', filasLogTecnico(eventos).map((f) => f.por), ['gerardo', AUTOR_INACTIVIDAD]);
check('un usuario que se llame "sistema" sigue saliendo con su usuario', filasLogTecnico([{ ...eventos[0], por: 'sistema', rol: 'ADMIN' }])[0].por, 'sistema');
check('el texto', AUTOR_INACTIVIDAD, 'Automático (inactividad)');
check('en la pantalla (movimientos)', activacionPorTecnico(eventos, {}, '', AHORA).movimientos[0].por, AUTOR_INACTIVIDAD);
check('en el CSV', csvActivacionTecnicos(eventos).includes(AUTOR_INACTIVIDAD), true);
const documento = documentoActivacion({ eventos, rango: { desde: '2026-11-01', hasta: '2026-11-30' }, tecnico: '', ahora: AHORA });
const movimientos = documento.bloques.find((b) => b.titulo?.startsWith('Movimientos'));
check('en el documento exportado (PDF y Word)', movimientos?.filas.map((f) => f[3]), [AUTOR_INACTIVIDAD, 'gerardo']);

if (failures > 0) { console.log(`\n${failures} fallaron.`); process.exit(1); }
console.log('\nTodo pasó.');
