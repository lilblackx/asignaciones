import { NOTIFY_WORKER_URL } from './firebase';

// Envía al Worker (cf-worker/src/correoPago.js) el PDF de un pago recién registrado para que se lo mande por correo al técnico. El destino lo busca el Worker en el
// perfil del técnico: la app no lo conoce. Devuelve { estado, a, mensaje } con estado ENVIADO, SIN_CORREO, DESHABILITADO, LIMITE, NO_ENVIADO o ERROR (red, Worker caído, sin permiso);
// `mensaje`: el motivo que dio Resend, el Worker o el navegador cuando no salió.

const blobABase64 = (blob) => new Promise((resolve, reject) => {
  const lector = new FileReader();
  lector.onload = () => resolve(String(lector.result).split(',')[1] || '');
  lector.onerror = () => reject(lector.error);
  lector.readAsDataURL(blob);
});

export async function enviarPdfDePago(firebaseUser, { pagoId, pdf, nombreArchivo }) {
  if (!firebaseUser || NOTIFY_WORKER_URL === 'PENDIENTE_DEPLOY_WORKER') return { estado: 'DESHABILITADO' };
  try {
    const contenido = await blobABase64(pdf);
    for (let intento = 0; intento < 2; intento++) {
      // Tras un 401 se pide un token nuevo: el anterior pudo vencer justo ahora.
      const idToken = await firebaseUser.getIdToken(intento > 0);
      const res = await fetch(`${NOTIFY_WORKER_URL}/finanzas/correo-pago`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({ pagoId, pdf: contenido, nombreArchivo }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return { estado: data.estado || 'ERROR', a: data.a || [], mensaje: data.mensaje || '' };
      }
      if (res.status !== 401) {
        const texto = await res.text().catch(() => '');
        console.error(`El Worker respondió ${res.status} al enviar el correo del pago:`, texto);
        return { estado: 'ERROR', mensaje: `${res.status} ${texto}`.trim() };
      }
    }
  } catch (err) {
    console.error('No se pudo enviar el correo del pago:', err);
    return { estado: 'ERROR', mensaje: err?.message || '' };
  }
  return { estado: 'ERROR', mensaje: 'La sesión no es válida: vuelve a entrar.' };
}
