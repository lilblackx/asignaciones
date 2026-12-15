// El correo real del técnico (campo `correo` de su perfil en users), al que le llega el PDF de cada pago. El correo con que entra a la app es otro, ficticio (authEmail.js).
// Lo usan la pantalla de Usuarios y el Worker (cf-worker/src/correoPago.js).
export const CORREO_VALIDO = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/;
export const MAX_CORREO = 120;

export const limpiarCorreo = (texto) => String(texto ?? '').trim().toLowerCase();

// '' si sirve (vacío también: quita el correo); si no, el motivo.
export function errorCorreo(texto) {
  const correo = limpiarCorreo(texto);
  if (correo === '') return '';
  if (correo.length > MAX_CORREO) return `El correo no puede pasar de ${MAX_CORREO} letras.`;
  if (!CORREO_VALIDO.test(correo)) return 'Escribe un correo válido. Ejemplo: nombre@gmail.com';
  return '';
}

// El motivo de un envío que falló, en corto: Resend responde un JSON y de él solo sirve `message`.
function motivoDelFallo(mensaje) {
  let texto = String(mensaje || '');
  try { texto = JSON.parse(texto).message || texto; } catch { /* no es JSON: se muestra tal cual */ }
  texto = texto.trim().replace(/\.+$/, '');
  return texto.length > 160 ? `${texto.slice(0, 160)}…` : texto;
}

// El aviso de Finanzas según cómo terminó el envío del PDF de un pago (ver lib/correoPago): { type, text, duration? } para el Toast.
// Que el técnico no tenga correo cargado (o que el envío no esté activado) no es un error de Finanzas: sale como un aviso discreto (ámbar, sin sacudir la pantalla, 6 segundos). Los fallos de verdad sí van en rojo.
export function avisoCorreoDePago({ estado, a = [], mensaje = '' }, tecnico) {
  if (estado === 'ENVIADO') return { type: 'success', text: `PDF del pago enviado por correo a ${tecnico} (${a.join(', ')}).` };
  const discreto = {
    SIN_CORREO: `${tecnico} no tiene correo cargado`,
    DESHABILITADO: 'El envío por correo todavía no está activado',
  }[estado];
  if (discreto) return { type: 'aviso', duration: 6000, text: `Pago registrado. ${discreto}: compártele el PDF por WhatsApp.` };
  const motivo = {
    LIMITE: 'Este pago ya se envió por correo 3 veces.',
  }[estado] || `No se pudo enviar el PDF del pago por correo a ${tecnico}.`;
  const causa = estado === 'LIMITE' ? '' : motivoDelFallo(mensaje);
  return { type: 'error', duration: causa ? 15000 : 9000, text: `${motivo}${causa ? ` Motivo: ${causa}.` : ''} El pago quedó registrado; compártele el PDF por WhatsApp.` };
}
