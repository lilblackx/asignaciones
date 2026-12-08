import { useEffect, useState } from 'react';
import { initializeApp, getApps, deleteApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, createUserWithEmailAndPassword, signOut as signOutSecondary } from 'firebase/auth';
import { collection, doc } from 'firebase/firestore';
import { onSnapshot, setDoc, updateDoc } from '../lib/medidorFirestore.js';
import { db, appId, firebaseConfig, NOTIFY_WORKER_URL } from '../lib/firebase';
import { usernameToAuthEmail, normalizeUsername } from '../utils/authEmail';
import { limpiarCorreo } from '../utils/correoTecnico';
import { parseNombresPromotora } from '../utils/promotora';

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

  const setUserDisabled = async (userId, disabled) => {
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), { disabled });
      setToastMsg({ type: 'success', text: disabled ? 'Usuario deshabilitado.' : 'Usuario habilitado.' });
    } catch {
      setToastMsg({ type: 'error', text: 'No se pudo cambiar el estado del usuario.' });
    }
  };

  const updateUserNombre = async (userId, nombre) => {
    const nombreCompleto = (nombre || '').trim();
    if (!nombreCompleto) return;
    await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), { nombre: nombreCompleto });
    setToastMsg({ type: 'success', text: 'Nombre actualizado.' });
  };

  const setUserPuedeCerrar = async (userId, puedeCerrar) => {
    await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), { puedeCerrar });
    setToastMsg({ type: 'success', text: puedeCerrar ? 'Permiso de cierres otorgado.' : 'Permiso de cierres retirado.' });
  };

  // `verTodas` (solo PROMOTORA): ventas, ve las instalaciones de todas las promotoras (solo lectura, solo instalaciones).
  const setUserRole = async (userId, role, tecnicoAsociado, promotoraNombres, verTodas) => {
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), {
        role,
        tecnicoAsociado: role === 'TECNICO' ? (tecnicoAsociado || '').trim() : null,
        ...datosPromotora(role, promotoraNombres),
        // "Realizar cierres" es del rol Usuario: al cambiar de rol se quita siempre, para que no quede un permiso que la pantalla ya no muestra. Quien vuelva a Usuario lo recibe marcando la casilla.
        puedeCerrar: false,
        // Dejar de ser PROMOTORA quita el "ve todas"; siéndolo, se guarda lo que marcó el administrador.
        verTodasInstalaciones: role === 'PROMOTORA' && verTodas === true,
        // Dejar de ser PROMOTORA también quita el permiso de crear ventas; siéndolo, no se toca aquí (va aparte, en su botón).
        ...(role !== 'PROMOTORA' && { puedeCrearVentas: false }),
        // Dejar de ser INFRAESTRUCTURA también quita el permiso de historial; siéndolo, no se toca aquí (va aparte, en su casilla).
        ...(role !== 'INFRAESTRUCTURA' && { puedeVerHistorial: false, puedeAgregarPagos: false })
      });
      setToastMsg({ type: 'success', text: 'Rol actualizado.' });
    } catch {
      setToastMsg({ type: 'error', text: 'No se pudo cambiar el rol.' });
    }
  };

  // Solo PROMOTORA: puede crear ventas (instalaciones nuevas) desde su pantalla.
  const setUserPuedeCrearVentas = async (userId, puedeCrearVentas) => {
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), { puedeCrearVentas });
      setToastMsg({ type: 'success', text: puedeCrearVentas ? 'Ahora puede crear ventas.' : 'Ya no puede crear ventas.' });
    } catch {
      setToastMsg({ type: 'error', text: 'No se pudo cambiar el permiso.' });
    }
  };

  // Solo INFRAESTRUCTURA: puede ver el historial de órdenes completo, como el administrador (solo lectura).
  const setUserPuedeVerHistorial = async (userId, puedeVerHistorial) => {
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), { puedeVerHistorial });
      setToastMsg({ type: 'success', text: puedeVerHistorial ? 'Ahora puede ver el historial de órdenes.' : 'Ya no puede ver el historial de órdenes.' });
    } catch {
      setToastMsg({ type: 'error', text: 'No se pudo cambiar el permiso.' });
    }
  };

  // Solo INFRAESTRUCTURA: puede registrar pagos adicionales (monto y motivo) a un técnico; Finanzas los suma a su próximo pago.
  const setUserPuedeAgregarPagos = async (userId, puedeAgregarPagos) => {
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), { puedeAgregarPagos });
      setToastMsg({ type: 'success', text: puedeAgregarPagos ? 'Ahora puede agregar pagos adicionales a técnicos.' : 'Ya no puede agregar pagos adicionales a técnicos.' });
    } catch {
      setToastMsg({ type: 'error', text: 'No se pudo cambiar el permiso.' });
    }
  };

  const setUserTecnicoAsociado = async (userId, tecnicoAsociado) => {
    await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), { tecnicoAsociado: (tecnicoAsociado || '').trim() });
    setToastMsg({ type: 'success', text: 'Técnico asociado actualizado.' });
  };

  // El correo real del técnico, al que Finanzas le envía el PDF de cada pago (vacío lo quita). Devuelve true si se guardó.
  const setUserCorreo = async (userId, correo) => {
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'public', 'data', 'users', userId), { correo: limpiarCorreo(correo) });
      setToastMsg({ type: 'success', text: limpiarCorreo(correo) ? 'Correo guardado.' : 'Correo quitado.' });
      return true;
    } catch {
      setToastMsg({ type: 'error', text: 'No se pudo guardar el correo.' });
      return false;
    }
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

  return { users, createUser, setUserDisabled, updateUserNombre, setUserPuedeCerrar, setUserRole, setUserPuedeCrearVentas, setUserPuedeVerHistorial, setUserPuedeAgregarPagos, setUserTecnicoAsociado, setUserCorreo, adminResetPassword };
}
