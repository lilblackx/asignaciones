import { useEffect, useRef } from 'react';
import { sendPush } from '../lib/notify';
import { ESPERA_AVISO_REVISION_MS, claveAviso, debeAvisarRevision, textoAvisoRevision } from '../utils/avisoEnRevision';

// Cuando alguien de la oficina abre el modal de aprobar una orden pre-finalizada y lo deja abierto unos segundos, el técnico recibe el push
// "Orden en revisión". Sin escrituras en Firestore (ver utils/avisoEnRevision). `orden`: la que está abierta para aprobar (o null); `actual`: esa
// misma orden como está ahora en la lista; `otrosRevisando`: nombres de otras personas que la tienen abierta (useBloqueosOrden).
// Si otra persona ya la tenía abierta al abrirla, ella ya avisó. Si dos la abren casi a la vez, avisan las dos y el aviso del teléfono (mismo tag) se reemplaza.
export function useAvisoRevision({ firebaseUser, rol, orden, actual, otrosRevisando }) {
  const yaAvisadas = useRef(new Set());
  const ultimo = useRef({});
  useEffect(() => { ultimo.current = { firebaseUser, rol, orden, actual }; });
  const otrosAlAbrir = useRef([]);
  const otrosAhora = useRef(otrosRevisando);
  useEffect(() => { otrosAhora.current = otrosRevisando; });

  const id = orden?.id || null;
  useEffect(() => {
    if (!id) return undefined;
    const otros = otrosAhora.current || [];
    otrosAlAbrir.current = otros;
    const espera = setTimeout(() => {
      const { firebaseUser: usuario, rol: elRol, orden: laOrden, actual: laActual } = ultimo.current;
      const ahora = laActual || laOrden;
      if (!debeAvisarRevision({ rol: elRol, orden: ahora, otrosRevisando: otrosAlAbrir.current, yaAvisadas: yaAvisadas.current })) return;
      yaAvisadas.current.add(claveAviso(ahora));
      const { title, body } = textoAvisoRevision(ahora);
      // Directo, sin el aviso rojo de "no tiene notificaciones": a quien revisa no le sirve saber que un aviso informativo no llegó.
      sendPush(usuario, { target: { type: 'tecnico', name: ahora.tecnico }, title, body, tipo: 'enRevision', ticketId: ahora.id });
    }, ESPERA_AVISO_REVISION_MS);
    return () => clearTimeout(espera);
  }, [id]);
}
