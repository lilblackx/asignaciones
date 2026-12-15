// Correo del pago al técnico: cuando Finanzas registra un pago, la app arma el PDF de los Pagos detallados de ese pago y lo manda aquí; el Worker lo envía por Resend
// al correo que el ADMIN cargó en el perfil del técnico (campo `correo` de users, que Finanzas no puede leer). El destino nunca sale de la app: se busca aquí por el
// técnico del pago. Lo puede enviar quien registró el pago (rol FINANZAS, mismo usuario en `por`) o el administrador (cualquiera), y cada pago se envía como mucho MAX_ENVIOS veces.
// Cada envío queda en correosPagos/{pagoId} (solo el Worker lo escribe; las reglas no dan acceso a nadie).
// Sin RESEND_API_KEY o sin CORREO_REMITENTE el envío está apagado: responde { estado: 'DESHABILITADO' }.

import { CORREO_VALIDO } from '../../src/utils/correoTecnico.js';
import { puedeActivo } from '../../src/utils/permisos.js';
import { perfilDeRest } from '../../src/utils/perfilRest.js';
import { plantillaCorreo } from './plantillaCorreo.js';
import { LOGO_CORREO_ADJUNTO } from './logoCorreo.js';

const RESEND_URL = 'https://api.resend.com/emails';
const MAX_PDF_BYTES = 3 * 1024 * 1024;
const MAX_ENVIOS = 3;
const ID_VALIDO = /^[A-Za-z0-9_-]{1,100}$/;

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}

// "j***@gmail.com": Finanzas ve a dónde salió sin ver el correo completo.
export const correoOculto = (correo) => {
  const [local, dominio] = String(correo).split('@');
  return `${local.slice(0, 1)}***@${dominio}`;
};

// El espacio antes del $ no se parte: así el signo nunca queda solo en otra línea.
const dolares = (valor) => `${(Number(valor) || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
// Para el asunto: "16$" si el monto es entero y "16,50$" si no.
const dolaresCortos = (valor) => {
  const monto = Math.round((Number(valor) || 0) * 100) / 100;
  return `${monto.toLocaleString('es-VE', { minimumFractionDigits: Number.isInteger(monto) ? 0 : 2, maximumFractionDigits: 2 })}$`;
};
const fechaCaracas =(ms) => new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(ms));

// "pagos-detallados-jose_2026-12-08.pdf" -> igual; cualquier otra cosa queda en letras, números, punto, guion y guion bajo, y termina en .pdf.
export function nombrePdf(nombre) {
  const base = String(nombre || 'pago').replace(/\.pdf$/i, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/\.{2,}/g, '.').replace(/^[.-]+/, '').slice(0, 90) || 'pago';
  return `${base}.pdf`;
}

// Base64 -> bytes, o null si no es base64 o pasa del tope.
export function bytesDeBase64(texto) {
  if (typeof texto !== 'string' || texto.length === 0 || texto.length > Math.ceil(MAX_PDF_BYTES / 3) * 4) return null;
  try {
    const binario = atob(texto);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

const esPdf = (bytes) => bytes.length > 5 && String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-';

// Los correos de los perfiles activos del técnico (rol TECNICO con ese técnico asociado), sin repetir.
export function correosDelTecnico(perfiles) {
  const correos = perfiles
    .map((d) => d.fields || {})
    .filter((f) => f.role?.stringValue === 'TECNICO' && f.disabled?.booleanValue !== true)
    .map((f) => String(f.correo?.stringValue || '').trim().toLowerCase())
    .filter((c) => CORREO_VALIDO.test(c));
  return [...new Set(correos)];
}

export function textoCorreo(pago, nombre) {
  const neto = pago.neto ?? pago.total;
  const fecha = fechaCaracas(pago.pagadoEn || pago.creadoEn);
  const asunto = `Pago del ${fecha} ${dolaresCortos(neto)}`;
  const { html, texto } = plantillaCorreo({
    titulo: asunto,
    previa: `Tu pago del ${fecha}: ${dolares(neto)}. El detalle va en el PDF adjunto.`,
    saludo: `Hola, ${nombre}.`,
    parrafos: ['Te enviamos el detalle del pago que se te registró.'],
    destacado: { etiqueta: 'Pago registrado', valor: dolares(neto), detalle: fecha },
    adjunto: 'En el PDF adjunto están las órdenes pagadas, los descuentos y los pagos adicionales.',
  });
  return { asunto, html, texto };
}

const valorPlano = (v) => (v == null ? undefined : 'stringValue' in v ? v.stringValue : 'booleanValue' in v ? v.booleanValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? Number(v.doubleValue) : undefined);
const plano = (doc) => Object.fromEntries(Object.entries(doc?.fields || {}).map(([k, v]) => [k, valorPlano(v)]));

async function leerDoc(env, deps, accessToken, coleccion, id) {
  const res = await fetch(`${deps.docsBase(env)}/${deps.rutaDatos(env)}/${coleccion}/${id}`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`No se pudo leer ${coleccion}/${id}: ${await res.text()}`);
  return res.json();
}

export async function enviarCorreoDePago(request, env, headers, uid, deps, ahoraMs = Date.now()) {
  let body;
  try { body = await request.json(); } catch { return new Response('JSON inválido', { status: 400, headers }); }
  const pagoId = String(body?.pagoId || '');
  if (!ID_VALIDO.test(pagoId)) return new Response('Falta pagoId.', { status: 400, headers });
  const pdf = bytesDeBase64(body?.pdf);
  if (!pdf || !esPdf(pdf)) return new Response('El PDF no es válido o pesa más de 3 MB.', { status: 400, headers });
  if (!env.RESEND_API_KEY || !env.CORREO_REMITENTE) return json({ estado: 'DESHABILITADO' }, 200, headers);

  try {
    const accessToken = await deps.getGoogleAccessToken(env);
    const perfil = await deps.getUserDoc(env, accessToken, uid);
    const quien = plano(perfil);
    if (!puedeActivo(perfilDeRest(perfil), 'finanzas.correoPago')) return new Response('Sin permiso.', { status: 403, headers });

    const pagoDoc = await leerDoc(env, deps, accessToken, 'pagosTecnicos', pagoId);
    if (!pagoDoc) return new Response('No hay un pago con ese id.', { status: 404, headers });
    const pago = plano(pagoDoc);
    if (pago.anulado === true) return new Response('El pago está anulado.', { status: 409, headers });
    const cualquiera = puedeActivo(perfilDeRest(perfil), 'finanzas.correoCualquierPago');
    if (!quien.username || (pago.por !== quien.username && !cualquiera)) return new Response('Solo quien registró el pago puede enviarlo.', { status: 403, headers });

    const registroDoc = await leerDoc(env, deps, accessToken, 'correosPagos', pagoId);
    const veces = Number(plano(registroDoc).veces) || 0;
    if (veces >= MAX_ENVIOS) return json({ estado: 'LIMITE' }, 200, headers);

    const perfiles = await deps.runQuery(env, accessToken, 'tecnicoAsociado', 'EQUAL', { stringValue: String(pago.tecnico || '') });
    const destinos = correosDelTecnico(perfiles);
    if (destinos.length === 0) return json({ estado: 'SIN_CORREO' }, 200, headers);

    const nombre = String(perfiles.map(plano).find((p) => p.role === 'TECNICO' && p.nombre)?.nombre || pago.tecnico);
    const { asunto, html, texto } = textoCorreo(pago, nombre);
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Idempotency-Key': `pago-${pagoId}-${veces + 1}` },
      body: JSON.stringify({
        from: env.CORREO_REMITENTE,
        to: destinos,
        ...(env.CORREO_RESPONDER_A && { reply_to: env.CORREO_RESPONDER_A }),
        subject: asunto,
        html,
        text: texto,
        attachments: [{ filename: nombrePdf(body?.nombreArchivo), content: body.pdf }, LOGO_CORREO_ADJUNTO],
      }),
    });
    if (!res.ok) {
      const detalle = (await res.text()).slice(0, 300);
      console.error(`Resend rechazó el correo del pago ${pagoId}:`, res.status, detalle);
      return json({ estado: 'NO_ENVIADO', mensaje: detalle }, 200, headers);
    }
    const { id: correoId = '' } = await res.json().catch(() => ({}));

    const nombreDoc = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${deps.rutaDatos(env)}/correosPagos/${pagoId}`;
    await deps.commitFirestore(env, accessToken, [{
      update: {
        name: nombreDoc,
        fields: {
          pagoId: { stringValue: pagoId },
          tecnico: { stringValue: String(pago.tecnico || '') },
          a: { arrayValue: { values: destinos.map((c) => ({ stringValue: c })) } },
          por: { stringValue: quien.username },
          enviadoEn: { integerValue: String(ahoraMs) },
          correoId: { stringValue: String(correoId) },
          veces: { integerValue: String(veces + 1) },
        },
      },
    }]).catch((err) => console.error(`Correo del pago ${pagoId} enviado, pero no se pudo guardar el registro:`, err));

    return json({ estado: 'ENVIADO', a: destinos.map(correoOculto) }, 200, headers);
  } catch (err) {
    console.error(err);
    return new Response('No se pudo enviar el correo del pago.', { status: 500, headers });
  }
}
