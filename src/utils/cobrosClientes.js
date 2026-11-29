// El cobro de una orden al cliente, para ADMINISTRACION: al finalizarse una orden con cobro (o una instalación) se emite un cobro con estado PENDIENTE. Administración lo sube a mano al portal de
// la empresa (la app le da los datos para copiar) y lo marca CARGADO; el cliente ve su factura y paga allá, así que la app no lleva si el cliente ya pagó. Un documento por orden en
// `cobrosClientes` (id = id de la orden). Funciones puras: las usan las pantallas, el hook y las pruebas.
//
// Estados:
//   PENDIENTE  el cobro llegó a Administración y falta subirlo al portal
//   CARGADO    Administración ya lo subió al portal
// Aparte, `anulado` (la orden se canceló o dejó de tener cobro antes de cargarlo: sale de las listas) y `montoCambio` (el monto de la orden cambió cuando ya estaba cargado: Administración lo corrige
// en el portal y lo confirma).
import { MONEDA_BS, MONEDA_USD, formatoMontoBs, parseMontoBs, textoMonto } from './cobro.js';
import { FECHA_INICIO_PAGO_CLIENTE, cobroEsperadoDe } from './pagoCliente.js';
import { esInstalacion } from './instalacion.js';
import { limpiarNotaCosto } from './planes.js';
import { pagoClienteDe, pagoVisibleEnFinanzas, textoDelPago } from './pagoEnOrden.js';
import { diaDe } from './totalesMes.js';
import { generarMensajeDesdePlantilla, generarMensajeWhatsApp, generarMensajeWhatsAppInstalacion } from './whatsapp.js';

export const ESTADO_COBRO = { PENDIENTE: 'PENDIENTE', CARGADO: 'CARGADO' };
export const ESTADOS_COBRO = Object.values(ESTADO_COBRO);
export const ETIQUETA_ESTADO_COBRO = { PENDIENTE: 'Pendiente', CARGADO: 'Cargado' };
export const FILTROS_ESTADO_COBRO = [
  { valor: 'TODOS', etiqueta: 'Todos' },
  { valor: ESTADO_COBRO.PENDIENTE, etiqueta: 'Pendientes' },
  { valor: ESTADO_COBRO.CARGADO, etiqueta: 'Cargados' },
  { valor: 'ALERTA', etiqueta: 'Con cambio de monto' },
  { valor: 'SIN_PAGO', etiqueta: 'Sin pago del técnico' },
];

const redondear = (n) => Math.round(n * 100) / 100;
const entrada = (por, en, detalle) => ({ en, por, detalle });

// "30 $" / "5.696 Bs"; '' si el cobro no trae monto (instalaciones anteriores): las pantallas no muestran nada en su lugar.
export const textoDeCobro = (c) => (c?.monto > 0 ? textoMonto(formatoMontoBs(Number(c.monto)), c.moneda) : '');

// ¿El técnico todavía no registró el pago del cliente de esta orden? Los cobros emitidos desde FECHA_INICIO_PAGO_CLIENTE lo esperan (el cobro nace al finalizarse la orden y el técnico registra el pago después).
// Mientras falte, Administración ve el cobro pero no puede marcarlo como cargado: no sabe si el cliente ya pagó (p. ej. en efectivo) o si hay que cargarle la deuda en el portal. `pagoCliente` es la copia del pago en el cobro
// (ver lib/pagosOrdenes): también cuenta el "paga después" y el "pagó junto con otra orden", porque ahí el técnico ya dijo qué pasó.
export function faltaElPagoDelTecnico(c, { desde = FECHA_INICIO_PAGO_CLIENTE } = {}) {
  if (!c || c.anulado || pagoClienteDe(c)) return false;
  const emitido = Number(c.creadoEn) || 0;
  return emitido > 0 && diaDe(emitido) >= desde;
}

export const MENSAJE_SIN_PAGO_DEL_TECNICO = 'El técnico todavía no registró el pago del cliente de esta orden. No lo marques como cargado hasta que lo registre: así sabes si el cliente ya pagó (por ejemplo en efectivo) o si debes cargarle la deuda en el portal.';

// --- Emitir ---

// La nota que escribió quien definió el monto de la instalación ("cancela 25$ por la instalación + 20$ por un MR"): viaja con el cobro para que Administración la vea.
const notaDelMonto = (ticket) => (esInstalacion(ticket?.tipoTrabajo) ? limpiarNotaCosto(ticket.costoNota) : '');

// El cobro de la orden finalizada, o null si no lleva cobro (una orden exonerada o sin monto no lo emite). Las instalaciones traen su costo si se definió (p. ej. en la venta); si no lo traen, se emiten sin monto y lo escribe Administración al cargarlo.
// Si la orden ya trae el pago que registró el técnico (una instalación lo registra al pre-finalizar), el cobro nace con su copia (`pagoCliente`); si el técnico lo registra después, la copia él mismo al cobro (ver registrarPagoCliente).
export function armarCobro(ticket, { por, ahora }) {
  const instalacion = esInstalacion(ticket?.tipoTrabajo);
  const esperado = cobroEsperadoDe(ticket);
  if (!instalacion && !esperado) return null;
  const cobro = {
    ticketId: String(ticket.id),
    codigo: String(ticket.codigo || ''),
    nombre: String(ticket.nombre || ''),
    cedula: String(ticket.cedula || ''),
    telefono: String(ticket.telefono || '').slice(0, 80),
    tecnico: String(ticket.tecnico || ''),
    tipoTrabajo: String(ticket.tipoTrabajo || ''),
    tipoVisita: String(ticket.tipoVisita || ''),
    falla: String(ticket.falla || ''),
    esInstalacion: instalacion,
    monto: esperado ? esperado.monto : null,
    moneda: esperado ? esperado.moneda : '',
    ...(notaDelMonto(ticket) && { costoNota: notaDelMonto(ticket) }),
    estado: ESTADO_COBRO.PENDIENTE,
    montoCambio: null,
    anulado: false,
    creadoEn: ahora,
    creadoPor: por,
    cargadoPor: '',
    cargadoEn: 0,
    actualizadoEn: ahora,
    ...(pagoClienteDe(ticket) && { pagoCliente: pagoClienteDe(ticket) }),
  };
  return { ...cobro, historial: [entrada(por, ahora, ['Cobro emitido', textoDeCobro(cobro)].filter(Boolean).join(': '))] };
}

// El cobro que reemplaza a un pago "paga después" que quedó pendiente en el flujo anterior (lo usa el script de una sola vez que los pasa a Administración). Conserva cuándo se emitió, el monto y los datos
// de la orden; el historial dice de dónde viene. null si el pago no estaba pendiente o no hay monto que cobrar (y no es una instalación).
export function cobroDesdePagoPendiente(pago, { ahora, por = 'migración' }) {
  if (pago?.estado !== 'PENDIENTE_COBRO') return null;
  const instalacion = esInstalacion(pago.tipoTrabajo);
  const monto = Number(pago.cobro?.monto) > 0 ? Number(pago.cobro.monto) : null;
  if (!instalacion && !monto) return null;
  const cobro = {
    ticketId: String(pago.ticketId),
    codigo: String(pago.codigo || ''),
    nombre: String(pago.nombre || ''),
    cedula: String(pago.cedula || ''),
    telefono: String(pago.telefono || '').slice(0, 80),
    tecnico: String(pago.tecnico || ''),
    tipoTrabajo: String(pago.tipoTrabajo || ''),
    tipoVisita: String(pago.tipoVisita || ''),
    falla: String(pago.falla || ''),
    esInstalacion: instalacion,
    monto,
    moneda: monto ? (pago.cobro.moneda === MONEDA_USD ? MONEDA_USD : MONEDA_BS) : '',
    estado: ESTADO_COBRO.PENDIENTE,
    montoCambio: null,
    anulado: false,
    creadoEn: Number(pago.creadoEn) || ahora,
    creadoPor: por,
    cargadoPor: '',
    cargadoEn: 0,
    actualizadoEn: ahora,
  };
  const nota = String(pago.nota || '').trim();
  return { ...cobro, historial: [entrada(por, ahora, [`Pasó del flujo anterior: el técnico dijo que el cliente paga después${nota ? ` (${nota})` : ''}.`, textoDeCobro(cobro)].filter(Boolean).join(' '))] };
}

// --- Cuando la orden cambia después de emitido el cobro ---

// Un cobro que una persona retiró a mano (queda dicho en su historial) no lo vuelve a activar ninguna actualización automática.
export const retiradoAMano = (c) => Boolean(c?.anulado) && (c.historial || []).some((h) => String(h?.detalle || '').startsWith('Retirado a mano'));

// Dos montos iguales, sin importar en qué orden vengan sus campos (Firestore no conserva el orden con que se escribieron).
const mismoMonto = (a, b) => (!a || !b ? !a && !b : a.monto === b.monto && a.moneda === b.moneda);

// La orden se editó o se canceló: `actual` es el cobro guardado y `ticket` la orden como quedó. Devuelve { cambios } o null si no hay nada que cambiar.
//   - Pendiente: se actualiza el monto (o se anula si la orden se canceló o dejó de tener cobro).
//   - Cargado: no se toca lo que Administración subió: queda `montoCambio` con el monto anterior y el nuevo (nuevo null = la orden se canceló o dejó de tener cobro).
export function sincronizarCobro(actual, ticket, { por, ahora }) {
  if (!actual || retiradoAMano(actual)) return null;
  const r = sincronizarMonto(actual, ticket, { por, ahora });
  // La nota del monto sigue a la orden aunque el monto no cambie. En una orden cancelada se deja como estaba.
  const nota = notaDelMonto(ticket);
  if (!actual.esInstalacion || ticket?.estado === 'CANCELADO' || nota === (actual.costoNota || '')) return r;
  const base = r?.cambios || { actualizadoEn: ahora, historial: actual.historial || [] };
  return { cambios: { ...base, costoNota: nota, historial: [...base.historial, entrada(por, ahora, nota ? `Nota del monto: ${nota}` : 'Se quitó la nota del monto')] } };
}

function sincronizarMonto(actual, ticket, { por, ahora }) {
  const esperado = cobroEsperadoDe(ticket);
  const sinCobro = ticket?.estado === 'CANCELADO' || (!actual.esInstalacion && !esperado);
  const nuevo = sinCobro ? null : esperado;
  const actualMonto = actual.monto > 0 ? { monto: Number(actual.monto), moneda: actual.moneda } : null;

  if (actual.estado === ESTADO_COBRO.CARGADO) {
    // Ya se retiró del portal (la orden se canceló o dejó de tener cobro y Administración lo confirmó) y la orden volvió a tener cobro: hay que subirlo otra vez. La oficina no cambia el estado de un cobro (las reglas solo se lo
    // permiten a Administración), así que queda como un cambio de monto sin monto anterior: Administración lo sube al portal y lo confirma.
    if (actual.anulado) {
      if (sinCobro) return null;
      const aSubir = nuevo || actualMonto;
      return { cambios: { anulado: false, montoCambio: aSubir ? { anterior: null, nuevo: aSubir } : null, actualizadoEn: ahora, historial: [...(actual.historial || []), entrada(por, ahora, `La orden volvió a tener cobro${aSubir ? `: ${textoMonto(formatoMontoBs(aSubir.monto), aSubir.moneda)}` : ''}. Estaba retirado del portal: hay que subirlo otra vez`)] } };
    }
    // Instalación: solo manda el costo guardado en la orden. Sin él, el monto que escribió Administración no cuenta como cambio.
    if (actual.esInstalacion && !sinCobro && !(Number(ticket?.costoInstalacion) > 0)) return null;
    const igual = nuevo && actualMonto && nuevo.monto === actualMonto.monto && nuevo.moneda === actualMonto.moneda;
    if (igual && !actual.montoCambio) return null;
    if (igual) return { cambios: { montoCambio: null, actualizadoEn: ahora, historial: [...(actual.historial || []), entrada(por, ahora, 'La orden volvió al monto cargado')] } };
    if (actual.montoCambio && mismoMonto(actual.montoCambio.nuevo, nuevo)) return null;
    const anterior = actual.montoCambio?.anterior || actualMonto;
    return { cambios: { montoCambio: { anterior, nuevo }, actualizadoEn: ahora, historial: [...(actual.historial || []), entrada(por, ahora, nuevo ? `El monto de la orden cambió a ${textoMonto(formatoMontoBs(nuevo.monto), nuevo.moneda)} (estaba cargado${anterior ? ` ${textoMonto(formatoMontoBs(anterior.monto), anterior.moneda)}` : ''})` : 'La orden se canceló o dejó de tener cobro (ya estaba cargado)')] } };
  }

  // Pendiente
  if (sinCobro) {
    if (actual.anulado) return null;
    return { cambios: { anulado: true, actualizadoEn: ahora, historial: [...(actual.historial || []), entrada(por, ahora, 'La orden se canceló o dejó de tener cobro: el cobro se retira')] } };
  }
  if (actual.esInstalacion) {
    if (actual.anulado) {
      return { cambios: { anulado: false, monto: nuevo?.monto ?? null, moneda: nuevo?.moneda ?? '', actualizadoEn: ahora, historial: [...(actual.historial || []), entrada(por, ahora, 'La orden volvió a tener cobro')] } };
    }
    const montoCambio = nuevo && (!actualMonto || nuevo.monto !== actualMonto.monto || nuevo.moneda !== actualMonto.moneda);
    if (montoCambio) {
      return {
        cambios: {
          monto: nuevo.monto,
          moneda: nuevo.moneda,
          actualizadoEn: ahora,
          historial: [...(actual.historial || []), entrada(por, ahora, `Monto actualizado a ${textoMonto(formatoMontoBs(nuevo.monto), nuevo.moneda)}`)]
        }
      };
    }
    return null;
  }
  const mismo = actualMonto && nuevo.monto === actualMonto.monto && nuevo.moneda === actualMonto.moneda;
  if (mismo && !actual.anulado) return null;
  return { cambios: { monto: nuevo.monto, moneda: nuevo.moneda, anulado: false, actualizadoEn: ahora, historial: [...(actual.historial || []), entrada(por, ahora, `Monto actualizado a ${textoMonto(formatoMontoBs(nuevo.monto), nuevo.moneda)}`)] } };
}

// --- Lo que hace Administración ---

// Marcar el cobro como CARGADO. Una instalación no trae monto: se escribe aquí (`monto` texto como "45" o "45,50" y `moneda`). Devuelve { cambios } o { error, campo }.
export function armarCarga(actual, { monto = '', moneda = MONEDA_USD } = {}, { por, ahora }) {
  if (!actual || actual.anulado) return { error: 'Este cobro ya no está vigente: la orden se canceló o dejó de tener cobro.' };
  if (actual.estado !== ESTADO_COBRO.PENDIENTE) return { error: 'Este cobro ya está cargado.' };
  if (faltaElPagoDelTecnico(actual)) return { error: MENSAJE_SIN_PAGO_DEL_TECNICO };
  let montoFinal = Number(actual.monto) > 0 ? Number(actual.monto) : null;
  let monedaFinal = actual.moneda || '';
  if (!montoFinal) {
    const m = parseMontoBs(monto);
    if (m.error) return { error: m.error.replace('a cobrar', 'del cobro'), campo: 'monto' };
    if (moneda !== MONEDA_BS && moneda !== MONEDA_USD) return { error: 'Elige la moneda del monto.', campo: 'moneda' };
    montoFinal = redondear(m.valor);
    monedaFinal = moneda;
  }
  const cobro = { monto: montoFinal, moneda: monedaFinal };
  return {
    cambios: {
      estado: ESTADO_COBRO.CARGADO,
      monto: montoFinal,
      moneda: monedaFinal,
      montoCambio: null,
      cargadoPor: por,
      cargadoEn: ahora,
      actualizadoEn: ahora,
      historial: [...(actual.historial || []), entrada(por, ahora, `Cargado en el portal: ${textoDeCobro(cobro)}`)],
    },
  };
}

// Deshacer una carga hecha por error: vuelve a PENDIENTE.
export function armarDevolucionCobro(actual, { por, ahora }) {
  if (actual?.estado !== ESTADO_COBRO.CARGADO) return { error: 'Solo se puede devolver un cobro cargado.' };
  return { cambios: { estado: ESTADO_COBRO.PENDIENTE, montoCambio: null, cargadoPor: '', cargadoEn: 0, actualizadoEn: ahora, historial: [...(actual.historial || []), entrada(por, ahora, 'Devuelto a pendiente')] } };
}

// "Ya lo corregí en el portal": el monto nuevo pasa a ser el cargado (si la orden se canceló, el cobro se retira).
export function armarConfirmacionCambio(actual, { por, ahora }) {
  if (!actual?.montoCambio) return { error: 'Este cobro no tiene un cambio de monto por confirmar.' };
  const { nuevo } = actual.montoCambio;
  const detalle = nuevo ? `Corregido en el portal: ${textoMonto(formatoMontoBs(nuevo.monto), nuevo.moneda)}` : 'Retirado del portal (la orden se canceló o dejó de tener cobro)';
  return {
    cambios: {
      ...(nuevo ? { monto: nuevo.monto, moneda: nuevo.moneda } : { anulado: true }),
      montoCambio: null,
      actualizadoEn: ahora,
      historial: [...(actual.historial || []), entrada(por, ahora, detalle)],
    },
  };
}

// --- Textos y avisos ---

// El aviso que recibe Administración (push y campana) cuando se emite un cobro.
export const avisoDeCobro = (c) => ({ title: 'Cobro por cargar', body: [c.codigo || 'S/C', c.nombre, textoDeCobro(c)].filter(Boolean).join(' · ') });

// Todo lo que Administración necesita para subir el cobro al portal, en líneas, para copiarlo de una vez. No lleva el pago que registró el técnico: es interno y el portal es de la empresa.
export function textoParaCopiar(c) {
  return [
    `Orden: ${c.codigo || 'S/C'}`,
    `Cliente: ${c.nombre || '-'}`,
    c.cedula && `Cédula: ${c.cedula}`,
    c.telefono && `Teléfono: ${c.telefono}`,
    `Trabajo: ${[c.tipoTrabajo, c.falla].filter(Boolean).join(' - ') || '-'}`,
    textoDeCobro(c) && `Monto: ${textoDeCobro(c)}`,
    c.costoNota && `Nota del monto: ${c.costoNota}`,
  ].filter(Boolean).join('\n');
}

// El texto de la plantilla de una orden para mostrar a Administración (o quien consulte el cobro).
// Prioriza la plantilla final guardada por el técnico -> plantilla con datos de instalación -> plantilla original -> mensaje generado -> fallback con datos del cobro.
export function textoPlantillaDeCobro(cobro, ticket = null) {
  if (ticket?.plantillaFinal?.trim()) return ticket.plantillaFinal.trim();
  if (ticket?.plantillaOriginal?.trim()) {
    const inst = generarMensajeWhatsAppInstalacion(ticket);
    if (inst?.trim()) return inst.trim();
    const desde = generarMensajeDesdePlantilla(ticket);
    if (desde?.trim()) return desde.trim();
    return ticket.plantillaOriginal.trim();
  }
  if (ticket) {
    const gen = generarMensajeWhatsApp(ticket, null, ticket.cobroBs || cobro?.monto || null, ticket.cobroMoneda || cobro?.moneda || 'BS');
    if (gen?.trim()) return gen.trim();
  }
  if (cobro) {
    return [
      `*Orden:* ${cobro.codigo || 'S/C'}`,
      `*Cliente:* ${cobro.nombre || ''}`,
      cobro.cedula ? `*Cédula:* ${cobro.cedula}` : null,
      cobro.telefono ? `*Teléfono:* ${cobro.telefono}` : null,
      `*Trabajo:* ${cobro.tipoTrabajo || ''}${cobro.falla ? ` - ${cobro.falla}` : ''}`,
      cobro.tecnico ? `*Técnico:* ${cobro.tecnico}` : null,
      cobro.monto > 0 ? `*Monto:* ${textoDeCobro(cobro)}` : null,
    ].filter(Boolean).join('\n');
  }
  return '';
}

// --- La lista de Administración ---

const sinTildes = (texto) => String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const tieneCambioDeMonto = (c) => Boolean(c?.montoCambio);
export const estaVigente = (c) => Boolean(c) && !c.anulado;

// estado ('TODOS' | PENDIENTE | CARGADO | 'ALERTA'), técnico, tipo ('' | 'INSTALACION' | 'OTRAS') y búsqueda por código, cliente, cédula o técnico. Lo anulado no sale.
export function filtrarCobros(cobros, { estado = 'TODOS', tecnico = '', tipo = '', busqueda = '' } = {}) {
  const buscado = sinTildes(busqueda).trim();
  const digitos = buscado.replace(/\D/g, '');
  return (cobros || []).filter((c) => {
    if (!estaVigente(c)) return false;
    if (estado === 'ALERTA' ? !tieneCambioDeMonto(c) : estado === 'SIN_PAGO' ? !faltaElPagoDelTecnico(c) : estado && estado !== 'TODOS' && c.estado !== estado) return false;
    if (tecnico && c.tecnico !== tecnico) return false;
    if (tipo === 'INSTALACION' && !c.esInstalacion) return false;
    if (tipo === 'OTRAS' && c.esInstalacion) return false;
    if (!buscado) return true;
    const texto = sinTildes([c.codigo, c.nombre, c.tecnico].filter(Boolean).join(' '));
    return texto.includes(buscado) || (digitos.length >= 3 && String(c.cedula || '').replace(/\D/g, '').includes(digitos));
  });
}

// Con cambio de monto primero (hay que corregirlos en el portal), después los pendientes del más viejo al más nuevo y, al final, los cargados del más nuevo al más viejo.
export function ordenarCobros(cobros) {
  const rango = (c) => (tieneCambioDeMonto(c) ? 0 : c.estado === ESTADO_COBRO.PENDIENTE ? 1 : 2);
  const antiguedad = (c) => Number(c.creadoEn) || 0;
  return [...(cobros || [])].sort((a, b) => rango(a) - rango(b) || (rango(a) === 2 ? antiguedad(b) - antiguedad(a) : antiguedad(a) - antiguedad(b)));
}

// { PENDIENTE: { cantidad, montos: { BS, USD } }, CARGADO: {...}, alertas } de lo vigente; las instalaciones sin monto cuentan en la cantidad y no suman.
export function resumenCobros(cobros) {
  const resumen = { ...Object.fromEntries(ESTADOS_COBRO.map((e) => [e, { cantidad: 0, montos: { [MONEDA_BS]: 0, [MONEDA_USD]: 0 } }])), alertas: 0, sinPago: 0 };
  for (const c of (cobros || []).filter(estaVigente)) {
    const fila = resumen[c.estado];
    if (!fila) continue;
    fila.cantidad += 1;
    if (c.monto > 0 && fila.montos[c.moneda] !== undefined) fila.montos[c.moneda] = redondear(fila.montos[c.moneda] + Number(c.monto));
    if (tieneCambioDeMonto(c)) resumen.alertas += 1;
    if (c.estado === ESTADO_COBRO.PENDIENTE && faltaElPagoDelTecnico(c)) resumen.sinPago += 1;
  }
  return resumen;
}

export const diasEsperando = (c, ahora = Date.now()) => Math.max(0, Math.floor((ahora - (Number(c?.creadoEn) || ahora)) / 86400000));

// Las columnas de la tabla del reporte de Finanzas y su fila.
export const columnasCobros = () => [{ titulo: 'Emitido' }, { titulo: 'Código' }, { titulo: 'Cliente' }, { titulo: 'Técnico' }, { titulo: 'Trabajo' }, { titulo: 'Monto', derecha: true }, { titulo: 'Estado' }, { titulo: 'Cargado por' }, { titulo: 'Cargado el' }, { titulo: 'Pago del cliente' }];
const fechaHora = (ms) => (ms ? new Date(Number(ms)).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' }) : '');
export const filaCobro = (c) => [fechaHora(c.creadoEn), c.codigo || '', c.nombre || '', c.tecnico || '', c.esInstalacion ? 'Instalación' : [c.tipoTrabajo, c.falla].filter(Boolean).join(' - '), textoDeCobro(c), ETIQUETA_ESTADO_COBRO[c.estado] || c.estado, c.cargadoPor || '', c.estado === ESTADO_COBRO.CARGADO ? fechaHora(c.cargadoEn) : '', pagoVisibleEnFinanzas(c) ? textoDelPago(c) : ''];

// Los cobros creados en el rango (días de Caracas "AAAA-MM-DD"), de un técnico si se pide; los más nuevos primero (para Finanzas).
export function cobrosDelPeriodo(cobros, rango, { tecnico = '' } = {}) {
  return (cobros || [])
    .filter((c) => estaVigente(c) && (!tecnico || String(c.tecnico).toUpperCase() === tecnico.toUpperCase()))
    .filter((c) => { const dia = diaDe(Number(c.creadoEn) || 0); return dia >= rango.desde && dia <= rango.hasta; })
    .sort((a, b) => (Number(b.creadoEn) || 0) - (Number(a.creadoEn) || 0));
}
