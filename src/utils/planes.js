// Planes de las instalaciones (colección `planes`, un documento por plan). Un plan es solo su nombre. Lo edita el ADMIN y la usuaria de ventas (la que ve todas las instalaciones) en Ventas.
// La orden de instalación guarda el plan elegido (planId, planNombre) y, aparte, el monto que escribe quien la crea (costoInstalacion, costoMoneda) con una nota opcional (costoNota): ese monto es el
// que le llega a Administración. Cambiar o borrar un plan no toca las órdenes ya creadas. En las ventas, las reglas de Firestore exigen que el plan exista y que su nombre sea el suyo.
// Funciones puras: las usan las pantallas, el hook y las pruebas.
import { MONEDA_BS, MONEDA_USD, formatoMontoBs, parseMontoBs, textoMonto } from './cobro.js';

export const MAX_NOMBRE_PLAN = 80;
export const MAX_COSTO_INSTALACION = 999999999;
export const MAX_NOTA_COSTO = 300;
export const MENSAJE_PLAN_OBLIGATORIO = 'Elige el plan de la instalación.';
export const MENSAJE_COSTO_OBLIGATORIO = 'Escribe el monto de la instalación.';

const juntar = (texto) => String(texto ?? '').replace(/\s+/g, ' ').trim();
// "  Hasta 1 GB " y "HASTA 1 gb" son el mismo plan: sin tildes, en minúsculas y con los espacios juntos.
export const claveDePlan = (nombre) => juntar(String(nombre ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase());

export function planValido(plan) {
  return Boolean(plan)
    && /^[A-Za-z0-9_-]{1,100}$/.test(String(plan.id ?? ''))
    && typeof plan.nombre === 'string' && plan.nombre.length >= 1 && plan.nombre.length <= MAX_NOMBRE_PLAN;
}

export const ordenarPlanes = (planes) => [...(planes || [])].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true, sensitivity: 'base' }));

// Lo que escribe quien edita los planes ({ nombre }) -> { valor: { nombre } } o { error, campo }. `planes` y `idActual`: para no repetir el nombre de otro plan.
export function validarPlan({ nombre } = {}, planes = [], idActual = '') {
  const limpio = juntar(nombre);
  if (!limpio) return { error: 'Escribe el nombre del plan.', campo: 'nombre' };
  if (limpio.length > MAX_NOMBRE_PLAN) return { error: `El nombre del plan no puede pasar de ${MAX_NOMBRE_PLAN} letras.`, campo: 'nombre' };
  if (planes.some((p) => p.id !== idActual && claveDePlan(p.nombre) === claveDePlan(limpio))) return { error: 'Ya hay un plan con ese nombre.', campo: 'nombre' };
  return { valor: { nombre: limpio } };
}

// El documento que se guarda: exactamente las claves que aceptan las reglas.
export const armarPlan = ({ nombre }, { por, ahora = Date.now() }) => ({ nombre, actualizadoPor: por, actualizadoEn: ahora });

// Lo que guarda la orden del plan elegido. El nombre va sin limpiar: las reglas lo comparan con el del plan tal cual está.
export const fotoDePlan = (plan) => ({ planId: plan.id, planNombre: plan.nombre });

// El monto de la instalación tal como se escribe en el formulario (`monto`: texto del campo) -> { valor: { costoInstalacion, costoMoneda } } o { error }.
export function parseCostoInstalacion(monto, moneda = MONEDA_USD) {
  const leido = parseMontoBs(monto);
  const redondeado = Math.round((leido.valor || 0) * 100) / 100;
  if (!(redondeado > 0)) return { error: MENSAJE_COSTO_OBLIGATORIO };
  if (redondeado > MAX_COSTO_INSTALACION) return { error: 'El monto de la instalación no puede pasar de 999.999.999.' };
  return { valor: { costoInstalacion: redondeado, costoMoneda: moneda === MONEDA_BS ? MONEDA_BS : MONEDA_USD } };
}

// La nota opcional del monto ("cancela 25$ por la instalación + 20$ por un MR"), recortada a lo que aceptan las reglas.
export const limpiarNotaCosto = (nota) => juntar(nota).slice(0, MAX_NOTA_COSTO).trim();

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
  return 'Todavía no hay planes. Se agregan en Ventas, en «Planes».';
}

export const CATALOGO_VACIO = { planes: [], cargado: false, error: false };
