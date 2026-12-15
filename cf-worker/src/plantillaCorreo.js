// Plantilla de los correos automáticos de la app (hoy: el PDF del pago al técnico). Sigue los colores de la app: tarjeta clara con borde y esquinas de 12 px,
// el logo en una pastilla oscura (su "NETWORK" es blanco) y un recuadro de color para el dato principal. En los clientes que lo permiten (Apple Mail, iOS)
// pasa sola al modo oscuro. Va con tablas y estilos en línea porque los clientes de correo no entienden flex, grid ni variables CSS. Todo el texto que
// recibe se escapa aquí.
//
// plantillaCorreo({ titulo, previa, saludo, parrafos, destacado: { etiqueta, valor, detalle }, adjunto })
//   -> { html, texto }. El pie siempre dice que es un correo automático y que no se responda.
import { LOGO_CORREO_ID } from './logoCorreo.js';

// El logo va adjunto en línea al correo (cid), no desde otra web: ver logoCorreo.js.
const LOGO_URL = `cid:${LOGO_CORREO_ID}`;
const EMPRESA = 'Network Speed, C.A';
const MARCA = 'Network Speed';
const AVISO_TITULO = 'Este es un correo automático.';
const AVISO_DETALLE = 'Por favor no respondas a este mensaje: nadie lo lee.';
export const AVISO_AUTOMATICO = `${AVISO_TITULO} ${AVISO_DETALLE}`;

const escaparHtml = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Colores del recuadro del dato principal (modo claro).
const RECUADRO = { fondo: '#f5f5f4', borde: '#e7e5e4', etiqueta: '#57534e', valor: '#1c1917', detalle: '#57534e' };
const FUENTE = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

export function plantillaCorreo({ titulo, previa = '', saludo = '', parrafos = [], destacado = null, adjunto = '' }) {
  const parrafosHtml = parrafos.map((p) => `<p class="texto" style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#1c1917;">${escaparHtml(p)}</p>`).join('');
  const destacadoHtml = destacado
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr><td class="destacado" align="center" style="background:${RECUADRO.fondo};border:1px solid ${RECUADRO.borde};border-radius:12px;padding:20px 16px;">`
      + `<div class="suave" style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${RECUADRO.etiqueta};">${escaparHtml(destacado.etiqueta)}</div>`
      + `<div class="texto monto" style="margin:6px 0 2px;font-size:36px;line-height:1.2;font-weight:800;color:${RECUADRO.valor};">${escaparHtml(destacado.valor)}</div>`
      + (destacado.detalle ? `<div class="suave" style="font-size:14px;color:${RECUADRO.detalle};">${escaparHtml(destacado.detalle)}</div>` : '')
      + '</td></tr></table>'
    : '';
  const adjuntoHtml = adjunto
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px;"><tr><td class="suave" style="font-size:14px;line-height:1.5;color:#57534e;border-top:1px solid #e7e5e4;padding-top:16px;">${escaparHtml(adjunto)}</td></tr></table>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="es"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escaparHtml(titulo)}</title>
<style>
  @media (max-width:620px) { .contenedor { width:100% !important; } .relleno { padding:24px 20px !important; } .monto { font-size:30px !important; } }
  @media (prefers-color-scheme:dark) {
    .fondo { background:#0c0a09 !important; }
    .tarjeta { background:#1c1917 !important; border-color:#292524 !important; }
    .destacado { background:#292524 !important; border-color:#44403c !important; }
    .texto { color:#fafaf9 !important; }
    .suave, .pie { color:#a8a29e !important; }
  }
</style>
</head>
<body class="fondo" style="margin:0;padding:0;background:#f4f2ef;font-family:${FUENTE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escaparHtml(previa)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="fondo" style="background:#f4f2ef;"><tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" class="contenedor" style="width:600px;max-width:100%;">
    <tr><td class="tarjeta relleno" align="left" style="background:#ffffff;border:1px solid #e7e5e4;border-bottom:0;border-radius:12px 12px 0 0;padding:28px 32px 0;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background:#0c0a09;border-radius:12px;padding:12px 20px;">
        <img src="${LOGO_URL}" width="120" alt="${MARCA}" style="display:block;width:120px;height:auto;border:0;">
      </td></tr></table>
    </td></tr>
    <tr><td class="tarjeta relleno" style="background:#ffffff;border:1px solid #e7e5e4;border-top:0;border-radius:0 0 12px 12px;padding:24px 32px 24px;">
      ${saludo ? `<h1 class="texto" style="margin:0 0 16px;font-size:20px;line-height:1.3;font-weight:700;color:#1c1917;">${escaparHtml(saludo)}</h1>` : ''}
      ${parrafosHtml}
      ${destacadoHtml}
      ${adjuntoHtml}
    </td></tr>
    <tr><td class="pie" align="center" style="padding:20px 16px 0;font-size:13px;line-height:1.6;color:#57534e;">
      <strong style="color:#dc2626;">${AVISO_TITULO}</strong><br>
      ${AVISO_DETALLE}<br>
      <span style="color:#a8a29e;">${EMPRESA}</span>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  const texto = [saludo, ...parrafos, destacado ? `${destacado.etiqueta}: ${destacado.valor}${destacado.detalle ? ` (${destacado.detalle})` : ''}` : '', adjunto, `--\n${AVISO_AUTOMATICO}\n${EMPRESA}`]
    .filter(Boolean).join('\n\n');
  return { html, texto };
}
