// Prueba el comprobante del pago del cliente (utils/comprobante): cuándo se exige, cómo queda guardado en cada parte y en las copias del pago, y las reglas de Storage. No necesita el emulador.
// Uso: `node scripts/test-comprobante.mjs`.
import { readFileSync } from 'node:fs';
import { conNombresDeComprobante, esNombreDeComprobante, exigeComprobante, nombreDeComprobante, rutaComprobante } from '../src/utils/comprobante.js';
import { parsePagoCliente } from '../src/utils/pagoCliente.js';
import { resumenDePago } from '../src/utils/pagoEnOrden.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}
const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const AHORA = Date.parse('2026-11-20T15:00:00-04:00');
const movil = { moneda: 'BS', forma: 'Pago móvil', monto: '5696', banco: 'Banesco', referencia: '123456', fecha: '2026-11-20', hora: '10:00' };
const efectivo = { moneda: 'USD', forma: 'Efectivo', monto: '10', fecha: '2026-11-20', hora: '10:00' };
const parsear = (entrada, pideComprobante = true) => parsePagoCliente(entrada, { ahora: AHORA, pideComprobante });

check('al técnico se le exige solo en las instalaciones; en las demás órdenes es opcional', leer('../src/components/modals/CobroResultanteModal.jsx').includes("comprobantes={instalacion ? 'obligatorio' : 'opcional'}"), true);
check('lo llevan todas las formas menos efectivo', ['Pago móvil', 'Transferencia', 'Punto de venta', 'Zelle', 'Binance', 'Otro', 'Efectivo', ''].map(exigeComprobante), [true, true, true, true, true, true, false, false]);
check('sin comprobante el técnico no sigue', (({ campo, error }) => [campo, Boolean(error)])(parsear(movil)), ['comprobante', true]);
check('con la imagen recién elegida sí', Boolean(parsear({ ...movil, tieneFoto: true }).error), false);
check('en efectivo no se pide', Boolean(parsear(efectivo).error), false);
check('la oficina puede guardar sin él', Boolean(parsear(movil, false).error), false);
check('en un pago mixto dice a qué parte le falta', (({ campo, indice }) => [campo, indice])(parsear({ pagos: [{ ...movil, tieneFoto: true }, { ...movil, referencia: '999' }] })), ['comprobante', 1]);
check('en un mixto con efectivo solo se pide el de la otra parte', Boolean(parsear({ pagos: [{ ...movil, tieneFoto: true }, efectivo] }).error), false);
check('al corregir se conserva el que ya tenía', parsear({ ...movil, comprobante: 'p1-abc.jpg' }, false).valor.pago.comprobante, 'p1-abc.jpg');
check('si la forma pasa a efectivo, se quita', 'comprobante' in parsear({ ...efectivo, comprobante: 'p1-abc.jpg' }, false).valor.pago, false);
check('sin comprobante la parte no lleva el campo', 'comprobante' in parsear(movil, false).valor.pago, false);

const mixto = parsear({ pagos: [{ ...movil, tieneFoto: true }, efectivo] }).valor;
const subido = conNombresDeComprobante(mixto, ['p1-xyz.jpg', '']);
check('al subirlo queda en su parte y la primera sigue siendo igual a pago', [subido.pagos.map((p) => p.comprobante || ''), subido.pago === subido.pagos[0]], [['p1-xyz.jpg', ''], true]);
const resumen = resumenDePago({ ...subido, estado: 'POR_CONCILIAR' });
check('la copia del pago lo lleva y es igual a la del documento', [resumen.pago.comprobante, JSON.stringify(resumen.pagos[0]) === JSON.stringify(resumen.pago), 'comprobante' in resumen.pagos[1]], ['p1-xyz.jpg', true, false]);

check('la ruta se arma con el id de la orden', rutaComprobante('abc', 'p1-x.jpg'), 'comprobantes/abc/p1-x.jpg');
check('un nombre que sea una ruta no sirve', ['../otra/p1.jpg', 'a/b.jpg', 'p1.png', ''].map(esNombreDeComprobante), [false, false, false, false]);
check('el nombre que se arma es válido y no se repite entre intentos', [esNombreDeComprobante(nombreDeComprobante(0, AHORA)), nombreDeComprobante(0, AHORA) === nombreDeComprobante(0, AHORA + 1)], [true, false]);

const storage = leer('../storage.rules');
const bloque = storage.slice(storage.indexOf('match /comprobantes/'), storage.indexOf('match /ordenes/'));
check('Storage: USUARIO no ve los comprobantes y nadie los cambia ni los borra', [/'USUARIO'/.test(bloque), bloque.includes("['ADMIN', 'ADMIN_LECTURA', 'ADMINISTRACION', 'FINANZAS']"), bloque.includes('allow update, delete: if false;')], [false, true, true]);
check('la app solo ofrece verlos a ADMIN, Administración, Finanzas y el técnico', leer('../src/Root.jsx').includes('ROLES_QUE_VEN_COMPROBANTES = [ROLES.ADMIN, ROLES.ADMIN_LECTURA, ROLES.ADMINISTRACION, ROLES.FINANZAS, ROLES.TECNICO]'), true);

// La misma compresión que las demás fotos, y dentro de lo que aceptan las reglas.
const fotosLib = leer('../src/lib/fotosOrden.js');
check('el comprobante se reduce con la misma función que las demás fotos', [leer('../src/components/FormularioPagoCliente.jsx').includes('await comprimirFoto(archivo)'), /toBlob|createImageBitmap/.test(leer('../src/components/FormularioPagoCliente.jsx') + leer('../src/components/ComprobanteCampo.jsx'))], [true, false]);
check('el tope de la app es el mismo de las reglas de Storage (1 MB)', [leer('../src/utils/detallesOrden.js').includes('BYTES_MAXIMOS_FOTO = 1024 * 1024'), bloque.includes('request.resource.size <= 1024 * 1024'), bloque.includes("request.resource.contentType == 'image/jpeg'"), fotosLib.includes("contentType: 'image/jpeg'")], [true, true, true, true]);

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
