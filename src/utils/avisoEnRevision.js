// Aviso al técnico de que la oficina ya está revisando su orden pre-finalizada (push "Orden en revisión"). Lo manda la app de quien abre el modal
// de aprobar (hooks/useAvisoRevision) por el mismo camino de los demás avisos al técnico: no escribe nada en Firestore y el Worker solo lee el perfil
// de quien envía y el del técnico. Estas son las reglas de cuándo sale y el texto. Funciones puras: las usan el hook y scripts/test-aviso-en-revision.mjs.

// Cuánto tiene que seguir abierto el modal antes de avisar: un vistazo o una apertura por error no avisa a nadie.
export const ESPERA_AVISO_REVISION_MS = 15000;

// Solo la oficina que aprueba (el Worker rechaza el aviso a un técnico de cualquier otro rol).
const ROLES_QUE_AVISAN = ['ADMIN', 'USUARIO'];

// Una orden se avisa una vez por cada vez que el técnico la pre-finaliza: si la devuelven y la vuelve a mandar, se avisa de nuevo.
export const claveAviso = (orden) => `${orden?.id}:${orden?.prefinalizadoEn || ''}`;

// `orden`: la orden tal como está ahora; `otrosRevisando`: nombres de otras personas que ya la tenían abierta cuando esta la abrió (ellas avisan);
// `yaAvisadas`: Set con las claves ya avisadas en esta sesión.
export function debeAvisarRevision({ rol, orden, otrosRevisando = [], yaAvisadas = new Set() }) {
  if (!ROLES_QUE_AVISAN.includes(rol)) return false;
  if (!orden?.id || !orden.tecnico || orden.estado !== 'PRE-FINALIZADO') return false;
  if (otrosRevisando.length > 0) return false;
  return !yaAvisadas.has(claveAviso(orden));
}

export const textoAvisoRevision = (orden) => ({
  title: 'Orden en revisión',
  body: `Están revisando tu orden ${orden?.codigo || 'S/C'}${orden?.nombre ? ` · ${orden.nombre}` : ''}. Te avisamos cuando esté lista.`,
});
