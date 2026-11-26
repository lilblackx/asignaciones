// Técnicos inactivos automáticamente (ver src/utils/inactividadTecnicos.js): con la función encendida en Configuración, el técnico activo que pasa el
// tiempo configurado sin usar la app queda inactivo (deja de recibir el turno), con su asiento en technicianLog y un aviso push. Él puede volver a activarse.
// La última vez que usó la app la anota su teléfono en actividadTecnicos/{TECNICO} (src/hooks/useActividadTecnico.js).
import { enHorarioLaboral, etiquetaTiempo, finDelUltimoTurno, leerInactividad } from '../../src/utils/inactividadTecnicos.js';
import { eventoActivacion } from '../../src/utils/logTecnico.js';
import { aValor } from './usoFirestore.js';

const MINUTOS_ENTRE_REVISIONES = 15;
// Corre en los minutos 5, 20, 35 y 50: no junto al resumen de uso ni al reintento del inventario, porque cada ejecución del cron
// tiene un tope de llamadas externas (50 en el plan gratuito).
const MINUTO_DE_TURNO = 5;
// Cuánto puede adelantarse una hora a la del Worker y seguir contando (relojes un poco corridos).
const MARGEN_FUTURO_MS = 5 * 60 * 1000;

const numero = (v) => Number(v?.integerValue ?? v?.doubleValue ?? 0) || 0;
const idDe = (documento) => String(documento.name).split('/').pop();

export const tecnicoDeDoc = (d) => ({
  id: idDe(d), docName: d.name, updateTime: d.updateTime,
  name: d.fields?.name?.stringValue || '', activo: d.fields?.activo?.booleanValue === true, activoUpdatedAt: numero(d.fields?.activoUpdatedAt),
  creadoEn: Date.parse(d.createTime) || 0,
});

// `en` es la hora que puso el servidor al recibir la anotación (un timestamp, no un número).
export const actividadDeDoc = (d) => ({ tecnico: d.fields?.tecnico?.stringValue || idDe(d), en: Date.parse(d.fields?.en?.timestampValue) || 0 });

// ¿A quiénes se les cumplió el tiempo? El reloj de cada uno arranca en lo más reciente entre su última actividad, el último cambio de su estado y el alta
// del técnico (quien se acaba de activar o de crear tiene el tiempo completo), el momento en que se encendió la función y el último cambio de config/app
// (al reanudar las escrituras automáticas nadie queda inactivo de golpe). Con la función apagada, o con las escrituras automáticas pausadas (los
// teléfonos no anotan su actividad), a nadie.
// Una hora más adelantada que el margen no cuenta (ni se recorta a ahora): `activoUpdatedAt` lo escribe el reloj del teléfono, y una fecha futura
// dejaría activo a ese técnico para siempre. Las dos que escribe el ADMIN (encendido y config/app) sí son de fiar: adelantadas se recortan a ahora,
// porque ignorarlas dejaría inactivos de golpe a los técnicos si el reloj de su computadora va adelantado.
// Contando solo fuera del horario laboral: en el turno, a nadie; y el reloj de cada uno no empieza antes de que termine el último turno.
export function tecnicosPorDesactivar({ config, configApp, tecnicos, actividades, ahora }) {
  const ajustes = leerInactividad(config);
  const { activa, minutos, activadaEn, soloFueraDeHorario } = ajustes;
  if (!activa || configApp?.pausarAutomaticas === true) return [];
  if (soloFueraDeHorario && enHorarioLaboral(ajustes, ahora)) return [];
  const finDelTurno = soloFueraDeHorario ? finDelUltimoTurno(ajustes, ahora) : 0;
  const ultimaDe = new Map(actividades.map((a) => [a.tecnico, a.en]));
  return tecnicos.filter((t) => {
    if (!t.activo || !t.name) return false;
    const creibles = [ultimaDe.get(t.name), t.activoUpdatedAt, t.creadoEn].filter((en) => en <= ahora + MARGEN_FUTURO_MS);
    const delAdmin = [activadaEn, configApp?.actualizadoEn].map((en) => Math.min(en, ahora));
    const referencia = Math.max(finDelTurno, ...[...creibles, ...delAdmin].filter(Number.isFinite));
    return ahora - referencia >= minutos * 60000;
  });
}

// Solo se apaga al técnico asociado a un usuario TECNICO habilitado: sin ese usuario nadie anota su actividad, y no se toca.
export function conUsuarioHabilitado(tecnicos, usuarios) {
  const asociados = new Set(usuarios
    .filter((u) => u.fields?.role?.stringValue === 'TECNICO' && u.fields?.disabled?.booleanValue !== true)
    .map((u) => u.fields?.tecnicoAsociado?.stringValue));
  return tecnicos.filter((t) => asociados.has(t.name));
}

// El cambio del técnico y su asiento en el registro, en un solo commit. La condición sobre `updateTime` hace que no se escriba nada si el
// técnico cambió después de leerlo (p. ej. se acaba de activar).
export function escriturasDeDesactivacion(rutaCompleta, tecnico, ahora, idLog) {
  const cambios = { activo: false, activoUpdatedBy: 'sistema', activoUpdatedByRole: 'SISTEMA', activoUpdatedAt: ahora };
  const evento = eventoActivacion({ tecnicoId: tecnico.id, tecnico: tecnico.name, activo: false, por: 'sistema', rol: 'SISTEMA' }, ahora);
  const campos = (objeto) => aValor(objeto).mapValue.fields;
  return [
    { update: { name: tecnico.docName, fields: campos(cambios) }, updateMask: { fieldPaths: Object.keys(cambios) }, currentDocument: { updateTime: tecnico.updateTime } },
    { update: { name: `${rutaCompleta}/technicianLog/${idLog}`, fields: campos(evento) }, currentDocument: { exists: false } },
  ];
}

async function leerActividades(env, deps, token) {
  const documentos = [];
  let pagina = '';
  do {
    const url = `${deps.docsBase(env)}/${deps.rutaDatos(env)}/actividadTecnicos?pageSize=300${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`No se pudo leer actividadTecnicos: ${await res.text()}`);
    const datos = await res.json();
    documentos.push(...(datos.documents || []));
    pagina = datos.nextPageToken || '';
  } while (pagina);
  return documentos.map(actividadDeDoc);
}

// Cron: cada 15 minutos (el cron corre cada 5). Con la función apagada cuesta una sola lectura.
export async function desactivarTecnicosInactivos(env, deps, ahoraMs = Date.now()) {
  const nada = { desactivados: [] };
  if ((new Date(ahoraMs).getUTCMinutes() + MINUTOS_ENTRE_REVISIONES - MINUTO_DE_TURNO) % MINUTOS_ENTRE_REVISIONES >= 5) return nada;
  const token = await deps.getGoogleAccessToken(env);
  const config = await deps.leerConfig(env, token, 'inactividadTecnicos');
  if (config?.activa !== true) return nada;
  // En el horario laboral no hay a quién desactivar: no hace falta leer nada más.
  const ajustes = leerInactividad(config);
  if (ajustes.soloFueraDeHorario && enHorarioLaboral(ajustes, ahoraMs)) return nada;
  const configApp = await deps.leerConfig(env, token, 'app');
  if (configApp?.pausarAutomaticas === true) return nada;
  const tecnicos = (await deps.runQuery(env, token, 'activo', 'EQUAL', { booleanValue: true }, 'technicians')).map(tecnicoDeDoc);
  if (tecnicos.length === 0) return nada;
  const actividades = await leerActividades(env, deps, token);
  const vencidos = tecnicosPorDesactivar({ config, configApp, tecnicos, actividades, ahora: ahoraMs });
  // Los usuarios solo se consultan cuando a alguien se le cumplió el tiempo: en la mayoría de los turnos es una llamada menos.
  if (vencidos.length === 0) return nada;
  const usuarios = await deps.runQuery(env, token, 'role', 'EQUAL', { stringValue: 'TECNICO' }, 'users');

  const rutaCompleta = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${deps.rutaDatos(env)}`;
  const tiempo = etiquetaTiempo(ajustes.minutos);
  const cuando = ajustes.soloFueraDeHorario ? ' fuera del horario laboral' : '';
  const desactivados = [];
  // Un commit por técnico: si uno cambió mientras tanto, su condición falla sin frenar a los demás.
  for (const tecnico of conUsuarioHabilitado(vencidos, usuarios)) {
    try {
      await deps.commitFirestore(env, token, escriturasDeDesactivacion(rutaCompleta, tecnico, ahoraMs, crypto.randomUUID()));
      desactivados.push(tecnico.name);
      console.log(`Técnico ${tecnico.name} marcado como inactivo: ${tiempo} sin usar la app.`);
    } catch (err) {
      console.error(`No se pudo desactivar a ${tecnico.name}:`, err);
    }
  }
  // Los avisos van después de todos los cambios: si se acaban las llamadas de la ejecución, lo que falta es un aviso y no un cambio.
  for (const nombre of desactivados) {
    await deps.avisarTecnico(env, token, nombre, 'Quedaste inactivo', `Pasaron ${tiempo} sin usar la app${cuando}. Para recibir órdenes, actívate de nuevo.`, { tipo: 'inactividad', tag: `inactividad:${nombre}` })
      .catch((err) => console.error(`No se pudo avisar a ${nombre} que quedó inactivo:`, err));
  }
  return { desactivados };
}
