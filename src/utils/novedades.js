// "Novedades" del administrador: lo que trae cada actualización, sacado de los mensajes de los commits (ver novedadesJson en vite.config.js, que
// escribe /novedades.json al compilar con los últimos commits). Funciones puras: las usan el hook, la ventana y las pruebas.

// Cuántas se muestran como mucho, y de cuántos días atrás cuando el dispositivo no sabe cuál fue la última que vio (primera vez, o la última ya no está en la lista).
export const MAX_NOVEDADES = 30;
export const DIAS_SIN_REFERENCIA = 7;
const DIA_MS = 86400000;

// Líneas que agrega git o las herramientas y no son parte de lo que cambió.
const LINEA_DE_FIRMA = /^(co-authored-by|signed-off-by|🤖 generated with)\b/i;

// Un mensaje de commit -> { titulo, detalle }. El título es la primera frase de la primera línea (los mensajes de este repositorio suelen ser un párrafo largo
// que empieza con el resumen: "Serial a recibir en Almacén, tomado de SmartOLT al agendar la orden. Al crear una orden..."); el detalle, todo lo demás.
export function partirMensaje(mensaje) {
  const lineas = String(mensaje || '').split(/\r?\n/).filter((l) => !LINEA_DE_FIRMA.test(l.trim()));
  const texto = lineas.join('\n').trim();
  const [primera = '', ...resto] = texto.split('\n');
  const corte = primera.search(/\.\s+(?=[A-ZÁÉÍÓÚÑ¿"'(])/);
  const titulo = (corte > 0 ? primera.slice(0, corte) : primera).replace(/\.$/, '').trim();
  const restoPrimera = corte > 0 ? primera.slice(corte + 1).trim() : '';
  const detalle = [restoPrimera, resto.join('\n').trim()].filter(Boolean).join('\n\n');
  return { titulo, detalle };
}

// Las novedades que este dispositivo no ha visto. `commits`: [{ h, f, m }] del más nuevo al más viejo; `ultimoVisto`: el hash del más nuevo que ya vio.
// Si lo encuentra, las de antes de él; si no (primera vez o es muy viejo), las de los últimos DIAS_SIN_REFERENCIA días.
export function novedadesPendientes(commits, ultimoVisto) {
  const lista = Array.isArray(commits) ? commits.filter((c) => c && c.h) : [];
  if (!lista.length) return [];
  const i = ultimoVisto ? lista.findIndex((c) => c.h === ultimoVisto) : -1;
  if (i >= 0) return lista.slice(0, Math.min(i, MAX_NOVEDADES));
  const desde = Date.parse(lista[0].f) - DIAS_SIN_REFERENCIA * DIA_MS;
  return lista.filter((c) => Date.parse(c.f) >= desde).slice(0, MAX_NOVEDADES);
}

// El módulo de cada cambio, por las palabras de su título: gana el módulo que aparece primero en el título ("Almacén dentro de Infraestructura" es de
// Almacén; "Infraestructura con permiso de historial usa el módulo de Almacén" es de Infraestructura). Lo que es solo de pruebas, scripts o documentos va a
// "Interno", al final; lo que no nombra ningún módulo, a "General".
export const MODULO_GENERAL = 'General';
export const MODULO_INTERNO = 'Interno';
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
  ['Técnicos', /t[eé]cnicos?\b|pre-?finaliz/i],
  ['Órdenes', /[oó]rden(es)?\b|cobros?\b|smartolt|plantilla/i],
];
const ES_INTERNO = /^(pruebas?|tests?|docs?|documentaci[oó]n|scripts?|ci|chore|build|auditor[ií]a)\b/i;

export function moduloDe(titulo) {
  const texto = String(titulo || '');
  if (ES_INTERNO.test(texto.trim())) return MODULO_INTERNO;
  let mejor = null;
  for (const [nombre, patron] of MODULOS) {
    const i = texto.search(patron);
    if (i >= 0 && (mejor === null || i < mejor.i)) mejor = { nombre, i };
  }
  return mejor ? mejor.nombre : MODULO_GENERAL;
}

// Las novedades agrupadas: [[módulo, [{ ...commit, titulo, detalle }]]] en el orden de MODULOS, luego General e Interno; dentro de cada uno, de la más nueva a la más vieja.
export function agruparPorModulo(novedades) {
  const grupos = new Map();
  for (const c of Array.isArray(novedades) ? novedades : []) {
    const partes = partirMensaje(c.m);
    const modulo = moduloDe(partes.titulo);
    if (!grupos.has(modulo)) grupos.set(modulo, []);
    grupos.get(modulo).push({ ...c, ...partes });
  }
  const orden = [...MODULOS.map(([n]) => n), MODULO_GENERAL, MODULO_INTERNO];
  return orden.filter((n) => grupos.has(n)).map((n) => [n, grupos.get(n)]);
}

const fecha = (iso) => {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? new Date(ms).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Caracas' }) : '';
};
export const fechaNovedad = fecha;

// Todo el detalle, para copiar y pegar (por ejemplo en WhatsApp): por módulo, una novedad por bloque, con su fecha y su código.
export function textoParaCopiar(novedades) {
  return agruparPorModulo(novedades).map(([modulo, lista]) => [
    `*— ${modulo.toUpperCase()} —*`,
    ...lista.map(({ titulo, detalle, f, h }) => [`*${titulo}*`, `${fecha(f)} · ${h}`, detalle].filter(Boolean).join('\n')),
  ].join('\n\n')).join('\n\n');
}
