// "Novedades" del administrador: lo que trae cada actualización, en palabras sencillas. Los textos no son los mensajes de los commits (muy técnicos):
// salen de novedades-redactadas.json (por código de commit) o de una línea "Novedad (Módulo): Título. Detalle." en el mensaje del commit. Un commit sin
// texto redactado (pruebas, dependencias, arreglos internos) no se muestra. vite.config.js arma /novedades.json al compilar; estas funciones puras las
// usan la compilación, el hook, la ventana y las pruebas.

// Cuántas se muestran como mucho, y de cuántos días atrás cuando el dispositivo no sabe cuál fue la última que vio (primera vez, o la última ya no está en la lista).
export const MAX_NOVEDADES = 6;
// De cuántos despliegues atrás como mucho: el actual y los dos anteriores. Cada despliegue de la app deja una etiqueta de git (despliegue-...) y la compilación marca con `d` el commit
// etiquetado (el último de su despliegue). Sin etiquetas el único tope son las MAX_NOVEDADES.
export const MAX_DESPLIEGUES = 3;
export const DIAS_SIN_REFERENCIA = 7;
const DIA_MS = 86400000;

// "Título. Detalle" -> { titulo, detalle }: el título es la primera frase.
export function partirTexto(texto) {
  const t = String(texto || '').trim();
  const corte = t.search(/\.\s+(?=[A-ZÁÉÍÓÚÑ¿"'«(])/);
  const titulo = (corte > 0 ? t.slice(0, corte) : t).replace(/\.$/, '').trim();
  return { titulo, detalle: corte > 0 ? t.slice(corte + 1).trim() : '' };
}

export const MODULO_GENERAL = 'General';
export const MODULOS = [
  ['Almacén', /almac[eé]n/i],
  ['Envíos al inventario', /inventario/i],
  ['Infraestructura', /infraestructura|\binfra\b/i],
  ['Caja', /\bcaja\b/i],
  ['Administración', /administraci[oó]n|cobros? a clientes|\bportal\b/i],
  ['Finanzas', /finanzas|tabulador|adelantos?\b|pago a t[eé]cnicos/i],
  ['Revisión de órdenes', /revisi[oó]n/i],
  ['Ventas', /\bventas?\b|promotor/i],
  ['Reportes', /reportes?\b/i],
  ['Cierre', /\bcierres?\b/i],
  ['Historial', /historial/i],
  ['Usuarios', /usuarios?\b|\broles?\b|permisos?\b|sesi[oó]n/i],
  ['Configuración', /configuraci[oó]n/i],
  ['Estaciones', /estaciones?\b/i],
  ['Auditoría', /auditor[ií]a\b/i],
  ['Técnicos', /t[eé]cnicos?\b/i],
  ['Órdenes', /[oó]rden(es)?\b|cobros?\b|smartolt|plantilla/i],
];
const NOMBRES = new Set(MODULOS.map(([n]) => n));

// El módulo de un texto sin módulo escrito: el que aparece primero; si no nombra ninguno, General.
export function moduloDe(titulo) {
  const texto = String(titulo || '');
  let mejor = null;
  for (const [nombre, patron] of MODULOS) {
    const i = texto.search(patron);
    if (i >= 0 && (mejor === null || i < mejor.i)) mejor = { nombre, i };
  }
  return mejor ? mejor.nombre : MODULO_GENERAL;
}
const moduloValido = (modulo, titulo) => {
  const m = String(modulo || '').trim();
  const conocido = [...NOMBRES, MODULO_GENERAL].find((n) => n.localeCompare(m, 'es', { sensitivity: 'base' }) === 0);
  return conocido || moduloDe(titulo);
};

// Las novedades de un commit: las redactadas (un objeto o una lista) o, si no hay, las líneas "Novedad (Módulo): Título. Detalle." del mensaje.
const LINEA_NOVEDAD = /^novedad(?:\s*\(([^)]*)\))?\s*:\s*(.+)$/i;
export function novedadesDeCommit(mensaje, redactada) {
  const lista = redactada ? (Array.isArray(redactada) ? redactada : [redactada]) : String(mensaje || '').split(/\r?\n/).map((l) => l.trim().match(LINEA_NOVEDAD)).filter(Boolean)
    .map(([, modulo, texto]) => ({ modulo, ...partirTexto(texto) }));
  return lista.filter((n) => n && String(n.titulo || '').trim()).map((n) => {
    const titulo = String(n.titulo).trim();
    return { modulo: moduloValido(n.modulo, titulo), titulo, detalle: String(n.detalle || '').trim() };
  });
}

// Para la compilación: los commits [{ h, f, m }] -> [{ h, f, n? }], sin el mensaje. Todos quedan (sus códigos marcan hasta dónde vio cada dispositivo), pero
// solo los que tienen texto redactado llevan `n`. `redactadas`: { código: novedad o lista }, el código puede ser más corto o más largo que `h`.
export function armarNovedades(commits, redactadas = {}) {
  const claves = Object.keys(redactadas || {});
  return (Array.isArray(commits) ? commits : []).filter((c) => c && c.h).map((c) => {
    const { h, f, m } = c;
    const clave = claves.find((k) => k && (h.startsWith(k) || k.startsWith(h)));
    const n = novedadesDeCommit(m, clave ? redactadas[clave] : null);
    return { h, f, ...(n.length ? { n } : {}), ...(c.d ? { d: 1 } : {}) };
  });
}

// Los commits (del más nuevo al más viejo) de los últimos MAX_DESPLIEGUES despliegues: se corta antes del commit etiquetado que cierra el despliegue siguiente a esos.
export function deLosUltimosDespliegues(lista) {
  const cortados = [];
  let vistos = 0;
  for (const c of lista) {
    if (c.d) {
      if (vistos >= MAX_DESPLIEGUES - 1) break;
      vistos += 1;
    }
    cortados.push(c);
  }
  return cortados;
}
// Los commits -> una novedad por renglón: { h, f, modulo, titulo, detalle }, de los últimos despliegues y hasta MAX_NOVEDADES.
const aplanar = (lista) => deLosUltimosDespliegues(lista).flatMap((c) => (Array.isArray(c.n) ? c.n.map((n) => ({ h: c.h, f: c.f, ...n })) : [])).slice(0, MAX_NOVEDADES);
const soloValidos = (commits) => (Array.isArray(commits) ? commits.filter((c) => c && c.h) : []);

// Las que este dispositivo no ha visto. `commits` del más nuevo al más viejo; `ultimoVisto`: el código del más nuevo que ya vio. Si lo encuentra, las de
// antes de él; si no (primera vez o es muy viejo), las de los últimos DIAS_SIN_REFERENCIA días.
export function novedadesPendientes(commits, ultimoVisto) {
  const lista = soloValidos(commits);
  if (!lista.length) return [];
  const i = ultimoVisto ? lista.findIndex((c) => c.h === ultimoVisto) : -1;
  if (i >= 0) return aplanar(lista.slice(0, i));
  const desde = Date.parse(lista[0].f) - DIAS_SIN_REFERENCIA * DIA_MS;
  return aplanar(lista.filter((c) => Date.parse(c.f) >= desde));
}

// Desde el menú: las últimas, aunque ya las haya visto.
export const novedadesRecientes = (commits) => aplanar(soloValidos(commits));

// Agrupadas: [[módulo, [novedad]]] en el orden de MODULOS y General al final; dentro de cada uno, de la más nueva a la más vieja.
export function agruparPorModulo(novedades) {
  const grupos = new Map();
  for (const n of Array.isArray(novedades) ? novedades : []) {
    const modulo = moduloValido(n.modulo, n.titulo);
    if (!grupos.has(modulo)) grupos.set(modulo, []);
    grupos.get(modulo).push(n);
  }
  return [...MODULOS.map(([n]) => n), MODULO_GENERAL].filter((n) => grupos.has(n)).map((n) => [n, grupos.get(n)]);
}

export function fechaNovedad(iso) {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? new Date(ms).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Caracas' }) : '';
}

// Para copiar y pegar (por ejemplo en WhatsApp): por módulo, cada novedad con su título y su detalle.
export function textoParaCopiar(novedades) {
  return agruparPorModulo(novedades).map(([modulo, lista]) => [
    `*— ${modulo.toUpperCase()} —*`,
    ...lista.map(({ titulo, detalle }) => [`*${titulo}*`, detalle].filter(Boolean).join('\n')),
  ].join('\n\n')).join('\n\n');
}
