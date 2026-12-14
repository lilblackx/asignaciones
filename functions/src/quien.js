// Quién hizo el cambio. Con perfil de usuario, esa persona. Sin perfil (Worker, scripts, consola), "Sistema", con el nombre que
// el propio cambio haya escrito en el documento.
import { igual } from './campos.js';

const CAMPOS_AUTOR = ['actualizadoPor', 'anuladoPor', 'createdBy', 'creadoPor', 'por', 'operador'];

// El Worker escribe con su cuenta de servicio: deja en el documento quién se lo pidió (autorCambio: { uid, en }). La hora hace que cambie en cada
// escritura, y solo cuenta lo anotado en ESTE cambio. Solo se mira cuando la sesión no tiene perfil: desde la app el autor es la sesión, escriba lo que escriba.
export async function resolverAutor({ authId, antes, despues, perfilDe }) {
  const sesion = await perfilDe(authId);
  if (sesion) return { authId, perfil: sesion };
  const anotado = despues?.autorCambio;
  const uid = anotado?.uid && !igual(antes?.autorCambio, anotado) ? String(anotado.uid) : '';
  const perfil = uid ? await perfilDe(uid) : null;
  return { authId: perfil ? uid : authId, perfil };
}

export function quienFue({ authId, perfil, antes, despues }) {
  const uid = authId || '';
  if (perfil) return { uid, usuario: perfil.username || '', nombre: perfil.nombre || perfil.username || '', rol: perfil.role || '' };
  // Solo vale un nombre escrito en ESTE cambio: uno que ya estaba es de quien lo hizo antes.
  const campo = despues && CAMPOS_AUTOR.find((c) => despues[c] && !igual(antes?.[c], despues[c]));
  return { uid, usuario: 'Sistema', nombre: campo ? String(despues[campo]).slice(0, 100) : 'Sistema', rol: '' };
}
