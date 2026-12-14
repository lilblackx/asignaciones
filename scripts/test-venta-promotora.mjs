// Prueba la venta que crea una PROMOTORA con permiso (puedeCrearVentas): la orden que arma (instalación pendiente, sin técnico,
// código "IS" sin número), lo que se valida antes de guardar y cómo la plantilla pegada rellena el formulario. No necesita el
// emulador (las reglas se prueban en `npm run test:rules`). Uso: `npm run test:venta`.
import { readFileSync } from 'node:fs';
import { MENSAJE_UBICACION_OBLIGATORIA, ubicacionObligatoria } from '../src/utils/ubicacion.js';
import { armarVentaPromotora, camposDePlantillaVenta, errorVentaPromotora, esReconexionPorNumerar, esVentaPorNumerar, tecnicoDePlantilla, textoAvisoVenta, TEXTO_AVISO_NUEVA_RECONEXION, TEXTO_AVISO_NUEVA_VENTA } from '../src/utils/ventaPromotora.js';
import { esVentaDelTecnico } from '../src/utils/tecnicoVenta.js';

let failures = 0;
const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const datos = { cedula: '12.345.678', tipoDocumento: 'V', nombre: 'ana pérez', telefono: '0414-1234567', direccion: 'Av. 5', falla: 'MRTV', promotora: 'sariana', ubicacion: 'https://maps.app.goo.gl/abc', nap: '', plantillaOriginal: 'texto', plan: { id: 'plan1', nombre: 'Hasta 1 GB' }, costo: '30,00', costoMoneda: 'USD' };
const propia = { verTodas: false, promotoraClaves: ['sariana'] };

const ahora = new Date('2026-10-19T10:00:00-04:00');
const venta = armarVentaPromotora(datos, { username: 'sariana', nombre: 'Sariana Gómez' }, ahora);
check('la venta es una instalación pendiente y sin técnico', [venta.tipoTrabajo, venta.estado, venta.tecnico, venta.isAsignado], ['INSTALACIÓN', 'PENDIENTE', '', false]);
check('el código queda sin número (la oficina lo numera al asignar técnico)', /^I[A-Z]{1,2}$/.test(venta.codigo), true);
check('guarda el promotor con su clave y quién la creó', [venta.promotora, venta.promotoraClave, venta.creado, venta.creadoNombre], ['Sariana', 'sariana', 'sariana', 'Sariana Gómez']);
check('guarda el plan elegido y el monto escrito de la instalación con su moneda', [venta.planId, venta.planNombre, venta.costoInstalacion, venta.costoMoneda], ['plan1', 'Hasta 1 GB', 30, 'USD']);
check('guarda la plantilla pegada para poder copiarla después', venta.plantillaOriginal, 'texto');
check('no trae campos de cobro, instalación ni viaje (las reglas no los dejan pasar)', ['cobroBs', 'instalacion', 'enCamino', 'serialEquipo'].filter((c) => c in venta), []);
check('el historial arranca vacío', venta.historialEdiciones, []);
check('lleva la marca de venta de promotora (la oficina recibe el aviso)', venta.ventaPromotora, true);
check('sin instalador es una instalación normal: ni técnico ni marca de venta de técnico', [venta.tecnico, 'ventaTecnico' in venta, 'ventaTecnicoId' in venta], ['', false, false]);
const conNap = armarVentaPromotora({ ...datos, nap: ' N10D14 ', napCoordenadas: 'Lat: 10.6616 / Lng: -71.7061' }, { username: 'sariana', nombre: 'Sariana' }, ahora);
check('la NAP y sus coordenadas (de Tomodat o pegadas) se guardan normalizadas', [conNap.nap, conNap.napCoordenadas], ['N10D14', '10.6616, -71.7061']);
check('sin coordenadas de NAP queda vacío', venta.napCoordenadas, '');
check('unas coordenadas de NAP inválidas impiden guardar', errorVentaPromotora({ ...datos, napCoordenadas: 'hola' }, propia).startsWith('Coordenadas de la NAP'), true);
check('el aviso a la oficina solo dice "Nueva venta"', TEXTO_AVISO_NUEVA_VENTA, 'Nueva venta');

// --- Observación de la venta ---
check('sin observación la venta queda con la observación vacía', venta.observacion, '');
const conObs = armarVentaPromotora({ ...datos, observacion: '  Prefiere la visita en la tarde  ' }, { username: 'sariana', nombre: 'Sariana' }, ahora);
check('la observación se guarda sin espacios de los lados', conObs.observacion, 'Prefiere la visita en la tarde');
check('es observación interna: no sale en el WhatsApp al cliente', [venta.observacionInterna, conObs.observacionInterna], [true, true]);
check('de hasta 500 letras vale; con más no se guarda', [errorVentaPromotora({ ...datos, observacion: 'x'.repeat(500) }, propia), errorVentaPromotora({ ...datos, observacion: 'x'.repeat(501) }, propia) !== ''], ['', true]);

// --- Validación ---
check('una venta completa no tiene error', errorVentaPromotora(datos, propia), '');
check('sin teléfono no se guarda', errorVentaPromotora({ ...datos, telefono: '  ' }, propia) !== '', true);
check('sin tipo de instalación no se guarda', errorVentaPromotora({ ...datos, falla: '' }, propia) !== '', true);
check('sin ubicación del cliente no se guarda (ni con espacios)', [errorVentaPromotora({ ...datos, ubicacion: '' }, propia), errorVentaPromotora({ ...datos, ubicacion: '   ' }, propia)], [MENSAJE_UBICACION_OBLIGATORIA, MENSAJE_UBICACION_OBLIGATORIA]);
check('unas coordenadas escritas a mano valen como ubicación', errorVentaPromotora({ ...datos, ubicacion: '10.4806, -66.9036' }, propia), '');
check('la ubicación de la NAP sigue siendo opcional', errorVentaPromotora({ ...datos, napCoordenadas: '' }, propia), '');
check('ubicacionObligatoria: instalación abierta sí; cerrada, cancelada y otros trabajos no', [
  ubicacionObligatoria({ tipoTrabajo: 'INSTALACIÓN', estado: 'PENDIENTE' }), ubicacionObligatoria({ tipoTrabajo: 'INSTALACIÓN', estado: 'PRE-FINALIZADO' }),
  ubicacionObligatoria({ tipoTrabajo: 'INSTALACIÓN', estado: 'FINALIZADO' }), ubicacionObligatoria({ tipoTrabajo: 'INSTALACIÓN', estado: 'CANCELADO' }), ubicacionObligatoria({ tipoTrabajo: 'AVERÍA', estado: 'PENDIENTE' }),
], [true, true, false, false, false]);
check('sin promotor no se guarda', errorVentaPromotora({ ...datos, promotora: 'N/A' }, propia) !== '', true);
check('el promotor de otra persona no vale (no la vería después)', errorVentaPromotora({ ...datos, promotora: 'María' }, propia) !== '', true);
check('ventas (ve todas) puede poner cualquier promotor', errorVentaPromotora({ ...datos, promotora: 'María' }, { verTodas: true, promotoraClaves: [] }), '');
check('el nombre con otra mayúscula o tilde sigue siendo el suyo', errorVentaPromotora({ ...datos, promotora: 'ALEXIS AÑEZ' }, { verTodas: false, promotoraClaves: ['alexis anez'] }), '');
check('sin plan no se guarda', errorVentaPromotora({ ...datos, plan: null }, propia), 'Elige el plan.');

// --- Plantilla ---
const plantilla = 'Nombre: Ana Pérez\nC.I: V-12345678\nTeléfono: 0414-1234567\nDirección: Av. 5\nServicio a contratar: MRTV\nPromotor: Sariana\nInstalador: Gerardo Molero\nCosto de instalación: 30$';
const campos = camposDePlantillaVenta(plantilla);
check('la plantilla rellena los datos del cliente y ningún costo', [campos.nombre, campos.telefono, campos.falla, campos.promotora, 'costo' in campos, 'costoMoneda' in campos], ['Ana Pérez', '0414-1234567', 'MRTV', 'Sariana', false, false]);
check('el instalador de la plantilla no se aplica (la oficina asigna el técnico)', 'instalador' in campos, false);

// --- Técnico: solo el de la plantilla ---
const tecnicos = [{ name: 'GERARDO MOLERO' }, { name: 'EDGAR MONTERO' }];
check('el instalador de la plantilla se empareja con el técnico registrado', tecnicoDePlantilla(plantilla, tecnicos), 'GERARDO MOLERO');
check('un nombre corto también (Edgar -> EDGAR MONTERO)', tecnicoDePlantilla('Instalador: Edgar', tecnicos), 'EDGAR MONTERO');
check('no distingue mayúsculas, tildes ni espacios de más', [tecnicoDePlantilla('Instalador: GERARDO molero', tecnicos), tecnicoDePlantilla('*Instalador:*   gerardo   MOLERO ', tecnicos), tecnicoDePlantilla('Instalador: Géràrdo Molero', tecnicos), tecnicoDePlantilla('Instalador: gerardo molero', [{ name: 'Gerardo Molero' }])], ['GERARDO MOLERO', 'GERARDO MOLERO', 'GERARDO MOLERO', 'Gerardo Molero']);
check('la misma lógica de la oficina: "JOSE" o "Jose Suarez" son el técnico JOSE SUAREZ; con dos Jose no se elige ninguno', [tecnicoDePlantilla('Instalador: JOSE', [{ name: 'JOSE SUAREZ' }]), tecnicoDePlantilla('Instalador: Jose Suarez', [{ name: 'JOSE SUAREZ' }]), tecnicoDePlantilla('Instalador: JOSE', [{ name: 'JOSE SUAREZ' }, { name: 'JOSE PEREZ' }])], ['JOSE SUAREZ', 'JOSE SUAREZ', '']);
check('un instalador que no es técnico registrado no asigna a nadie', tecnicoDePlantilla('Instalador: Juan Pérez', tecnicos), '');
check('sin instalador no hay técnico', tecnicoDePlantilla('Nombre: Ana', tecnicos), '');
check('sin la lista de técnicos no se asigna', tecnicoDePlantilla(plantilla, []), '');
const conTecnico = armarVentaPromotora({ ...datos, tecnico: 'GERARDO MOLERO', tecnicoId: 'GERARDO MOLERO' }, { username: 'sariana', nombre: 'Sariana' }, ahora);
check('con técnico: queda asignado y marcado como venta suya', [conTecnico.tecnico, conTecnico.ventaTecnico, esVentaDelTecnico(conTecnico.ventaTecnico, conTecnico.tecnico)], ['GERARDO MOLERO', 'GERARDO MOLERO', true]);
check('sin técnico: no lleva marca de venta', ['ventaTecnico' in venta, venta.tecnico], [false, '']);
check('la oficina numera la venta que llega con técnico y sin número', esVentaPorNumerar({ ...conTecnico, tipoTrabajo: 'INSTALACIÓN' }), true);
check('no numera la que ya tiene número, no tiene técnico o no está pendiente', [esVentaPorNumerar({ ...conTecnico, codigo: 'IS12' }), esVentaPorNumerar(venta), esVentaPorNumerar({ ...conTecnico, estado: 'FINALIZADO' })], [false, false, false]);

// --- Cableado: lo que no se puede probar sin pantalla ---
const app = leer('../src/components/PromotoraApp.jsx');
check('el botón "Nueva venta" va en el encabezado y solo sale con el permiso', /accion=\{puedeCrearVentas \? \{ texto: 'Nuevo'/.test(app), true);
check('el permiso viene de la sesión y solo vale para PROMOTORA', /puedeCrearVentas: profile\?\.role === 'PROMOTORA' && profile\?\.puedeCrearVentas === true/.test(leer('../src/hooks/useAuth.js')), true);
check('el Worker guarda el permiso solo en PROMOTORA', /puedeCrearVentas: \{ booleanValue: role === 'PROMOTORA' && puedeCrearVentas === true \}/.test(leer('../cf-worker/src/index.js')), true);
check('el técnico se toma de la plantilla: el formulario no tiene selector de técnico', !/TecnicoField|technicians\.map/.test(leer('../src/components/modals/NuevaVentaModal.jsx')), true);
check('la oficina numera y avisa al técnico de las ventas por numerar', /esVentaPorNumerar\(t\)/.test(leer('../src/hooks/useTickets.js')) && /notifyTicketChange\(null, guardada\)/.test(leer('../src/hooks/useTickets.js')), true);
check('la marca "Tu venta" sale al técnico y "Venta" a la oficina (lista de celular y tabla)', ['../src/components/TicketsMobileList.jsx', '../src/components/TicketsTable.jsx'].every((r) => /<InsigniaVentaTecnico ticket=\{ticket\} paraTecnico=\{isTecnico\} \/>/.test(leer(r))), true);
check('las reglas exigen el permiso, instalación pendiente y sin técnico', /function creaVentaPromotora/.test(leer('../firestore.rules')) && /creaVentaPromotora\(appId, perfil\)\);/.test(leer('../firestore.rules')), true);

// Reconexión que carga la promotora: sin técnico, sin monto, código "A.." sin número, plan obligatorio y ubicación opcional.
const datosRx = { ...datos, tipoTrabajo: 'RECONEXIÓN', falla: '', costo: '', ubicacion: '', tecnico: 'GERARDO MOLERO', tecnicoId: 't1' };
const rx = armarVentaPromotora(datosRx, { username: 'sariana', nombre: 'Sariana Gómez' }, ahora);
check('reconexión: tipo, falla, sin técnico y pendiente', [rx.tipoTrabajo, rx.falla, rx.tecnico, rx.estado, rx.ventaPromotora], ['RECONEXIÓN', 'RECONEXIÓN', '', 'PENDIENTE', true]);
check('reconexión: código "A.." sin número', /^A[A-Z]{1,2}$/.test(rx.codigo), true);
check('reconexión: sin monto ni marca de venta de técnico', ['costoInstalacion', 'costoMoneda', 'costoNota', 'ventaTecnico', 'ventaTecnicoId'].filter((c) => c in rx), []);
check('reconexión: guarda el plan y el promotor', [rx.planId, rx.planNombre, rx.promotoraClave], ['plan1', 'Hasta 1 GB', 'sariana']);
check('reconexión: sin ubicación, tipo ni monto se puede guardar', errorVentaPromotora(datosRx, propia), '');
check('reconexión: el plan sigue siendo obligatorio', errorVentaPromotora({ ...datosRx, plan: null }, propia), 'Elige el plan.');
check('reconexión: el promotor sigue siendo obligatorio', Boolean(errorVentaPromotora({ ...datosRx, promotora: '' }, { verTodas: true, promotoraClaves: [] })), true);
check('reconexión: la oficina la numera aunque no tenga técnico', [esReconexionPorNumerar(rx), esVentaPorNumerar(rx)], [true, false]);
check('reconexión: no numera la ya numerada, cancelada o de la oficina', [esReconexionPorNumerar({ ...rx, codigo: 'AS12' }), esReconexionPorNumerar({ ...rx, estado: 'CANCELADO' }), esReconexionPorNumerar({ ...rx, ventaPromotora: false })], [false, false, false]);
check('el aviso dice "Nueva reconexión" o "Nueva venta"', [textoAvisoVenta(rx), textoAvisoVenta(venta)], [TEXTO_AVISO_NUEVA_RECONEXION, TEXTO_AVISO_NUEVA_VENTA]);
check('la oficina numera las reconexiones por numerar', /esReconexionPorNumerar\(t\)/.test(leer('../src/hooks/useTickets.js')) && /numerarYGuardar\(/.test(leer('../src/hooks/useTickets.js')), true);
check('las reglas aceptan la reconexión de la promotora (código A, sin técnico ni monto)', /orden\.tipoTrabajo == 'RECONEXIÓN'[\s\S]{0,200}\^A\[A-Z\]\{1,2\}\$/.test(leer('../firestore.rules')), true);

console.log(failures === 0 ? '\nTodo bien.' : `\n${failures} fallo(s).`);
process.exit(failures === 0 ? 0 : 1);
