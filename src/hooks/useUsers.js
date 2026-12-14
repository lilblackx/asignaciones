import { useEffect, useState } from 'react';
import { initializeApp, getApps, deleteApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, createUserWithEmailAndPassword, signOut as signOutSecondary } from 'firebase/auth';
import { collection, doc } from 'firebase/firestore';
import { onSnapshot, setDoc, updateDoc } from '../lib/medidorFirestore.js';
import { db, appId, firebaseConfig, NOTIFY_WORKER_URL } from '../lib/firebase';
import { usernameToAuthEmail, normalizeUsername } from '../utils/authEmail';
import { limpiarCorreo } from '../utils/correoTecnico';
import { parseNombresPromotora } from '../utils/promotora';
import { cambiosDeUsuario, conPermisos, quitaUnAdministrador } from '../utils/cambiosUsuario';
import { permisosDe } from '../utils/permisos';

const SECONDARY_APP_NAME = 'user-admin-secondary';
const USA_EMULADORES = import.meta.env.VITE_USE_EMULATORS === 'true';

// Solo emulador. createUserWithEmailAndPassword firma automáticamente con la cuenta
// recién creada en la instancia de auth que se le pase. Usamos una app secundaria
// desechable para no reemplazar la sesión del admin que está creando el usuario.
async function createAuthAccount(email, password) {
  const existing = getApps().find(a => a.name === SECONDARY_APP_NAME);
  const secondaryApp = existing || initializeApp(firebaseConfig, SECONDARY_APP_NAME);
  const secondaryAuth = getAuth(secondaryApp);
  if (!existing) connectAuthEmulator(secondaryAuth, `http://${window.location.hostname}:9099`, { disableWarnings: true });
  try {
    const credential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    return credential.user.uid;
  } finally {
    await signOutSecondary(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }
}

// Una PROMOTORA ve las instalaciones cuya promotora (la de la plantilla) coincide con alguno de sus nombres: se
// guardan tal cual y como claves normalizadas (las que comparan las reglas). Los demás roles no llevan nombres.
const datosPromotora = (role, texto) => {
  const { nombres, claves } = role === 'PROMOTORA' ? parseNombresPromotora(texto) : { nombres: [], claves: [] };
  return { promotoraNombres: nombres, promotoraClaves: claves };
};

export function useUsers(firebaseUser, setToastMsg, role) {
  const [users, setUsers] = useState([]);

  useEffect(() => {
    // Las reglas solo dejan listar usuarios al ADMIN; a los demás roles les daría permission-denied.
    if (!firebaseUser || (role !== 'ADMIN' && role !== 'ADMIN_LECTURA')) return;
    const usersRef = collection(db, 'artifacts', appId, 'public', 'data', 'users');
    const unsub = onSnapshot(usersRef, (snapshot) => {
      setUsers(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (err) => console.error('No se pudieron cargar los usuarios:', err));
    return () => unsub();
  }, [firebaseUser, role]);

  const createUser = async ({ usuario, clave, role, nombre, puedeCerrar, tecnicoAsociado, promotoraNombres, verTodasInstalaciones, puedeCrearVentas, puedeVerHistorial, puedeAgregarPagos }, createdBy) => {
    const username = normalizeUsername(usuario);
    const nombreCompleto = (nombre || '').trim();
    if (!username || !clave || !nombreCompleto) return;

    if (users.some(u => u.username === username)) {
      setToastMsg({ type: 'error', text: 'Ese usuario ya existe.' });
      return;
    }

    const perfil = {
      username,
      nombre: nombreCompleto,
      role,
      tecnicoAsociado: role === 'TECNICO' ? (tecnicoAsociado || '').trim() : null,
      puedeCerrar: role === 'USUARIO' && !!puedeCerrar,
      ...datosPromotora(role, promotoraNombres),
      verTodasInstalaciones: role === 'PROMOTORA' && verTodasInstalaciones === true,
      puedeCrearVentas: role === 'PROMOTORA' && puedeCrearVentas === true,
      puedeVerHistorial: role === 'INFRAESTRUCTURA' && puedeVerHistorial === true,
      puedeAgregarPagos: role === 'INFRAESTRUCTURA' && puedeAgregarPagos === true,
    };

    // Producción: el alta la hace el Worker (cuenta + perfil), porque el registro
    // público de Firebase Auth está cerrado. En el emulador no hay Worker.
    if (!USA_EMULADORES) {
      try {
        const idToken = await firebaseUser.getIdToken();
        const res = await fetch(`${NOTIFY_WORKER_URL}/admin/create-user`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ ...perfil, email: usernameToAuthEmail(username), password: clave, createdBy })
        });
        if (!res.ok) {
          setToastMsg({ type: 'error', text: (await res.text()) || 'No se pudo crear el usuario.' });
          return;
        }
        setToastMsg({ type: 'success', text: 'Usuario creado exitosamente.' });
      } catch {
        setToastMsg({ type: 'error', text: 'No se pudo crear el usuario.' });
      }
      return;
    }

    try {
      const uid = await createAuthAccount(usernameToAuthEmail(username), clave);
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', uid), {
        ...perfil,
        permisos: permisosDe(perfil),
        disabled: false,
        createdAt: Date.now(),
        createdBy
      });
      setToastMsg({ type: 'success', text: 'Usuario creado exitosamente.' });
    } catch (error) {
      const message = error.code === 'auth/email-already-in-use'
        ? 'Ese usuario ya existe.'
        : error.code === 'auth/weak-password'
          ? 'La clave debe tener al menos 6 caracteres.'
          : 'No se pudo crear el usuario.';
      setToastMsg({ type: 'error', text: message });
    }
  };

  // Los cambios a una cuenta (rol, estado, nombre y casillas). Producción: los hace el Worker, que los valida, no deja al sistema sin administradores y los anota en el historial.
  // En el emulador no hay Worker: se escribe el mismo cambio directo, con el mismo código (src/utils/cambiosUsuario.js). Devuelve true si se aplicó; si no, ya mostró el motivo.
  const aplicarCambio = async (accion, userId, datos, errorPorDefecto) => {
    if (!USA_EMULADORES) {
      try {
        const idToken = await firebaseUser.getIdToken();
        const res = await fetch(`${NOTIFY_WORKER_URL}/admin/update-user`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
          body: JSON.stringify({ targetUserId: userId, accion, ...datos })
        });
        if (!res.ok) {
          setToastMsg({ type: 'error', text: (await res.text()) || errorPorDefecto });
          return false;
        }
        return true;
      } catch {
        setToastMsg({ type: 'error', text: errorPorDefecto });
        return false;
      }
    }
    const perfil = users.find(u => u.id === userId);
    const { campos, error } = cambiosDeUsuario(accion, datos, perfil);
    if (error) {
      setToastMsg({ type: 'error', text: error });
      return false;
    }
    if (quitaUnAdministrador(perfil, campos) && !users.some(u => u.id !== userId && u.role === 'ADMIN' && u.disabled !== true)) {
      setToastMsg({ type: 'error', text: 'No se puede: es el último administrador activo.' });
      return false;
    }
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), conPermisos(perfil, campos));
      return true;
    } catch {
      setToastMsg({ type: 'error', text: errorPorDefecto });
      return false;
    }
  };

  const setUserDisabled = async (userId, disabled) => {
    if (await aplicarCambio('deshabilitar', userId, { disabled }, 'No se pudo cambiar el estado del usuario.')) {
      setToastMsg({ type: 'success', text: disabled ? 'Usuario deshabilitado.' : 'Usuario habilitado.' });
    }
  };

  const updateUserNombre = async (userId, nombre) => {
    if (!(nombre || '').trim()) return;
    if (await aplicarCambio('nombre', userId, { nombre }, 'No se pudo cambiar el nombre.')) {
      setToastMsg({ type: 'success', text: 'Nombre actualizado.' });
    }
  };

  const setUserPuedeCerrar = async (userId, puedeCerrar) => {
    if (await aplicarCambio('puedeCerrar', userId, { valor: puedeCerrar }, 'No se pudo cambiar el permiso.')) {
      setToastMsg({ type: 'success', text: puedeCerrar ? 'Permiso de cierres otorgado.' : 'Permiso de cierres retirado.' });
    }
  };

  // `verTodas` (solo PROMOTORA): ventas, ve las instalaciones de todas las promotoras (solo lectura, solo instalaciones).
  // Cambiar de rol quita siempre «Realizar cierres» (es del rol Usuario), y dejar de ser PROMOTORA o INFRAESTRUCTURA quita sus casillas: lo decide cambiosDeUsuario.
  const setUserRole = async (userId, role, tecnicoAsociado, promotoraNombres, verTodas) => {
    if (await aplicarCambio('rol', userId, { role, tecnicoAsociado, promotoraNombres, verTodas }, 'No se pudo cambiar el rol.')) {
      setToastMsg({ type: 'success', text: 'Rol actualizado.' });
    }
  };

  // Solo PROMOTORA: puede crear ventas (instalaciones nuevas) desde su pantalla.
  const setUserPuedeCrearVentas = async (userId, puedeCrearVentas) => {
    if (await aplicarCambio('puedeCrearVentas', userId, { valor: puedeCrearVentas }, 'No se pudo cambiar el permiso.')) {
      setToastMsg({ type: 'success', text: puedeCrearVentas ? 'Ahora puede crear ventas.' : 'Ya no puede crear ventas.' });
    }
  };

  // Solo INFRAESTRUCTURA: puede ver el historial de órdenes completo, como el administrador (solo lectura).
  const setUserPuedeVerHistorial = async (userId, puedeVerHistorial) => {
    if (await aplicarCambio('puedeVerHistorial', userId, { valor: puedeVerHistorial }, 'No se pudo cambiar el permiso.')) {
      setToastMsg({ type: 'success', text: puedeVerHistorial ? 'Ahora puede ver el historial de órdenes.' : 'Ya no puede ver el historial de órdenes.' });
    }
  };

  // Solo INFRAESTRUCTURA: puede registrar pagos adicionales (monto y motivo) a un técnico; Finanzas los suma a su próximo pago.
  const setUserPuedeAgregarPagos = async (userId, puedeAgregarPagos) => {
    if (await aplicarCambio('puedeAgregarPagos', userId, { valor: puedeAgregarPagos }, 'No se pudo cambiar el permiso.')) {
      setToastMsg({ type: 'success', text: puedeAgregarPagos ? 'Ahora puede agregar pagos adicionales a técnicos.' : 'Ya no puede agregar pagos adicionales a técnicos.' });
    }
  };

  const setUserTecnicoAsociado = async (userId, tecnicoAsociado) => {
    await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), { tecnicoAsociado: (tecnicoAsociado || '').trim() });
    setToastMsg({ type: 'success', text: 'Técnico asociado actualizado.' });
  };

  // El correo real del técnico, al que Finanzas le envía el PDF de cada pago (vacío lo quita). Devuelve true si se guardó.
  const setUserCorreo = async (userId, correo) => {
    if (!(await aplicarCambio('correo', userId, { correo }, 'No se pudo guardar el correo.'))) return false;
    setToastMsg({ type: 'success', text: limpiarCorreo(correo) ? 'Correo guardado.' : 'Correo quitado.' });
    return true;
  };

  // Cierra la sesión de la cuenta en todos sus equipos (desde Estaciones). Devuelve true si se aplicó.
  const cerrarSesionDeUsuario = async (userId) => {
    if (!(await aplicarCambio('cerrarSesion', userId, {}, 'No se pudo cerrar la sesión.'))) return false;
    setToastMsg({ type: 'success', text: 'Sesión cerrada.' });
    return true;
  };

  const adminResetPassword = async (userId, newPassword) => {
    if (!firebaseUser) return;
    try {
      const idToken = await firebaseUser.getIdToken();
      const res = await fetch(`${NOTIFY_WORKER_URL}/admin/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ targetUserId: userId, newPassword })
      });
      if (!res.ok) {
        setToastMsg({ type: 'error', text: await res.text() || 'No se pudo cambiar la clave.' });
        return;
      }
      setToastMsg({ type: 'success', text: 'Clave actualizada.' });
    } catch {
      setToastMsg({ type: 'error', text: 'No se pudo cambiar la clave.' });
    }
  };

  return { users, createUser, setUserDisabled, updateUserNombre, setUserPuedeCerrar, setUserRole, setUserPuedeCrearVentas, setUserPuedeVerHistorial, setUserPuedeAgregarPagos, setUserTecnicoAsociado, setUserCorreo, cerrarSesionDeUsuario, adminResetPassword };
}
