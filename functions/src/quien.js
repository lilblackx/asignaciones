// Quién hizo el cambio. Con perfil de usuario, esa persona. Sin perfil (Worker, scripts, consola), "Sistema", con el nombre que
// el propio cambio haya escrito en el documento.
import { igual } from './campos.js';

const CAMPOS_AUTOR = ['actualizadoPor', 'anuladoPor', 'createdBy', 'creadoPor', 'por', 'operador'];

export function quienFue({ authId, perfil, antes, despues }) {
  const uid = authId || '';
  if (perfil) return { uid, usuario: perfil.username || '', nombre: perfil.nombre || perfil.username || '', rol: perfil.role || '' };
  // Solo vale un nombre escrito en ESTE cambio: uno que ya estaba es de quien lo hizo antes.
  const campo = despues && CAMPOS_AUTOR.find((c) => despues[c] && !igual(antes?.[c], despues[c]));
  return { uid, usuario: 'Sistema', nombre: campo ? String(despues[campo]).slice(0, 100) : 'Sistema', rol: '' };
}
