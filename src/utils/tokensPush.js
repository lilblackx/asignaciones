// Los tokens de notificaciones de un usuario (`fcmTokens` de su perfil, uno por dispositivo). Las reglas aceptan hasta MAX_TOKENS_PUSH; el Worker solo borra los que FCM da por muertos.
export const MAX_TOKENS_PUSH = 10;

// La lista con el token de este dispositivo cuando ya no caben más: salen los más viejos (arrayUnion agrega al final).
export function tokensConEste(actuales, token) {
  const otros = (Array.isArray(actuales) ? actuales : []).filter((t) => t !== token);
  return [...otros.slice(-(MAX_TOKENS_PUSH - 1)), token];
}
