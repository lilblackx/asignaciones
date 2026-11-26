// Prueba el cobro de cada orden para ADMINISTRACION (src/utils/cobrosClientes.js): cuándo se emite, qué lleva, cómo cambia si la orden cambia, lo que hace Administración
// (cargar, devolver, confirmar un cambio de monto) y las listas y resúmenes. No necesita el emulador. Uso: `npm run test:cobroscliente`.
import {
  ESTADO_COBRO, MENSAJE_SIN_PAGO_DEL_TECNICO, faltaElPagoDelTecnico, cobroDesdePagoPendiente, armarCarga, armarCobro, armarConfirmacionCambio, armarDevolucionCobro, avisoDeCobro, cobrosDelPeriodo, columnasCobros, diasEsperando, filaCobro, filtrarCobros, ordenarCobros, resumenCobros,
  sincronizarCobro, textoDeCobro, textoParaCopiar, textoPlantillaDeCobro,
} from '../src/utils/cobrosClientes.js';

let failures = 0;
function check(name, actual, esperado) {
  // Los montos salen con espacio de no separar: se comparan con espacio normal.
  const a = JSON.stringify(actual)?.replace(/ /g, ' ');
  const e = JSON.stringify(esperado)?.replace(/ /g, ' ');
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const AHORA = Date.parse('2026-10-30T15:00:00-04:00');
const base = { id: 'T1', codigo: 'AO7', nombre: 'Ana Pérez', cedula: '12345678', telefono: '0414-1234567', tecnico: 'JOSE', tipoTrabajo: 'AVERÍA', falla: 'LOS', tipoVisita: 'CONECTOR_EXTERNO', estado: 'FINALIZADO' };
const visita = { ...base, cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA' };
const dolares = { ...base, id: 'T2', codigo: 'AC9', tipoVisita: 'CAMBIO_EQUIPO', cobroBs: '30', cobroTipo: 'OTRO_MONTO', cobroMoneda: 'USD' };
const instalacion = { ...base, id: 'T3', codigo: 'IO3', tipoTrabajo: 'INSTALACIÓN', tipoVisita: '', falla: 'SM' };
const instalacionConCosto = { ...instalacion, id: 'T3B', codigo: 'IO3B', costoInstalacion: 30, costoMoneda: 'USD' };

// --- Emitir ---
const cobro = armarCobro(visita, { por: 'oficina', ahora: AHORA });
check('una visita con cobro emite un cobro pendiente con el monto y los datos de la orden', [cobro.estado, cobro.monto, cobro.moneda, cobro.codigo, cobro.nombre, cobro.cedula, cobro.telefono, cobro.esInstalacion, cobro.anulado, cobro.montoCambio], [ESTADO_COBRO.PENDIENTE, 5696, 'BS', 'AO7', 'Ana Pérez', '12345678', '0414-1234567', false, false, null]);
check('en dólares: el cambio de equipo emite 30 $', [armarCobro(dolares, { por: 'o', ahora: AHORA }).monto, armarCobro(dolares, { por: 'o', ahora: AHORA }).moneda], [30, 'USD']);
check('la instalación sin costo emite el cobro sin monto (lo escribe Administración)', [armarCobro(instalacion, { por: 'o', ahora: AHORA }).monto, armarCobro(instalacion, { por: 'o', ahora: AHORA }).esInstalacion], [null, true]);
const cobroInstalacionConCosto = armarCobro(instalacionConCosto, { por: 'o', ahora: AHORA });
check('la instalación con costo emite el cobro con el monto y moneda de la promotora', [cobroInstalacionConCosto.monto, cobroInstalacionConCosto.moneda, cobroInstalacionConCosto.esInstalacion], [30, 'USD', true]);
check('una orden exonerada, sin cobro o ya cerrada sin monto no emite nada', [{ ...visita, cobroTipo: 'EXONERADO', cobroBs: null }, base, { ...visita, cobroBs: '' }, null].map((t) => armarCobro(t, { por: 'o', ahora: AHORA })), [null, null, null, null]);
check('el historial arranca con quién lo emitió', [cobro.historial.length, cobro.historial[0].por, cobro.historial[0].detalle], [1, 'oficina', 'Cobro emitido: 5.696 Bs']);
check('el texto del cobro: con monto, instalación con costo y sin él', [textoDeCobro(cobro), textoDeCobro(cobroInstalacionConCosto), textoDeCobro(armarCobro(instalacion, { por: 'o', ahora: AHORA }))], ['5.696 Bs', '30 $', 'Monto por definir']);
check('el aviso a Administración trae la orden, el cliente y el monto', avisoDeCobro(cobro), { title: 'Cobro por cargar', body: 'AO7 · Ana Pérez · 5.696 Bs' });
check('lo que se copia para subirlo al portal', textoParaCopiar(cobro).split('\n'), ['Orden: AO7', 'Cliente: Ana Pérez', 'Cédula: 12345678', 'Teléfono: 0414-1234567', 'Trabajo: AVERÍA - LOS', 'Monto: 5.696 Bs']);

// --- El pago que registró el técnico ---
const PAGO = { tipo: 'PAGO', pago: { moneda: 'USD', forma: 'Zelle', monto: 20, banco: 'Bank of America', titular: 'Juan Pérez', cuentaEmpresa: 'Zelle · empresa', referencia: 'Z1', pagadoEn: AHORA }, nota: 'Pagó en efectivo', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'jose', registradoEn: AHORA };
const conPago = armarCobro({ ...visita, pagoCliente: PAGO }, { por: 'oficina', ahora: AHORA });
check('si la orden ya trae el pago del técnico, el cobro nace con su copia; sin pago no lleva el campo', [conPago.pagoCliente?.pago.forma, conPago.pagoCliente?.nota, 'pagoCliente' in cobro], ['Zelle', 'Pagó en efectivo', false]);
check('una instalación también la lleva', armarCobro({ ...instalacion, pagoCliente: PAGO }, { por: 'o', ahora: AHORA }).pagoCliente?.tipo, 'PAGO');
check('un pagoCliente que no es un resumen válido no pasa al cobro', [armarCobro({ ...visita, pagoCliente: { tipo: 'OTRO' } }, { por: 'o', ahora: AHORA }), armarCobro({ ...visita, pagoCliente: 'x' }, { por: 'o', ahora: AHORA })].map((c) => 'pagoCliente' in c), [false, false]);
check('lo que se copia al portal no lleva el pago del técnico: es interno', [textoParaCopiar(conPago).includes('Zelle'), textoParaCopiar(conPago).includes('efectivo')], [false, false]);
const conPagoInstalacion = armarCobro({ ...instalacion, pagoCliente: PAGO }, { por: 'o', ahora: AHORA });
check('la tabla de Finanzas trae el pago como última columna, solo en instalaciones y cambios de equipo', [columnasCobros().at(-1).titulo, filaCobro(conPago).at(-1), filaCobro(conPagoInstalacion).at(-1), filaCobro(armarCobro({ ...dolares, pagoCliente: PAGO }, { por: 'o', ahora: AHORA })).at(-1), columnasCobros().length === filaCobro(cobro).length], ['Pago del cliente', '', 'Zelle · Bank of America · ref. Z1 · 20 $ | Pagó en efectivo', 'Zelle · Bank of America · ref. Z1 · 20 $ | Pagó en efectivo', true]);
check('un cobro con el pago se carga igual que uno sin él (el pago no cambia)', [armarCarga(conPago, {}, { por: 'adm', ahora: AHORA + 2 }).cambios.estado, 'pagoCliente' in armarCarga(conPago, {}, { por: 'adm', ahora: AHORA + 2 }).cambios], [ESTADO_COBRO.CARGADO, false]);

// --- Si la orden cambia ---
check('pendiente: si la oficina cambia el monto, se actualiza solo', (({ cambios }) => [cambios.monto, cambios.moneda, cambios.historial.length])(sincronizarCobro(cobro, { ...visita, cobroBs: '8.000' }, { por: 'oficina', ahora: AHORA + 1 })), [8000, 'BS', 2]);
check('pendiente: si el monto sigue igual no hay nada que cambiar', sincronizarCobro(cobro, visita, { por: 'o', ahora: AHORA + 1 }), null);
check('pendiente: si la orden se cancela o se exonera, el cobro se retira', [sincronizarCobro(cobro, { ...visita, estado: 'CANCELADO' }, { por: 'o', ahora: AHORA + 1 }).cambios.anulado, sincronizarCobro(cobro, { ...visita, cobroTipo: 'EXONERADO', cobroBs: null }, { por: 'o', ahora: AHORA + 1 }).cambios.anulado], [true, true]);
// Finalizada con cobro, devuelta a pre-finalizada y cerrada exonerada: el cobro pendiente se retira de la lista de Administración (y vuelve si la orden se reabre con monto).
const devuelta = { ...visita, estado: 'PRE-FINALIZADO' };
const cerradaExonerada = { ...visita, cobroTipo: 'EXONERADO', cobroBs: null, cobroMoneda: null };
check('devuelta a pre-finalizada el cobro pendiente no cambia', sincronizarCobro(cobro, devuelta, { por: 'o', ahora: AHORA + 1 }), null);
const retirado = { ...cobro, ...sincronizarCobro(cobro, cerradaExonerada, { por: 'o', ahora: AHORA + 2 }).cambios };
check('cerrada exonerada tras la devolución: el cobro queda anulado y fuera de la lista', [retirado.anulado, filtrarCobros([retirado]).length, filtrarCobros([cobro]).length], [true, 0, 1]);
check('si esa orden se vuelve a cerrar con monto, el cobro vuelve a estar vigente', (({ cambios }) => [cambios.anulado, cambios.monto])(sincronizarCobro(retirado, { ...visita, cobroBs: '8.000' }, { por: 'o', ahora: AHORA + 3 })), [false, 8000]);
const cargado = { ...cobro, ...armarCarga(cobro, {}, { por: 'adm', ahora: AHORA + 2 }).cambios };
// Cargado, la orden se exoneró y Administración confirmó el retiro del portal: si la orden vuelve a tener cobro, el cobro vuelve a estar pendiente de subir.
const retiradoDelPortal = { ...cargado, ...armarConfirmacionCambio({ ...cargado, montoCambio: { anterior: { monto: 5696, moneda: 'BS' }, nuevo: null } }, { por: 'adm', ahora: AHORA + 3 }).cambios };
check('cargado y retirado del portal: queda anulado y fuera de la lista', [retiradoDelPortal.anulado, filtrarCobros([retiradoDelPortal]).length], [true, 0]);
const reactivado = { ...retiradoDelPortal, ...sincronizarCobro(retiradoDelPortal, { ...visita, cobroBs: '8.000' }, { por: 'o', ahora: AHORA + 4 }).cambios };
check('si esa orden vuelve a tener cobro, el cobro vuelve a la lista como un cambio de monto sin monto anterior (la oficina no cambia el estado)', [reactivado.anulado, reactivado.montoCambio, reactivado.estado, filtrarCobros([reactivado], { estado: 'ALERTA' }).length], [false, { anterior: null, nuevo: { monto: 8000, moneda: 'BS' } }, 'CARGADO', 1]);
check('solo toca los campos que la oficina puede cambiar', Object.keys(sincronizarCobro(retiradoDelPortal, { ...visita, cobroBs: '8.000' }, { por: 'o', ahora: AHORA + 4 }).cambios).sort(), ['actualizadoEn', 'anulado', 'historial', 'montoCambio']);
check('Administración lo confirma y queda cargado con el monto nuevo', (({ cambios }) => [cambios.monto, cambios.moneda, cambios.montoCambio])(armarConfirmacionCambio(reactivado, { por: 'adm', ahora: AHORA + 5 })), [8000, 'BS', null]);
check('si sigue sin cobro, no hay nada que cambiar', sincronizarCobro(retiradoDelPortal, { ...visita, cobroTipo: 'EXONERADO', cobroBs: null }, { por: 'o', ahora: AHORA + 4 }), null);
check('cargado: si el monto cambia no se toca lo cargado y queda la alerta con el monto anterior y el nuevo', sincronizarCobro(cargado, { ...visita, cobroBs: '8.000' }, { por: 'o', ahora: AHORA + 3 }).cambios.montoCambio, { anterior: { monto: 5696, moneda: 'BS' }, nuevo: { monto: 8000, moneda: 'BS' } });
check('cargado: si la orden se cancela, la alerta dice que ya no hay cobro', sincronizarCobro(cargado, { ...visita, estado: 'CANCELADO' }, { por: 'o', ahora: AHORA + 3 }).cambios.montoCambio, { anterior: { monto: 5696, moneda: 'BS' }, nuevo: null });
const conAlerta = { ...cargado, ...sincronizarCobro(cargado, { ...visita, cobroBs: '8.000' }, { por: 'o', ahora: AHORA + 3 }).cambios };
check('cargado con alerta: otro cambio conserva el monto que estaba cargado como "anterior"; si vuelve al monto cargado, la alerta se quita', [
  sincronizarCobro(conAlerta, { ...visita, cobroBs: '9.000' }, { por: 'o', ahora: AHORA + 4 }).cambios.montoCambio,
  sincronizarCobro(conAlerta, visita, { por: 'o', ahora: AHORA + 4 }).cambios.montoCambio,
], [{ anterior: { monto: 5696, moneda: 'BS' }, nuevo: { monto: 9000, moneda: 'BS' } }, null]);
check('cargado: el mismo monto otra vez no genera nada', sincronizarCobro(cargado, visita, { por: 'o', ahora: AHORA + 3 }), null);
const instPendiente = armarCobro(instalacion, { por: 'o', ahora: AHORA });
check('instalación pendiente: editar la orden sin costo no cambia el monto; cancelarla la retira', [sincronizarCobro(instPendiente, { ...instalacion, falla: 'MTV' }, { por: 'o', ahora: AHORA + 1 }), sincronizarCobro(instPendiente, { ...instalacion, estado: 'CANCELADO' }, { por: 'o', ahora: AHORA + 1 }).cambios.anulado], [null, true]);
check('instalación pendiente sin monto: si la orden recibe costo se actualiza el cobro con ese monto', (({ cambios }) => [cambios.monto, cambios.moneda, cambios.historial.length])(sincronizarCobro(instPendiente, { ...instalacion, costoInstalacion: 30, costoMoneda: 'USD' }, { por: 'o', ahora: AHORA + 1 })), [30, 'USD', 2]);

// Instalación ya cargada: un costo distinto en la orden avisa a Administración; sin costo guardado no (el monto lo escribió Administración).
const instCargadaConCosto = { ...cobroInstalacionConCosto, estado: ESTADO_COBRO.CARGADO };
const conCosto = (monto, extra) => sincronizarCobro(instCargadaConCosto, { ...instalacionConCosto, costoInstalacion: monto, ...extra }, { por: 'o', ahora: AHORA + 1 });
check('instalación cargada: cambiar el costo deja el cambio por corregir, sin tocar el monto cargado', [conCosto(45).cambios.montoCambio, conCosto(45).cambios.monto], [{ anterior: { monto: 30, moneda: 'USD' }, nuevo: { monto: 45, moneda: 'USD' } }, undefined]);
check('instalación cargada: el mismo costo no genera nada', conCosto(30), null);
check('instalación cargada a mano: una orden anterior sin costo guardado no genera cambios', sincronizarCobro(instCargadaConCosto, { ...instalacion, plantillaOriginal: '*Observación:* cancela 25$ por la Instalación' }, { por: 'o', ahora: AHORA + 1 }), null);

// --- Lo que hace Administración ---
check('cargar una visita no pide monto: pasa a CARGADO con quién y cuándo', [cargado.estado, cargado.monto, cargado.cargadoPor, cargado.cargadoEn, cargado.historial.at(-1).detalle], [ESTADO_COBRO.CARGADO, 5696, 'adm', AHORA + 2, 'Cargado en el portal: 5.696 Bs']);
check('cargar una instalación con costo definido no exige escribir monto manual', [armarCarga(cobroInstalacionConCosto, {}, { por: 'adm', ahora: AHORA + 2 }).cambios.estado, armarCarga(cobroInstalacionConCosto, {}, { por: 'adm', ahora: AHORA + 2 }).cambios.monto], [ESTADO_COBRO.CARGADO, 30]);
check('cargar una instalación exige el monto y la moneda solo si no venía definido', [armarCarga(instPendiente, {}, { por: 'a', ahora: AHORA }).campo, armarCarga(instPendiente, { monto: '0' }, { por: 'a', ahora: AHORA }).campo, armarCarga(instPendiente, { monto: 'abc' }, { por: 'a', ahora: AHORA }).campo, armarCarga(instPendiente, { monto: '45', moneda: 'EUR' }, { por: 'a', ahora: AHORA }).campo], ['monto', 'monto', 'monto', 'moneda']);
const instCargada = armarCarga(instPendiente, { monto: '45,50', moneda: 'USD' }, { por: 'adm', ahora: AHORA + 5 }).cambios;
check('la instalación cargada guarda el monto y la moneda que escribió', [instCargada.estado, instCargada.monto, instCargada.moneda], [ESTADO_COBRO.CARGADO, 45.5, 'USD']);
check('no se carga dos veces ni uno anulado', [armarCarga(cargado, {}, { por: 'a', ahora: AHORA }).error, armarCarga({ ...cobro, anulado: true }, {}, { por: 'a', ahora: AHORA }).error].map(Boolean), [true, true]);
check('devolver a pendiente deshace la carga y lo deja en el historial; solo de un cargado', [armarDevolucionCobro(cargado, { por: 'adm', ahora: AHORA + 6 }).cambios.estado, armarDevolucionCobro(cargado, { por: 'adm', ahora: AHORA + 6 }).cambios.cargadoPor, armarDevolucionCobro(cobro, { por: 'a', ahora: AHORA }).error].map((x) => (typeof x === 'string' ? x : null)), ['PENDIENTE', '', 'Solo se puede devolver un cobro cargado.']);
check('confirmar un cambio de monto: el monto nuevo pasa a ser el cargado y la alerta se quita', (({ cambios }) => [cambios.monto, cambios.montoCambio, cambios.historial.at(-1).detalle])(armarConfirmacionCambio(conAlerta, { por: 'adm', ahora: AHORA + 7 })), [8000, null, 'Corregido en el portal: 8.000 Bs']);
check('confirmar que la orden se canceló retira el cobro; sin alerta no hay nada que confirmar', [armarConfirmacionCambio({ ...cargado, montoCambio: { anterior: { monto: 5696, moneda: 'BS' }, nuevo: null } }, { por: 'a', ahora: AHORA }).cambios.anulado, Boolean(armarConfirmacionCambio(cargado, { por: 'a', ahora: AHORA }).error)], [true, true]);

// --- Los "paga después" pendientes del flujo anterior pasan a Administración ---
const pagoPendiente = { ticketId: 'P1', codigo: 'AO9', nombre: 'Luis', cedula: '18222333', telefono: '0412-5550101', tecnico: 'REINEL', tipoTrabajo: 'AVERÍA', tipoVisita: 'CONECTOR_EXTERNO', falla: 'LOS', estado: 'PENDIENTE_COBRO', cobro: { monto: 40, moneda: 'USD' }, pago: null, nota: 'Paga el viernes', creadoEn: AHORA - 2 * 86400000 };
const migrado = cobroDesdePagoPendiente(pagoPendiente, { ahora: AHORA });
check('un "paga después" pendiente pasa a cobro pendiente, con su monto, su fecha original y de dónde viene', [migrado.estado, migrado.monto, migrado.moneda, migrado.creadoEn === pagoPendiente.creadoEn, migrado.creadoPor, migrado.historial[0].detalle], [ESTADO_COBRO.PENDIENTE, 40, 'USD', true, 'migración', 'Pasó del flujo anterior: el técnico dijo que el cliente paga después (Paga el viernes). 40 $']);
check('una instalación pendiente pasa sin monto; lo que no estaba pendiente o no tiene monto no pasa', [cobroDesdePagoPendiente({ ...pagoPendiente, tipoTrabajo: 'INSTALACIÓN', cobro: null }, { ahora: AHORA }).monto, cobroDesdePagoPendiente({ ...pagoPendiente, estado: 'POR_CONCILIAR' }, { ahora: AHORA }), cobroDesdePagoPendiente({ ...pagoPendiente, cobro: null }, { ahora: AHORA })], [null, null, null]);

// --- Listas ---
const lista = [
  { ...cobro, id: 'a', codigo: 'AO1', creadoEn: AHORA - 3 * 86400000 },
  { ...cobro, id: 'b', codigo: 'AO2', creadoEn: AHORA - 1 * 86400000 },
  { ...cargado, id: 'c', codigo: 'AO3', creadoEn: AHORA - 2 * 86400000 },
  { ...conAlerta, id: 'd', codigo: 'AO4', creadoEn: AHORA - 4 * 86400000 },
  { ...instPendiente, id: 'e', codigo: 'IO5', nombre: 'Luis Gómez', cedula: '18222333', tecnico: 'PEDRO', creadoEn: AHORA - 5 * 3600000 },
  { ...cobro, id: 'f', codigo: 'AO6', anulado: true },
];
check('lo anulado no sale en ninguna lista', filtrarCobros(lista).map((c) => c.codigo), ['AO1', 'AO2', 'AO3', 'AO4', 'IO5']);
check('filtros por estado, con cambio de monto, técnico y tipo', [filtrarCobros(lista, { estado: 'PENDIENTE' }).length, filtrarCobros(lista, { estado: 'CARGADO' }).length, filtrarCobros(lista, { estado: 'ALERTA' }).map((c) => c.codigo), filtrarCobros(lista, { tecnico: 'PEDRO' }).length, filtrarCobros(lista, { tipo: 'INSTALACION' }).length, filtrarCobros(lista, { tipo: 'OTRAS' }).length], [3, 2, ['AO4'], 1, 1, 4]);
check('la búsqueda por código, cliente o cédula', [filtrarCobros(lista, { busqueda: 'io5' }).length, filtrarCobros(lista, { busqueda: 'gómez' }).length, filtrarCobros(lista, { busqueda: 'gomez' }).length, filtrarCobros(lista, { busqueda: '18.222' }).length], [1, 1, 1, 1]);
check('el orden: con cambio de monto, pendientes del más viejo al más nuevo y cargados del más nuevo al más viejo', ordenarCobros(filtrarCobros(lista)).map((c) => c.codigo), ['AO4', 'AO1', 'AO2', 'IO5', 'AO3']);
check('el resumen cuenta por estado, suma por moneda y cuenta las alertas', (({ PENDIENTE, CARGADO, alertas }) => [PENDIENTE.cantidad, PENDIENTE.montos.BS, CARGADO.cantidad, CARGADO.montos.BS, alertas])(resumenCobros(lista)), [3, 11392, 2, 11392, 1]);
check('los días que lleva esperando', [diasEsperando(lista[0], AHORA), diasEsperando(lista[4], AHORA)], [3, 0]);
check('por período y técnico para Finanzas, los más nuevos primero', [cobrosDelPeriodo(lista, { desde: '2026-10-29', hasta: '2026-10-30' }).map((c) => c.codigo), cobrosDelPeriodo(lista, { desde: '2026-10-01', hasta: '2026-10-30' }, { tecnico: 'pedro' }).map((c) => c.codigo)], [['IO5', 'AO2'], ['IO5']]);

// --- El técnico aún no registró el pago: el cobro se ve pero no se puede marcar como cargado ---
const DIA_DEL_PAGO = Date.parse('2026-11-11T15:00:00-04:00');
const sinPagoTecnico = { ...cobro, creadoEn: DIA_DEL_PAGO, historial: [] };
const conPagoTecnico = { ...sinPagoTecnico, pagoCliente: { tipo: 'PAGO', pago: { moneda: 'BS', forma: 'Efectivo', monto: 5696 }, nota: '', compartidoCon: null } };
const pagaDespues = { ...sinPagoTecnico, pagoCliente: { tipo: 'DESPUES', pago: null, nota: 'paga el viernes', compartidoCon: null } };
check('un cobro emitido desde que se pide el pago y sin pago del técnico está esperando', faltaElPagoDelTecnico(sinPagoTecnico), true);
check('con el pago registrado, con "paga después" o "pagó junto con otra" ya no espera', [conPagoTecnico, pagaDespues, { ...sinPagoTecnico, pagoCliente: { tipo: 'JUNTO', pago: null, nota: '', compartidoCon: { id: 'X', codigo: 'AO1' } } }].map((c) => faltaElPagoDelTecnico(c)), [false, false, false]);
check('un cobro anulado o anterior a que se pidiera el pago no espera nada', [faltaElPagoDelTecnico({ ...sinPagoTecnico, anulado: true }), faltaElPagoDelTecnico({ ...sinPagoTecnico, creadoEn: Date.parse('2026-11-09T12:00:00-04:00') }), faltaElPagoDelTecnico({ ...sinPagoTecnico, creadoEn: 0 }), faltaElPagoDelTecnico(null)], [false, false, false, false]);
const bloqueado = armarCarga(sinPagoTecnico, {}, { por: 'adm', ahora: DIA_DEL_PAGO + 1 });
check('Administración no puede marcarlo como cargado mientras falte el pago del técnico', [bloqueado.error, bloqueado.cambios], [MENSAJE_SIN_PAGO_DEL_TECNICO, undefined]);
check('con el pago del técnico sí se puede cargar', [conPagoTecnico, pagaDespues].map((c) => armarCarga(c, {}, { por: 'adm', ahora: DIA_DEL_PAGO + 1 }).cambios?.estado), [ESTADO_COBRO.CARGADO, ESTADO_COBRO.CARGADO]);
check('devolver a pendiente no se frena por esto', armarDevolucionCobro({ ...sinPagoTecnico, estado: ESTADO_COBRO.CARGADO }, { por: 'adm', ahora: DIA_DEL_PAGO + 2 }).cambios?.estado, ESTADO_COBRO.PENDIENTE);
const listaSinPago = [sinPagoTecnico, { ...conPagoTecnico, id: 'T9' }, { ...sinPagoTecnico, id: 'T8', estado: ESTADO_COBRO.CARGADO }];
check('el filtro "Sin pago del técnico" muestra los que lo esperan', filtrarCobros(listaSinPago, { estado: 'SIN_PAGO' }).map((c) => c.id), [sinPagoTecnico.id, 'T8']);
check('el resumen cuenta solo los pendientes que esperan el pago del técnico', resumenCobros(listaSinPago).sinPago, 1);

// --- Plantilla para ver en Administración ---
const ordenConPlantillaFinal = { ...instalacion, plantillaFinal: 'PLANTILLA FINAL DEL TECNICO' };
const ordenConPlantillaOriginal = { ...instalacion, plantillaOriginal: 'IN100\n*Mac:*\n*Cliente:* Javier' };
check('si la orden tiene plantillaFinal la devuelve directo', textoPlantillaDeCobro(cobro, ordenConPlantillaFinal), 'PLANTILLA FINAL DEL TECNICO');
check('si tiene plantillaOriginal la procesa con datos de la orden', textoPlantillaDeCobro(cobro, ordenConPlantillaOriginal).includes('IO3'), true);
check('si no hay orden muestra un resumen de los datos del cobro', textoPlantillaDeCobro(cobro, null).includes('AO7'), true);

if (failures > 0) {
  console.log(`\n${failures} prueba(s) fallaron.`);
  process.exit(1);
}
console.log('\nTodas las pruebas pasaron.');
