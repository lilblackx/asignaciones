// Prueba los roles ALMACEN y PROMOTORA: el estado que ve la promotora (palabras claras, sin términos internos), el resumen
// liviano que guarda el cierre, cómo se une con las órdenes activas, y que las pantallas nuevas gasten pocas lecturas de
// Firestore (sin listeners en vivo en almacén, consultas filtradas). No necesita el emulador. Uso: `npm run test:roles`.
import { readFileSync, readdirSync } from 'node:fs';
import { ROLES, etiquetaRol } from '../src/constants.js';
import { MENSAJE_PROMOTOR_OBLIGATORIO, claveNombre, errorNombresPromotora, nombrePromotora, parseNombresPromotora } from '../src/utils/promotora.js';
import { generarMensajeWhatsApp, ordenSinPlantilla, parseInstalacionTemplate, promotoraDeOrden } from '../src/utils/whatsapp.js';
import { claveNombre as claveW, nombrePromotora as nombreW, parseNombresPromotora as parseW, promotoraDePlantilla as plantillaW } from '../cf-worker/src/index.js';
import { ESTADOS_PROMOTORA, ORDEN_ESTADOS_PROMOTORA, RETENCION_DIAS_HISTORIAL, RETENCION_DIAS_HISTORIAL_VENTAS, categoriaOrden, esAveriaLos, estadoParaPromotora, etiquetaFiltroEstado, resumenInstalacion, textoPlantillaFinal, unirInstalaciones } from '../src/utils/estadoInstalacion.js';

let failures = 0;
const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

const AHORA = new Date('2026-10-14T15:00:00-04:00').getTime();
const base = { id: 'a', codigo: 'IO1', nombre: 'Ana', tipoTrabajo: 'INSTALACIÓN', estado: 'PENDIENTE', tecnico: '' };
const vista = (t) => { const v = estadoParaPromotora({ ...base, ...t }, AHORA); return v && [v.clave, v.etiqueta, v.detalle]; };

check('roles nuevos (el valor guardado no cambia)', [ROLES.ALMACEN, ROLES.PROMOTORA], ['ALMACEN', 'PROMOTORA']);
check('el rol se muestra como Ventas, con mayúscula inicial (el valor guardado sigue siendo PROMOTORA)', [etiquetaRol('PROMOTORA'), etiquetaRol('ALMACEN'), etiquetaRol('ADMIN')], ['Ventas', 'Almacén', 'Admin']);

// --- Estado en palabras claras ---
check('pendiente sin técnico', vista({}), ['SIN_TECNICO', 'Sin técnico asignado', '']);
check('pendiente con técnico', vista({ tecnico: 'GERARDO MOLERO' }), ['ASIGNADA', 'Asignada', 'GERARDO MOLERO']);
check('técnico en camino', vista({ tecnico: 'GERARDO MOLERO', enCamino: { tecnico: 'GERARDO MOLERO', desde: AHORA - 5 * 60000 } }), ['EN_CAMINO', 'Técnico en camino', 'Gerardo Molero · salió hace 5 min']);
check('técnico en el sitio', vista({ tecnico: 'GERARDO MOLERO', enCamino: { tecnico: 'GERARDO MOLERO', desde: AHORA - 40 * 60000, llegoEn: AHORA - 10 * 60000 } }), ['EN_SITIO', 'Técnico en el sitio', 'Gerardo Molero · llegó hace 10 min']);
check('un "en camino" caducado ya no cuenta', vista({ tecnico: 'GERARDO MOLERO', enCamino: { tecnico: 'GERARDO MOLERO', desde: AHORA - 5 * 3600000 } })?.[0], 'ASIGNADA');
check('programada para otro día', vista({ tecnico: 'GERARDO MOLERO', fechaProgramada: '2026-10-20' }), ['PROGRAMADA', 'Programada', '20/10/2026 · Gerardo Molero']);
check('programada a futuro sin técnico: no es "sin técnico", está agendada', vista({ fechaProgramada: '2026-10-20' }), ['PROGRAMADA', 'Programada', '20/10/2026']);
check('programada para hoy sin técnico sí falta asignarla', vista({ fechaProgramada: '2026-10-14' })?.[0], 'SIN_TECNICO');
check('programada para hoy ya es asignada', vista({ tecnico: 'GERARDO MOLERO', fechaProgramada: '2026-10-14' })?.[0], 'ASIGNADA');
check('pre-finalizada: instalada, en revisión', vista({ estado: 'PRE-FINALIZADO', tecnico: 'GERARDO MOLERO' }), ['EN_REVISION', 'Instalada, en revisión', 'GERARDO MOLERO']);
check('finalizada: instalada', vista({ estado: 'FINALIZADO', tecnico: 'GERARDO MOLERO' }), ['INSTALADA', 'Instalada', 'GERARDO MOLERO']);
check('cancelada', vista({ estado: 'CANCELADO' }), ['CANCELADA', 'Cancelada', '']);
check('ningún texto usa términos internos', Object.values(ESTADOS_PROMOTORA).some((t) => /PRE-FINALIZADO|PENDIENTE/.test(t)), false);
check('todos los estados tienen lugar en el orden', [...ORDEN_ESTADOS_PROMOTORA].sort(), Object.keys(ESTADOS_PROMOTORA).sort());

// --- Resumen que guarda el cierre ---
const completa = { ...base, id: 'x', cedula: '12.345.678', tipoDocumento: 'V', direccion: 'Calle 1', tecnico: 'GERARDO MOLERO', estado: 'FINALIZADO', createdAt: 100, finalizadoEn: 200,
  serial: 'SECRETO', vlan: '1700', cobroBs: '400', telefono: '0414-1', observacion: 'interna', plantillaOriginal: 'IO-0\n*Instalador:* \n*Serial:*', instalacion: { serial: 'ABC123' } };
const resumen = resumenInstalacion(completa, 999);
check('el resumen solo lleva lo que ve la promotora', Object.keys(resumen).sort(), ['archivadoEn', 'canceladaEn', 'cedula', 'codigo', 'creadaEn', 'direccion', 'estado', 'falla', 'finalizadoEn', 'motivoCancelacion', 'nombre', 'planNombre', 'plantillaFinal', 'promotora', 'promotoraClave', 'tecnico', 'tipoDocumento', 'tipoTrabajo']);
check('el resumen de una cancelada lleva el motivo; el de una finalizada va vacío', [resumenInstalacion({ ...completa, estado: 'CANCELADO', motivoCancelacion: ' No hay  cobertura ' }, 1).motivoCancelacion, resumen.motivoCancelacion], ['No hay cobertura', '']);
check('con sus valores', [resumen.codigo, resumen.nombre, resumen.cedula, resumen.estado, resumen.creadaEn, resumen.finalizadoEn, resumen.archivadoEn], ['IO1', 'Ana', '12.345.678', 'FINALIZADO', 100, 200, 999]);
check('sin datos técnicos sueltos, de cobro ni de contacto (solo la plantilla final)', JSON.stringify({ ...resumen, plantillaFinal: '' }).match(/SECRETO|1700|400|0414|interna|ABC123/), null);
check('las promotoras ven 7 días de historial y ventas 30', [RETENCION_DIAS_HISTORIAL, RETENCION_DIAS_HISTORIAL_VENTAS], [7, 30]);
check('el Worker conserva el historial lo que ve ventas (30), la app al cerrar también', /const RETENCION_MS_HISTORIAL = (\d+) \* 24/.exec(leer('../cf-worker/src/index.js'))?.[1] === String(RETENCION_DIAS_HISTORIAL_VENTAS) && /ahoraMs - RETENCION_MS_HISTORIAL_VENTAS/.test(leer('../src/hooks/useReports.js')), true);
check('el historial descarta lo que sobra para cada pantalla (ventas 30 días, una promotora 7)', /Date\.now\(\) - RETENCION_MS_HISTORIAL;/.test(leer('../src/hooks/useHistorialInstalaciones.js')) && /Date\.now\(\) - RETENCION_MS_HISTORIAL_VENTAS;/.test(leer('../src/hooks/useHistorialInstalaciones.js')), true);

// --- Plantilla final (la que el técnico dejó llena) ---
check('la plantilla final de una finalizada sale llena con el código, el técnico y lo que llenó el técnico', textoPlantillaFinal(completa), 'IO1\n*Instalador:* GERARDO MOLERO\n*Serial:* ABC123');
check('el resumen la guarda para cuando salga de la lista', resumen.plantillaFinal, 'IO1\n*Instalador:* GERARDO MOLERO\n*Serial:* ABC123');
check('una orden archivada (sin plantilla original) usa la guardada', textoPlantillaFinal({ id: 'h', estado: 'FINALIZADO', plantillaFinal: 'GUARDADA' }), 'GUARDADA');
check('una activa que aún no se finaliza no tiene plantilla final', [textoPlantillaFinal({ ...completa, estado: 'PRE-FINALIZADO' }), textoPlantillaFinal({ ...completa, estado: 'PENDIENTE' }), textoPlantillaFinal({ ...completa, estado: 'CANCELADO' })], ['', '', '']);
check('sin plantilla de la promotora no hay nada que mostrar', textoPlantillaFinal({ ...completa, plantillaOriginal: '' }), '');
check('el Worker copia la plantilla final de las finalizadas al historial', /plantillaFinal: \{ stringValue: f\.estado\?\.stringValue === 'FINALIZADO'/.test(leer('../cf-worker/src/index.js')), true);
check('al finalizar una instalación se guarda la plantilla final (aprobar y finalizar directo)', (leer('../src/hooks/useTickets.js').match(/\.\.\.plantillaFinalDe\(ticket\)/g) || []).length, 2);
check('el historial de órdenes ofrece "Ver plantilla" solo con permiso (ADMIN y usuarios con permiso de cierre) y en todas las órdenes con plantilla (no solo instalaciones)', /puedeVerPlantilla=\{verCierres\}/.test(leer('../src/App.jsx')) && /puedeVerPlantilla && armarPlantilla\?\.\(o\)/.test(leer('../src/components/modals/OrdersHistoryModal.jsx')) && /plantillaDe=\{plantillaDeHistorial\}/.test(leer('../src/App.jsx')), true);
const averiaH = { codigo: 'AO179', tipoTrabajo: 'AVERÍA', falla: 'LOS', nombre: 'Harold', cedula: '16458185', direccion: 'Barrio Chino', creado: 'Skeyver' };
check('la plantilla de una avería del historial usa el monto del cobro registrado, no el de la tasa de hoy', [generarMensajeWhatsApp(averiaH, { montoBaseEUR: 10, tasa: 600 }, '4.200').match(/cancelar (\S+)Bs/)?.[1], generarMensajeWhatsApp(averiaH, { montoBaseEUR: 10, tasa: 600 }).match(/cancelar (\S+)Bs/)?.[1]], ['4.200', '6.000']);
check('toda orden sin plantilla de la promotora tiene mensaje; solo una instalación sin plantilla pegada no la tiene (la reconexión se copia en el formato de la app)', [ordenSinPlantilla(averiaH), ordenSinPlantilla({ tipoTrabajo: 'MUDANZA' }), ordenSinPlantilla({ tipoTrabajo: 'INSTALACIÓN' }), ordenSinPlantilla({ tipoTrabajo: 'RECONEXIÓN' })], [false, false, true, false]);
check('el botón Ver plantilla solo sale en las finalizadas', /vista\.clave === 'INSTALADA' && textoPlantillaFinal\(orden\)/.test(leer('../src/components/TarjetaInstalacion.jsx')), true);

// --- Averías LOS (solo las ve ventas) ---
const los = { ...base, id: 'l1', codigo: 'AS7', tipoTrabajo: 'AVERÍA', falla: 'LOS', estado: 'FINALIZADO', tecnico: 'GERARDO MOLERO', plantillaOriginal: 'AS7\n*Instalador:*' };
check('LOS es una avería con falla LOS (otra avería o una instalación no)', [esAveriaLos(los), esAveriaLos({ ...los, falla: 'Tensado de drop' }), esAveriaLos({ ...los, tipoTrabajo: 'INSTALACIÓN' })], [true, false, false]);
check('categoría: LOS o instalación (el historial viejo, sin tipo, es instalación)', [categoriaOrden(los), categoriaOrden(base), categoriaOrden({ id: 'h', estado: 'FINALIZADO' })], ['LOS', 'INSTALACION', 'INSTALACION']);
check('una LOS tiene los mismos estados que una instalación', ['PENDIENTE', 'PRE-FINALIZADO', 'FINALIZADO', 'CANCELADO'].map((estado) => estadoParaPromotora({ ...los, estado }, AHORA)?.clave), ['ASIGNADA', 'EN_REVISION', 'INSTALADA', 'CANCELADA']);
check('con otras palabras: no se "instala" una avería', [estadoParaPromotora({ ...los, estado: 'FINALIZADO' }, AHORA).etiqueta, estadoParaPromotora({ ...los, estado: 'PRE-FINALIZADO' }, AHORA).etiqueta], ['Resuelta', 'Atendida, en revisión']);
check('las instalaciones conservan sus palabras de siempre', [estadoParaPromotora({ ...base, estado: 'FINALIZADO', tecnico: 'X' }, AHORA).etiqueta, estadoParaPromotora({ ...base, estado: 'PRE-FINALIZADO', tecnico: 'X' }, AHORA).etiqueta], ['Instalada', 'Instalada, en revisión']);
check('filtros según lo que se ve', [etiquetaFiltroEstado('INSTALADA', 'INSTALACION'), etiquetaFiltroEstado('INSTALADA', 'LOS'), etiquetaFiltroEstado('INSTALADA', 'TODO'), etiquetaFiltroEstado('EN_REVISION', 'TODO'), etiquetaFiltroEstado('ASIGNADA', 'LOS'), etiquetaFiltroEstado('INSTALADA', 'RECONEXION')], ['Instalada', 'Resuelta', 'Finalizada', 'En revisión', 'Asignada', 'Reconectada']);
check('una LOS no tiene plantilla que ver', textoPlantillaFinal(los), '');
check('el resumen de una LOS la marca para el historial', (({ tipoTrabajo, falla, plantillaFinal }) => [tipoTrabajo, falla, plantillaFinal])(resumenInstalacion(los, 1)), ['AVERÍA', 'LOS', '']);
check('unirInstalaciones deja pasar las LOS y no otras averías', unirInstalaciones([los, { ...los, id: 'l2', falla: 'LOS', estado: 'PENDIENTE' }, { ...los, id: 'o', falla: 'LOS EN CASA', tipoTrabajo: 'AVERÍA' }, { ...los, id: 'm', tipoTrabajo: 'MUDANZA' }], [], AHORA).map((o) => o.id).sort(), ['l1', 'l2']);
const reglasLos = leer('../firestore.rules');
check('las reglas dejan leer las LOS solo al perfil de ventas, con falla LOS', /perfil\.role == 'PROMOTORA' && perfilVeTodas\(perfil\) && orden\.tipoTrabajo == 'AVERÍA' && orden\.get\('falla', ''\) == 'LOS'/.test(reglasLos), true);
check('ventas pide las LOS con los dos filtros que exigen las reglas', /where\('tipoTrabajo', '==', TIPO_AVERIA\), where\('falla', '==', FALLA_LOS\)/.test(leer('../src/hooks/useInstalacionesPromotora.js')), true);
check('el cierre (app y Worker) archiva también las LOS', /filter\(esDeVentas\)/.test(leer('../src/hooks/useReports.js')) && /esAveriaLosFirestore\(t\.fields\)/.test(leer('../cf-worker/src/index.js')), true);
check('ventas elige entre todo, instalaciones, reconexiones o LOS; las demás promotoras ven el selector solo si tienen reconexiones, y sin LOS', /const conSelector = verTodasInstalaciones \|\| Boolean\(cuantasPorCategoria\.RECONEXION\)/.test(leer('../src/components/PromotoraApp.jsx')) && /categoria === 'LOS' && !verTodasInstalaciones \? 'TODO'/.test(leer('../src/components/PromotoraApp.jsx')), true);
check('el cierre (app y Worker) archiva también las reconexiones, con el plan', /esReconexionDeLista\(t\)/.test(leer('../src/utils/estadoInstalacion.js')) && /\[TIPO_INSTALACION, TIPO_RECONEXION\]\.includes/.test(leer('../cf-worker/src/index.js')) && /planNombre: texto\('planNombre'\)/.test(leer('../cf-worker/src/index.js')), true);
check('la promotora pide instalaciones y reconexiones (el filtro que exigen las reglas)', (leer('../src/hooks/useInstalacionesPromotora.js').match(/where\('tipoTrabajo', 'in', TIPOS_VENTA\)/g) || []).length === 2 && /orden\.tipoTrabajo in \['INSTALACIÓN', 'RECONEXIÓN'\]/.test(reglasLos), true);

// --- Activas + historial ---
const activas = [
  { ...base, id: '1', codigo: 'IO1', createdAt: 10 },
  { ...base, id: '3', codigo: 'AS3', tipoTrabajo: 'AVERÍA', createdAt: 30 },
  { ...base, id: '4', codigo: 'IO4', estado: 'FINALIZADO', tecnico: 'X', createdAt: 5 },
];
const hist = [
  { id: '4', codigo: 'IO4', nombre: 'dup', estado: 'FINALIZADO', archivadoEn: AHORA - 1000 },
  { id: '9', codigo: 'IO9', nombre: 'vieja', estado: 'CANCELADO', archivadoEn: AHORA - 86400000 },
];
const unidas = unirInstalaciones(activas, hist, AHORA);
check('solo instalaciones, sin duplicados', unidas.map((o) => o.codigo), ['IO1', 'IO4', 'IO9']);
check('las activas van primero y gana la activa si está en las dos', unidas.map((o) => o.origen), ['activa', 'activa', 'historial']);
check('cada una trae su estado', unidas.map((o) => o.vista.clave), ['SIN_TECNICO', 'INSTALADA', 'CANCELADA']);

// --- La promotora de cada instalación y quién ve qué ---
check('clave del nombre: sin tildes, minúsculas y espacios juntos', ['Alexis Añez', ' SARIANA  ', 'María   de los Ángeles', 'Sariana.'].map(claveNombre), ['alexis anez', 'sariana', 'maria de los angeles', 'sariana']);
check('"N/A" y parecidos no son un nombre', ['', 'N/A', 'no aplica', 'Pendiente', 'sin promotora', null, undefined].map(claveNombre), ['', '', '', '', '', '', '']);
check('nombre ordenado para mostrar', ['sariana', 'ALEXIS AÑEZ', 'maria de los angeles', ' luisa   perez '].map(nombrePromotora), ['Sariana', 'Alexis Añez', 'Maria de los Angeles', 'Luisa Perez']);
check('nombres que escribe el administrador', parseNombresPromotora('Sariana, sariana pérez; SARIANA'), { nombres: ['Sariana', 'Sariana Pérez'], claves: ['sariana', 'sariana perez'] });
check('máximo 5 nombres', parseNombresPromotora('a1,b2,c3,d4,e5,f6').claves.length, 5);
check('errores de los nombres', [errorNombresPromotora(''), errorNombresPromotora('  , '), errorNombresPromotora('Sariana'), errorNombresPromotora('a1,b2,c3,d4,e5,f6')],
  ['Escribe el nombre con que aparece el promotor en las plantillas.', 'Escribe el nombre con que aparece el promotor en las plantillas.', '', 'Máximo 5 nombres por promotor.']);
check('la promotora de una orden: la guardada o, si no hay, la de la plantilla',
  [{ promotora: 'sariana' }, { plantillaOriginal: '*Promotora:* alexis añez' }, { promotora: '', plantillaOriginal: '*Promotor:* Luisa' }, { promotora: 'Ana', plantillaOriginal: '*Promotora:* Luisa' }, {}, null].map(promotoraDeOrden),
  ['Sariana', 'Alexis Añez', 'Luisa', 'Ana', '', '']);
check('el resumen del historial lleva la promotora y su clave',
  [resumenInstalacion({ ...base, plantillaOriginal: '*Promotora:* ALEXIS AÑEZ' }, 1), resumenInstalacion({ ...base, promotora: 'Sariana' }, 1), resumenInstalacion(base, 1)].map((r) => [r.promotora, r.promotoraClave]),
  [['Alexis Añez', 'alexis anez'], ['Sariana', 'sariana'], ['', '']]);

// El Worker (cierre automático) lee la promotora igual que la app: mismas respuestas con las mismas plantillas
const MUESTRAS = ['*Promotora:* sariana', 'Promotor: Alexis Añez', '*Promotor/a:* maria de los angeles', '*Promotora:*\nLuisa Pérez\n*Fuente:* x', '*Promotora:* N/A', '*Promotora:*\n*Fuente:* Sariana',
  '*PROMOTORA:*   ALEXIS   AÑEZ ', '*Nap:* N02H05', '*Promotora:* juan@gmail.com', '*Promotora:* 04141234567', 'IO1\n*Nombres Completos:* Ana\n*Promotora:* sariana \n*Fuente:* Sariana', '', null];
check('el Worker lee la promotora de la plantilla igual que la app', MUESTRAS.map(plantillaW), MUESTRAS.map((m) => parseInstalacionTemplate(m).promotora || ''));
check('el Worker normaliza los nombres igual que la app', ['Alexis Añez', ' SARIANA  ', 'N/A', 'maria de los angeles'].map((n) => [claveW(n), nombreW(n)]), ['Alexis Añez', ' SARIANA  ', 'N/A', 'maria de los angeles'].map((n) => [claveNombre(n), nombrePromotora(n)]));
check('y los nombres del administrador', parseW('Sariana, sariana pérez; SARIANA'), parseNombresPromotora('Sariana, sariana pérez; SARIANA'));

// El código guarda la promotora al crear y al editar, la pide el formulario y solo el ADMIN completa las viejas
const hook = leer('../src/hooks/useTickets.js');
check('al crear una instalación se guarda la promotora y su clave', /promotoraClave: claveNombre\(formData\.promotora\)/.test(hook), true);
check('al editar se recalcula en instalaciones y reconexiones (menos el técnico, que no edita)', /role !== 'TECNICO' && llevaPromotorYPlan\(editingTicket\.tipoTrabajo\)[\s\S]{0,200}promotoraClave = claveNombre/.test(hook), true);
check('el formulario de crear y el de editar muestran el promotor de las instalaciones y reconexiones', /id="tk-promotora"/.test(leer('../src/components/modals/CreateTicketModal.jsx')) && /id="ed-promotora"/.test(leer('../src/components/modals/EditTicketModal.jsx')), true);
const campoPromotor = leer('../src/components/modals/PromotorField.jsx');
check('el campo de promotor puede ser obligatorio (venta de la promotora) u opcional', /obligatorio = true/.test(campoPromotor) && /setCustomValidity\(falta \? MENSAJE_PROMOTOR_CAMPO/.test(campoPromotor) && /const falta = obligatorio && !claveNombre\(value\)|falta = .*obligatorio/.test(campoPromotor), true);
check('en la oficina el promotor es opcional al crear y al editar', /<PromotorField[^>]*obligatorio=\{false\}/.test(leer('../src/components/modals/CreateTicketModal.jsx')) && /<PromotorField[^>]*obligatorio=\{false\}/.test(leer('../src/components/modals/EditTicketModal.jsx')), true);
check('al guardar la oficina ya no exige el promotor', !/MENSAJE_PROMOTOR_OBLIGATORIO/.test(hook), true);
check('el mensaje de promotor obligatorio (venta de la promotora)', MENSAJE_PROMOTOR_OBLIGATORIO, 'Promotor: es obligatorio, escribe el nombre como aparece en la plantilla.');
const completar = leer('../src/hooks/useCompletarPromotoras.js');
check('las instalaciones viejas se completan solo cuando entra un ADMIN y solo si les falta la clave', /role !== 'ADMIN'/.test(completar) && /t\.promotoraClave !== undefined/.test(completar), true);
const usuarios = leer('../src/components/modals/UsersModal.jsx');
check('Usuarios pide el nombre de la promotora al crearla y al cambiar el rol', /id="user-promotora"/.test(usuarios) && /startPromEdit/.test(usuarios) && /errorNombresPromotora/.test(usuarios), true);
const reglasP = leer('../firestore.rules');
check('las reglas comparan la promotora de la orden con las del perfil, en órdenes y en historial',
  (reglasP.match(/\.get\('promotoraClave', ''\) in perfil\.get\('promotoraClaves', \[\]\)/g) || []).length === 3, true);
check('el historial de la promotora no combina el filtro de fecha con el suyo (evita un índice nuevo); ventas lee por fecha y por páginas', /getDocs\(query\(ref, where\('promotoraClave', '==', c\)\)\)/.test(leer('../src/hooks/useHistorialInstalaciones.js')) && /where\('archivadoEn', '>=', desde\), orderBy\('archivadoEn', 'desc'\), limit\(TAMANO_PAGINA\)/.test(leer('../src/hooks/useHistorialInstalaciones.js')), true);
check('el Worker exige un nombre para crear una promotora y lo normaliza', /nombresPromotora\.claves\.length === 0/.test(leer('../cf-worker/src/index.js')) && /promotoraClaves: \{ arrayValue/.test(leer('../cf-worker/src/index.js')), true);

// --- Costo de Firebase: se vigila en el código ---
const almacen = leer('../src/hooks/useDatosAlmacen.js');
check('almacén: sin listeners en vivo', /onSnapshot/.test(almacen), false);
check('almacén: solo lee las órdenes que Materiales usa', /where\('estado', 'in', ESTADOS_DE_MATERIALES\)/.test(almacen) && /\['FINALIZADO', 'PRE-FINALIZADO'\]/.test(almacen), true);
check('almacén: solo reportes de cierre y, al actualizar, solo los nuevos', /where\('tipoReporte', '==', 'CIERRE'\)/.test(almacen) && /where\('createdAt', '>', mayor\)/.test(almacen), true);
check('almacén: no usa los hooks pesados de la oficina', /useTickets|useReports|useTechnicians/.test(almacen), false);
const historialHook = leer('../src/hooks/useHistorialInstalaciones.js');
check('historial: una lectura, sin listener, y solo los últimos días', !/onSnapshot/.test(historialHook) && /getDocs/.test(historialHook) && /\(h\.archivadoEn \|\| 0\) >= desde/.test(historialHook), true);
const promotora = leer('../src/hooks/useInstalacionesPromotora.js');
check('promotora: pide solo sus instalaciones y reconexiones, una consulta por nombre (lo exigen las reglas y ahorra lecturas)', /where\('tipoTrabajo', 'in', TIPOS_VENTA\)/.test(promotora) && /where\('promotoraClave', '==', clave\)/.test(promotora), true);
const almacenApp = leer('../src/components/AlmacenApp.jsx');
check('almacén: botón Actualizar', /onClick=\{actualizar\}/.test(almacenApp), true);

// --- Aislamiento: la app de oficina y técnicos no se toca ---
const root = leer('../src/Root.jsx');
check('Root manda cada rol de solo lectura a su pantalla', /\[ROLES\.ALMACEN\]: AlmacenApp, \[ROLES\.PROMOTORA\]: PromotoraApp, \[ROLES\.FINANZAS\]: FinanzasApp, \[ROLES\.INFRAESTRUCTURA\]: InfraestructuraApp/.test(root) && /<App auth=\{auth\} /.test(root), true);
check('las pantallas de Almacén y Promotora no importan hooks de edición', ['AlmacenApp', 'PromotoraApp'].some((f) => /useTickets'|usePushToken|useUsers/.test(leer(`../src/components/${f}.jsx`))), false);
const reglas = leer('../firestore.rules');
check('las reglas no dan escritura a los roles nuevos', /allow (create|update|delete|write)[^;]*(isAlmacenRole|isPromotoraRole)/.test(reglas), false);
// Finanzas solo escribe sus colecciones, siempre con llevaFinanzas (FINANZAS o ADMIN): ninguna regla de órdenes, reportes o técnicos la nombra.
check('FINANZAS solo escribe en las colecciones de Finanzas', /allow (create|update|delete|write)[^;]*isFinanzasRole/.test(reglas), false);
check('las colecciones de Finanzas se escriben con llevaFinanzas', ['tarifasPago', 'pagosTecnicos', 'ordenesPagadas'].every((c) => new RegExp(`match /artifacts/\\{appId\\}/public/data/${c}/[^}]*\\}[\\s\\S]*?allow (create|update|delete)[^;]*llevaFinanzas`).test(reglas)), true);
const worker = leer('../cf-worker/src/index.js');
check('el Worker acepta los roles nuevos al crear usuarios', /ROLES_VALIDOS = \['ADMIN', 'USUARIO', 'TECNICO', 'ALMACEN', 'PROMOTORA', 'FINANZAS', 'INFRAESTRUCTURA', 'ADMINISTRACION', 'CAJA', 'ADMIN_LECTURA'\]/.test(worker), true);
// INFRAESTRUCTURA con permiso de historial (puedeVerHistorial): el permiso solo vale en ese rol, en la sesión, en el Worker y en las reglas.
check('el permiso de historial viene de la sesión y solo vale para INFRAESTRUCTURA', /puedeVerHistorial: profile\?\.role === 'INFRAESTRUCTURA' && profile\?\.puedeVerHistorial === true/.test(leer('../src/hooks/useAuth.js')), true);
check('el Worker guarda el permiso de historial solo en INFRAESTRUCTURA', /puedeVerHistorial: \{ booleanValue: role === 'INFRAESTRUCTURA' && puedeVerHistorial === true \}/.test(worker), true);
check('las reglas dan el historial solo a INFRAESTRUCTURA con el permiso', /function infraVeHistorial\(appId\) \{\s*return isInfraestructuraRole\(appId\) && get\(profilePath\(appId\)\)\.data\.get\('puedeVerHistorial', false\) == true;/.test(reglas), true);
check('Infraestructura con permiso de historial ve el Detalle completo igual que el admin: cobro, fotos y aviso, con lectura puntual (get) en las reglas de Firestore y Storage', [
  /<OrdersHistoryModal[^>]*verCobro\s+verRevision/.test(leer('../src/components/HistorialInfra.jsx').replace(/\s+/g, ' ')),
  ['cobrosClientes', 'pagosOrdenes', 'revisionPagos'].every((c) => { const desde = reglas.indexOf(`/public/data/${c}/{`); return desde > 0 && reglas.slice(desde, reglas.indexOf('match /artifacts/', desde + 10)).includes('allow get: if infraVeHistorial(appId);'); }),
  /allow get: if perfilActivo\(\)\s*&& perfilDe\(request\.auth\.uid\)\.role == 'INFRAESTRUCTURA'\s*&& perfilDe\(request\.auth\.uid\)\.get\('puedeVerHistorial', false\) == true;/.test(leer('../storage.rules')),
], [true, true, true]);
check('el historial de Infraestructura se lee sin listeners de órdenes', !/onSnapshot/.test(leer('../src/hooks/useHistorialOrdenes.js')) && /getDocs/.test(leer('../src/hooks/useHistorialOrdenes.js')), true);
check('Infraestructura muestra las pestañas solo con algún permiso (historial o pagos adicionales), con el componente único de pestañas', [
  /const hayPestanas = puedeVerHistorial === true \|\| puedeAgregarPagos === true;/.test(leer('../src/components/InfraestructuraApp.jsx')),
  /\{hayPestanas && \(\s*<div[^>]*>[^<]*(\{\/\*[^}]*\*\/\}\s*)?<Pestanas ariaLabel="Sección"/.test(leer('../src/components/InfraestructuraApp.jsx')),
  /\.\.\.\(puedeVerHistorial === true \? \[\{ id: 'historial', etiqueta: 'Historial' \}, \{ id: 'almacen', etiqueta: 'Almacén' \}\] : \[\]\)/.test(leer('../src/components/InfraestructuraApp.jsx')),
  /\.\.\.\(puedeAgregarPagos === true \? \[\{ id: 'pagos', etiqueta: 'Pago adicional' \}\] : \[\]\)/.test(leer('../src/components/InfraestructuraApp.jsx')),
], [true, true, true, true]);
// Las pestañas de sección son un solo componente (Pestanas): ninguna pantalla pinta las suyas con role="tablist".
check('ninguna pantalla pinta pestañas a mano: todas usan el componente Pestanas', [
  ['CajaApp.jsx', 'FinanzasApp.jsx', 'InfraestructuraApp.jsx', 'almacen/ModuloAlmacen.jsx', 'modals/TasaBcvModal.jsx', 'modals/reports/RegistroEstadisticasView.jsx'].every((a) => /<Pestanas /.test(leer('../src/components/' + a))),
  ['CajaApp.jsx', 'FinanzasApp.jsx', 'InfraestructuraApp.jsx', 'almacen/ModuloAlmacen.jsx', 'modals/TasaBcvModal.jsx', 'modals/reports/RegistroEstadisticasView.jsx'].every((a) => !/role="tab(list)?"/.test(leer('../src/components/' + a))),
  (leer('../src/components/Pestanas.jsx').match(/role="tablist"/g) || []).length,
], [true, true, 1]);
// Las casillas de marcar son un solo componente (Casilla): solo ese archivo y el menú de permisos (una opción de menú con su propia marca) pintan un type="checkbox".
check('ninguna pantalla pinta una casilla a mano: todas usan el componente Casilla', (() => {
  const raiz = new URL('../src/', import.meta.url);
  const sueltas = [];
  const recorrer = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const ruta = new URL(e.name + (e.isDirectory() ? '/' : ''), dir); if (e.isDirectory()) recorrer(ruta); else if (e.name.endsWith('.jsx') && /type="checkbox"/.test(readFileSync(ruta, 'utf8')) && !['Casilla.jsx', 'MenuPermisos.jsx'].includes(e.name)) sueltas.push(e.name); } };
  recorrer(raiz);
  return sueltas;
})(), []);
// Las etiquetas de estado y de marca son un solo componente (Insignia, con su tabla de colores en estilos.js): ninguna pantalla pinta una píldora de color con su relleno y su tamaño a mano (el contador del menú lateral, con su animación, queda aparte).
check('ninguna pantalla pinta su propia insignia de color: todas usan el componente Insignia', (() => {
  const raiz = new URL('../src/', import.meta.url);
  const sueltas = [];
  const recorrer = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const ruta = new URL(e.name + (e.isDirectory() ? '/' : ''), dir); if (e.isDirectory()) recorrer(ruta); else if (/\.jsx?$/.test(e.name) && !['Insignia.jsx', 'estilos.js', 'Sidebar.jsx'].includes(e.name) && readFileSync(ruta, 'utf8').split('\n').some((l) => /px-(1|1\.5|2) py-0\.5/.test(l) && /rounded/.test(l) && /bg-(amber|emerald|red|sky|blue|violet|orange|teal)-\d/.test(l))) sueltas.push(e.name); } };
  recorrer(raiz);
  return sueltas;
})(), []);
// El campo de búsqueda (lupa, campo y borrar) es un solo componente (Buscador): solo él dibuja la lupa y usa el botón de borrar de las búsquedas.
check('ninguna pantalla arma su propio campo de búsqueda: todas usan el componente Buscador', (() => {
  const raiz = new URL('../src/', import.meta.url);
  const sueltas = [];
  const recorrer = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const ruta = new URL(e.name + (e.isDirectory() ? '/' : ''), dir); if (e.isDirectory()) recorrer(ruta); else if (e.name.endsWith('.jsx') && !['Buscador.jsx', 'BotonLimpiarBusqueda.jsx', 'NapCoordenadasField.jsx'].includes(e.name) && /<Search className|<BotonLimpiarBusqueda/.test(readFileSync(ruta, 'utf8'))) sueltas.push(e.name); } };
  recorrer(raiz);
  return sueltas;
})(), []);
// Un dato (etiqueta y valor) y una sección son componentes únicos (Dato y Seccion): ninguna pantalla define los suyos. La excepción es MaterialesModal, cuyo "Dato" es una cifra grande en una tarjeta (va con las cifras).
check('ninguna pantalla define su propio Dato ni su propia Seccion', (() => {
  const raiz = new URL('../src/', import.meta.url);
  const sueltas = [];
  const recorrer = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const ruta = new URL(e.name + (e.isDirectory() ? '/' : ''), dir); if (e.isDirectory()) recorrer(ruta); else if (e.name.endsWith('.jsx') && !['Dato.jsx', 'Seccion.jsx', 'MaterialesModal.jsx'].includes(e.name) && /^function (Dato|Seccion)\(/m.test(readFileSync(ruta, 'utf8'))) sueltas.push(e.name); } };
  recorrer(raiz);
  return sueltas;
})(), []);
// Las etiquetas de los campos son un solo componente (Campo). Excepciones: Casilla (su propia etiqueta), el login (su propio estilo de marca), la fila del tabulador de precios, la cuadrícula NAP/puerto (dos columnas alineadas por filas) y las etiquetas ocultas (sr-only).
check('ninguna pantalla pinta la etiqueta de un campo a mano: todas usan el componente Campo', (() => {
  const raiz = new URL('../src/', import.meta.url);
  const permitidos = ['Campo.jsx', 'Casilla.jsx', 'LoginScreen.jsx', 'TabuladorPrecios.jsx', 'NapPuertoCampos.jsx'];
  const sueltas = [];
  const recorrer = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const ruta = new URL(e.name + (e.isDirectory() ? '/' : ''), dir); if (e.isDirectory()) recorrer(ruta); else if (e.name.endsWith('.jsx') && !permitidos.includes(e.name) && readFileSync(ruta, 'utf8').split('\n').some((l) => /<label htmlFor/.test(l) && !/sr-only/.test(l))) sueltas.push(e.name); } };
  recorrer(raiz);
  return sueltas;
})(), []);
// INFRAESTRUCTURA con permiso de pagos adicionales (puedeAgregarPagos): solo vale en ese rol, en la sesión, en el Worker, en Usuarios y en las reglas.
check('el permiso de pagos adicionales viene de la sesión y solo vale para INFRAESTRUCTURA', /puedeAgregarPagos: profile\?\.role === 'INFRAESTRUCTURA' && profile\?\.puedeAgregarPagos === true/.test(leer('../src/hooks/useAuth.js')), true);
check('el Worker guarda el permiso de pagos adicionales solo en INFRAESTRUCTURA', /puedeAgregarPagos: \{ booleanValue: role === 'INFRAESTRUCTURA' && puedeAgregarPagos === true \}/.test(worker), true);
check('las reglas dan los pagos adicionales y la lista de técnicos solo a INFRAESTRUCTURA con el permiso', [
  /function infraAgregaPagos\(appId\) \{\s*return isInfraestructuraRole\(appId\) && get\(profilePath\(appId\)\)\.data\.get\('puedeAgregarPagos', false\) == true;/.test(reglas),
  /allow create: if \(llevaFinanzas\(appId\) && adicionalValido\(\)\) \|\| \(infraAgregaPagos\(appId\) && adicionalInfraValido\(\)\);/.test(reglas),
  /perfil\.role == 'INFRAESTRUCTURA' && \(perfil\.get\('puedeVerHistorial', false\) == true \|\| perfil\.get\('puedeAgregarPagos', false\) == true\)/.test(reglas),
], [true, true, true]);
check('al cambiar de rol se quita el permiso de pagos adicionales, y en Usuarios se marca aparte', [
  /\.\.\.\(role !== 'INFRAESTRUCTURA' && \{ puedeVerHistorial: false, puedeAgregarPagos: false \}\)/.test(leer('../src/utils/cambiosUsuario.js')),
  /onCambiar: \(v\) => onTogglePuedeAgregarPagos\(u\.id, v\)/.test(leer('../src/components/modals/UsersModal.jsx')),
], [true, true]);
check('Finanzas tiene su pantalla y no importa hooks de la oficina', /FinanzasApp/.test(root) && !/useTickets'|usePushToken|useUsers/.test(leer('../src/components/FinanzasApp.jsx')), true);

console.log(failures ? `\n${failures} prueba(s) fallaron.` : '\nTodas las pruebas pasaron.');
process.exit(failures ? 1 : 0);
