import { useEffect } from 'react';
import { medidor } from '../lib/medidorFirestore.js';
import { diferenciasDeSombra } from '../utils/sombraPermisos';

// Modo sombra de los permisos (ver utils/sombraPermisos): si la app y el catálogo no coinciden, queda anotado como último error de la estación (se ve en Estaciones) y en la
// consola. No cambia nada de lo que la persona puede hacer.
export function useSombraPermisos(sesion) {
  const texto = diferenciasDeSombra(sesion.perfil, sesion).join(', ');
  const rol = sesion.role;
  useEffect(() => {
    if (!texto) return;
    const mensaje = `Sombra de permisos (${rol}): ${texto}`;
    console.warn(mensaje);
    medidor.errorApp(mensaje, Date.now());
  }, [texto, rol]);
}
