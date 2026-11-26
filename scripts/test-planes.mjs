// Prueba el tabulador de planes y precios (src/utils/planes.js): validar y armar un plan, ordenarlos, su etiqueta, la foto que guarda la orden y la venta, que exige un plan elegido
// a mano y toma de él el costo (la plantilla nunca pone el plan; los formularios se prueban en `npm run test:humopasos`). No necesita el emulador (las reglas se prueban en `npm run test:rules`). Uso: `npm run test:planes`.
import {
  CATALOGO_VACIO, MENSAJE_PLAN_OBLIGATORIO, armarPlan, avisoSinPlanes, claveDePlan, etiquetaPlan, fotoDePlan, ordenarPlanes, planValido, textoCostoDeOrden, validarPlan,
} from '../src/utils/planes.js';
import { armarVentaPromotora, camposDePlantillaVenta, errorVentaPromotora } from '../src/utils/ventaPromotora.js';
import { armarCobro, avisoDeCobro, textoParaCopiar } from '../src/utils/cobrosClientes.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const GIGA = { id: 'p1', nombre: 'Hasta 1 GB', costo: 30, moneda: 'USD' };
const MEDIO = { id: 'p2', nombre: 'Hasta 600 Mb', costo: 1500.5, moneda: 'BS' };
const DIEZ = { id: 'p3', nombre: 'Hasta 10 GB', costo: 30, moneda: 'USD' };
const planes = [GIGA, MEDIO, DIEZ];

// --- Validar y armar ---
check('un plan escrito en el editor: espacios juntos y el precio como número', validarPlan({ nombre: '  Hasta  2 GB ', costo: '1.500,50', moneda: 'BS' }, planes).valor, { nombre: 'Hasta 2 GB', costo: 1500.5, moneda: 'BS' });
check('sin nombre, sin precio, con precio 0 o con otra moneda no se guarda', [
  validarPlan({ nombre: '  ', costo: '30,00', moneda: 'USD' }).campo, validarPlan({ nombre: 'A', costo: '', moneda: 'USD' }).campo,
  validarPlan({ nombre: 'A', costo: '0', moneda: 'USD' }).campo, validarPlan({ nombre: 'A', costo: '30,00', moneda: 'EUR' }).campo,
], ['nombre', 'costo', 'costo', 'moneda']);
check('el nombre admite hasta 80 letras', [validarPlan({ nombre: 'x'.repeat(80), costo: '1,00', moneda: 'USD' }).error || '', validarPlan({ nombre: 'x'.repeat(81), costo: '1,00', moneda: 'USD' }).campo], ['', 'nombre']);
check('el precio no pasa del tope de las reglas', [validarPlan({ nombre: 'A', costo: '999.999.999,00', moneda: 'BS' }).error || '', validarPlan({ nombre: 'A', costo: '999.999.999,99', moneda: 'BS' }).campo], ['', 'costo']);
check('no se repite un nombre (sin contar mayúsculas, tildes ni espacios)', [validarPlan({ nombre: ' HASTA  1 gb ', costo: '5,00', moneda: 'USD' }, planes).error, claveDePlan('  Básico  PLUS ')], ['Ya hay un plan con ese nombre.', 'basico plus']);
check('al editar un plan su propio nombre no cuenta como repetido', validarPlan({ nombre: 'hasta 1 gb', costo: '35,00', moneda: 'USD' }, planes, 'p1').valor?.costo, 35);
check('el documento lleva exactamente las claves que aceptan las reglas', [Object.keys(armarPlan({ nombre: 'A', costo: 1, moneda: 'USD' }, { por: 'ventas', ahora: 5 })).sort(), armarPlan({ nombre: 'A', costo: 1, moneda: 'USD' }, { por: 'ventas', ahora: 5 })], [['actualizadoEn', 'actualizadoPor', 'costo', 'moneda', 'nombre'], { nombre: 'A', costo: 1, moneda: 'USD', actualizadoPor: 'ventas', actualizadoEn: 5 }]);
check('un documento incompleto o con datos raros no es un plan', [planValido(GIGA), planValido(null), planValido({ ...GIGA, costo: '30' }), planValido({ ...GIGA, costo: 0 }), planValido({ ...GIGA, moneda: 'EUR' }), planValido({ ...GIGA, id: 'a/b' })], [true, false, false, false, false, false]);

// --- Ordenar y mostrar ---
check('se ordenan por nombre, con los números en orden (1, 10, 600) y sin tocar la lista original', [ordenarPlanes(planes).map((p) => p.nombre), planes[0].id], [['Hasta 1 GB', 'Hasta 10 GB', 'Hasta 600 Mb'], 'p1']);
check('la etiqueta trae nombre y precio', [etiquetaPlan(GIGA), etiquetaPlan(MEDIO)], ['Hasta 1 GB · 30 $', 'Hasta 600 Mb · 1.500,5 Bs']);
check('la orden guarda la foto del plan, igual que está en el tabulador', fotoDePlan(MEDIO), { planId: 'p2', planNombre: 'Hasta 600 Mb', costoInstalacion: 1500.5, costoMoneda: 'BS' });
check('el costo de una orden: con plan, sin plan (anterior) y sin costo', [textoCostoDeOrden(fotoDePlan(GIGA)), textoCostoDeOrden({ costoInstalacion: 30 }), textoCostoDeOrden({}), textoCostoDeOrden({ planNombre: 'X' })], ['Hasta 1 GB · 30 $', '30 $', '', '']);

// --- Sin planes ---
check('el motivo cuando no hay planes: cargando, con error o ninguno cargado; con planes no hay aviso', [
  avisoSinPlanes(CATALOGO_VACIO), avisoSinPlanes({ planes: [], cargado: true, error: true }).startsWith('No se pudieron cargar'), avisoSinPlanes({ planes: [], cargado: true, error: false }).startsWith('Todavía no hay planes'), avisoSinPlanes({ planes, cargado: true, error: false }),
], ['Cargando los planes...', true, true, '']);

// --- La venta exige el plan y toma de él el costo ---
const datos = { cedula: '12.345.678', tipoDocumento: 'V', nombre: 'ana pérez', telefono: '0414-1234567', direccion: 'Av. 5', falla: 'MRTV', promotora: 'sariana', ubicacion: 'https://maps.app.goo.gl/abc' };
const propia = { verTodas: false, promotoraClaves: ['sariana'] };
const quien = { username: 'sariana', nombre: 'Sariana' };
check('sin plan (o con uno incompleto) la venta no se guarda, aunque traiga un monto escrito', [errorVentaPromotora(datos, propia), errorVentaPromotora({ ...datos, costo: '30,00', costoInstalacion: 30 }, propia), errorVentaPromotora({ ...datos, plan: { id: 'p1', nombre: 'X' } }, propia)], [MENSAJE_PLAN_OBLIGATORIO, MENSAJE_PLAN_OBLIGATORIO, MENSAJE_PLAN_OBLIGATORIO]);
check('con plan la venta está completa', errorVentaPromotora({ ...datos, plan: GIGA }, propia), '');
const venta = armarVentaPromotora({ ...datos, plan: MEDIO, costo: '1,00', costoInstalacion: 1, costoMoneda: 'USD' }, quien);
check('la venta guarda los cuatro datos del plan; lo escrito en el formulario no cuenta', [venta.planId, venta.planNombre, venta.costoInstalacion, venta.costoMoneda, 'plan' in venta, 'costo' in venta], ['p2', 'Hasta 600 Mb', 1500.5, 'BS', false, false]);
const plantilla = (plan) => `*Nombres completos:* Ana Pérez\n*Plan a contratar:* ${plan}\n*Costo:* 30$`;
check('la plantilla no rellena ni el plan ni el costo en la venta', Object.keys(camposDePlantillaVenta(plantilla('Hasta 1 GB'))).filter((c) => /costo|plan/i.test(c)), []);

// --- Un cobro de instalación sin monto (órdenes anteriores) no muestra nada en su lugar ---
const sinCosto = armarCobro({ id: 'T3', codigo: 'IO3', nombre: 'Ana', tipoTrabajo: 'INSTALACIÓN', estado: 'FINALIZADO' }, { por: 'oficina', ahora: 1 });
check('sin monto: el historial, el aviso y lo que se copia no dejan etiquetas vacías', [sinCosto.historial[0].detalle, avisoDeCobro(sinCosto).body, textoParaCopiar(sinCosto).includes('Monto')], ['Cobro emitido', 'IO3 · Ana', false]);

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
process.exit(0);
