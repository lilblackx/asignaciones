// Instaladas por promotor y por plan (ventas y Finanzas) y el pago a promotores. Uso: npm run test:ventasplan
import { armarPreciosPromotores, instaladasPorPlan, leerPrecioPromotor, montosPromotores, SIN_PLAN, SIN_PROMOTOR } from '../src/utils/ventasPorPlan.js';

let failures = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const planes = [{ id: 'p100', nombre: 'Plan 100' }, { id: 'p600', nombre: 'Plan 600' }];
const o = (extra) => ({ estado: 'FINALIZADO', tipoTrabajo: 'INSTALACIÓN', promotora: 'Sariana', planId: 'p100', planNombre: 'Plan 100', ...extra });
const ordenes = [
  o(),
  o(),
  o({ planId: 'p600', planNombre: 'Plan 600' }),
  o({ tipoTrabajo: 'RECONEXIÓN' }),
  o({ promotora: 'MARÍA pérez', planId: '', planNombre: 'Plan 600' }), // del historial: sin id, con el nombre
  o({ promotora: 'Maria Perez', planId: '', planNombre: '' }), // sin plan
  o({ promotora: '', planId: 'viejo', planNombre: 'Plan viejo' }), // sin promotor, plan que ya no está
  o({ estado: 'PRE-FINALIZADO' }),
  o({ estado: 'CANCELADO' }),
  o({ tipoTrabajo: 'AVERÍA', falla: 'LOS' }),
];

const ambas = instaladasPorPlan(ordenes, { planes });
check('columnas: las del tabulador, las viejas y Sin plan', ambas.columnas.map((c) => c.nombre), ['Plan 100', 'Plan 600', 'Plan viejo', SIN_PLAN]);
check('solo cuentan las finalizadas de instalación y reconexión', ambas.totales.total, 7);
check('filas por promotor (mayúsculas y tildes no separan), sin promotor al final', ambas.filas.map((f) => [f.nombre, f.total]), [['Sariana', 4], ['María Pérez', 2], [SIN_PROMOTOR, 1]]);
check('el plan sin id cae en su columna por el nombre', ambas.filas[1].porPlan, { p600: 1, '-': 1 });
check('totales por plan', ambas.totales.porPlan, { p100: 3, p600: 2, '-': 1, viejo: 1 });

const inst = instaladasPorPlan(ordenes, { tipo: 'INSTALACION', planes });
const rx = instaladasPorPlan(ordenes, { tipo: 'RECONEXION', planes });
check('solo instalaciones', inst.totales.total, 6);
check('solo reconexiones', [rx.totales.total, rx.filas.map((f) => f.nombre)], [1, ['Sariana']]);
check('sin nada: las columnas del tabulador siguen, sin "Sin plan"', instaladasPorPlan([], { planes }).columnas.map((c) => c.nombre), ['Plan 100', 'Plan 600']);

const precios = { items: [{ planId: 'p100', nombre: 'Plan 100', instalacion: 5, reconexion: 2.5 }, { planId: 'borrado', nombre: 'Plan viejo', instalacion: 3 }] };
const montos = montosPromotores(ambas, precios);
check('Sariana: 2 inst. Plan 100 a 5 + 1 rec. a 2,5; el Plan 600 no tiene precio', montos.porFila.sariana, { usd: 12.5, sinPrecio: 1 });
check('María: Plan 600 sin precio y una sin plan', montos.porFila['maria perez'], { usd: 0, sinPrecio: 2 });
check('el plan borrado encuentra su precio por el nombre', montos.porFila['-'], { usd: 3, sinPrecio: 0 });
check('total y sin precio', [montos.total, montos.sinPrecio], [15.5, 3]);
check('con solo instalaciones no se paga la reconexión', montosPromotores(inst, precios).porFila.sariana, { usd: 10, sinPrecio: 1 });

check('precio vacío = sin precio; coma decimal; error con texto', [leerPrecioPromotor(''), leerPrecioPromotor('5,50'), Boolean(leerPrecioPromotor('abc').error)], [{ valor: null }, { valor: 5.5 }, true]);
check('al guardar solo van los planes con algún precio', armarPreciosPromotores([
  { planId: 'p100', nombre: 'Plan 100', instalacion: 5, reconexion: null },
  { planId: 'p600', nombre: 'Plan 600', instalacion: null, reconexion: null },
], { por: 'finanzas', en: 1 }), { items: [{ planId: 'p100', nombre: 'Plan 100', instalacion: 5 }], por: 'finanzas', en: 1 });

console.log(failures === 0 ? '\nTodo bien.' : `\n${failures} fallo(s).`);
process.exit(failures === 0 ? 0 : 1);
