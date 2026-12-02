import { useEffect, useState } from 'react';
import { saludoDeEntrada } from '../utils/saludo';

const CLAVE = 'saludo-de-entrada';

// Saluda una vez por cada entrada a la app: al iniciar sesión, o al abrirla en otra pestaña con la sesión ya iniciada. Recargar la página no vuelve a saludar. La marca va por pestaña y lleva el momento
// del inicio de sesión (cambia al volver a entrar, aunque sea la misma persona). Devuelve el saludo (o null) para SaludoDeEntrada.
export function useSaludo(auth) {
  const [saludo, setSaludo] = useState(null);
  const { uid, role, currentUserName, currentUser, firebaseUser } = auth;
  const inicioDeSesion = firebaseUser?.metadata?.lastSignInTime || '';

  useEffect(() => {
    // Hasta que haya sesión y perfil no se sabe a quién saludar.
    if (!uid || !role) return undefined;
    const marca = `${uid}|${inicioDeSesion}`;
    // La marca se anota al saludar, no antes: así, si el efecto se repite (desarrollo) o se cancela, no se pierde el saludo.
    const id = setTimeout(() => {
      try {
        if (sessionStorage.getItem(CLAVE) === marca) return;
        sessionStorage.setItem(CLAVE, marca);
      } catch { /* sin almacenamiento: saluda una vez por carga */ }
      setSaludo(saludoDeEntrada(currentUserName, currentUser));
    }, 0);
    return () => clearTimeout(id);
  }, [uid, role, inicioDeSesion, currentUserName, currentUser]);

  // El aviso se quita solo; va aparte para que no lo cancele que el perfil se actualice.
  useEffect(() => {
    if (!saludo) return undefined;
    const id = setTimeout(() => setSaludo(null), saludo.duration);
    return () => clearTimeout(id);
  }, [saludo]);

  return saludo;
}
