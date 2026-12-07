// Instaladas por promotor y por plan: lo que ve ventas ("Instaladas por plan") y lo que Finanzas usa para calcular el pago a los promotores.
// Solo cuentan las órdenes FINALIZADAS (instaladas o reconectadas) de instalación o de reconexión. Cada fila es un promotor; cada columna, un plan
// (los del tabulador en su orden, luego los que ya no están en el tabulador y al final "Sin plan"), más el total.
import { claveNombre, esTrabajoInstalacion, esTrabajoReconexion } from './promotora.js';
import { promotoraDeOrden } from './whatsapp.js';
import { parseTarifa } from './finanzas.js';
import { fechaDeOrden } from './fechaOrden.js';
import { diaDe } from './totalesMes.js';

export const SIN_PLAN = 'Sin plan';
export const SIN_PROMOTOR = 'Sin promotor';
const CLAVE_SIN_PLAN = '-';

// Qué se cuenta: solo instalaciones, solo reconexiones o las dos juntas.
export const TIPOS_CONTEO = [
  { id: 'INSTALACION', etiqueta: 'Instalaciones' },
  { id: 'RECONEXION', etiqueta: 'Reconexiones' },
  { id: 'AMBAS', etiqueta: 'Ambas' },
];
export const tipoConteoValido = (v) => TIPOS_CONTEO.some((t) => t.id === v);

// 'INSTALACION', 'RECONEXION' o '' (otra orden, que no se cuenta).
export function tipoDeVenta(o) {
  if (esTrabajoInstalacion(o?.tipoTrabajo)) return 'INSTALACION';
  if (esTrabajoReconexion(o?.tipoTrabajo)) return 'RECONEXION';
  return '';
}

const entra = (o, tipo) => {
  if (o?.estado !== 'FINALIZADO') return false;
  const suyo = tipoDeVenta(o);
  return Boolean(suyo) && (tipo === 'AMBAS' || suyo === tipo);
};

// La columna de una orden: el id del plan si lo trae (sobrevive a un cambio de nombre); si no, su nombre; sin plan, "Sin plan".
// `planes`: el tabulador ([{ id, nombre }]); con él, una orden sin id pero con el nombre de un plan del tabulador cae en la columna de ese plan.
function columnaDe(o, porNombre) {
  const id = String(o?.planId || '').trim();
  if (id) return id;
  const nombre = String(o?.planNombre || '').trim();
  if (!nombre) return CLAVE_SIN_PLAN;
  return porNombre.get(nombre.toLowerCase()) || `nombre:${nombre}`;
}

// { columnas: [{ clave, nombre }], filas: [{ clave, nombre, porPlan: { [clave]: n }, total, porTipo: { INSTALACION: { [clave]: n }, RECONEXION: { [clave]: n } } }], totales: { porPlan, total } }.
// Las filas van de más a menos instaladas (y por nombre); las que no tienen promotor, juntas al final como "Sin promotor".
// Las columnas del tabulador salen siempre (aunque estén en cero) para que la tabla no cambie de forma; las demás, solo si tienen algo.
export function instaladasPorPlan(ordenes, { tipo = 'AMBAS', planes = [] } = {}) {
  const porNombre = new Map(planes.map((p) => [String(p.nombre || '').trim().toLowerCase(), p.id]));
  const nombreDeColumna = new Map(planes.map((p) => [p.id, p.nombre]));
  const filas = new Map();
  const extra = new Map();
  for (const o of ordenes || []) {
    if (!entra(o, tipo)) continue;
    const columna = columnaDe(o, porNombre);
    if (!nombreDeColumna.has(columna) && columna !== CLAVE_SIN_PLAN) extra.set(columna, String(o.planNombre || '').trim() || columna);
    const nombre = promotoraDeOrden(o);
    const clave = claveNombre(nombre) || CLAVE_SIN_PLAN;
    if (!filas.has(clave)) filas.set(clave, { clave, nombre: clave === CLAVE_SIN_PLAN ? SIN_PROMOTOR : nombre, porPlan: {}, total: 0, porTipo: { INSTALACION: {}, RECONEXION: {} } });
    const fila = filas.get(clave);
    fila.porPlan[columna] = (fila.porPlan[columna] || 0) + 1;
    const delTipo = fila.porTipo[tipoDeVenta(o)];
    delTipo[columna] = (delTipo[columna] || 0) + 1;
    fila.total += 1;
  }
  const lista = [...filas.values()];
  const conSinPlan = lista.some((f) => f.porPlan[CLAVE_SIN_PLAN]);
  const columnas = [
    ...planes.map((p) => ({ clave: p.id, nombre: p.nombre })),
    ...[...extra].map(([clave, nombre]) => ({ clave, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    ...(conSinPlan ? [{ clave: CLAVE_SIN_PLAN, nombre: SIN_PLAN }] : []),
  ];
  lista.sort((a, b) => (a.clave === CLAVE_SIN_PLAN) - (b.clave === CLAVE_SIN_PLAN) || b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
  const totales = { porPlan: {}, total: 0 };
  for (const f of lista) {
    for (const [c, n] of Object.entries(f.porPlan)) totales.porPlan[c] = (totales.porPlan[c] || 0) + n;
    totales.total += f.total;
  }
  return { columnas, filas: lista, totales };
}

// --- Pago a promotores (Finanzas) ---
// El precio por plan está en tarifasPago/promotores: { items: [{ planId, nombre, instalacion, reconexion }], por, en } (en dólares). Es aparte de las tarifas de los
// técnicos. `nombre` es el del plan cuando se guardó: si el plan se borra del tabulador, sus ventas siguen encontrando su precio por el nombre.
export const PRECIOS_PROMOTORES_VACIOS = { items: [] };

// El precio de una columna para un tipo ('INSTALACION' o 'RECONEXION'): null si no tiene precio.
export function precioDeColumna(precios, columna, tipo) {
  const items = precios?.items || [];
  const campo = tipo === 'RECONEXION' ? 'reconexion' : 'instalacion';
  const item = items.find((i) => i.planId === columna.clave)
    || items.find((i) => String(i.nombre || '').trim().toLowerCase() === String(columna.nombre || '').trim().toLowerCase());
  const valor = item ? Number(item[campo]) : NaN;
  return Number.isFinite(valor) && valor >= 0 ? valor : null;
}

// Lo que se le debe a cada promotor según el conteo (ya filtrado por tipo) y los precios: { [claveFila]: { usd, sinPrecio } } y el total.
// `sinPrecio`: cuántas ventas no tienen precio (plan sin precio cargado o "Sin plan"); no suman nada y se avisan aparte.
export function montosPromotores(conteo, precios) {
  const porFila = {};
  let total = 0;
  let sinPrecioTotal = 0;
  for (const f of conteo.filas) {
    let usd = 0;
    let sinPrecio = 0;
    for (const tipo of ['INSTALACION', 'RECONEXION']) {
      for (const columna of conteo.columnas) {
        const n = f.porTipo[tipo][columna.clave] || 0;
        if (!n) continue;
        const precio = columna.nombre === SIN_PLAN ? null : precioDeColumna(precios, columna, tipo);
        if (precio === null) sinPrecio += n;
        else usd += n * precio;
      }
    }
    usd = Math.round(usd * 100) / 100;
    porFila[f.clave] = { usd, sinPrecio };
    total += usd;
    sinPrecioTotal += sinPrecio;
  }
  return { porFila, total: Math.round(total * 100) / 100, sinPrecio: sinPrecioTotal };
}

// Un precio escrito en el tabulador de promotores: vacío (sin precio) o el mismo formato que las tarifas de los técnicos ("5" o "5,50"). { valor } o { error }.
export function leerPrecioPromotor(texto) {
  if (!String(texto ?? '').trim()) return { valor: null };
  return parseTarifa(texto);
}

// El documento a guardar: solo los planes que tienen algún precio.
export function armarPreciosPromotores(filas, { por, en = Date.now() }) {
  const items = filas
    .filter((f) => f.instalacion !== null || f.reconexion !== null)
    .map((f) => ({ planId: f.planId, nombre: f.nombre, ...(f.instalacion !== null ? { instalacion: f.instalacion } : {}), ...(f.reconexion !== null ? { reconexion: f.reconexion } : {}) }));
  return { items, por, en };
}

// Las órdenes finalizadas dentro del rango de Finanzas ({ desde, hasta } en días de Caracas "AAAA-MM-DD"), por su fecha de finalización.
export const finalizadasEnRango = (ordenes, rango) => (ordenes || []).filter((o) => {
  if (o?.estado !== 'FINALIZADO' || !tipoDeVenta(o)) return false;
  const dia = diaDe(fechaDeOrden(o));
  return dia >= rango.desde && dia <= rango.hasta;
});
