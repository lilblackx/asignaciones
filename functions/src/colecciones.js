// Qué se registra en cada colección vigilada. Órdenes y reportes van aparte (ordenes.js).
import { cambiosDe, resumir } from './campos.js';

const IGNORAR = ['actualizadoEn', 'actualizadoPor', 'historial'];

// `soloDerivados`: si un cambio solo toca esos campos, es consecuencia de un pago que ya queda registrado. `saldo`: un pago (o anularlo) mueve lo descontado; se registra, pero no como una edición.
// `automaticos`: documentos que la app guarda sola desde la pantalla que esté abierta: registrarlos culparía a quien la tenía delante.
const SALDO = ['aplicado', 'pagoId'];
export const COLECCIONES = {
  pagosTecnicos: { grupo: 'pagos', nombre: 'pago a técnico' },
  adelantosTecnicos: { grupo: 'pagos', nombre: 'adelanto', saldo: true },
  descuentosTecnicos: { grupo: 'pagos', nombre: 'descuento', saldo: true },
  pagosAdicionales: { grupo: 'pagos', nombre: 'pago adicional', saldo: true },
  ajustesTecnicos: { grupo: 'pagos', nombre: 'ajuste por orden corregida', saldo: true },
  revisionPagos: { grupo: 'pagos', nombre: 'revisión de orden', soloDerivados: ['pendientePago', 'pagoId'] },
  registroVnTa: { grupo: 'pagos', nombre: 'VN/TA', sinCrear: true, soloDerivados: ['pagoId', 'pagadoEn'] },
  tarifasPago: { grupo: 'tarifas', nombre: 'tarifa de pago' },
  tiposMudanza: { grupo: 'tarifas', nombre: 'tipo de mudanza' },
  planes: { grupo: 'tarifas', nombre: 'plan' },
  cobrosClientes: { grupo: 'caja', nombre: 'cobro a cliente' },
  pagosOrdenes: { grupo: 'caja', nombre: 'pago del cliente' },
  cajaRecibos: { grupo: 'caja', nombre: 'recibo de Caja' },
  cajaCanceladas: { grupo: 'caja', nombre: 'cancelada en Caja' },
  recibosAlmacen: { grupo: 'caja', nombre: 'recibo de Almacén' },
  // autorCambio dice quién pidió el cambio (ver quien.js) y permisos se calcula del rol y las casillas, que ya salen: ninguno es un cambio por sí mismo.
  users: { grupo: 'usuarios', nombre: 'usuario', ignorar: ['fcmTokens', 'autorCambio', 'permisos'] },
  technicians: { grupo: 'usuarios', nombre: 'técnico', ignorar: ['activoUpdatedAt', 'activoUpdatedBy', 'activoUpdatedByRole'] },
  config: {
    grupo: 'configuracion', nombre: 'configuración', automaticos: ['caja'],
    // Anotaciones del turno, del cierre y de la tasa rechazada: no son una configuración que alguien cambie.
    ignorar: ['turnoActualIndex', 'cierreManualFecha', 'ultimaEjecucion', 'ultimaEjecucionEn', 'ultimoResultado', 'errorNotificado', 'rechazoAvisado'],
  },
};

const VERBOS = { crear: 'Creó', editar: 'Editó', borrar: 'Borró', anular: 'Anuló' };
const CAMPOS_OBJETO = ['codigo', 'username', 'name', 'nombre', 'tecnico'];

// config/tasasDolar lo guarda la app sola: solo agrega días, cambia la de hoy y borra lo que sale de los 7 días. Se registra lo demás: lo que se carga o quita a mano (los días
// marcados en `manuales`) y el cambio o borrado de un día anterior ya guardado, aunque no esté marcado. La ventana sale de la hora del evento, no de la que escribe quien guarda.
const diaCaracas = (ms) => new Date(ms - 4 * 3600000).toISOString().slice(0, 10);

function tasaAMano(antes, despues, enMs = Date.now()) {
  // Con 10 minutos de margen: un guardado justo antes de la medianoche todavía es "hoy".
  const hoy = diaCaracas(enMs - 10 * 60000);
  const desde = diaCaracas(enMs - 10 * 60000 - 6 * 86400000);
  const dias = [...new Set([...Object.keys(antes?.dias || {}), ...Object.keys(antes?.manuales || {}), ...Object.keys(despues?.manuales || {})])].sort();
  const cambios = [];
  let cargadas = 0;
  let quitadas = 0;
  for (const dia of dias) {
    const previa = antes?.manuales?.[dia] ? antes.dias?.[dia] : undefined;
    const nueva = despues?.manuales?.[dia] ? despues.dias?.[dia] : undefined;
    const vieja = antes?.dias?.[dia];
    const actual = despues?.dias?.[dia];
    const aMano = previa !== nueva && !(nueva === undefined && dia < desde);
    const pasada = vieja !== undefined && vieja !== actual && dia >= desde && dia < hoy;
    if (!aMano && !pasada) continue;
    if (aMano && nueva !== undefined) cargadas += 1;
    else if (aMano) quitadas += 1;
    const queda = aMano ? (nueva === undefined ? 'volvió a la automática' : resumir(nueva)) : (actual === undefined ? 'borrada' : resumir(actual));
    cambios.push({ campo: `tasa del ${dia.slice(8, 10)}/${dia.slice(5, 7)}`, antes: resumir(vieja), despues: queda });
  }
  if (!cambios.length) return null;
  const titulo = cargadas ? 'Cargó la tasa BCV a mano' : quitadas ? 'Quitó la tasa BCV a mano' : 'Cambió una tasa BCV ya guardada';
  return { grupo: 'configuracion', accion: 'editar', titulo, objeto: 'tasa BCV', cambios };
}

export function describir({ coleccion, docId, antes, despues, enMs }) {
  if (coleccion === 'config' && docId === 'tasasDolar') return tasaAMano(antes, despues, enMs);
  const regla = Object.hasOwn(COLECCIONES, coleccion) ? COLECCIONES[coleccion] : null;
  if (!regla || regla.automaticos?.includes(docId)) return null;
  if (!antes && (!despues || regla.sinCrear)) return null;
  const cambios = cambiosDe(antes, despues, [...IGNORAR, ...(regla.ignorar || [])]);
  if (antes && despues) {
    if (cambios.length === 0) return null;
    if (regla.soloDerivados && cambios.every((c) => regla.soloDerivados.includes(c.campo))) return null;
  }
  const accion = !antes ? 'crear' : !despues ? 'borrar' : antes.anulado !== true && despues.anulado === true ? 'anular' : 'editar';
  const soloSaldo = regla.saldo && accion === 'editar' && cambios.every((c) => SALDO.includes(c.campo));
  const titulo = soloSaldo ? `Cambió el saldo de ${regla.nombre}` : `${VERBOS[accion]} ${regla.nombre}`;
  const doc = despues || antes;
  const campo = CAMPOS_OBJETO.find((c) => doc[c]);
  return { grupo: regla.grupo, accion, titulo, objeto: campo ? String(doc[campo]).slice(0, 100) : docId, cambios };
}
