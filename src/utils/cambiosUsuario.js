// Qué campos del perfil cambia cada acción de la pantalla Usuarios. Lo comparten la app (en el emulador, que no tiene Worker) y el Worker (en producción), para que las dos
// vías hagan exactamente lo mismo y una sola prueba cubra a ambas. No toca nada: recibe el perfil actual y devuelve los campos nuevos, o el motivo por el que no se puede.
import { parseNombresPromotora } from './promotora.js';
import { permisosDe } from './permisos.js';
import { errorCorreo, limpiarCorreo } from './correoTecnico.js';

// Mantener igual que ROLES de src/constants.js y ROLES_VALIDOS del Worker (lo comprueba `npm run test:usuariosworker`).
export const ROLES_ASIGNABLES = ['ADMIN', 'USUARIO', 'TECNICO', 'ALMACEN', 'PROMOTORA', 'FINANZAS', 'INFRAESTRUCTURA', 'ADMINISTRACION', 'CAJA', 'ADMIN_LECTURA'];
export const ACCIONES_USUARIO = ['rol', 'deshabilitar', 'nombre', 'puedeCerrar', 'puedeCrearVentas', 'puedeVerHistorial', 'puedeAgregarPagos', 'correo', 'cerrarSesion'];

const error = (texto) => ({ error: texto });

// `perfil`: el perfil actual de la cuenta (role, ...). `datos`: lo que pide la acción. Devuelve { campos } con los campos a escribir, o { error }.
export function cambiosDeUsuario(accion, datos, perfil, ahora = Date.now()) {
  const d = datos || {};
  if (!perfil || typeof perfil !== 'object') return error('Usuario no encontrado.');

  if (accion === 'rol') {
    const role = d.role;
    if (!ROLES_ASIGNABLES.includes(role)) return error('Rol inválido.');
    const tecnicoAsociado = String(d.tecnicoAsociado ?? '').trim();
    if (role === 'TECNICO' && !tecnicoAsociado) return error('Debes seleccionar el técnico asociado.');
    // Una PROMOTORA ve las instalaciones cuya promotora coincide con alguno de sus nombres; sin nombres no vería nada, salvo el perfil de ventas (ve todas).
    const verTodas = role === 'PROMOTORA' && d.verTodas === true;
    const { nombres, claves } = role === 'PROMOTORA' ? parseNombresPromotora(d.promotoraNombres) : { nombres: [], claves: [] };
    if (role === 'PROMOTORA' && !verTodas && claves.length === 0) return error('Escribe el nombre con que aparece el promotor en las plantillas.');
    return {
      campos: {
        role,
        tecnicoAsociado: role === 'TECNICO' ? tecnicoAsociado : null,
        promotoraNombres: nombres,
        promotoraClaves: claves,
        // «Realizar cierres» es del rol Usuario: al cambiar de rol se quita siempre.
        puedeCerrar: false,
        verTodasInstalaciones: verTodas,
        // Dejar de ser PROMOTORA quita crear ventas; dejar de ser INFRAESTRUCTURA quita el historial y los pagos adicionales. Siéndolo, no se tocan aquí (van en su casilla).
        ...(role !== 'PROMOTORA' && { puedeCrearVentas: false }),
        ...(role !== 'INFRAESTRUCTURA' && { puedeVerHistorial: false, puedeAgregarPagos: false }),
      },
    };
  }

  if (accion === 'deshabilitar') {
    if (typeof d.disabled !== 'boolean') return error('Falta indicar si se deshabilita o se habilita.');
    return { campos: { disabled: d.disabled } };
  }

  if (accion === 'nombre') {
    const nombre = String(d.nombre ?? '').trim().slice(0, 100);
    if (!nombre) return error('El nombre no puede quedar vacío.');
    return { campos: { nombre } };
  }

  // El correo real del técnico (ver utils/correoTecnico); vacío lo quita.
  if (accion === 'correo') {
    const motivo = errorCorreo(d.correo);
    return motivo ? error(motivo) : { campos: { correo: limpiarCorreo(d.correo) } };
  }

  // Cerrar la sesión en todos sus equipos (ver cierreForzado en utils/sesion). La hora la pone quien escribe, nunca quien lo pide.
  if (accion === 'cerrarSesion') return { campos: { sesionCerradaEn: ahora } };

  // Las casillas: quitar siempre se puede (también a una cuenta que ya no es de ese rol); dar solo a quien tiene el rol al que pertenecen.
  const CASILLAS = { puedeCerrar: 'USUARIO', puedeCrearVentas: 'PROMOTORA', puedeVerHistorial: 'INFRAESTRUCTURA', puedeAgregarPagos: 'INFRAESTRUCTURA' };
  if (accion in CASILLAS) {
    if (typeof d.valor !== 'boolean') return error('Falta indicar si se da o se quita el permiso.');
    if (d.valor && perfil.role !== CASILLAS[accion]) return error('Ese permiso no corresponde al rol de la cuenta.');
    return { campos: { [accion]: d.valor } };
  }

  return error('Acción desconocida.');
}

// Los permisos del perfil (campo `permisos`) se guardan junto a cada cambio de la cuenta, para que nunca queden atrasados respecto al rol y las casillas. Devuelve `campos` con `permisos`
// añadido si lo que ya había guardado en el perfil no es lo que resulta de aplicar el cambio (o no había nada).
export function conPermisos(perfil, campos) {
  const permisos = permisosDe({ ...perfil, ...campos });
  const guardados = Array.isArray(perfil?.permisos) ? perfil.permisos : null;
  const iguales = guardados && guardados.length === permisos.length && guardados.every((p, i) => p === permisos[i]);
  return iguales ? campos : { ...campos, permisos };
}

// Un cambio que deja al sistema sin administradores activos. `perfil`: la cuenta que cambia; `campos`: lo que se le escribiría.
export function quitaUnAdministrador(perfil, campos) {
  if (perfil?.role !== 'ADMIN' || perfil.disabled === true) return false;
  return ('role' in campos && campos.role !== 'ADMIN') || campos.disabled === true;
}
