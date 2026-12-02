import { useState } from 'react';
import { Ban, Check, CheckCircle2, KeyRound, Pencil, Search, ShieldCheck, UserPlus, X, SearchX } from 'lucide-react';
import { ADMINISTRACION_ACTIVA, CAJA_ACTIVA, ROLES, etiquetaRol } from '../../constants';
import { errorNombresPromotora } from '../../utils/promotora';
import { useSoloLectura } from '../../utils/contextoSoloLectura';
import { getPasswordPolicyError, PASSWORD_POLICY_HINT } from '../../utils/passwordPolicy';
import { stripEmojis } from '../../utils/sanitizeInput';
import Modal, { CENTRADO_AMPLIO, PANEL_COMPLETO, PANEL_PAGINA } from '../Modal';
import EncabezadoModulo from '../EncabezadoModulo';
import BotonLimpiarBusqueda from '../BotonLimpiarBusqueda';
import SelectMenu from '../SelectMenu';

import Spinner from '../Spinner';
import DialogoConfirmacion from './DialogoConfirmacion';

import MenuPermisos from '../MenuPermisos';
import { BUSCADOR, CAMPO, CAMPO_FORMULARIO, ETIQUETA as ETIQUETA_TABLA, TARJETA, TITULO_SECCION, claseSelector, ETIQUETA_CAMPO } from '../estilos';
import Boton from '../Boton';
import Chip from '../Chip';
import EstadoVacio from '../EstadoVacio';
import ContenidoConPie from '../ContenidoConPie';

// En el celular la fila es: nombre y botones arriba, y debajo el rol y los permisos lado a lado; en PC son cuatro columnas.
const COLUMNAS = 'grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1.1fr)_9.5rem_minmax(0,1.3fr)_5.5rem]';
const ROL_ITEMS = [ROLES.USUARIO, ROLES.TECNICO, ROLES.ALMACEN, ROLES.PROMOTORA, ROLES.FINANZAS, ROLES.INFRAESTRUCTURA, ...(ADMINISTRACION_ACTIVA ? [ROLES.ADMINISTRACION] : []), ...(CAJA_ACTIVA ? [ROLES.CAJA] : []), ROLES.ADMIN, ROLES.ADMIN_LECTURA].map(r => ({ value: r, label: etiquetaRol(r) }));
// El nombre del rol va en el campo y su explicación en la lista (antes todo en una línea, que se cortaba con "...").
const ROL_NUEVO_ITEMS = [
  { value: ROLES.USUARIO, label: etiquetaRol(ROLES.USUARIO), descripcion: 'Sin Técnicos, Usuarios ni Tasa y pagos' },
  { value: ROLES.TECNICO, label: etiquetaRol(ROLES.TECNICO), descripcion: 'Sus asignaciones y pre-finalizar' },
  { value: ROLES.ALMACEN, label: etiquetaRol(ROLES.ALMACEN), descripcion: 'Recibe los equipos retirados y ve Materiales' },
  { value: ROLES.PROMOTORA, label: etiquetaRol(ROLES.PROMOTORA), descripcion: 'Ve sus instalaciones, o todas con "Ver todas"' },
  { value: ROLES.FINANZAS, label: etiquetaRol(ROLES.FINANZAS), descripcion: 'Cobros, pago a técnicos y reportes; no toca las órdenes' },
  { value: ROLES.INFRAESTRUCTURA, label: etiquetaRol(ROLES.INFRAESTRUCTURA), descripcion: 'Ve las instalaciones con su NAP y puerto' },
  ...(ADMINISTRACION_ACTIVA ? [{ value: ROLES.ADMINISTRACION, label: etiquetaRol(ROLES.ADMINISTRACION), descripcion: 'Concilia los pagos de los clientes; no toca las órdenes' }] : []),
  ...(CAJA_ACTIVA ? [{ value: ROLES.CAJA, label: etiquetaRol(ROLES.CAJA), descripcion: 'Recibe el efectivo de los técnicos; no toca las órdenes' }] : []),
  { value: ROLES.ADMIN, label: etiquetaRol(ROLES.ADMIN), descripcion: 'Acceso total' },
  { value: ROLES.ADMIN_LECTURA, label: etiquetaRol(ROLES.ADMIN_LECTURA), descripcion: 'Ve todo lo del administrador; no cambia, exporta ni copia nada' }
];
const SELECT_FORM_CLASS = claseSelector('grande');
// Lo que de verdad abre cada casilla según las reglas (firestore.rules), no solo lo que dice su nombre. Se usa en el menú de permisos y en el formulario.
const AYUDA_CIERRE = 'Ejecuta el cierre del día y ve los anteriores. También permite borrar órdenes y cierres, manejar cobros a clientes, configurar el cierre automático y enviar al inventario.';
const AYUDA_VER_TODAS = 'Ve las instalaciones de todas las promotoras y las estadísticas del mes. También permite crear, cambiar y borrar planes.';
const AYUDA_CASILLA = 'text-etiqueta text-muted-foreground ml-1';
const descripcionRol = (rol) => ROL_NUEVO_ITEMS.find((r) => r.value === rol)?.descripcion || '';

const ORDEN_ROLES = [ROLES.ADMIN, ROLES.ADMIN_LECTURA, ROLES.USUARIO, ROLES.TECNICO, ROLES.ALMACEN, ROLES.PROMOTORA, ROLES.FINANZAS, ROLES.INFRAESTRUCTURA, ROLES.ADMINISTRACION, ROLES.CAJA];
const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const claseRol = (rol) => (rol === ROLES.ADMIN || rol === ROLES.ADMIN_LECTURA
  ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
  : rol === ROLES.TECNICO
    ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'
    : [ROLES.ALMACEN, ROLES.PROMOTORA, ROLES.FINANZAS, ROLES.INFRAESTRUCTURA, ROLES.ADMINISTRACION, ROLES.CAJA].includes(rol)
      ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300'
      : 'bg-secondary text-secondary-foreground');

const EMPTY_NEW_USER = { usuario: '', nombre: '', clave: '', role: ROLES.USUARIO, puedeCerrar: false, tecnicoAsociado: '', promotoraNombres: '', verTodasInstalaciones: false, puedeCrearVentas: false, puedeVerHistorial: false, puedeAgregarPagos: false };

export function ConfirmacionUsuario({ usuario, rol, procesando, onCancel, onConfirm }) {
  const darAdmin = rol === ROLES.ADMIN;
  const pierdeCierre = usuario.role === ROLES.USUARIO && usuario.puedeCerrar === true;
  return (
    <DialogoConfirmacion
      nivel={!rol || darAdmin ? 'error' : 'atencion'}
      icono={rol ? ShieldCheck : Ban}
      titulo={rol ? '¿Cambiar el rol?' : '¿Deshabilitar la cuenta?'}
      subtitulo={`${usuario.nombre || usuario.username} (@${usuario.username})`}
      confirmLabel={rol ? 'Cambiar rol' : 'Deshabilitar'}
      procesando={procesando}
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      {rol ? (
        <>
          <p>Pasa de <strong>{etiquetaRol(usuario.role)}</strong> a <strong>{etiquetaRol(rol)}</strong>.</p>
          <p>{etiquetaRol(rol)}: {descripcionRol(rol)}.{darAdmin && ' Incluye usuarios, pagos y configuración.'}</p>
          {pierdeCierre && <p>Se le quita «Realizar cierres».</p>}
          {rol === ROLES.USUARIO && <p>Entra sin «Realizar cierres». Si debe cerrar, márcalo después en Permisos.</p>}
        </>
      ) : (
        <p>No podrá usar la app hasta que la habilites de nuevo.</p>
      )}
    </DialogoConfirmacion>
  );
}

export default function UsersModal({ users, createUser, setUserDisabled, updateUserNombre, setUserPuedeCerrar, setUserRole, setUserPuedeCrearVentas, setUserPuedeVerHistorial, setUserPuedeAgregarPagos, adminResetPassword, currentUsername, onClose, technicians = [], enPagina = false }) {
  const soloLectura = useSoloLectura();
  const [roleEditId, setRoleEditId] = useState(null);
  const [roleDraft, setRoleDraft] = useState('');
  const [techDraft, setTechDraft] = useState('');
  const [promDraft, setPromDraft] = useState('');
  const [verTodasDraft, setVerTodasDraft] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtroRol, setFiltroRol] = useState('TODOS');
  // El formulario de "Nuevo usuario" solo se ve cuando se pide: la lista ocupa todo el ancho el resto del tiempo.
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [promError, setPromError] = useState('');
  // Lo que espera confirmación: un cambio de rol de los que se aplican al elegirlo (`rol`) o deshabilitar una cuenta.
  const [porConfirmar, setPorConfirmar] = useState(null);

  const cancelRoleEdit = () => {
    setRoleEditId(null);
    setRoleDraft('');
    setTechDraft('');
    setPromDraft('');
    setVerTodasDraft(false);
    setPromError('');
  };

  // VENTAS (PROMOTORA): con qué nombre(s) aparece en las plantillas (con eso ve sus instalaciones). Sirve al cambiar el rol y para corregirlos.
  const startPromEdit = (u) => {
    setRoleEditId(u.id);
    setRoleDraft(ROLES.PROMOTORA);
    setPromDraft((u.promotoraNombres || []).join(', '));
    setVerTodasDraft(u.verTodasInstalaciones === true);
    setPromError('');
  };

  const savePromRole = async (userId) => {
    // Un perfil de ventas (ve todas) puede quedarse sin nombres: no los necesita.
    const error = verTodasDraft && !promDraft.trim() ? '' : errorNombresPromotora(promDraft);
    if (error) { setPromError(error); return; }
    setTogglingId(userId);
    await setUserRole(userId, ROLES.PROMOTORA, null, promDraft, verTodasDraft);
    setTogglingId(null);
    cancelRoleEdit();
  };

  const techItemsInline = [{ value: '', label: 'Técnico...' }, ...technicians.map(t => ({ value: t.name, label: t.name }))];
  const techItemsNuevo = [{ value: '', label: 'Selecciona el técnico...' }, ...technicians.map(t => ({ value: t.name, label: t.name }))];

  const onChangeRole = async (u, role) => {
    if (role === u.role) {
      cancelRoleEdit();
      return;
    }
    if (role === ROLES.TECNICO) {
      setRoleEditId(u.id);
      setRoleDraft(role);
      setTechDraft(u.tecnicoAsociado || '');
      return;
    }
    if (role === ROLES.PROMOTORA) {
      startPromEdit(u);
      return;
    }
    cancelRoleEdit();
    setPorConfirmar({ usuario: u, rol: role });
  };

  const aplicarConfirmado = async () => {
    const { usuario, rol } = porConfirmar;
    setTogglingId(usuario.id);
    if (rol) await setUserRole(usuario.id, rol, null);
    else await setUserDisabled(usuario.id, true);
    setTogglingId(null);
    setPorConfirmar(null);
  };

  const saveTechRole = async (userId) => {
    if (!techDraft) return;
    setTogglingId(userId);
    await setUserRole(userId, ROLES.TECNICO, techDraft);
    setTogglingId(null);
    cancelRoleEdit();
  };
  const [newUser, setNewUser] = useState(EMPTY_NEW_USER);
  const [passwordError, setPasswordError] = useState('');
  const [userError, setUserError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [editingNombreId, setEditingNombreId] = useState(null);
  const [nombreDraft, setNombreDraft] = useState('');
  const [resettingId, setResettingId] = useState(null);
  const [resetDraft, setResetDraft] = useState('');
  const [resetError, setResetError] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  const startResetPassword = (u) => {
    setResettingId(u.id);
    setResetDraft('');
    setResetError('');
  };

  const saveResetPassword = async (userId) => {
    const policyError = getPasswordPolicyError(resetDraft);
    if (policyError) {
      setResetError(policyError);
      return;
    }
    setIsResetting(true);
    await adminResetPassword(userId, resetDraft);
    setIsResetting(false);
    setResettingId(null);
    setResetDraft('');
  };

  const startEditNombre = (u) => {
    setEditingNombreId(u.id);
    setNombreDraft(u.nombre || '');
  };

  const saveNombre = async (userId) => {
    await updateUserNombre(userId, nombreDraft);
    setEditingNombreId(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (newUser.role === ROLES.TECNICO && !newUser.tecnicoAsociado) {
      setUserError('Debes seleccionar el técnico asociado.');
      document.getElementById('user-tecnico')?.focus();
      return;
    }
    if (newUser.role === ROLES.PROMOTORA && !newUser.verTodasInstalaciones) {
      const error = errorNombresPromotora(newUser.promotoraNombres);
      if (error) {
        setUserError(error);
        document.getElementById('user-promotora')?.focus();
        return;
      }
    }
    const policyError = getPasswordPolicyError(newUser.clave);
    if (policyError) {
      setPasswordError(policyError);
      document.getElementById('user-clave')?.focus();
      return;
    }
    setPasswordError('');
    setUserError('');
    setIsSubmitting(true);
    await createUser(newUser);
    setIsSubmitting(false);
    setNewUser(EMPTY_NEW_USER);
    setNuevoAbierto(false);
  };

  // Habilitar se aplica directo; deshabilitar saca a alguien de la app y se confirma.
  const onToggleDisabled = async (u) => {
    if (!u.disabled) { setPorConfirmar({ usuario: u }); return; }
    setTogglingId(u.id);
    await setUserDisabled(u.id, false);
    setTogglingId(null);
  };

  const onTogglePuedeCrearVentas = async (id, puedeCrearVentas) => {
    setTogglingId(id);
    await setUserPuedeCrearVentas(id, puedeCrearVentas);
    setTogglingId(null);
  };

  const onTogglePuedeVerHistorial = async (id, puedeVerHistorial) => {
    setTogglingId(id);
    await setUserPuedeVerHistorial(id, puedeVerHistorial);
    setTogglingId(null);
  };

  const onTogglePuedeAgregarPagos = async (id, puedeAgregarPagos) => {
    setTogglingId(id);
    await setUserPuedeAgregarPagos(id, puedeAgregarPagos);
    setTogglingId(null);
  };

  const onTogglePuedeCerrar = async (id, puedeCerrar) => {
    setTogglingId(id);
    await setUserPuedeCerrar(id, puedeCerrar);
    setTogglingId(null);
  };

  // Los permisos que se pueden dar a cada rol (el desplegable de la columna Permisos): las casillas son lo que se activa o no, y las acciones abren la edición
  // de lo que no es un sí o no (los nombres de la plantilla de ventas y el técnico de una cuenta de técnico). Los demás roles no tienen permisos que elegir.
  const cambiarVerTodas = async (u, valor) => {
    const nombres = u.promotoraNombres || [];
    // Quitar "ver todas" a quien no tiene nombres lo dejaría sin ver nada: se pide el nombre primero.
    if (!valor && nombres.length === 0) { startPromEdit(u); setVerTodasDraft(false); return; }
    setTogglingId(u.id);
    await setUserRole(u.id, ROLES.PROMOTORA, null, nombres.join(', '), valor);
    setTogglingId(null);
  };

  const permisosDe = (u) => {
    const ocupado = togglingId === u.id;
    if (u.role === ROLES.USUARIO) {
      return {
        resumen: u.puedeCerrar ? 'Puede cerrar' : 'Sin permisos',
        opciones: [{ clave: 'cierre', etiqueta: 'Realizar cierres', ayuda: AYUDA_CIERRE, marcado: u.puedeCerrar === true, deshabilitado: ocupado, onCambiar: (v) => onTogglePuedeCerrar(u.id, v) }],
        acciones: [],
      };
    }
    if (u.role === ROLES.PROMOTORA) {
      const nombres = u.promotoraNombres || [];
      const verTodas = u.verTodasInstalaciones === true;
      const creaVentas = u.puedeCrearVentas === true;
      const activos = [verTodas && 'Ve todas', creaVentas && 'Crea ventas'].filter(Boolean);
      return {
        resumen: activos.length ? activos.join(' · ') : 'Sin permisos',
        opciones: [
          { clave: 'todas', etiqueta: 'Ver todas las instalaciones', ayuda: AYUDA_VER_TODAS, marcado: verTodas, deshabilitado: ocupado, onCambiar: (v) => cambiarVerTodas(u, v) },
          { clave: 'ventas', etiqueta: 'Crear ventas', ayuda: 'Puede crear instalaciones nuevas desde su pantalla.', marcado: creaVentas, deshabilitado: ocupado, onCambiar: (v) => onTogglePuedeCrearVentas(u.id, v) },
        ],
        acciones: [{ clave: 'nombres', etiqueta: 'Nombres en las plantillas', detalle: nombres.length ? nombres.join(' · ') : verTodas ? 'Sin nombre' : 'Sin nombre: no ve nada', onClick: () => startPromEdit(u) }],
      };
    }
    if (u.role === ROLES.INFRAESTRUCTURA) {
      const veHistorial = u.puedeVerHistorial === true;
      const agregaPagos = u.puedeAgregarPagos === true;
      const activos = [veHistorial && 'Ve el historial', agregaPagos && 'Agrega pagos'].filter(Boolean);
      return {
        resumen: activos.length ? activos.join(' · ') : 'Sin permisos',
        opciones: [
          { clave: 'historial', etiqueta: 'Ver el historial de órdenes', ayuda: 'Ve todas las órdenes y cierres (con cédula, teléfono y cobros), como el administrador, solo para mirar.', marcado: veHistorial, deshabilitado: ocupado, onCambiar: (v) => onTogglePuedeVerHistorial(u.id, v) },
          { clave: 'pagos', etiqueta: 'Agregar pagos adicionales a técnicos', ayuda: 'Registra un pago adicional (monto y motivo, hasta 500 $) a un técnico; Finanzas lo suma a su próximo pago.', marcado: agregaPagos, deshabilitado: ocupado, onCambiar: (v) => onTogglePuedeAgregarPagos(u.id, v) },
        ],
        acciones: [],
      };
    }
    if (u.role === ROLES.TECNICO) {
      return {
        resumen: u.tecnicoAsociado ? `Técnico: ${u.tecnicoAsociado}` : 'Sin técnico',
        opciones: [],
        acciones: [{ clave: 'tecnico', etiqueta: 'Técnico asociado', detalle: u.tecnicoAsociado || 'Sin elegir', onClick: () => { setRoleEditId(u.id); setRoleDraft(ROLES.TECNICO); setTechDraft(u.tecnicoAsociado || ''); } }],
      };
    }
    return { resumen: 'Sin permisos', opciones: [], acciones: [] };
  };

  const abrirNuevo = () => {
    setNuevoAbierto(true);
    setTimeout(() => { const campo = document.getElementById('user-nombre'); campo?.scrollIntoView({ behavior: 'smooth', block: 'center' }); campo?.focus({ preventScroll: true }); }, 60);
  };

  const filtros = [{ value: 'TODOS', label: 'Todos', n: users.length }, ...ORDEN_ROLES.map((r) => ({ value: r, label: etiquetaRol(r), n: users.filter((u) => u.role === r).length })).filter((f) => f.n > 0)];
  const q = sinTildes(busqueda).trim();
  const visibles = users
    .filter((u) => (filtroRol === 'TODOS' || u.role === filtroRol) && (!q || sinTildes(`${u.nombre} ${u.username}`).includes(q)))
    .sort((a, b) => ORDEN_ROLES.indexOf(a.role) - ORDEN_ROLES.indexOf(b.role) || String(a.nombre || a.username).localeCompare(String(b.nombre || b.username), 'es'));

  return (
    <>
    <Modal enPagina={enPagina} onClose={onClose} zIndexClass="z-[60]" completa>
      <div className={enPagina ? PANEL_PAGINA : `bg-card rounded-card shadow-2xl w-full max-w-6xl max-h-[94dvh] flex flex-col overflow-hidden border border-border ${PANEL_COMPLETO}`}>
        <EncabezadoModulo Icono={ShieldCheck} titulo="Usuarios" onClose={onClose} enPagina={enPagina} />

        <div className={`flex-1 overflow-y-auto bg-fondo p-4 sm:p-6 ${CENTRADO_AMPLIO}`}>
          <ContenidoConPie activo={enPagina}>
          <div className={`grid gap-4 lg:items-start ${nuevoAbierto ? 'lg:grid-cols-[minmax(0,1fr)_24rem]' : ''}`}>
          {/* Cuentas */}
          <section aria-label="Cuentas" className={`${TARJETA} overflow-hidden`}>
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border">
              <h3 className={TITULO_SECCION}>Cuentas <span className="font-bold text-muted-foreground">({users.length})</span></h3>
              {/* Abre el formulario (a la derecha en PC; debajo de la lista en celular) y pone el cursor en el nombre. */}
              {!soloLectura && <Boton variante="principal" tamano="compacto" type="button" onClick={abrirNuevo}>
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" /> Nuevo usuario
              </Boton>}
            </div>
            <div className="p-3 space-y-3 border-b border-border">
            <div className="flex gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Buscar usuario"
                  placeholder="Nombre o usuario..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className={BUSCADOR}
                />
                <BotonLimpiarBusqueda valor={busqueda} onLimpiar={() => setBusqueda('')} />
              </div>

            </div>
            {/* Los filtros por rol siempre a la vista (antes estaban escondidos tras el botón Filtros). */}
            <div role="group" aria-label="Filtrar por rol" className="flex gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible [&>*]:shrink-0 [&>*]:whitespace-nowrap">
              {filtros.map((f) => (
                <Chip activo={filtroRol === f.value} tamano="compacto" key={f.value} type="button" onClick={() => setFiltroRol(f.value)}>
                  {f.label} <span className="font-medium">({f.n})</span>
                </Chip>
              ))}
            </div>

            </div>
            {users.length > 0 && (
              <div className={`hidden md:grid ${COLUMNAS} gap-3 px-4 py-2 bg-secondary border-b border-border ${ETIQUETA_TABLA}`}>
                <span>Usuario</span>
                <span>Rol</span>
                <span>Permisos</span>
                <span className="text-right">Acciones</span>
              </div>
            )}
            <ul className="divide-y divide-border">
              {visibles.map(u => (
                <li key={u.id} className={`grid ${COLUMNAS} gap-x-3 gap-y-2 px-4 py-4 items-center ${u.disabled ? 'bg-muted/60' : ''}`}>
                  <div className="min-w-0 md:col-start-1 md:row-start-1 flex items-center gap-3">
                    {/* La inicial en un círculo del color de su rol: se reconoce quién es quién de un vistazo. */}
                    <span aria-hidden="true" className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center text-base font-black ${claseRol(u.role)}`}>{(u.nombre || u.username || '?').trim().charAt(0).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      {editingNombreId === u.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            autoFocus
                            type="text"
                            value={nombreDraft}
                            onChange={(e) => setNombreDraft(stripEmojis(e.target.value))}
                            onKeyDown={(e) => e.key === 'Enter' && saveNombre(u.id)}
                            className={CAMPO}
                          />
                          <button type="button" onClick={() => saveNombre(u.id)} aria-label="Guardar nombre" className="p-2 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-campo"><Check className="w-4 h-4" /></button>
                        </div>
                      ) : (
                        <p className="text-sm font-black text-foreground flex items-center gap-1.5 break-words">
                          {u.nombre || u.username}
                          {!soloLectura && <button type="button" onClick={() => startEditNombre(u)} aria-label={`Editar nombre de ${u.username}`} className="inline-flex items-center justify-center text-muted-foreground hover:text-foreground"><Pencil className="w-3.5 h-3.5" /></button>}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">@{u.username}{u.disabled && <span className="font-bold"> · deshabilitado</span>}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 md:justify-end md:col-start-4 md:row-start-1">
                    {!soloLectura && resettingId !== u.id && (
                      <Boton tamano="compacto" icono={KeyRound} onClick={() => startResetPassword(u)} aria-label={`Cambiar la clave de ${u.username}`} title="Cambiar clave">
                        
                      </Boton>
                    )}
                    {!soloLectura && u.username !== currentUsername && (
                      <Boton
                        variante={u.disabled ? 'secundario' : 'peligro'}
                        tamano="compacto"
                        icono={u.disabled ? CheckCircle2 : Ban}
                        onClick={() => onToggleDisabled(u)}
                        disabled={togglingId === u.id}
                        aria-label={u.disabled ? `Habilitar ${u.username}` : `Deshabilitar ${u.username}`}
                        title={u.disabled ? 'Habilitar' : 'Deshabilitar'}
                        className={u.disabled ? '!border-emerald-600 !text-emerald-700 dark:!text-emerald-300' : ''}
                      >
                        
                      </Boton>
                    )}
                  </div>

                  <div className="col-span-full grid grid-cols-[auto_minmax(0,1fr)] max-[350px]:grid-cols-1 gap-2 md:contents">
                  <div className="min-w-0 md:col-start-2 md:row-start-1">
                    {soloLectura || u.username === currentUsername ? (
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-campo ${claseRol(u.role)}`} title={soloLectura ? undefined : 'No puedes cambiar tu propio rol'}>
                        {etiquetaRol(u.role)}
                      </span>
                    ) : (
                      <SelectMenu
                        value={roleEditId === u.id ? roleDraft : u.role}
                        onChange={(v) => onChangeRole(u, v)}
                        disabled={togglingId === u.id}
                        ariaLabel={`Rol de ${u.username}`}
                        items={ROL_ITEMS}
                        chevronClassName="w-3 h-3 right-1.5"
                        className={`text-xs font-bold pl-2.5 pr-6 py-1 rounded-campo border-0 cursor-pointer disabled:opacity-50 ${claseRol(roleEditId === u.id ? roleDraft : u.role)}`}
                      />
                    )}
                  </div>
                  <div className="min-w-0 md:col-start-3 md:row-start-1">
                    <MenuPermisos ariaLabel={`Permisos de ${u.username}`} {...permisosDe(u)} deshabilitado={soloLectura || (permisosDe(u).opciones.length === 0 && permisosDe(u).acciones.length === 0)} />
                  </div>
                  </div>

                  {(roleEditId === u.id && (roleDraft === ROLES.PROMOTORA || roleDraft === ROLES.TECNICO)) || resettingId === u.id ? (
                    <div className="col-span-full space-y-3">
                      {roleEditId === u.id && roleDraft === ROLES.PROMOTORA && (
                    <div className="rounded-campo border border-sky-200 dark:border-sky-900/50 bg-sky-50/60 dark:bg-sky-950/20 p-3 space-y-2.5">
                      <label className="flex items-center gap-2 max-lg:min-h-11 text-sm font-bold text-card-foreground cursor-pointer">
                        <input type="checkbox" checked={verTodasDraft} onChange={(e) => { setVerTodasDraft(e.target.checked); setPromError(''); }} className="w-4 h-4 text-red-600 rounded border-input focus:ring-primary cursor-pointer" />
                        Ver todas las instalaciones
                      </label>
                      <p className={AYUDA_CASILLA}>{AYUDA_VER_TODAS}</p>
                      <input
                        type="text"
                        value={promDraft}
                        onChange={(e) => { setPromDraft(e.target.value); setPromError(''); }}
                        aria-label={`Nombres del promotor ${u.username} en las plantillas`}
                        placeholder={verTodasDraft ? 'Nombre en la plantilla (opcional)' : 'Nombre en la plantilla (separa varios con coma)'}
                        maxLength="200"
                        className={CAMPO}
                      />
                      {promError && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400">{promError}</p>}
                      <div className="flex gap-2">
                        <Boton variante="principal" tamano="compacto" type="button" onClick={() => savePromRole(u.id)} disabled={togglingId === u.id} aria-label={`Guardar nombres de ${u.username}`}><Check className="w-3.5 h-3.5" /> Guardar</Boton>
                        <Boton variante="secundario" tamano="compacto" type="button" onClick={cancelRoleEdit} aria-label="Cancelar"><X className="w-3.5 h-3.5" /> Cancelar</Boton>
                      </div>
                    </div>
                  )}

                  {roleEditId === u.id && roleDraft === ROLES.TECNICO && (
                    <div className="rounded-campo border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-3 space-y-2.5">
                      <SelectMenu
                        value={techDraft}
                        onChange={setTechDraft}
                        ariaLabel={`Técnico asociado de ${u.username}`}
                        items={techItemsInline}
                        chevronClassName="w-3 h-3 right-2"
                        className={claseSelector('normal')}
                      />
                      <div className="flex gap-2">
                        <Boton variante="principal" tamano="compacto" type="button" onClick={() => saveTechRole(u.id)} disabled={!techDraft || togglingId === u.id} aria-label={`Confirmar rol de ${u.username}`}><Check className="w-3.5 h-3.5" /> Guardar</Boton>
                        <Boton variante="secundario" tamano="compacto" type="button" onClick={cancelRoleEdit} aria-label="Cancelar"><X className="w-3.5 h-3.5" /> Cancelar</Boton>
                      </div>
                    </div>
                  )}
                      {resettingId === u.id && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            autoFocus
                            type="password"
                            autoComplete="new-password"
                            minLength={8}
                            value={resetDraft}
                            onChange={(e) => { setResetDraft(stripEmojis(e.target.value)); setResetError(''); }}
                            aria-invalid={!!resetError}
                            onKeyDown={(e) => e.key === 'Enter' && saveResetPassword(u.id)}
                            placeholder="nueva clave"
                            className={CAMPO}
                          />
                          <button type="button" onClick={() => saveResetPassword(u.id)} disabled={isResetting} aria-label={`Guardar clave de ${u.username}`} className="p-2 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-campo disabled:opacity-50"><Check className="w-4 h-4" /></button>
                          <button type="button" onClick={() => setResettingId(null)} aria-label="Cancelar" className="p-2 text-muted-foreground hover:bg-secondary rounded-campo"><X className="w-4 h-4" /></button>
                        </div>
                        {resetError && <p role="alert" className="text-xs text-red-700 dark:text-red-400 font-bold">{resetError}</p>}
                      </div>
                      )}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            {users.length === 0 && <EstadoVacio compacto titulo="Aún no hay usuarios">Crea el primero con Nuevo usuario.</EstadoVacio>}
            {users.length > 0 && visibles.length === 0 && <EstadoVacio icono={SearchX} compacto titulo="Ningún usuario coincide">Prueba con otro nombre o quita los filtros.</EstadoVacio>}
          </section>

          {/* Nuevo usuario */}
          {nuevoAbierto && (
          <section aria-label="Nuevo usuario" className={`${TARJETA} p-4`}>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className={TITULO_SECCION}>Nuevo usuario</h3>
                <Boton variante="discreto" tamano="compacto" icono={X} type="button" onClick={() => setNuevoAbierto(false)} aria-label="Cerrar el formulario de nuevo usuario" title="Cerrar" className="w-9 !px-0" />
              </div>
              <div className="grid gap-4 grid-cols-[minmax(0,1fr)] sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)]">
                <div className="space-y-2 min-w-0">
                  <label htmlFor="user-nombre" className={ETIQUETA_CAMPO}>Nombre completo</label>
                  <input id="user-nombre" required type="text" maxLength="80" value={newUser.nombre} onChange={(e) => setNewUser({ ...newUser, nombre: stripEmojis(e.target.value) })} className={CAMPO_FORMULARIO} placeholder="Ej. Luis Fernández" />
                </div>
                <div className="space-y-2 min-w-0">
                  <label htmlFor="user-usuario" className={ETIQUETA_CAMPO}>Usuario</label>
                  <input id="user-usuario" required type="text" maxLength="40" value={newUser.usuario} onChange={(e) => setNewUser({ ...newUser, usuario: stripEmojis(e.target.value) })} className={CAMPO_FORMULARIO} placeholder="Ej: lfernandez" />
                </div>
                <div className="space-y-2 min-w-0">
                  <label htmlFor="user-clave" className={ETIQUETA_CAMPO}>Clave</label>
                  <input id="user-clave" required type="password" autoComplete="new-password" minLength={8} value={newUser.clave} onChange={(e) => { setNewUser({ ...newUser, clave: stripEmojis(e.target.value) }); setPasswordError(''); }} className={CAMPO_FORMULARIO} placeholder="mínimo 8 caracteres" />
                  <p className="text-etiqueta text-muted-foreground ml-1">{PASSWORD_POLICY_HINT}</p>
                  {passwordError && <p role="alert" className="text-xs text-red-700 dark:text-red-400 font-bold ml-1">{passwordError}</p>}
                </div>
                <div className="space-y-2 min-w-0">
                  <label htmlFor="user-role" className={ETIQUETA_CAMPO}>Rol</label>
                  <SelectMenu
                    id="user-role"
                    ariaLabel="Rol"
                    value={newUser.role}
                    onChange={(v) => { setNewUser({ ...newUser, role: v }); setUserError(''); }}
                    items={ROL_NUEVO_ITEMS}
                    className={SELECT_FORM_CLASS}
                    chevronClassName="w-4 h-4 right-3"
                  />
                </div>
              </div>

              {newUser.role === ROLES.TECNICO && (
                <div className="space-y-2 rounded-campo border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-4">
                  <label htmlFor="user-tecnico" className={ETIQUETA_CAMPO}>Vincular con el técnico registrado</label>
                  <SelectMenu
                    id="user-tecnico"
                    ariaLabel="Vincular con técnico registrado"
                    value={newUser.tecnicoAsociado}
                    onChange={(selTech) => {
                      setNewUser({
                        ...newUser,
                        tecnicoAsociado: selTech,
                        nombre: newUser.nombre || selTech
                      });
                      setUserError('');
                    }}
                    items={techItemsNuevo}
                    className={SELECT_FORM_CLASS}
                    chevronClassName="w-4 h-4 right-3"
                  />
                  <p className="text-etiqueta text-muted-foreground ml-1">Este usuario solo verá las órdenes asignadas a este técnico.</p>
                </div>
              )}

              {newUser.role === ROLES.INFRAESTRUCTURA && (
                <div className="space-y-3 rounded-campo border border-sky-200 dark:border-sky-900/50 bg-sky-50/60 dark:bg-sky-950/20 p-4">
                  <label className="flex items-center gap-2 max-lg:min-h-11 text-sm font-bold text-card-foreground cursor-pointer">
                    <input type="checkbox" checked={newUser.puedeVerHistorial} onChange={(e) => setNewUser({ ...newUser, puedeVerHistorial: e.target.checked })} className="w-4 h-4 text-red-600 rounded border-input focus:ring-primary cursor-pointer" />
                    Ver el historial de órdenes
                  </label>
                  <p className="text-etiqueta text-muted-foreground ml-1">Ve todas las órdenes y cierres (con cédula, teléfono y cobros), solo para mirar.</p>
                  <label className="flex items-center gap-2 max-lg:min-h-11 text-sm font-bold text-card-foreground cursor-pointer">
                    <input type="checkbox" checked={newUser.puedeAgregarPagos} onChange={(e) => setNewUser({ ...newUser, puedeAgregarPagos: e.target.checked })} className="w-4 h-4 text-red-600 rounded border-input focus:ring-primary cursor-pointer" />
                    Agregar pagos adicionales a técnicos
                  </label>
                  <p className="text-etiqueta text-muted-foreground ml-1">Registra un pago adicional (monto y motivo, hasta 500 $) a un técnico; Finanzas lo suma a su próximo pago.</p>
                </div>
              )}

              {newUser.role === ROLES.PROMOTORA && (
                <div className="space-y-3 rounded-campo border border-sky-200 dark:border-sky-900/50 bg-sky-50/60 dark:bg-sky-950/20 p-4">
                  <label className="flex items-center gap-2 max-lg:min-h-11 text-sm font-bold text-card-foreground cursor-pointer">
                    <input type="checkbox" checked={newUser.verTodasInstalaciones} onChange={(e) => { setNewUser({ ...newUser, verTodasInstalaciones: e.target.checked }); setUserError(''); }} className="w-4 h-4 text-red-600 rounded border-input focus:ring-primary cursor-pointer" />
                    Ver todas las instalaciones
                  </label>
                  <p className={AYUDA_CASILLA}>{AYUDA_VER_TODAS}</p>
                  <label className="flex items-center gap-2 max-lg:min-h-11 text-sm font-bold text-card-foreground cursor-pointer">
                    <input type="checkbox" checked={newUser.puedeCrearVentas} onChange={(e) => setNewUser({ ...newUser, puedeCrearVentas: e.target.checked })} className="w-4 h-4 text-red-600 rounded border-input focus:ring-primary cursor-pointer" />
                    Puede crear ventas
                  </label>
                  <div className="space-y-2">
                    <label htmlFor="user-promotora" className={ETIQUETA_CAMPO}>Nombre en las plantillas{newUser.verTodasInstalaciones && <span className="font-normal text-muted-foreground"> (opcional)</span>}</label>
                    <input
                      id="user-promotora"
                      type="text"
                      maxLength="200"
                      value={newUser.promotoraNombres}
                      onChange={(e) => { setNewUser({ ...newUser, promotoraNombres: e.target.value }); setUserError(''); }}
                      placeholder="Ej. Sariana"
                      className={SELECT_FORM_CLASS}
                    />
                    <p className="text-etiqueta text-muted-foreground ml-1">Como aparece en la línea "Promotor:" (o "Promotora:") de las plantillas. Si lo escriben de varias formas, sepáralas con coma (Ej. Sariana, Sariana Pérez). Sin "Ver todas las instalaciones", este usuario solo verá las instalaciones cuyo promotor coincida.</p>
                  </div>
                </div>
              )}

              {newUser.role === ROLES.USUARIO && (
                <div className="space-y-1">
                  <label className="flex items-center gap-2 max-lg:min-h-11 text-sm font-bold text-card-foreground ml-1 cursor-pointer">
                    <input type="checkbox" checked={newUser.puedeCerrar} onChange={(e) => setNewUser({ ...newUser, puedeCerrar: e.target.checked })} className="w-4 h-4 text-red-600 rounded border-input focus:ring-primary cursor-pointer" />
                    Permitir realizar cierres
                  </label>
                  <p className={AYUDA_CASILLA}>{AYUDA_CIERRE}</p>
                </div>
              )}

              {userError && <p role="alert" className="text-xs text-red-700 dark:text-red-400 font-bold ml-1">{userError}</p>}

              {/* En PC, con el formulario largo (rol Ventas o Técnico), el botón se queda a la vista al desplazar. */}
              <div className="lg:sticky lg:bottom-0 lg:-mx-4 lg:-mb-4 lg:px-4 lg:py-3 lg:rounded-b-xl lg:bg-card lg:border-t lg:border-border">
                <Boton variante="principal" tamano="grande" className="w-full" type="submit" disabled={isSubmitting}>{isSubmitting && <Spinner />}{isSubmitting ? 'Creando...' : 'Crear usuario'}</Boton>
              </div>
            </form>
          </section>
          )}
          </div>
          </ContenidoConPie>
        </div>
      </div>
    </Modal>
    {porConfirmar && (
      <ConfirmacionUsuario {...porConfirmar} procesando={togglingId === porConfirmar.usuario.id} onCancel={() => setPorConfirmar(null)} onConfirm={aplicarConfirmado} />
    )}
    </>
  );
}
