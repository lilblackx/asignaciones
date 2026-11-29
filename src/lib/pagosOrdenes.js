import { subirComprobante } from './fotosOrden';
import { conNombresDeComprobante } from '../utils/comprobante';
import { arrayUnion, collection, doc } from 'firebase/firestore';
import { getDoc, runTransaction, updateDoc, writeBatch } from './medidorFirestore.js';
import { db, appId } from './firebase';
import { armarCorreccionAdmin, armarPagoPendiente, armarPagoRegistrado, clavesDePago } from '../utils/pagoCliente';
import { entradaHistorialPago, lineaDePago, resumenDePago } from '../utils/pagoEnOrden';
import { esperarConLimite } from '../utils/tiempoLimite';

// Lo que se lee y se escribe de los pagos que los clientes hacen por las órdenes (ver utils/pagoCliente, utils/pagoEnOrden y las reglas de pagosOrdenes, referenciasPago, tickets y cobrosClientes).
// El pago manda en `pagosOrdenes` (con la reserva de su referencia); además se guarda una copia resumida (`pagoCliente`) en la orden y en el cobro, para que Revisión, Finanzas y Administración la lean
// junto a ellos. El pago, su referencia y la copia en la orden se guardan en un solo lote (o queda todo, o nada); la copia en el cobro va aparte (ver copiarAlCobro).
const datos = (nombre) => collection(db, 'artifacts', appId, 'public', 'data', nombre);
const docPago = (ticketId) => doc(datos('pagosOrdenes'), String(ticketId));
const docReferencia = (clave) => doc(datos('referenciasPago'), clave);
const docOrden = (ticketId) => doc(datos('tickets'), String(ticketId));
const docCobro = (ticketId) => doc(datos('cobrosClientes'), String(ticketId));

const fechaCorta = () => new Date().toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' });

// ¿Quién tiene ya esa referencia? { estado: 'libre' } | { estado: 'propia' } (es de esta misma orden) | { estado: 'ajena', ticketId, codigo, por }.
export async function estadoReferencia(clave, ticketId) {
  if (!clave) return { estado: 'libre' };
  const snap = await getDoc(docReferencia(clave));
  if (!snap.exists()) return { estado: 'libre' };
  const { ticketId: dueno, codigo, por } = snap.data();
  return String(dueno) === String(ticketId) ? { estado: 'propia' } : { estado: 'ajena', ticketId: dueno, codigo, por };
}

const reservaDe = (doc, por, ahora) => ({ ticketId: doc.ticketId, codigo: doc.codigo, por, en: ahora });

// La copia del pago en el cobro de la orden (los técnicos no leen los cobros, así que no se sabe si ya existe): va aparte y sin esperar, y si el cobro todavía no existe (una instalación se registra al pre-finalizar,
// antes de que la oficina emita el cobro; entonces el cobro nace con la copia que trae la orden) o no se pudo escribir, no pasa nada: el pago ya quedó en la orden. Nunca falla hacia afuera.
// `entrada` (la del ADMIN, que registra el pago a nombre del técnico): las reglas le permiten cambiar `pagoCliente` solo si el mismo cambio suma una entrada al historial del cobro y toca `actualizadoEn`;
// sin ella la copia se rechazaba en silencio y Administración seguía viendo "Técnico sin registrar el pago" aunque la oficina ya lo había registrado. El técnico copia solo `pagoCliente`.
function copiarAlCobro(ticketId, resumen, entrada = null) {
  const cambios = entrada ? { pagoCliente: resumen, actualizadoEn: entrada.en, historial: arrayUnion(entrada) } : { pagoCliente: resumen };
  updateDoc(docCobro(ticketId), cambios).catch((error) => {
    if (error?.code !== 'not-found' && error?.code !== 'permission-denied') console.error('No se pudo copiar el pago al cobro:', error);
  });
}

// ¿Alguna de estas claves ya está en otra orden? Devuelve esa entrada `{ ticketId, codigo }` o null.
async function primeraReferenciaAjena(claves, ticketId) {
  for (const clave of claves) {
    const r = await estadoReferencia(clave, ticketId);
    if (r.estado === 'ajena') return { ticketId: r.ticketId, codigo: r.codigo };
  }
  return null;
}

// Guarda el pago en un solo lote: el documento de pago, la reserva de todas sus referencias (si las hay) y la copia en la orden (con su entrada en el historial); después copia el pago al cobro, si ya está emitido.
// Devuelve { ok: true, documento, enCola } (enCola: sin respuesta del servidor en 15 s; queda en cola y se aplica al volver la conexión) o lanza el error.
async function guardarPago(ticket, documento, { por, ahora }) {
  const claves = clavesDePago(documento);
  const resumen = resumenDePago(documento);
  const lote = writeBatch(db);
  lote.set(docPago(ticket.id), documento);
  for (const clave of claves) lote.set(docReferencia(clave), reservaDe(documento, por, ahora));
  lote.update(docOrden(ticket.id), { pagoCliente: resumen, historialEdiciones: arrayUnion(entradaHistorialPago(resumen, { fecha: fechaCorta(), operador: por })) });
  const aTiempo = await esperarConLimite(lote.commit());
  copiarAlCobro(ticket.id, resumen);
  return { ok: true, documento, enCola: !aTiempo };
}

// Sube los comprobantes elegidos (`fotos[i]`: la imagen de la parte i, o null) y devuelve el pago con el nombre de cada uno en su parte. Si uno no sube, no se guarda nada.
async function subirComprobantes(ticketId, valor, fotos, ahora) {
  const nombres = [];
  for (let i = 0; i < (fotos || []).length; i += 1) nombres[i] = fotos[i] ? await subirComprobante(ticketId, i, fotos[i], ahora) : '';
  return conNombresDeComprobante(valor, nombres);
}

// El técnico registra el pago del cliente. Devuelve { ok: true, documento, enCola } o { repetida: { ticketId, codigo } } si alguna referencia ya está en otra orden.
export async function registrarPagoCliente(ticket, valor, { por, ahora = Date.now(), cobro, fotos = [] }) {
  // La referencia repetida se revisa antes de subir nada.
  const claves = clavesDePago(valor);
  const ajena = await primeraReferenciaAjena(claves, ticket.id);
  if (ajena) return { repetida: ajena };
  const conComprobantes = await subirComprobantes(ticket.id, valor, fotos, ahora);
  const documento = armarPagoRegistrado(ticket, conComprobantes, { por, ahora, cobro });
  try {
    return await guardarPago(ticket, documento, { por, ahora });
  } catch (error) {
    // Otro técnico la registró justo ahora: la reserva ya existe y las reglas rechazaron el lote.
    if (claves.length > 0 && error?.code === 'permission-denied') {
      const ahoraAjena = await primeraReferenciaAjena(claves, ticket.id);
      if (ahoraAjena) return { repetida: ahoraAjena };
    }
    throw error;
  }
}

// El técnico dice que el cliente paga después (o que pagó junto con otra orden): queda anotado en la orden y en el cobro, sin datos de pago.
export async function registrarPagoPendiente(ticket, { nota, compartidoCon = null }, { por, ahora = Date.now(), cobro }) {
  const documento = armarPagoPendiente(ticket, { nota, compartidoCon }, { por, ahora, cobro });
  return guardarPago(ticket, documento, { por, ahora });
}

// El ADMIN registra el pago de una orden a nombre del técnico (Revisión: la orden espera el pago y el técnico no lo registra). `valor` es lo que devuelve parsePagoCliente (con la nota que explica por qué) o, con `pagaDespues`,
// solo la nota. Queda a nombre del técnico de la orden, marcado como registrado por la oficina. La orden puede estar ya archivada en un Cierre: entonces solo se guarda el documento de pago (la orden ya no está para
// llevar la copia; Revisión lo lee de aquí). Devuelve { ok: true, documento, resumen, enCola } o { repetida } si alguna referencia ya está en otra orden.
export async function registrarPagoPorAdmin(ticket, { valor = null, nota = '', pagaDespues = false, fotos = [] }, { por, ahora = Date.now() }) {
  if (!pagaDespues) {
    const repetida = await primeraReferenciaAjena(clavesDePago(valor), ticket.id);
    if (repetida) return { repetida };
  }
  const conComprobantes = pagaDespues ? valor : await subirComprobantes(ticket.id, valor, fotos, ahora);
  const documento = pagaDespues
    ? armarPagoPendiente(ticket, { nota }, { por, ahora, aNombreDelTecnico: true })
    : armarPagoRegistrado(ticket, { ...conComprobantes, nota: nota || valor?.nota || '' }, { por, ahora, aNombreDelTecnico: true });
  const claves = clavesDePago(documento);
  const ajena = await primeraReferenciaAjena(claves, ticket.id);
  if (ajena) return { repetida: ajena };
  const resumen = resumenDePago(documento);
  const orden = await getDoc(docOrden(ticket.id));
  const lote = writeBatch(db);
  lote.set(docPago(ticket.id), documento);
  for (const clave of claves) lote.set(docReferencia(clave), reservaDe(documento, por, ahora));
  if (orden.exists()) lote.update(docOrden(ticket.id), { pagoCliente: resumen, historialEdiciones: arrayUnion(entradaHistorialPago(resumen, { fecha: fechaCorta(), operador: por })) });
  const aTiempo = await esperarConLimite(lote.commit());
  copiarAlCobro(ticket.id, resumen, { en: ahora, por, detalle: `Pago del cliente registrado por la oficina a nombre del técnico: ${lineaDePago(resumen)}` });
  return { ok: true, documento, resumen, enCola: !aTiempo };
}

// El pago que hay guardado de una orden (el resumen que ven las pantallas) o null si no hay. Revisión lo usa para las órdenes archivadas, cuya copia no se actualiza.
export async function leerResumenDePago(ticketId) {
  const snap = await getDoc(docPago(ticketId));
  if (!snap.exists()) return null;
  const d = snap.data();
  return resumenDePago(d, d.corregidoPor ? { corregidoPor: d.corregidoPor, corregidoEn: d.corregidoEn } : {});
}

// El ADMIN corrige el pago de una orden (o registra el que el técnico dejó como "paga después"). Todo dentro de una transacción que vuelve a leer el pago (dos personas a la vez no se pisan): actualiza el
// documento de pago, la reserva de sus referencias (si cambiaron: las nuevas se reservan y las viejas se liberan; si alguna ya está en otra orden se puede repetir porque la nota explica por qué), la copia en la orden y la
// del cobro. Una orden ya archivada en un Cierre conserva su copia anterior. Devuelve { ok: true } o { error, campo }.
export async function corregirPagoCliente(ticketId, { valor: valorSinSubir, nota = '', fotos = [] }, { por, ahora = Date.now() }) {
  const valor = await subirComprobantes(ticketId, valorSinSubir, fotos, ahora);
  const previo = await getDoc(docPago(ticketId));
  if (!previo.exists()) return { error: 'Este pago ya no existe.' };
  const clavesPrevias = clavesDePago(previo.data());
  const clavesNuevasPrevias = clavesDePago(valor).filter((c) => !clavesPrevias.includes(c));
  const repiteReferencia = Boolean(await primeraReferenciaAjena(clavesNuevasPrevias, ticketId));

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(docPago(ticketId));
    if (!snap.exists()) return { error: 'Este pago ya no existe.' };
    const actual = snap.data();
    const resultado = armarCorreccionAdmin(actual, { valor, nota, repiteReferencia }, { por, ahora });
    if (resultado.error) return resultado;
    const { cambios } = resultado;
    const clavesViejas = clavesDePago(actual);
    const clavesFinales = clavesDePago({ ...actual, ...cambios });
    const porReservar = !repiteReferencia ? clavesFinales.filter((c) => !clavesViejas.includes(c)) : [];
    const porLiberar = clavesViejas.filter((c) => !clavesFinales.includes(c));

    const nuevasSnaps = await Promise.all(porReservar.map((c) => tx.get(docReferencia(c))));
    const viejasSnaps = await Promise.all(porLiberar.map((c) => tx.get(docReferencia(c))));
    const orden = await tx.get(docOrden(ticketId));
    const cobro = await tx.get(docCobro(ticketId));

    const resumen = resumenDePago({ ...actual, ...cambios }, { corregidoPor: por, corregidoEn: ahora });
    tx.update(docPago(ticketId), cambios);
    porReservar.forEach((c, i) => {
      if (!nuevasSnaps[i].exists()) tx.set(docReferencia(c), { ticketId: String(ticketId), codigo: actual.codigo, por, en: ahora });
    });
    porLiberar.forEach((c, i) => {
      const v = viejasSnaps[i];
      if (v.exists() && String(v.data().ticketId) === String(ticketId)) tx.delete(docReferencia(c));
    });
    if (orden.exists()) {
      const entrada = entradaHistorialPago(resumen, { fecha: fechaCorta(), operador: por, corregido: true, motivo: nota });
      tx.update(docOrden(ticketId), { pagoCliente: resumen, historialEdiciones: [...(orden.data().historialEdiciones || []), entrada] });
    }
    if (cobro.exists()) {
      const entrada = { en: ahora, por, detalle: `Pago del cliente corregido: ${lineaDePago(resumen)} | ${nota}` };
      tx.update(docCobro(ticketId), { pagoCliente: resumen, actualizadoEn: ahora, historial: [...(cobro.data().historial || []), entrada] });
    }
    return { ok: true, repiteReferencia };
  });
}
