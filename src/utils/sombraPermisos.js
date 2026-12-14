// Modo sombra (paso 4 de la migración a RBAC): compara lo que la app decide hoy para quien está dentro con lo que diría el catálogo de permisos, sin cambiar nada.
// Cada fila es un permiso y la comprobación de hoy. Las que la app ya tiene en una función se llaman tal cual; las escritas dentro de un componente van copiadas
// aquí y `npm run test:permisos` comprueba que la línea original siga igual. Al pasar una pantalla a `puede()`, su fila se borra.
import { permisosDe, puede } from './permisos.js';
import { veEnviosInventario, vinculaTecnicosInventario } from './accesoInventario.js';
import { veEstaciones } from './estaciones.js';
import { veAuditoria } from './auditoria.js';

const esAdmin = (p) => p.role === 'ADMIN';

// `sesion`: lo que useAuth ya calculó para las casillas.
const DECISIONES = [
  ['ventas.verTodas', (p, s) => s.verTodasInstalaciones],
  ['ventas.crear', (p, s) => s.puedeCrearVentas],
  ['infra.historial', (p, s) => s.puedeVerHistorial],
  ['infra.agregarPagos', (p, s) => s.puedeAgregarPagos],
  ['cierres.ejecutar', (p, s) => s.canCerrar],
  ['estaciones.ver', (p) => veEstaciones(p.username, p.role)],
  ['auditoria.ver', (p) => veAuditoria(p.role)],
  ['inventario.gestionar', (p) => veEnviosInventario(p.username, p.role)],
  ['inventario.vincular', (p) => vinculaTecnicosInventario(p.username)],
  ['usuarios.gestionar', esAdmin],
  ['novedades.ver', esAdmin],
  ['ordenes.asignarAutomatico', esAdmin],
  ['ordenes.editar', (p) => p.role === 'ADMIN' || p.role === 'USUARIO'],
  ['datos.leerTodo', (p) => p.role === 'ADMIN_LECTURA'],
  ['caja.anular', esAdmin],
  ['cobros.administrar', (p) => p.role === 'ADMIN' || p.role === 'ADMINISTRACION'],
  ['planes.editar', (p, s) => p.role === 'ADMIN' || s.verTodasInstalaciones],
  // El técnico ve los comprobantes de sus órdenes por ser técnico (alcance de datos), no por un permiso: no se compara.
  ['comprobantes.ver', (p) => ['ADMIN', 'ADMIN_LECTURA', 'ADMINISTRACION', 'FINANZAS'].includes(p.role), (p) => p.role !== 'TECNICO'],
];

// Las diferencias de un perfil, como lista de textos; vacía si todo coincide. También avisa si la lista `permisos` guardada en la cuenta quedó atrasada.
export function diferenciasDeSombra(perfil, sesion) {
  if (!perfil) return [];
  const diferencias = DECISIONES
    .filter(([id, hoy, aplica]) => (!aplica || aplica(perfil)) && Boolean(hoy(perfil, sesion)) !== puede(perfil, id))
    .map(([id]) => id);
  if (Array.isArray(perfil.permisos) && JSON.stringify(perfil.permisos) !== JSON.stringify(permisosDe(perfil))) diferencias.push('permisos guardados atrasados');
  return diferencias;
}
