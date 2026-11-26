// Prueba el cobro acordado con el cliente al crear la orden (src/utils/cobroAcordado.js): se guarda, se preselecciona al finalizar y avisa
// en las garantías y cuando el técnico cambió el trabajo. No necesita el emulador.
// Uso: `npm run test:cobroacordado`.
import { COBRO_EXONERADO, COBRO_OTRO, COBRO_VISITA } from '../src/utils/cobro.js';
import {
  COBRO_PAGADA, COBRO_SEL_INICIAL, avisoCambioDeTrabajo, cobroAcordadoDe, cobroInicialDeOrden, formularioCobroAcordado, mismoCobroAcordado, resolverCobroAcordado, sellarCobroAcordado,
  sugiereExonerar, textoCobroAcordado,
} from '../src/utils/cobroAcordado.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}, llegó ${a}`); }
}

// --- Del formulario a lo que se guarda ---
check('sin elegir nada ni escribir nota no se guarda nada', resolverCobroAcordado(COBRO_SEL_INICIAL), { valor: null });
check('solo una nota (sin definir) se guarda con la nota', resolverCobroAcordado({ ...COBRO_SEL_INICIAL, nota: '  revisión   de equipos ' }), { valor: { modo: '', monto: '', moneda: 'BS', nota: 'revisión de equipos' } });
check('visita técnica', resolverCobroAcordado({ ...COBRO_SEL_INICIAL, modo: COBRO_VISITA }), { valor: { modo: COBRO_VISITA, monto: '', moneda: 'BS', nota: '' } });
check('exonerada con su motivo', resolverCobroAcordado({ ...COBRO_SEL_INICIAL, modo: COBRO_EXONERADO, nota: 'cliente antiguo' }), { valor: { modo: COBRO_EXONERADO, monto: '', moneda: 'BS', nota: 'cliente antiguo' } });
check('otro monto en dólares', resolverCobroAcordado({ modo: COBRO_OTRO, otro: '30,00', moneda: 'USD', nota: '' }), { valor: { modo: COBRO_OTRO, monto: '30', moneda: 'USD', nota: '' } });
check('otro monto en bolívares con decimales', resolverCobroAcordado({ modo: COBRO_OTRO, otro: '5.696,50', moneda: 'BS', nota: '' }).valor.monto, '5.696,5');
check('otro monto sin escribir o en cero es un error', [resolverCobroAcordado({ modo: COBRO_OTRO, otro: '', moneda: 'BS' }).error, resolverCobroAcordado({ modo: COBRO_OTRO, otro: '0,00', moneda: 'BS' }).error], ['Escribe el monto a cobrar.', 'El monto debe ser mayor a 0.']);
check('un modo desconocido se trata como sin definir', resolverCobroAcordado({ modo: 'XX', nota: '' }), { valor: null });
check('la nota se corta a 200 letras', resolverCobroAcordado({ modo: '', nota: 'a'.repeat(300) }).valor.nota.length, 200);

// --- Pagada: el cliente ya pagó al acordar el trabajo ---
const pagoZelle = { moneda: 'USD', forma: 'Zelle', monto: 30, banco: 'Bank of America', titular: 'Carlos Pérez', cuentaEmpresa: 'Zelle · pagos@x.com', referencia: '8841207', pagadoEn: 1793000000000 };
const pagoMovil = { moneda: 'BS', forma: 'Pago móvil', monto: 5696.5, banco: 'Banesco', titular: '', cuentaEmpresa: 'Pago Móvil · BNC · 0412', referencia: '004512', pagadoEn: 1793000000000 };
check('pagada sin los datos del pago todavía: no es un error, falta el pago', resolverCobroAcordado({ modo: COBRO_PAGADA, otro: '', moneda: 'BS', nota: '' }), { valor: null, falta: true });
check('pagada en dólares: el monto y la moneda salen del pago, con su nota', resolverCobroAcordado({ modo: COBRO_PAGADA, moneda: 'BS', nota: 'ignorada' }, { pago: pagoZelle, nota: 'Zelle de Carlos' }),
  { valor: { modo: COBRO_PAGADA, monto: '30', moneda: 'USD', nota: 'Zelle de Carlos', pago: pagoZelle } });
check('pagada en bolívares con decimales', resolverCobroAcordado({ modo: COBRO_PAGADA }, { pago: pagoMovil, nota: '' }).valor.monto, '5.696,5');
const ordenPagada = { tipoTrabajo: 'AVERÍA', cobroAcordado: { modo: COBRO_PAGADA, monto: '30', moneda: 'USD', nota: 'Zelle de Carlos', pago: pagoZelle, por: 'rcova', en: 1 } };
check('una orden pagada conserva el pago al leerla', cobroAcordadoDe(ordenPagada).pago, pagoZelle);
check('el texto dice pagada, el monto y la forma', textoCobroAcordado(cobroAcordadoDe(ordenPagada)), 'Pagada · 30 $ · Zelle · Zelle de Carlos');
check('al finalizar el cobro se abre con el monto que ya pagó', cobroInicialDeOrden(ordenPagada), { modo: COBRO_OTRO, otro: '30,00', moneda: 'USD' });
check('al editar: el formulario trae el pago y se vuelve a guardar igual sin perderlo', resolverCobroAcordado(formularioCobroAcordado(ordenPagada)).valor.pago, pagoZelle);
check('al editar: cambiar a otro modo suelta el pago', resolverCobroAcordado({ ...formularioCobroAcordado(ordenPagada), modo: COBRO_EXONERADO }).valor, { modo: COBRO_EXONERADO, monto: '', moneda: 'BS', nota: 'Zelle de Carlos' });
check('dos cobros pagada con distinto pago no son el mismo', mismoCobroAcordado(ordenPagada.cobroAcordado, { ...ordenPagada.cobroAcordado, pago: { ...pagoZelle, referencia: '1' } }), false);
const mixtoPagado = resolverCobroAcordado({ modo: COBRO_PAGADA }, { pago: pagoZelle, pagos: [pagoZelle, pagoMovil], nota: 'Mitad y mitad' });
check('pagada con pago mixto conserva pagos[] y los muestra en el texto', [mixtoPagado.valor.pagos?.length, textoCobroAcordado(cobroAcordadoDe({ tipoTrabajo: 'AVERÍA', cobroAcordado: mixtoPagado.valor }))], [2, 'Pagada · 30 $ + 5.696,5 Bs · Zelle + Pago móvil · Mitad y mitad']);

// --- De la orden al formulario y de vuelta ---
const orden = (cobroAcordado, extra = {}) => ({ tipoTrabajo: 'AVERÍA', cobroAcordado, ...extra });
check('sin cobro acordado el formulario va vacío', formularioCobroAcordado(orden(undefined)), COBRO_SEL_INICIAL);
check('"otro monto" se muestra como lo escribe la calculadora', formularioCobroAcordado(orden({ modo: COBRO_OTRO, monto: '5.696,5', moneda: 'BS', nota: 'x' })), { modo: COBRO_OTRO, otro: '5.696,50', moneda: 'BS', nota: 'x' });
const ida = resolverCobroAcordado(formularioCobroAcordado(orden({ modo: COBRO_OTRO, monto: '30', moneda: 'USD', nota: '' }))).valor;
check('ida y vuelta no cambia el cobro', mismoCobroAcordado(ida, { modo: COBRO_OTRO, monto: '30', moneda: 'USD', nota: '' }), true);
check('cobroAcordadoDe ignora lo que no es válido', [cobroAcordadoDe({}), cobroAcordadoDe({ cobroAcordado: null }), cobroAcordadoDe({ cobroAcordado: 'x' }), cobroAcordadoDe({ cobroAcordado: { modo: 'XX', nota: '' } })], [null, null, null, null]);

// --- Quién lo anotó y cuándo ---
const previo = { modo: COBRO_EXONERADO, monto: '', moneda: 'BS', nota: '', por: 'rcova', en: 1000 };
check('sin cambios se conserva quién y cuándo', sellarCobroAcordado({ modo: COBRO_EXONERADO, monto: '', moneda: 'BS', nota: '' }, previo, { por: 'otro', en: 2000 }), previo);
check('si cambia se sella de nuevo', sellarCobroAcordado({ modo: COBRO_VISITA, monto: '', moneda: 'BS', nota: '' }, previo, { por: 'otro', en: 2000 }), { modo: COBRO_VISITA, monto: '', moneda: 'BS', nota: '', por: 'otro', en: 2000 });
check('quitar lo acordado lo borra', sellarCobroAcordado(null, previo, { por: 'otro' }), null);
check('dos "sin nada" son iguales', mismoCobroAcordado(null, undefined), true);

// --- Textos ---
check('texto del cobro acordado', [
  textoCobroAcordado(cobroAcordadoDe(orden({ modo: COBRO_EXONERADO, nota: 'revisión de equipos' }))),
  textoCobroAcordado(cobroAcordadoDe(orden({ modo: COBRO_OTRO, monto: '30', moneda: 'USD', nota: '' }))),
  textoCobroAcordado(cobroAcordadoDe(orden({ modo: COBRO_VISITA }))),
  textoCobroAcordado(cobroAcordadoDe(orden({ modo: '', nota: 'preguntar al cliente' }))),
  textoCobroAcordado(null),
], ['Exonerada · revisión de equipos', '30 $', 'Visita técnica', 'preguntar al cliente', '']);

// --- Al finalizar: el selector viene con lo acordado ---
check('sin lo acordado, el selector abre sin nada elegido', cobroInicialDeOrden(orden(undefined)), { modo: '', otro: '', moneda: 'BS' });
check('con solo una nota, tampoco viene nada elegido', cobroInicialDeOrden(orden({ modo: '', nota: 'algo' })).modo, '');
check('si se acordó la visita técnica, esa sí viene elegida', cobroInicialDeOrden(orden({ modo: COBRO_VISITA })).modo, COBRO_VISITA);
check('exonerada viene elegida', cobroInicialDeOrden(orden({ modo: COBRO_EXONERADO })), { modo: COBRO_EXONERADO, otro: '', moneda: 'BS' });
check('otro monto viene con el monto y la moneda', cobroInicialDeOrden(orden({ modo: COBRO_OTRO, monto: '30', moneda: 'USD' })), { modo: COBRO_OTRO, otro: '30,00', moneda: 'USD' });

// --- Garantías y cambio de trabajo ---
check('la garantía sugiere no cobrar; los demás trabajos no', ['GARANTIA', 'garantía', 'AVERÍA', 'RECONEXIÓN'].map((tipoTrabajo) => sugiereExonerar({ tipoTrabajo })), [true, true, false, false]);
check('aviso cuando el técnico reportó otro trabajo y había cobro acordado', avisoCambioDeTrabajo(orden({ modo: COBRO_VISITA }, { tipoVisita: 'RECABLEADO' })), 'El técnico reportó "Recableado". Confirma que lo acordado (Visita técnica) sigue aplicando para este trabajo.');
check('sin cobro acordado, sin modo o sin tipo de visita no hay aviso', [avisoCambioDeTrabajo(orden(undefined, { tipoVisita: 'RECABLEADO' })), avisoCambioDeTrabajo(orden({ modo: '', nota: 'x' }, { tipoVisita: 'RECABLEADO' })), avisoCambioDeTrabajo(orden({ modo: COBRO_VISITA }))], ['', '', '']);

console.log(failures ? `\n${failures} prueba(s) fallaron.` : '\nTodas las pruebas pasaron.');
process.exit(failures ? 1 : 0);
