// Tabulador de planes y precios de las instalaciones (colección `planes`, un documento por plan). Lo edita el ADMIN y la usuaria de ventas (la que ve todas las instalaciones) en Ventas.
// La orden de instalación guarda una foto del plan elegido (planId, planNombre, costoInstalacion, costoMoneda): cambiar o borrar un plan no toca las órdenes ya creadas.
// En las ventas, las reglas de Firestore exigen que esos cuatro datos sean exactamente los del plan. Funciones puras: las usan las pantallas, el hook y las pruebas.
import { MONEDA_BS, MONEDA_USD, formatoMontoBs, parseMontoBs, textoMonto } from './cobro.js';

export const MAX_NOMBRE_PLAN = 80;
export const MAX_COSTO_PLAN = 999999999;
export const MENSAJE_PLAN_OBLIGATORIO = 'Elige el plan de la instalación.';

const juntar = (texto) => String(texto ?? '').replace(/\s+/g, ' ').trim();
// "  Hasta 1 GB " y "HASTA 1 gb" son el mismo plan: sin tildes, en minúsculas y con los espacios juntos.
export const claveDePlan = (nombre) => juntar(String(nombre ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase());

export function planValido(plan) {
  return Boolean(plan)
    && /^[A-Za-z0-9_-]{1,100}$/.test(String(plan.id ?? ''))
    && typeof plan.nombre === 'string' && plan.nombre.length >= 1 && plan.nombre.length <= MAX_NOMBRE_PLAN
    && typeof plan.costo === 'number' && plan.costo > 0 && plan.costo <= MAX_COSTO_PLAN
    && (plan.moneda === MONEDA_USD || plan.moneda === MONEDA_BS);
}

export const ordenarPlanes = (planes) => [...(planes || [])].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true, sensitivity: 'base' }));

// Lo que escribe quien edita el tabulador ({ nombre, costo: texto del campo de monto, moneda }) -> { valor: { nombre, costo, moneda } } o { error, campo }.
// `planes` y `idActual`: para no repetir el nombre de otro plan.
export function validarPlan({ nombre, costo, moneda } = {}, planes = [], idActual = '') {
  const limpio = juntar(nombre);
  if (!limpio) return { error: 'Escribe el nombre del plan.', campo: 'nombre' };
  if (limpio.length > MAX_NOMBRE_PLAN) return { error: `El nombre del plan no puede pasar de ${MAX_NOMBRE_PLAN} letras.`, campo: 'nombre' };
  if (planes.some((p) => p.id !== idActual && claveDePlan(p.nombre) === claveDePlan(limpio))) return { error: 'Ya hay un plan con ese nombre.', campo: 'nombre' };
  if (!String(costo ?? '').trim()) return { error: 'Escribe el precio del plan.', campo: 'costo' };
  const monto = parseMontoBs(costo);
  const redondeado = Math.round((monto.valor || 0) * 100) / 100;
  if (!(redondeado > 0) || redondeado > MAX_COSTO_PLAN) return { error: 'El precio del plan debe ser mayor a 0 y no pasar de 999.999.999.', campo: 'costo' };
  if (moneda !== MONEDA_USD && moneda !== MONEDA_BS) return { error: 'Elige la moneda del precio.', campo: 'moneda' };
  return { valor: { nombre: limpio, costo: redondeado, moneda } };
}

// El documento que se guarda: exactamente las claves que aceptan las reglas.
export const armarPlan = ({ nombre, costo, moneda }, { por, ahora = Date.now() }) => ({ nombre, costo, moneda, actualizadoPor: por, actualizadoEn: ahora });

export const precioDePlan = (plan) => textoMonto(formatoMontoBs(plan.costo), plan.moneda);
// "Hasta 1 GB · 30 $"
export const etiquetaPlan = (plan) => `${plan.nombre} · ${precioDePlan(plan)}`;

// La foto del plan que guarda la orden. Sin redondear ni limpiar: las reglas la comparan con el plan tal cual está.
export const fotoDePlan = (plan) => ({ planId: plan.id, planNombre: plan.nombre, costoInstalacion: plan.costo, costoMoneda: plan.moneda });

// El costo guardado en una orden, con el nombre del plan si lo tiene: "Hasta 1 GB · 30 $", "30 $" (órdenes anteriores a los planes) o '' sin costo.
export function textoCostoDeOrden(orden) {
  const costo = Number(orden?.costoInstalacion);
  if (!(costo > 0)) return '';
  return [orden.planNombre, textoMonto(formatoMontoBs(costo), orden.costoMoneda || MONEDA_USD)].filter(Boolean).join(' · ');
}

// Por qué no hay planes para elegir ('' si los hay). `catalogo`: { planes, cargado, error } (hooks/usePlanes).
export function avisoSinPlanes(catalogo) {
  if (catalogo?.planes?.length) return '';
  if (catalogo?.error) return 'No se pudieron cargar los planes. Revisa tu conexión y vuelve a abrir esta ventana.';
  if (!catalogo?.cargado) return 'Cargando los planes...';
  return 'Todavía no hay planes. Se agregan en Ventas, en «Planes y precios».';
}

export const CATALOGO_VACIO = { planes: [], cargado: false, error: false };
