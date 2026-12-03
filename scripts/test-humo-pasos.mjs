// Prueba de humo de los asistentes por pasos: dibuja de verdad (en el servidor, sin navegador) el formulario de pre-finalizar, la revisión de la oficina y la pantalla del cobro, y comprueba que abren sin romperse y en el primer
// paso que toca (indicador, número de paso, indicación y botones). No recorre los pasos siguientes (eso pide interacción); eso lo cubren las demás pruebas de pasos. No necesita el emulador.
// Uso: `npm run test:humopasos`.
import { createServer } from 'vite';
import { createElement, useState } from 'react';
import { renderToString } from 'react-dom/server';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const servidor = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const cargar = async (ruta) => (await servidor.ssrLoadModule(ruta)).default;
const dibujar = (Componente, props) => renderToString(createElement(Componente, props));
const textoPlano = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

try {
  const base = { id: 'T1', codigo: 'AO7', nombre: 'Ana', cedula: '12345678', telefono: '0414-1234567', direccion: 'Calle 1', tecnico: 'JOSE', historialEdiciones: [] };

  // --- Pre-finalizar del técnico ---
  const PreFinalizar = await cargar('/src/components/modals/PreFinalizarModal.jsx');
  const noop = () => {};
  const instalacion = textoPlano(dibujar(PreFinalizar, { ticket: { ...base, estado: 'PENDIENTE', tipoTrabajo: 'INSTALACIÓN', falla: 'SM' }, onConfirm: noop, onClose: noop }));
  check('pre-finalizar de una instalación abre en el paso 1 de 4 con Orden, Equipo, Cable y Cierre y el botón Siguiente', [/Paso 1 de 4/.test(instalacion), ['Orden', 'Equipo', 'Cable', 'Cierre'].every((p) => instalacion.includes(p)), instalacion.includes('Siguiente'), instalacion.includes('Pre-finalizar')], [true, true, true, true]);
  check('el primer paso de una instalación no pide tipo de visita ni muestra campos del equipo', [instalacion.includes('TIPO DE VISITA'), instalacion.includes('SERIAL')], [false, false]);

  const averia = textoPlano(dibujar(PreFinalizar, { ticket: { ...base, estado: 'PENDIENTE', tipoTrabajo: 'AVERÍA', falla: 'LOS', observacion: 'Revisa el conector.', observacionInterna: false }, onConfirm: noop, onClose: noop }));
  check('pre-finalizar de una avería sin tipo elegido abre en el paso 1 de 2 y pide elegir el tipo de visita, con la nota de la oficina en el primer paso', [/Paso 1 de 2/.test(averia), averia.toUpperCase().includes('TIPO DE VISITA'), averia.includes('elige el tipo de visita'), averia.toUpperCase().includes('NOTA DE LA OFICINA'), averia.includes('Revisa el conector.')], [true, true, true, true, true]);

  const devuelta = textoPlano(dibujar(PreFinalizar, { ticket: { ...base, estado: 'PENDIENTE', tipoTrabajo: 'AVERÍA', falla: 'LOS', historialEdiciones: [{ fecha: '12/11/26', operador: 'admin', tipo: 'devuelto', detalle: 'Devuelta al técnico | Motivo: Falta la potencia.', motivo: 'Falta la potencia.' }] }, onConfirm: noop, onClose: noop }));
  check('una orden devuelta muestra el motivo de la oficina en el primer paso', [devuelta.includes('Devuelta por Admin'), devuelta.includes('Falta la potencia.')], [true, true]);

  // --- Revisión de la oficina ---
  const Aprobar = await cargar('/src/components/modals/AprobarFinalizarModal.jsx');
  const revisar = (ticket) => textoPlano(dibujar(Aprobar, { ticket, actual: ticket, montoBs: '5.696', onConfirm: noop, onGuardarValores: noop, onDevolver: noop, onCopy: noop, onClose: noop }));
  const instalacionOficina = revisar({ ...base, estado: 'PRE-FINALIZADO', tipoTrabajo: 'INSTALACIÓN', falla: 'SM', instalacion: { serial: 'GPON12AB34CD', vlan: '120', nap: 'NAP 02', puerto: '5' } });
  check('la revisión de una instalación abre en el paso 1 de 4 (Revisar, Autorizar, Valores, Decisión) con "Devolver" en el pie', [/Paso 1 de 4/.test(instalacionOficina), ['Revisar', 'Autorizar', 'Valores', 'Decisión'].every((p) => instalacionOficina.includes(p)), instalacionOficina.includes('Devolver'), instalacionOficina.includes('Siguiente')], [true, true, true, true]);
  const averiaOficina = revisar({ ...base, estado: 'PRE-FINALIZADO', tipoTrabajo: 'AVERÍA', falla: 'LOS', tipoVisita: 'CONECTOR_EXTERNO', nap: 'NAP 03 - 2' });
  check('la revisión de una avería con NAP no tiene paso de autorizar: 4 pasos y los datos se llaman "Datos del cliente"', [/Paso 1 de 4/.test(averiaOficina), averiaOficina.includes('Autorizar'), averiaOficina.includes('Datos del cliente')], [true, false, true]);

  // --- Cobro del técnico ---
  const Cobro = await cargar('/src/components/modals/CobroResultanteModal.jsx');
  // Las fotos solo se piden en las instalaciones: una avería con cobro tiene el cobro y el pago; una instalación, el cobro, el pago y las fotos.
  const finalizadoEn = Date.now() + 5 * 24 * 3600 * 1000;
  const registro = { onRegistrar: noop, onPagaDespues: noop, otrasOrdenes: [], onPosponer: noop, onSubirDetalles: noop };
  const pantallaDelCobro = (ticket) => dibujar(Cobro, { ticket, formasPago: [], onCopy: noop, onClose: noop, registro });
  const orden = { ...base, estado: 'FINALIZADO', finalizadoEn, tipoTrabajo: 'AVERÍA', falla: 'LOS', tipoVisita: 'CONECTOR_EXTERNO', cobroBs: '5.696', cobroTipo: 'VISITA_TECNICA' };
  const htmlCobro = pantallaDelCobro(orden);
  const cobro = textoPlano(htmlCobro);
  check('el cobro de una avería abre en el paso 1 de 2 (Cobro, Pago) con el monto, Siguiente y "Hacerlo después", sin paso de fotos', [/Paso 1 de 2/.test(cobro), ['Cobro', 'Pago'].every((p) => cobro.includes(p)), !cobro.includes('Fotos'), cobro.includes('5.696'), cobro.includes('Siguiente'), cobro.includes('Hacerlo después')], [true, true, true, true, true, true]);
  check('el "Hacerlo después" de la avería dice que la oficina espera solo el pago', [htmlCobro.includes('hasta que registres el pago.'), htmlCobro.includes('subas las fotos')], [true, false]);
  const instalacionDelTecnico = { ...base, estado: 'FINALIZADO', finalizadoEn, tipoTrabajo: 'INSTALACIÓN', falla: 'SM' };
  const htmlInstalacion = pantallaDelCobro(instalacionDelTecnico);
  const cobroInstalacion = textoPlano(htmlInstalacion);
  check('el cobro de una instalación abre en el paso 1 de 3 (Cobro, Pago, Fotos) con Siguiente y "Hacerlo después", y la oficina espera el pago y las fotos', [/Paso 1 de 3/.test(cobroInstalacion), ['Cobro', 'Pago', 'Fotos'].every((p) => cobroInstalacion.includes(p)), cobroInstalacion.includes('Siguiente'), cobroInstalacion.includes('Hacerlo después'), htmlInstalacion.includes('hasta que registres el pago y subas las fotos.')], [true, true, true, true, true]);
  const pagoRegistrado = { tipo: 'PAGO', pago: { moneda: 'USD', forma: 'Efectivo', monto: 25, banco: '', titular: '', cuentaEmpresa: '', referencia: '', pagadoEn: finalizadoEn }, nota: '', compartidoCon: null, monedaDistinta: false, diferencia: false, registradoPor: 'jose', registradoEn: finalizadoEn };
  const htmlSoloFotos = pantallaDelCobro({ ...instalacionDelTecnico, pagoCliente: pagoRegistrado });
  check('una instalación con el pago ya registrado abre directo en las fotos y la oficina espera solo las fotos', [textoPlano(htmlSoloFotos).toUpperCase().includes('DETALLES DE LA ORDEN'), htmlSoloFotos.includes('hasta que subas las fotos.'), htmlSoloFotos.includes('registres el pago')], [true, true, false]);
  // --- Formularios de la oficina: solo abrirlos (una variable usada antes de declararla dejó sin poder editar ninguna orden y ninguna prueba los abría) ---
  const Editar = await cargar('/src/components/modals/EditTicketModal.jsx');
  const editar = (ticket) => textoPlano(dibujar(Editar, { editingTicket: ticket, handleEditChange: noop, handleEditSubmit: noop, verificarCodigoManual: noop, technicians: [], napsConocidas: [], onClose: noop }));
  const abierta = { ...base, estado: 'PENDIENTE', tipoTrabajo: 'INSTALACIÓN', falla: 'SM' };
  check('la oficina abre el editor de una instalación anterior (sin costo): el plan es opcional y queda "Sin plan"', [/Plan \(opcional\)/.test(editar(abierta)), editar(abierta).includes('Sin plan'), editar(abierta).includes('Costo de la instalación:')], [true, true, false]);
  const conMonto = textoPlano(dibujar(Editar, { editingTicket: { ...abierta, costoInstalacion: 30, costoMoneda: 'USD', costoNota: 'Cancela aparte el MR' }, handleEditChange: noop, handleEditSubmit: noop, verificarCodigoManual: noop, technicians: [], napsConocidas: [], onClose: noop }));
  check('si la instalación ya guarda su monto, es obligatorio y viene con su nota; el plan que no tenía sigue opcional', [/Monto de la instalación \(obligatorio\)/.test(conMonto), conMonto.includes('Nota del monto'), /Plan \(opcional\)/.test(conMonto)], [true, true, true]);
  check('el editor de una avería abre y no pide plan', /Plan \((obligatorio|opcional)\)/.test(editar({ ...abierta, tipoTrabajo: 'AVERÍA', falla: 'LOS' })), false);

  // --- El plan en los tres formularios de órdenes, con y sin planes ---
  const planes = [{ id: 'p1', nombre: 'Hasta 1 GB', costo: 30, moneda: 'USD' }];
  const catalogos = { con: { planes, cargado: true, error: false }, vacio: { planes: [], cargado: true, error: false }, cargando: { planes: [], cargado: false, error: false }, error: { planes: [], cargado: true, error: true } };
  const motivos = (dibujo) => [dibujo(catalogos.vacio).includes('Todavía no hay planes'), dibujo(catalogos.cargando).includes('Cargando los planes'), dibujo(catalogos.error).includes('No se pudieron cargar los planes')];

  const conPlanGuardado = { ...abierta, planId: 'borrado', planNombre: 'Plan viejo', costoInstalacion: 25, costoMoneda: 'USD' };
  const editorConPlan = textoPlano(dibujar(Editar, { editingTicket: conPlanGuardado, handleEditChange: noop, handleEditSubmit: noop, verificarCodigoManual: noop, technicians: [], napsConocidas: [], catalogoPlanes: catalogos.con, onClose: noop }));
  check('el editor conserva el plan guardado aunque ese plan ya no exista, sin mostrar el monto', [editorConPlan.includes('Mantener: Plan viejo'), editorConPlan.includes('25 $'), editorConPlan.includes('Todavía no hay planes')], [true, false, false]);
  const editorConCostoSinPlan = textoPlano(dibujar(Editar, { editingTicket: { ...abierta, costoInstalacion: 1500, costoMoneda: 'BS' }, handleEditChange: noop, handleEditSubmit: noop, verificarCodigoManual: noop, technicians: [], napsConocidas: [], catalogoPlanes: catalogos.vacio, onClose: noop }));
  check('una orden con monto y sin plan, sin planes cargados: queda "Sin plan" y se avisa que no hay planes', [editorConCostoSinPlan.includes('Sin plan'), editorConCostoSinPlan.includes('Mantener:'), editorConCostoSinPlan.includes('Todavía no hay planes')], [true, false, true]);

  const NuevaVenta = await cargar('/src/components/modals/NuevaVentaModal.jsx');
  const nuevaVenta = (catalogo) => textoPlano(dibujar(NuevaVenta, { perfil: { verTodas: true, promotoraNombres: [], promotoraClaves: [] }, tickets: [], catalogoPlanes: catalogo, onCrear: noop, onClose: noop }));
  check('Nueva venta abre con planes: pide el plan, el monto y ofrece la nota', [nuevaVenta(catalogos.con).includes('Elige un plan'), /Plan \(obligatorio\)/.test(nuevaVenta(catalogos.con)), /Monto de la instalación \(obligatorio\)/.test(nuevaVenta(catalogos.con)), /Nota del monto \(opcional\)/.test(nuevaVenta(catalogos.con))], [true, true, true, true]);
  check('Nueva venta sin planes dice por qué (ninguno, cargando o con error)', motivos(nuevaVenta), [true, true, true]);

  const Crear = await cargar('/src/components/modals/CreateTicketModal.jsx');
  const formulario = { fecha: '12/11/2026', fechaProgramada: '', codigo: '', nombre: '', cedula: '', tipoDocumento: 'V', direccion: '', telefono: '', nap: '', napCoordenadas: '', ubicacion: '', tipoTrabajo: 'INSTALACIÓN', falla: '', tecnico: '', observacion: '', observacionInterna: false, estado: 'PENDIENTE', plantillaOriginal: '', ventaTecnico: '', promotora: '', garantiaDe: null, olt: '', planId: '', cobroSel: { modo: '', otro: '', moneda: 'BS', nota: '' } };
  const crear = (catalogo, cambios = {}) => textoPlano(dibujar(Crear, { formData: { ...formulario, ...cambios }, handleCreateChange: noop, handleCreateSubmit: noop, verificarCodigoManual: noop, technicians: [], tickets: [], catalogoPlanes: catalogo, onClose: noop }));
  check('Nueva asignación de instalación pide el plan (solo su nombre) y el monto', [crear(catalogos.con).includes('Plan (obligatorio)'), crear(catalogos.con, { planId: 'p1' }).includes('Hasta 1 GB'), crear(catalogos.con, { planId: 'p1' }).includes('30 $'), /Monto de la instalación \(obligatorio\)/.test(crear(catalogos.con))], [true, true, false, true]);
  check('Nueva asignación de instalación sin planes dice por qué', motivos(crear), [true, true, true]);
  check('Nueva asignación de avería no pide plan', crear(catalogos.vacio, { tipoTrabajo: 'AVERÍA' }).includes('Todavía no hay planes'), false);

  // --- El plan solo se elige a mano: pegar la plantilla en los dos formularios de órdenes no lo pone, no lo cambia ni lo quita ---
  // El formulario se dibuja dentro de otro componente para llegar a sus elementos y llamar sus onChange: cada paso corre en un dibujado, ya con el estado que dejó el anterior.
  const buscar = (nodo, id) => {
    if (Array.isArray(nodo)) return nodo.reduce((hallado, hijo) => hallado || buscar(hijo, id), null);
    if (!nodo?.props) return null;
    // Campo lleva el mismo id que su control: se busca el que tiene el onChange.
    return nodo.props.id === id && nodo.props.onChange ? nodo : buscar(nodo.props.children, id);
  };
  const recorrer = (Componente, props, pasos) => {
    let siguiente = 0;
    function Sonda() {
      const [, redibujar] = useState(0);
      const arbol = Componente(props);
      if (siguiente < pasos.length) { pasos[siguiente++](arbol); redibujar(siguiente); }
      return null;
    }
    dibujar(Sonda, {});
  };
  const dosPlanes = { planes: [...planes, { id: 'p2', nombre: 'Hasta 600 Mb', costo: 20, moneda: 'USD' }], cargado: true, error: false };
  // Una plantilla que nombra un plan del tabulador y trae montos, y otra de otro cliente sin plan.
  const conSuPlan = '*Nombres completos:* Ana Pérez\n*Plan a contratar:* Hasta 1 GB\n*Costo:* 30$\n*Observación:* cancela 25$ por la instalación';
  const sinPlan = '*Nombres completos:* Luis Gil';
  const pegar = (id, texto) => (arbol) => buscar(arbol, id).props.onChange({ target: { value: texto } });

  const vistos = [];
  const anotar = (arbol) => vistos.push([buscar(arbol, 'nv-nombre').props.value, buscar(arbol, 'nv-plan').props.value]);
  recorrer(NuevaVenta, { perfil: { verTodas: true, promotoraNombres: [], promotoraClaves: [] }, tickets: [], catalogoPlanes: dosPlanes, onCrear: noop, onClose: noop }, [
    pegar('nv-plantilla', conSuPlan), anotar,
    (arbol) => buscar(arbol, 'nv-plan').props.onChange('p2'),
    pegar('nv-plantilla', sinPlan), anotar,
    pegar('nv-plantilla', conSuPlan), anotar,
  ]);
  check('Nueva venta: la plantilla llena los datos pero nunca elige el plan, y el elegido a mano se queda al pegar otras', vistos, [['Ana Pérez', ''], ['Luis Gil', 'p2'], ['Ana Pérez', 'p2']]);

  // Lo que el formulario de la oficina cambia al pegar: [¿llenó el nombre?, cambios al plan o al costo].
  const cambiosAlPegar = (planId, texto, antes = '') => {
    const nombres = [];
    recorrer(Crear, { formData: { ...formulario, planId, plantillaOriginal: antes }, handleCreateChange: (e) => nombres.push(e.target.name), handleCreateSubmit: noop, verificarCodigoManual: noop, technicians: [], tickets: [], catalogoPlanes: dosPlanes, onClose: noop }, [pegar('tk-plantilla', texto)]);
    return [nombres.includes('nombre'), nombres.filter((n) => /^(plan(Id|Nombre)?|costo.*)$/.test(n))];
  };
  check('Nueva asignación: la plantilla llena los datos y nunca toca el plan ni el costo (sin plan elegido, con uno elegido y al cambiar de plantilla)', [cambiosAlPegar('', conSuPlan), cambiosAlPegar('p2', conSuPlan), cambiosAlPegar('p1', sinPlan, conSuPlan)], [[true, []], [true, []], [true, []]]);
} finally {
  await servidor.close();
}

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
process.exit(0);
