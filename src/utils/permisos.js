// Catálogo de permisos (RBAC). Etapa A de la migración: calcula, a partir del perfil de hoy (rol y casillas), exactamente lo que ese perfil ya puede hacer. Todavía no lo usa nadie: las reglas, la app y
// los Workers siguen mirando el rol. Funciones puras, sin React ni Firebase, para que las compartan la app, los Workers y los scripts.
//
// Cómo se lee: un perfil tiene los permisos de la plantilla de su rol, más los de cada casilla marcada, más los que van por usuario. Lo que un permiso NO cubre es el alcance de los datos:
// el técnico ve sus órdenes (`tecnicoAsociado`) y la promotora las de sus nombres (`promotoraClaves`). Eso sigue dependiendo del tipo de cuenta, no de un permiso.
// Una cuenta deshabilitada conserva su lista: quien comprueba un permiso mira además que esté activa, como hoy.
//
// Se comprueba contra las reglas reales con `npm run test:permisosreglas` (emulador) y contra la app con `npm run test:permisos`.
import { vinculaTecnicosInventario } from './accesoInventario.js';
import { veEstaciones } from './estaciones.js';

const permiso = (area, descripcion) => ({ area, descripcion });

export const PERMISOS = {
  'usuarios.gestionar': permiso('Sistema', 'Crear cuentas, cambiar roles y permisos, deshabilitar y cambiar claves.'),
  'config.editar': permiso('Sistema', 'Cambiar la configuración, la tasa y las formas de pago.'),
  'datos.leerTodo': permiso('Sistema', 'Ver lo mismo que el administrador sin poder cambiar nada.'),
  'estaciones.ver': permiso('Sistema', 'Ver las estaciones abiertas y el uso de Firestore.'),
  'auditoria.ver': permiso('Sistema', 'Ver quién cambió qué.'),
  'novedades.ver': permiso('Sistema', 'Ver las novedades de cada versión.'),

  'tecnicos.ver': permiso('Técnicos', 'Ver la lista de técnicos.'),
  'tecnicos.gestionar': permiso('Técnicos', 'Crear, cambiar y borrar técnicos y ver su actividad.'),
  'tecnicos.activar': permiso('Técnicos', 'Activar o desactivar a un técnico.'),
  'tecnicos.bitacora': permiso('Técnicos', 'Ver el registro de activaciones.'),
  'ubicacion.ver': permiso('Técnicos', 'Pedir y ver la ubicación de los técnicos.'),

  'ordenes.verTodas': permiso('Órdenes', 'Ver todas las órdenes.'),
  'ordenes.crear': permiso('Órdenes', 'Crear órdenes.'),
  'ordenes.editar': permiso('Órdenes', 'Editar y asignar órdenes, numerarlas y avisar cambios.'),
  'ordenes.asignarAutomatico': permiso('Órdenes', 'Asignar automáticamente las instalaciones nuevas según el turno.'),
  'cierres.ver': permiso('Cierres', 'Ver los cierres y reportes guardados.'),
  'cierres.ejecutar': permiso('Cierres', 'Cerrar el día, borrar órdenes y cierres, y guardar historial y estadísticas.'),

  'ventas.ver': permiso('Ventas', 'Ver las instalaciones de sus nombres en las plantillas.'),
  'ventas.verTodas': permiso('Ventas', 'Ver las instalaciones de todas las promotoras, las averías LOS y las estadísticas del mes.'),
  'ventas.crear': permiso('Ventas', 'Cargar ventas nuevas.'),
  'planes.ver': permiso('Ventas', 'Ver los planes.'),
  'planes.editar': permiso('Ventas', 'Crear, cambiar y borrar planes.'),

  'registro.ver': permiso('Registro VN y TA', 'Ver el registro.'),
  'registro.editar': permiso('Registro VN y TA', 'Anotar y corregir filas sin pagar, y borrar las propias.'),
  'registro.borrarCualquiera': permiso('Registro VN y TA', 'Borrar filas sin pagar de cualquiera.'),

  'infra.operar': permiso('Infraestructura', 'Ver las instalaciones finalizadas y marcarlas como anotadas.'),
  'infra.historial': permiso('Infraestructura', 'Abrir el detalle del historial: pagos, cobros, revisión y fotos de una orden.'),
  'infra.agregarPagos': permiso('Infraestructura', 'Agregar pagos adicionales de Infraestructura a un técnico.'),

  'inventario.enviar': permiso('Inventario', 'Enviar al inventario las órdenes que aprueba.'),
  'inventario.gestionar': permiso('Inventario', 'Ver y corregir los envíos al inventario y recibir sus alertas.'),
  'inventario.vincular': permiso('Inventario', 'Elegir el nombre de cada técnico en el inventario.'),

  'caja.recibir': permiso('Caja', 'Ver Caja y anotar el efectivo recibido.'),
  'caja.anular': permiso('Caja', 'Corregir o anular una recepción de efectivo.'),
  'almacen.recibir': permiso('Almacén', 'Ver Almacén y marcar equipos recibidos.'),
  'almacen.anular': permiso('Almacén', 'Corregir o anular una recepción de equipo.'),

  'cobros.ver': permiso('Cobros', 'Ver los cobros a clientes.'),
  'cobros.registrar': permiso('Cobros', 'Generar y ajustar el monto de un cobro desde la oficina.'),
  'cobros.administrar': permiso('Cobros', 'Marcar cobros cargados, conciliar y corregir pagos, y manejar referencias y comprobantes.'),
  'cobros.completarPago': permiso('Cobros', 'Crear el cobro que falte de una orden finalizada y copiarle el pago guardado.'),
  'pagosCliente.ver': permiso('Cobros', 'Ver los pagos de los clientes.'),
  'pagosCliente.registrarPorTecnico': permiso('Cobros', 'Registrar el pago de un cliente a nombre del técnico.'),
  'pagosCliente.consultarReferencia': permiso('Cobros', 'Comprobar si una referencia de pago ya se usó.'),
  'comprobantes.ver': permiso('Cobros', 'Ver las fotos de los comprobantes.'),
  'fotos.ver': permiso('Órdenes', 'Ver las fotos de las órdenes.'),

  'finanzas.gestionar': permiso('Finanzas', 'Pagar a técnicos, tarifas, adelantos, descuentos y tasas.'),
  'finanzas.correoPago': permiso('Finanzas', 'Enviar por correo al técnico el PDF de un pago que registró.'),
  'finanzas.correoCualquierPago': permiso('Finanzas', 'Enviar por correo el PDF de un pago que registró otra persona.'),
  'revision.aprobar': permiso('Revisión', 'Aprobar, retener, excluir y corregir órdenes antes de pagarlas.'),

  'clientes.consultar': permiso('Integraciones', 'Consultar clientes en SmartOLT.'),
  'avisos.oficina': permiso('Avisos', 'Recibir los avisos de la oficina.'),
  'avisos.administracion': permiso('Avisos', 'Recibir los avisos de cobros nuevos.'),
};

// Lo que da cada rol sin marcar nada.
export const PLANTILLAS = {
  ADMIN: [
    'usuarios.gestionar', 'config.editar', 'tecnicos.ver', 'tecnicos.gestionar', 'tecnicos.activar', 'tecnicos.bitacora', 'ubicacion.ver',
    'ordenes.verTodas', 'ordenes.crear', 'ordenes.editar', 'cierres.ver', 'cierres.ejecutar', 'planes.ver', 'planes.editar',
    'registro.ver', 'registro.editar', 'registro.borrarCualquiera', 'infra.operar', 'inventario.enviar', 'inventario.gestionar',
    'caja.recibir', 'caja.anular', 'almacen.recibir', 'almacen.anular', 'cobros.ver', 'cobros.registrar', 'cobros.administrar',
    'pagosCliente.ver', 'pagosCliente.registrarPorTecnico', 'pagosCliente.consultarReferencia', 'comprobantes.ver', 'fotos.ver',
    'finanzas.gestionar', 'finanzas.correoPago', 'finanzas.correoCualquierPago', 'revision.aprobar', 'clientes.consultar', 'avisos.oficina',
    'auditoria.ver', 'novedades.ver', 'ordenes.asignarAutomatico',
  ],
  ADMIN_LECTURA: ['datos.leerTodo', 'comprobantes.ver', 'fotos.ver'],
  USUARIO: [
    'tecnicos.ver', 'tecnicos.activar', 'tecnicos.bitacora', 'ordenes.verTodas', 'ordenes.crear', 'ordenes.editar', 'planes.ver',
    'registro.ver', 'registro.editar', 'inventario.enviar', 'cobros.ver', 'cobros.registrar', 'pagosCliente.ver',
    'pagosCliente.consultarReferencia', 'fotos.ver', 'clientes.consultar', 'avisos.oficina',
  ],
  TECNICO: [],
  ALMACEN: ['tecnicos.ver', 'ordenes.verTodas', 'cierres.ver', 'almacen.recibir'],
  PROMOTORA: ['ventas.ver', 'planes.ver'],
  FINANZAS: ['tecnicos.ver', 'ordenes.verTodas', 'cierres.ver', 'registro.ver', 'cobros.ver', 'comprobantes.ver', 'fotos.ver', 'finanzas.gestionar', 'finanzas.correoPago', 'planes.ver'],
  INFRAESTRUCTURA: ['infra.operar'],
  ADMINISTRACION: [
    'tecnicos.ver', 'ordenes.verTodas', 'cierres.ver', 'cobros.ver', 'cobros.administrar', 'cobros.completarPago', 'pagosCliente.ver',
    'pagosCliente.consultarReferencia', 'comprobantes.ver', 'fotos.ver', 'avisos.administracion',
  ],
  CAJA: ['caja.recibir', 'pagosCliente.ver'],
};

// Las casillas de hoy. `roles`: en qué roles las miran las reglas (null: en cualquiera menos los de `salvo`).
export const CASILLAS = {
  // Las reglas y los Workers la aceptan con cualquier rol (puede quedar de un rol anterior), salvo ADMIN_LECTURA.
  puedeCerrar: { roles: null, salvo: ['ADMIN_LECTURA'], permisos: ['cierres.ver', 'cierres.ejecutar', 'tecnicos.bitacora', 'cobros.ver', 'cobros.registrar', 'inventario.enviar'] },
  verTodasInstalaciones: { roles: ['PROMOTORA'], salvo: [], permisos: ['ventas.verTodas', 'planes.editar'] },
  puedeCrearVentas: { roles: ['PROMOTORA'], salvo: [], permisos: ['ventas.crear', 'tecnicos.ver'] },
  puedeVerHistorial: { roles: ['INFRAESTRUCTURA'], salvo: [], permisos: ['infra.historial', 'ordenes.verTodas', 'cierres.ver', 'tecnicos.ver', 'almacen.recibir'] },
  puedeAgregarPagos: { roles: ['INFRAESTRUCTURA'], salvo: [], permisos: ['infra.agregarPagos', 'tecnicos.ver'] },
};

// Lo que hoy está escrito a mano para un usuario concreto. Al migrar los perfiles pasa a ser un permiso extra guardado en esa cuenta.
function permisosPorUsuario({ username, role }) {
  const extra = [];
  if (veEstaciones(username, role)) extra.push('estaciones.ver');
  if (vinculaTecnicosInventario(username)) extra.push('inventario.gestionar', 'inventario.vincular');
  return extra;
}

const casillaCuenta = (casilla, perfil) => perfil[casilla.clave] === true && (casilla.roles === null || casilla.roles.includes(perfil.role)) && !casilla.salvo.includes(perfil.role);

// La lista de permisos de un perfil (el documento de `users`), ordenada y sin repetidos. Un rol que no existe no tiene ninguno propio.
export function permisosDe(perfil) {
  if (!perfil) return [];
  const lista = new Set(Object.hasOwn(PLANTILLAS, perfil.role) ? PLANTILLAS[perfil.role] : []);
  for (const [clave, casilla] of Object.entries(CASILLAS)) {
    if (casillaCuenta({ ...casilla, clave }, perfil)) casilla.permisos.forEach((p) => lista.add(p));
  }
  permisosPorUsuario(perfil).forEach((p) => lista.add(p));
  return [...lista].sort();
}

// ¿Tiene el permiso? Pedir uno que no está en el catálogo es un error de escritura en el código, no un "no".
export function puede(perfil, id) {
  if (!Object.hasOwn(PERMISOS, id)) throw new Error(`Permiso desconocido: ${id}`);
  return permisosDe(perfil).includes(id);
}

// ¿Puede, estando la cuenta activa? Es lo que preguntan los Workers, que no tienen reglas delante.
export const puedeActivo = (perfil, id) => !!perfil && perfil.disabled !== true && puede(perfil, id);

// Los roles y las casillas que dan un permiso: para buscar a quiénes avisar con una consulta por `role` o por casilla, sin leer todas las cuentas.
export function quienesTienen(id) {
  if (!Object.hasOwn(PERMISOS, id)) throw new Error(`Permiso desconocido: ${id}`);
  return {
    roles: Object.keys(PLANTILLAS).filter((rol) => PLANTILLAS[rol].includes(id)),
    casillas: Object.keys(CASILLAS).filter((c) => CASILLAS[c].permisos.includes(id)),
  };
}
