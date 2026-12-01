// Prueba los avisos de una fila de la Revisión de órdenes (src/components/revision/FilaRevision.jsx): cada motivo por el que una orden no se puede aprobar (falta el pago del cliente, faltan las fotos, no tiene concepto
// o técnico, es una garantía sin resolver) se dice una sola vez, y las órdenes que no son instalaciones no esperan fotos. Dibuja de verdad la fila (en el servidor, sin navegador). No necesita el emulador.
// Uso: `npm run test:filarevision`.
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const servidor = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const textoPlano = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const veces = (texto, re) => (texto.match(re) || []).length;
// Los botones de la fila: su texto y si están apagados.
const botones = (html) => [...html.matchAll(/<button[\s\S]*?<\/button>/g)].map((m) => ({ texto: textoPlano(m[0]), apagado: /\sdisabled=""/.test(m[0].slice(0, m[0].indexOf('>') + 1)) }));
const boton = (html, texto) => botones(html).find((b) => b.texto === texto);

try {
  const Fila = (await servidor.ssrLoadModule('/src/components/revision/FilaRevision.jsx')).default;
  const { CAJA_ACTIVA } = await servidor.ssrLoadModule('/src/constants.js');
  const noop = () => {};
  const futura = Date.now() + 2 * 24 * 3600 * 1000;
  const pago = { tipo: 'DESPUES', pago: null, nota: 'Paga el viernes', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'jose', registradoEn: futura };
  const instalacion = { id: 'k1', codigo: 'AI7', nombre: 'Ana', tecnico: 'JOSE', tipoTrabajo: 'INSTALACIÓN', falla: 'SM', estado: 'FINALIZADO', finalizadoEn: futura };
  const item = (extra = {}, orden = {}) => ({
    clave: 'k1', dia: '2026-11-14', concepto: 'INSTALACION', conceptoOriginal: 'INSTALACION', tecnico: 'JOSE', tecnicoOriginal: 'JOSE', firma: 'f',
    estadoRevision: 'PENDIENTE', revision: null, revisionAnterior: null, cambioDespues: false, corregida: false, garantiaDe: null, descuento: 0, descuentoDe: null, garantiaSinDescuento: '', garantiaResuelta: false,
    orden: { ...instalacion, pagoCliente: pago, ...orden }, ...extra,
  });
  const fila = (it, props = {}) => renderToString(createElement(Fila, { item: it, precio: 25, tasa: 40, tecnicos: ['JOSE'], ocupado: false, onAccion: noop, onDeshacer: noop, onVerOrden: noop, onRegistrarPago: noop, ...props }));

  // Instalación con el pago hecho y sin fotos: espera las fotos.
  const sinFotos = fila(item());
  const textoSinFotos = textoPlano(sinFotos);
  check('instalación sin fotos: el aviso de las fotos sale una sola vez y dice qué hacer', [veces(textoSinFotos, /Faltan las fotos/g), textoSinFotos.includes('apruébala sin ellas con un motivo')], [1, true]);
  check('el aviso empieza reducido a su título con "Ver detalle": la explicación está plegada', [Boolean(boton(sinFotos, 'Ver detalle')), /<div id="[^"]*" hidden="">/.test(sinFotos)], [true, true]);
  check('instalación sin fotos: "Aprobar" está apagado y "Aprobar sin detalles" disponible', [boton(sinFotos, 'Aprobar')?.apagado, Boolean(boton(sinFotos, 'Aprobar sin detalles')), boton(sinFotos, 'Aprobar sin detalles')?.apagado], [true, true, false]);

  // Varios motivos a la vez van en un solo aviso, que al abrirlo los enumera. (La diferencia de Caja no depende de que el módulo esté encendido.)
  const efectivo = { tipo: 'PAGO', pago: { forma: 'Efectivo', moneda: 'USD', monto: 25, pagadoEn: futura }, nota: '', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'jose', registradoEn: futura };
  const conDiferencia = fila(item({ caja: { esperadoUsd: 25, esperadoBs: 0, recibidoUsd: 20, recibidoBs: 0, diferencia: true, motivo: 'Entregó 20 $', por: 'caja', en: futura + 1000 } }, { pagoCliente: efectivo }));
  const textoConDiferencia = textoPlano(conDiferencia);
  check('dos motivos a la vez: un solo aviso con un solo "Ver detalle", que dice cuántos son y los enumera', [
    botones(conDiferencia).filter((b) => b.texto === 'Ver detalle').length, textoConDiferencia.includes('2 avisos'), textoConDiferencia.includes('Faltan las fotos'), textoConDiferencia.includes('Monto distinto en Caja'), textoConDiferencia.includes('Motivo: Entregó 20 $'),
  ], [1, true, true, true, true]);

  // Con el efectivo sin recibir en Caja no se puede aprobar ni sin detalles: el botón no sale hasta que Caja reciba. (Con Caja apagada no frena nada.)
  const sinRecibir = fila(item({}, { pagoCliente: efectivo }));
  const yaRecibido = fila(item({ caja: { esperadoUsd: 25, esperadoBs: 0, recibidoUsd: 25, recibidoBs: 0, diferencia: false, motivo: '', por: 'caja', en: futura + 1000 } }, { pagoCliente: efectivo }));
  check(`"Aprobar sin detalles" espera a que Caja reciba el efectivo (Caja ${CAJA_ACTIVA ? 'encendida' : 'apagada'})`, [
    Boolean(boton(sinRecibir, 'Aprobar sin detalles')), Boolean(boton(yaRecibido, 'Aprobar sin detalles')), textoPlano(sinRecibir).includes('cuando Caja reciba el efectivo'),
  ], [!CAJA_ACTIVA, true, CAJA_ACTIVA]);

  // Instalación sin el pago: espera el pago (primero el pago; las fotos se piden cuando ya esté).
  const sinPago = fila(item({}, { pagoCliente: undefined }));
  const textoSinPago = textoPlano(sinPago);
  check('instalación sin pago: el aviso del pago sale una sola vez, con quién lo registra, qué hacer si no puede y que no se aprueba hasta registrarlo', [
    veces(textoSinPago, /Falta el pago/g), textoSinPago.includes('Lo registra el técnico (Jose)'), textoSinPago.includes('si no puede, regístralo tú'), textoSinPago.includes('No se puede aprobar hasta que esté registrado'),
  ], [1, true, true, true]);
  check('instalación sin pago: tiene "Registrar el pago", "Aprobar" apagado, y el aviso de las fotos todavía no (no se aprueba sin el pago y las fotos se piden después)', [Boolean(boton(sinPago, 'Registrar el pago')), boton(sinPago, 'Aprobar')?.apagado, veces(textoSinPago, /Faltan las fotos/g), Boolean(boton(sinPago, 'Aprobar sin detalles'))], [true, true, 0, false]);

  // Los botones van siempre en el mismo orden: "Aprobar" primero (aunque esté apagado) y después lo que destraba la orden.
  const primeros = (html) => botones(html).map((b) => b.texto).filter((t) => ['Aprobar', 'Registrar el pago', 'Aprobar sin detalles', 'Resolver garantía'].includes(t));
  check('"Aprobar" va siempre primero', [primeros(sinFotos), primeros(sinPago), primeros(fila(item({ garantiaDe: { id: 'g0', codigo: 'AO1', tecnico: 'LUIS' } })))[0]], [['Aprobar', 'Aprobar sin detalles'], ['Aprobar', 'Registrar el pago'], 'Aprobar']);

  // Una avería no espera fotos: sin avisos y se aprueba directo.
  const averia = fila(item({ concepto: 'AVERIA', conceptoOriginal: 'AVERIA' }, { tipoTrabajo: 'AVERÍA', falla: 'LOS' }));
  const textoAveria = textoPlano(averia);
  check('avería sin fotos: ningún aviso de fotos ni del pago, sin "Aprobar sin detalles" y "Aprobar" activo', [veces(textoAveria, /Faltan las fotos|Falta el pago/g), Boolean(boton(averia, 'Aprobar sin detalles')), boton(averia, 'Aprobar')?.apagado], [0, false, false]);

  // Lo que no es ni el pago ni las fotos (sin concepto, sin técnico) va debajo de los botones, una vez.
  const sinConcepto = fila(item({ concepto: '', conceptoOriginal: '' }));
  const textoSinConcepto = textoPlano(sinConcepto);
  check('sin concepto: el aviso sale una vez (debajo de los botones), junto al de las fotos que también faltan, y "Aprobar" apagado', [veces(textoSinConcepto, /Elige el concepto con que se paga/g), veces(textoSinConcepto, /Faltan las fotos/g), boton(sinConcepto, 'Aprobar')?.apagado], [1, 1, true]);
  const sinTecnico = fila(item({ tecnico: '', tecnicoOriginal: '' }, { tecnico: '' }));
  check('sin técnico: el aviso sale una vez', veces(textoPlano(sinTecnico), /La orden no tiene técnico: corrígelo antes de aprobarla/g), 1);
  const variosMotivos = textoPlano(fila(item({ concepto: '', conceptoOriginal: '' }, { pagoCliente: undefined })));
  check('sin concepto y sin pago: cada motivo una sola vez', [veces(variosMotivos, /Falta el pago/g), veces(variosMotivos, /Elige el concepto con que se paga/g)], [1, 1]);

  // Una garantía sin resolver ya se dice arriba, con la orden original.
  const garantia = textoPlano(fila(item({ garantiaDe: { id: 'g0', codigo: 'AO1', tecnico: 'LUIS' } })));
  check('garantía de otro técnico sin resolver: el aviso sale una sola vez', veces(garantia, /garantía de otro técnico/gi), 1);

  // Lo ya aprobado no vuelve a avisar nada.
  const aprobada = textoPlano(fila(item({ estadoRevision: 'APROBADA', revision: { estado: 'APROBADA', por: 'admin', en: futura } })));
  check('una orden ya aprobada no avisa de lo que le falta', veces(aprobada, /Faltan las fotos|Falta el pago|Elige el concepto/g), 0);
} finally {
  await servidor.close();
}

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
process.exit(0);
