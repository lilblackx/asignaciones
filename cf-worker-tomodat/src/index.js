import { createRemoteJWKSet, jwtVerify } from 'jose';
import { puedeActivo } from '../../src/utils/permisos.js';
import { perfilDeRest } from '../../src/utils/perfilRest.js';

// Busca las coordenadas de una NAP en Tomodat a partir de su código (ej. N10D14).
// El token de Tomodat vive solo aquí (secreto TOMODAT_TOKEN); la app nunca lo ve.
// Solo hace lecturas. Consultas:
//   POST /nap { codigo }     coordenadas de una caja NAP en Tomodat
//   POST /onu { cedula }     datos del cliente en SmartOLT (ver buscarOnus)
//   POST /onu/senal { ticketId }  potencia óptica de la ONU del cliente de esa orden y la mediana de su NAP
// El token de SmartOLT vive aquí también (secreto SMARTOLT_API_KEY).
//
// Descargar el catálogo completo de Tomodat es lento, así que las consultas
// nunca esperan esa descarga si hay una copia guardada:
//   - Un cron (ver wrangler.toml) la renueva cada pocos minutos y la guarda en KV
//     (binding CATALOGO), compartida por todas las instancias del Worker.
//   - Cada consulta lee de memoria o de KV. Si la copia está vencida, se responde
//     igual con ella y se renueva por detrás (stale-while-revalidate).
//   - Si Tomodat falla, se sigue sirviendo la última copia: las coordenadas de
//     una NAP casi nunca cambian.
//   - Solo la primera vez (sin ninguna copia) la consulta espera a Tomodat.
// Sin el binding CATALOGO funciona igual, pero la copia vive solo en memoria.

const FIREBASE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const CATALOGO_TTL_MS = 15 * 60 * 1000; // pasado este tiempo la copia se renueva por detrás
const CATALOGO_KV_KEY = 'catalogo';
const CATALOGO_KV_EXPIRA_S = 7 * 24 * 60 * 60;
const REINTENTO_TRAS_FALLO_MS = 60 * 1000;
const MAX_RESULTADOS = 10;

let cachedFirebaseJwks = null;
let catalogo = null; // { puntos, actualizadoEn }
let catalogoEnCurso = null;
let proximoIntento = 0; // tras un fallo de Tomodat, no insistir en cada consulta

function corsHeaders(env, origin) {
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim());
  const allowOrigin = allowed.includes(origin) ? origin : allowed[0] || '';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    Vary: 'Origin',
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}

async function verifyIdToken(idToken, projectId) {
  if (!cachedFirebaseJwks) cachedFirebaseJwks = createRemoteJWKSet(new URL(FIREBASE_JWKS_URL));
  const { payload } = await jwtVerify(idToken, cachedFirebaseJwks, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
  });
  if (!payload.sub) throw new Error('Token sin sub');
  return payload;
}

// Un token válido de Firebase no basta: cualquiera puede crear una cuenta de Auth
// con la apiKey pública. Solo cuenta quien tiene perfil en "users" y no está
// deshabilitado. El perfil se lee con el propio token del usuario (las reglas le
// dejan leer el suyo), así este Worker no necesita una cuenta de servicio.
// Devuelve el perfil, o null si no es un usuario activo de la app.
const PERFIL_CACHE_MS = 60 * 1000;
const perfiles = new Map(); // uid -> { perfil, hasta }

async function perfilActivo(env, uid, idToken) {
  const enCache = perfiles.get(uid);
  if (enCache && enCache.hasta > Date.now()) return enCache.perfil;
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/artifacts/${env.APP_ID}/public/data/users/${encodeURIComponent(uid)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${idToken}` } });
  if (!res.ok && res.status !== 403 && res.status !== 404) throw new Error(`Firestore respondió ${res.status}`);
  const leido = res.ok ? perfilDeRest(await res.json()) : null;
  const perfil = leido && !leido.disabled && leido.role ? leido : null;
  perfiles.set(uid, { perfil, hasta: Date.now() + PERFIL_CACHE_MS });
  return perfil;
}

// Mayúsculas y solo letras/dígitos: "NAP O07D05-2" -> "NAPO07D052".
const normalizar = (texto) => String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function descargarCatalogo(env) {
  const [lat, lng] = (env.TOMODAT_CENTRO || '').split(',').map((s) => s.trim());
  const url = `${env.TOMODAT_BASE_URL}/access_points/${lat}/${lng}/${env.TOMODAT_RADIO}`;
  const res = await fetch(url, { headers: { Authorization: env.TOMODAT_TOKEN } });
  if (!res.ok) throw new Error(`Tomodat respondió ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error(`Tomodat: ${data?.message || 'respuesta inesperada'}`);
  const tipos = (env.TOMODAT_TIPOS || '3,8').split(',').map((s) => Number(s.trim()));
  return data
    .filter((p) => tipos.includes(Number(p.access_point_type_id)) && p.dot)
    .map((p) => ({
      nombre: String(p.name || ''),
      clave: normalizar(p.name),
      tipo: Number(p.access_point_type_id),
      lat: Number(p.dot.lat),
      lng: Number(p.dot.lng),
    }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
}

// Una sola descarga a la vez: las consultas simultáneas comparten la misma.
// Guarda el resultado en memoria y en KV.
function refrescarCatalogo(env) {
  if (!catalogoEnCurso) {
    catalogoEnCurso = descargarCatalogo(env)
      .then(async (puntos) => {
        catalogo = { puntos, actualizadoEn: Date.now() };
        if (env.CATALOGO) {
          await env.CATALOGO.put(CATALOGO_KV_KEY, JSON.stringify(catalogo), { expirationTtl: CATALOGO_KV_EXPIRA_S })
            .catch((err) => console.error('No se pudo guardar el catálogo en KV:', err));
        }
        return puntos;
      })
      .catch((err) => { proximoIntento = Date.now() + REINTENTO_TRAS_FALLO_MS; throw err; })
      .finally(() => { catalogoEnCurso = null; });
  }
  return catalogoEnCurso;
}

async function leerCatalogoKv(env) {
  if (!env.CATALOGO) return null;
  try {
    const guardado = await env.CATALOGO.get(CATALOGO_KV_KEY, { type: 'json', cacheTtl: 60 });
    return Array.isArray(guardado?.puntos) ? guardado : null;
  } catch (err) {
    console.error('No se pudo leer el catálogo de KV:', err);
    return null;
  }
}

async function getCatalogo(env, ctx) {
  const ahora = Date.now();
  const copia = catalogo || await leerCatalogoKv(env);
  if (copia) {
    catalogo = copia;
    if (ahora - copia.actualizadoEn > CATALOGO_TTL_MS && ahora >= proximoIntento) {
      const renovacion = refrescarCatalogo(env).catch((err) => console.error('No se pudo renovar el catálogo:', err));
      ctx?.waitUntil?.(renovacion);
    }
    return copia.puntos;
  }
  return refrescarCatalogo(env);
}

// Primero coincidencia exacta ("N10D14" o "NAP N10D14"; el "-2" cuenta como parte
// del nombre). Si no hay ninguna, nombres que contengan el código ("MDT ALTOS
// III (O02B29)"). Dentro de cada grupo, las cajas tipo 3 (NAP) van primero.
function buscar(puntos, codigo) {
  const q = normalizar(codigo);
  const exactos = puntos.filter((p) => p.clave === q || p.clave === `NAP${q}`);
  const lista = exactos.length > 0 ? exactos : puntos.filter((p) => p.clave.includes(q));
  return lista
    .sort((a, b) => (a.tipo === 3 ? 0 : 1) - (b.tipo === 3 ? 0 : 1))
    .slice(0, MAX_RESULTADOS)
    .map(({ nombre, tipo, lat, lng }) => ({ nombre, tipo, lat, lng }));
}

// ---------------------------------------------------------------------------
// SmartOLT: datos del cliente a partir de su cédula, para autocompletar la
// orden al crearla. Usa get_all_onus_details paginado y filtrado por nombre
// (coincidencia parcial): cuenta contra el presupuesto general de la API, no
// contra el export completo (15/hora). Cada búsqueda son 1 o 2 llamadas.
// ---------------------------------------------------------------------------

// Solo lo que necesita una orden nueva (nada de estado, señal ni datos de red).
const CAMPOS_ONU = 'unique_external_id,name,address,zone_name,olt_name,odb_name,odb_port,latitude,longitude,contact,sn,authorization_date';
// Para consultar la potencia: el mismo cliente más los valores de señal (dBm) y su calidad.
const CAMPOS_SENAL = 'unique_external_id,name,address,zone_name,status,signal,signal_1310,signal_1490,sn,authorization_date,odb_name,olt_name';
const MAX_ONUS = 10;
const SMARTOLT_TIMEOUT_MS = 20000;

// SmartOLT a veces tarda muchos segundos. Si la app corta la espera y reintenta, la
// segunda consulta se une a la que sigue en curso (o usa su resultado, guardado un
// momento) en vez de empezar de cero. Solo se guardan resultados exitosos.
const ONUS_CACHE_MS = 2 * 60 * 1000;
const onusPorCedula = new Map(); // dígitos -> { promesa, hasta }

function buscarOnusCompartido(env, digitos, ctx) {
  const ahora = Date.now();
  const previo = onusPorCedula.get(digitos);
  if (previo && previo.hasta > ahora) return previo.promesa;
  const entrada = { promesa: null, hasta: ahora + SMARTOLT_TIMEOUT_MS * 3 };
  entrada.promesa = buscarOnus(env, digitos).then(
    (resultados) => { entrada.hasta = Date.now() + ONUS_CACHE_MS; return resultados; },
    (err) => { if (onusPorCedula.get(digitos) === entrada) onusPorCedula.delete(digitos); throw err; },
  );
  onusPorCedula.set(digitos, entrada);
  if (onusPorCedula.size > 200) {
    for (const [clave, e] of onusPorCedula) if (e.hasta <= ahora) onusPorCedula.delete(clave);
  }
  ctx?.waitUntil?.(entrada.promesa.catch(() => {}));
  return entrada.promesa;
}

const soloDigitos = (texto) => String(texto || '').replace(/\D/g, '');

// ¿El texto contiene ese documento completo (no como parte de un número más largo)?
// Tolera los puntos de miles: "V-12.345.678" contiene 12345678.
export function contieneDocumento(texto, digitos) {
  if (!digitos) return false;
  const plano = String(texto || '').replace(/(?<=\d)\.(?=\d{3}(\D|$))/g, '');
  return new RegExp(`(?<!\\d)${digitos}(?!\\d)`).test(plano);
}

const textoONulo = (v) => {
  const t = String(v ?? '').trim();
  return t === '' ? null : t;
};

// Puerto de la caja NAP (splitter) donde está el cliente, como número ("3"); null si SmartOLT no lo tiene
// o no trae un número mayor a 0.
export function puertoDeOdb(valor) {
  const m = String(valor ?? '').match(/\d{1,3}/);
  return m && Number(m[0]) > 0 ? String(Number(m[0])) : null;
}

// Respuesta de SmartOLT -> los datos para crear la orden. `zona` e `idExterno` solo
// sirven para distinguir entre varias ONU del mismo cliente. `olt` es el nombre de la OLT de la que depende ("JMTV CONEXIONES").
export function mapearOnu(o) {
  const lat = o.latitude === null || o.latitude === '' ? NaN : Number(o.latitude);
  const lng = o.longitude === null || o.longitude === '' ? NaN : Number(o.longitude);
  const coordenadasUtiles = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  return {
    idExterno: textoONulo(o.unique_external_id),
    nombre: textoONulo(o.name),
    direccion: textoONulo(o.address),
    telefono: textoONulo(o.contact),
    nap: textoONulo(o.odb_name),
    puerto: puertoDeOdb(o.odb_port),
    zona: textoONulo(o.zone_name),
    olt: textoONulo(o.olt_name),
    serial: textoONulo(o.sn),
    autorizado: textoONulo(o.authorization_date),
    latitud: coordenadasUtiles ? lat : null,
    longitud: coordenadasUtiles ? lng : null,
  };
}

// Respuesta de SmartOLT -> potencia de la ONU. `senal1310` y `senal1490` son los dBm
// tal como los guarda SmartOLT (texto, ej. "-19.45"); `calidad` es su clasificación
// ("Very good", "Warning", "Critical"...). La señal de SmartOLT es la última que midió
// la OLT, no una medición en este instante: con la ONU fuera de línea SmartOLT sigue
// devolviendo el último valor guardado, aunque su pantalla muestre "-". Por eso se envía
// también `estado` ("Online", "Offline", "Power fail", "LOS"...).
export function mapearSenal(o) {
  return {
    idExterno: textoONulo(o.unique_external_id),
    nombre: textoONulo(o.name),
    direccion: textoONulo(o.address),
    zona: textoONulo(o.zone_name),
    estado: textoONulo(o.status),
    senal1310: textoONulo(o.signal_1310),
    senal1490: textoONulo(o.signal_1490),
    calidad: textoONulo(o.signal),
    serial: textoONulo(o.sn),
    autorizado: textoONulo(o.authorization_date),
  };
}

// El listado de SmartOLT guarda la ÚLTIMA señal que midió la OLT, no la de este instante: tras una reparación (drop atenuado, conector,
// recableado) puede seguir mostrando la de antes por un buen rato. Su consulta de señal en vivo (la que usa su pantalla de detalle) trae la
// real y las dos juntas, aunque de vez en cuando responde "-" en ambas. Por eso, con la ONU en línea, SIEMPRE se pide en vivo y manda esa; el
// listado solo sirve de respaldo si la consulta en vivo falla o no trae el dato (y, además, a veces le falta el 1490).
const tieneNumero = (v) => /\d/.test(String(v ?? ''));
const estaEnLinea = (estado) => !String(estado ?? '').trim() || /^online$/i.test(String(estado).trim());
const numeroDeSenal = (v) => String(v ?? '').match(/-?\d+(?:[.,]\d+)?/)?.[0] ?? null; // "-33.01 dBm" -> "-33.01"; "-" -> null
const REINTENTOS_SENAL_EN_VIVO = 3;
const PAUSA_REINTENTO_MS = 700;

// SmartOLT admite 10 llamadas por segundo y bloquea ráfagas de más de 15. Las de señal en vivo (con sus reintentos) salen separadas: como mucho unas 7 por segundo,
// sin importar cuántos equipos tenga el cliente. El turno se comparte entre las consultas que atiende la misma instancia del Worker (no hay un contador común a todas).
const INTERVALO_EN_VIVO_MS = 150;
let proximoTurno = 0;
async function esperarTurno(intervalo) {
  const ahora = Date.now();
  const turno = Math.max(ahora, proximoTurno);
  proximoTurno = turno + intervalo;
  if (turno > ahora) await new Promise((r) => setTimeout(r, turno - ahora));
}

// Fallos lentos: Cloudflare no logró que SmartOLT contestara (522, 524) o se agotó nuestra espera. Repetirlos haría esperar otro tanto, así que no se repiten aquí
// y a la app le llegan como 504 (ella solo repite los 502, ver src/lib/integraciones.js).
const FALLOS_LENTOS = [522, 524];
const esFalloLento = (err) => err?.lento === true || err?.name === 'TimeoutError';
export const estadoParaApp = (err) => (esFalloLento(err) ? 504 : 502);

// Registro de los fallos (los guarda Workers Logs, ver wrangler.toml): qué consulta, qué código y cuánto tardó. Nunca la dirección consultada (lleva la cédula o el
// identificador del cliente), la llave ni lo que respondió SmartOLT; de un mensaje de error se tapan los números largos.
const sinDatos = (texto) => String(texto || '').replace(/\d+(?:\.\d{3})+|\d{5,}/g, '#').slice(0, 200);
const anotarFallo = (datos) => console.error(JSON.stringify({ servicio: 'smartolt', ...datos }));

async function pedirSmartOlt(env, ruta, consulta, espera = SMARTOLT_TIMEOUT_MS) {
  const inicio = Date.now();
  try {
    const res = await fetch(`${env.SMARTOLT_BASE_URL}${ruta}`, {
      headers: { 'X-Token': env.SMARTOLT_API_KEY },
      signal: AbortSignal.timeout(espera),
    });
    if (!res.ok) anotarFallo({ consulta, codigo: res.status, ms: Date.now() - inicio, ray: res.headers?.get('cf-ray') || undefined });
    return res;
  } catch (err) {
    anotarFallo({ consulta, error: err.name, ms: Date.now() - inicio });
    throw err;
  }
}

async function senalEnVivo(env, idExterno) {
  const res = await pedirSmartOlt(env, `/api/onu/get_onu_signal/${encodeURIComponent(idExterno)}`, 'senal-en-vivo');
  if (!res.ok) throw Object.assign(new Error(`SmartOLT respondió ${res.status}`), { lento: FALLOS_LENTOS.includes(res.status), limitado: res.status === 429 });
  const d = await res.json();
  if (d?.status === false) throw new Error(`SmartOLT: ${d?.error || 'respuesta inesperada'}`);
  return { senal1310: numeroDeSenal(d.onu_signal_1310), senal1490: numeroDeSenal(d.onu_signal_1490) };
}

// Pone la señal en vivo de una ONU en línea. Cada valor que SmartOLT entregue en vivo reemplaza al del listado; el que no entregue se queda como estaba y se
// anota en `noEnVivo` (['senal1310', 'senal1490']) para que la app avise de que ese número no es de este momento. Reintenta (hasta 3 veces) mientras en vivo falte alguno.
// `corte` lo comparten los equipos de una misma consulta: ante un límite (429) o un fallo lento no se insiste ni se sigue con los demás. Con 429, además, `limitado: true`.
export async function completarSenal(env, onu, { pausa = PAUSA_REINTENTO_MS, intervalo = INTERVALO_EN_VIVO_MS, corte = {} } = {}) {
  // Fuera de línea no hay señal en vivo que pedir: la app ya lo avisa con el estado.
  if (!estaEnLinea(onu.estado)) return onu;
  let actual = onu;
  const sinVivo = new Set(['senal1310', 'senal1490']);
  for (let intento = 0; onu.idExterno && intento < REINTENTOS_SENAL_EN_VIVO; intento++) {
    if (intento > 0 && pausa) await new Promise((r) => setTimeout(r, pausa));
    if (corte.motivo) break;
    await esperarTurno(intervalo);
    if (corte.motivo) break;
    try {
      const vivo = await senalEnVivo(env, onu.idExterno);
      for (const clave of ['senal1310', 'senal1490']) {
        if (!tieneNumero(vivo[clave])) continue;
        actual = { ...actual, [clave]: vivo[clave] };
        sinVivo.delete(clave);
      }
      if (sinVivo.size === 0) break;
    } catch (err) {
      console.error('No se pudo leer la señal en vivo de SmartOLT:', sinDatos(err.message));
      if (err.limitado) corte.motivo = 'limite';
      else if (esFalloLento(err)) corte.motivo = 'lento';
    }
  }
  // Solo se marca lo que sí trae un número (el del listado): un valor vacío la app ya lo muestra como no reportado.
  const noEnVivo = [...sinVivo].filter((clave) => tieneNumero(actual[clave]));
  if (noEnVivo.length === 0) return actual;
  return { ...actual, noEnVivo, ...(corte.motivo === 'limite' ? { limitado: true } : {}) };
}

// La señal de todos los equipos del cliente, con las llamadas separadas (ver esperarTurno) y un mismo corte para todos.
export function completarSenales(env, onus, opciones = {}) {
  const corte = {};
  return Promise.all(onus.map((onu) => completarSenal(env, onu, { ...opciones, corte })));
}

// Comparación con la NAP: la mediana de la señal de los demás clientes en línea de la misma NAP y OLT. Es una sola llamada y usa la señal guardada de cada vecino
// (pedirla en vivo serían ráfagas). De los vecinos solo sale la mediana, nada que identifique a otro cliente. Es un dato extra: si falla, la consulta sigue sin él.
const CAMPOS_VECINOS = 'unique_external_id,status,signal_1310,signal_1490,odb_name,olt_name';
const MIN_VECINOS = 3;
const NAP_TIMEOUT_MS = 5000;
const mismoTexto = (a, b) => String(a ?? '').trim().toUpperCase() === String(b ?? '').trim().toUpperCase();

export function resumirVecinos(onus, { nap, olt, propias }) {
  const vecinos = onus.filter((o) => mismoTexto(o.odb_name, nap) && mismoTexto(o.olt_name, olt) && !propias.has(o.unique_external_id) && mismoTexto(o.status, 'online'));
  const mediana = (campo) => {
    const valores = vecinos.map((o) => numeroDeSenal(o[campo])).filter((v) => v !== null).map((v) => Number(v.replace(',', '.'))).sort((a, b) => a - b);
    if (valores.length < MIN_VECINOS) return null;
    const medio = Math.floor(valores.length / 2);
    return Math.round((valores.length % 2 ? valores[medio] : (valores[medio - 1] + valores[medio]) / 2) * 100) / 100;
  };
  const resumen = { senal1310: mediana('signal_1310'), senal1490: mediana('signal_1490') };
  return resumen.senal1310 === null && resumen.senal1490 === null ? null : resumen;
}

async function pedirResumenNap(env, { nap, olt }, propias, intervalo) {
  try {
    await esperarTurno(intervalo);
    const params = new URLSearchParams({ page: '1', page_size: '100', fields: CAMPOS_VECINOS, odb: nap });
    const res = await pedirSmartOlt(env, `/api/onu/get_all_onus_details?${params}`, 'comparar-nap', NAP_TIMEOUT_MS);
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.onus) ? resumirVecinos(data.onus, { nap, olt, propias }) : null;
  } catch (err) {
    console.error('No se pudo comparar con la NAP:', err.name);
    return null;
  }
}

// La señal de los equipos del cliente y, en los que están en línea y tienen NAP, el resumen de sus vecinos (`resumenNap`).
export async function senalDeCliente(env, cedula, opciones = {}) {
  const onus = await buscarOnus(env, cedula, CAMPOS_SENAL, (o) => ({ ...mapearSenal(o), nap: textoONulo(o.odb_name), olt: textoONulo(o.olt_name) }));
  const propias = new Set(onus.map((o) => o.idExterno));
  const porNap = new Map(); // varios equipos del cliente en la misma NAP: una sola llamada
  const resumenDe = (onu) => {
    if (!onu.nap || !estaEnLinea(onu.estado)) return null;
    const clave = `${onu.olt}|${onu.nap}`.toUpperCase();
    if (!porNap.has(clave)) porNap.set(clave, pedirResumenNap(env, onu, propias, opciones.intervalo ?? INTERVALO_EN_VIVO_MS));
    return porNap.get(clave);
  };
  const [completas, resumenes] = await Promise.all([completarSenales(env, onus, opciones), Promise.all(onus.map(resumenDe))]);
  return completas.map((completa, i) => {
    const onu = { ...completa, ...(resumenes[i] ? { resumenNap: resumenes[i] } : {}) };
    delete onu.nap;
    delete onu.olt;
    return onu;
  });
}

// Si SmartOLT limita las consultas (429), espera lo que pide y reintenta una vez: crear órdenes seguidas
// (o varias personas buscando a la vez) puede topar con el límite por unos segundos.
const ESPERA_MAX_429_MS = 6000;
const ESPERA_429_POR_DEFECTO_MS = 2000;
// Los fallos de pasarela que llegan al instante (502, 503, 504) suelen ser un tropiezo de un momento: se reintenta una vez. Los lentos (ver FALLOS_LENTOS) no.
const FALLOS_RAPIDOS = [502, 503, 504];
const PAUSA_FALLO_RAPIDO_MS = 1000;

// Un problema de SmartOLT ya explicado en palabras claras: se muestra tal cual, sin el prefijo "No se pudo consultar SmartOLT:".
export class ErrorSmartOlt extends Error {}
const mensajeParaApp = (err) => (err instanceof ErrorSmartOlt ? err.message
  : `No se pudo consultar SmartOLT: ${err.name === 'TimeoutError' ? 'SmartOLT tardó demasiado en responder' : err.message}`);

const pedirOnus = (env, params) => pedirSmartOlt(env, `/api/onu/get_all_onus_details?${params}`, 'buscar-cliente');

async function consultarOnus(env, filtro, valor, campos = CAMPOS_ONU) {
  const params = new URLSearchParams({ page: '1', page_size: '25', fields: campos, [filtro]: valor });
  let res = await pedirOnus(env, params);
  if (res.status === 429) {
    const segundos = Number(res.headers.get('Retry-After'));
    const espera = Number.isFinite(segundos) && segundos > 0 ? segundos * 1000 : ESPERA_429_POR_DEFECTO_MS;
    if (espera <= ESPERA_MAX_429_MS) {
      await new Promise((r) => setTimeout(r, espera));
      res = await pedirOnus(env, params);
    }
  }
  if (FALLOS_RAPIDOS.includes(res.status)) {
    await new Promise((r) => setTimeout(r, PAUSA_FALLO_RAPIDO_MS));
    res = await pedirOnus(env, params);
  }
  if (res.status === 429) throw new ErrorSmartOlt(`SmartOLT limitó las consultas; reintenta en ${res.headers.get('Retry-After') || 'unos'} s.`);
  if (res.status >= 500) throw Object.assign(new ErrorSmartOlt(`SmartOLT no está respondiendo en este momento (error ${res.status}). Intenta en unos minutos.`), { lento: FALLOS_LENTOS.includes(res.status) });
  if (!res.ok) throw new Error(`SmartOLT respondió ${res.status}`);
  const data = await res.json();
  if (data?.status === false || !Array.isArray(data?.onus)) throw new Error(`SmartOLT: ${data?.error || 'respuesta inesperada'}`);
  return data.onus;
}

// 12345678 -> "12.345.678": así guarda SmartOLT la cédula al final del nombre.
export const conPuntosDeMiles = (digitos) => String(digitos).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// Busca por nombre (con puntos de miles, como lo guardan; luego sin ellos) y, si no
// hay coincidencia, por ID externo. Solo se devuelven las ONU que de verdad traen
// esa cédula (la búsqueda de SmartOLT es parcial y "1234567" también aparece dentro
// de "91234567"). Normalmente es una sola llamada.
export async function buscarOnus(env, cedula, campos = CAMPOS_ONU, mapear = mapearOnu) {
  const digitos = soloDigitos(cedula);
  const intentos = [
    ['name', conPuntosDeMiles(digitos), 'name'],
    ['name', digitos, 'name'],
    ['external_id', digitos, 'unique_external_id'],
  ];
  for (const [filtro, valor, campo] of intentos) {
    const exactas = (await consultarOnus(env, filtro, valor, campos)).filter((o) => contieneDocumento(o[campo], digitos));
    // Primero los autorizados más recientemente: si un cliente pasa de MAX_ONUS, el equipo nuevo no se queda fuera.
    if (exactas.length > 0) return [...exactas].sort((a, b) => String(b.authorization_date || '').localeCompare(String(a.authorization_date || ''))).slice(0, MAX_ONUS).map(mapear);
  }
  return [];
}

function responderFallo(err, ruta, headers) {
  const estado = estadoParaApp(err);
  anotarFallo({ ruta, respuesta: estado, error: err.name, detalle: sinDatos(err.message) });
  return new Response(mensajeParaApp(err), { status: estado, headers });
}

async function handleOnu(request, env, headers, ctx) {
  if (!env.SMARTOLT_API_KEY || !env.SMARTOLT_BASE_URL) {
    return new Response('SmartOLT no está configurado en el Worker.', { status: 503, headers });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response('JSON inválido', { status: 400, headers });
  }
  const digitos = soloDigitos(body?.cedula);
  if (digitos.length < 6 || digitos.length > 12) {
    return new Response('cedula debe tener entre 6 y 12 dígitos.', { status: 400, headers });
  }
  try {
    return json({ resultados: await buscarOnusCompartido(env, digitos, ctx) }, 200, headers);
  } catch (err) {
    return responderFallo(err, '/onu', headers);
  }
}

// Cédula de la orden, leída con el propio token del usuario: las reglas de Firestore
// dejan a cada técnico leer solo sus órdenes, así que no puede consultar la señal de
// clientes ajenos. Devuelve null si no puede leerla.
async function cedulaDeOrden(env, ticketId, idToken) {
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(String(ticketId || ''))) return null;
  const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/artifacts/${env.APP_ID}/public/data/tickets/${ticketId}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${idToken}` } });
  if (res.status === 403 || res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore respondió ${res.status}`);
  const doc = await res.json();
  return soloDigitos(doc.fields?.cedula?.stringValue);
}

async function handleSenal(request, env, headers, idToken) {
  if (!env.SMARTOLT_API_KEY || !env.SMARTOLT_BASE_URL) {
    return new Response('SmartOLT no está configurado en el Worker.', { status: 503, headers });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return new Response('JSON inválido', { status: 400, headers });
  }
  try {
    const digitos = await cedulaDeOrden(env, body?.ticketId, idToken);
    if (digitos === null) return new Response('No tienes acceso a esa orden.', { status: 403, headers });
    if (digitos.length < 6 || digitos.length > 12) {
      return new Response('La orden no tiene una cédula válida para consultar.', { status: 400, headers });
    }
    return json({ resultados: await senalDeCliente(env, digitos) }, 200, headers);
  } catch (err) {
    return responderFallo(err, '/onu/senal', headers);
  }
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const headers = corsHeaders(env, origin);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405, headers });

    const authHeader = request.headers.get('Authorization') || '';
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (!idToken) return new Response('Falta Authorization Bearer', { status: 401, headers });
    let payload;
    try {
      payload = await verifyIdToken(idToken, env.FIREBASE_PROJECT_ID);
    } catch (err) {
      return new Response(`Token inválido: ${err.message}`, { status: 401, headers });
    }

    let perfil;
    try {
      perfil = await perfilActivo(env, payload.sub, idToken);
    } catch (err) {
      console.error('No se pudo verificar el perfil:', err);
      return new Response('No se pudo verificar el usuario.', { status: 502, headers });
    }
    const rol = perfil?.role || null;
    if (!rol) return new Response('Usuario sin acceso a la app.', { status: 403, headers });

    const { pathname } = new URL(request.url);
    // Los datos del cliente (SmartOLT) solo los usa quien crea órdenes.
    if (pathname === '/onu') {
      if (!puedeActivo(perfil, 'clientes.consultar')) return new Response('Sin permiso para consultar clientes.', { status: 403, headers });
      return handleOnu(request, env, headers, ctx);
    }
    // La potencia la consulta el técnico de su propia orden (ver cedulaDeOrden).
    if (pathname === '/onu/senal') return handleSenal(request, env, headers, idToken);
    if (pathname !== '/nap') return new Response('Not Found', { status: 404, headers });

    let body;
    try {
      body = await request.json();
    } catch {
      return new Response('JSON inválido', { status: 400, headers });
    }
    const codigo = normalizar(body?.codigo);
    // Un código corto coincidiría con demasiadas cajas.
    if (codigo.length < 5 || codigo.length > 20) {
      return new Response('codigo debe tener entre 5 y 20 caracteres (ej. N10D14).', { status: 400, headers });
    }

    try {
      const puntos = await getCatalogo(env, ctx);
      return json({ resultados: buscar(puntos, codigo) }, 200, headers);
    } catch (err) {
      console.error(err);
      return new Response(`No se pudo consultar Tomodat: ${err.message}`, { status: 502, headers });
    }
  },

  // Cron: mantiene el catálogo fresco para que ninguna consulta espere a Tomodat.
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(refrescarCatalogo(env).catch((err) => console.error('Cron: no se pudo renovar el catálogo:', err)));
  },
};

export { buscar, normalizar, getCatalogo };
