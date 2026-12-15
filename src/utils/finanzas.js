// Módulo de Finanzas: pagar a los técnicos. Todo son funciones puras: las usan la pantalla de Finanzas y las pruebas. Finanzas no toca las
// órdenes; lo que guarda va en sus propias colecciones:
//   tarifasPago/actual          lo que se paga por cada concepto, en dólares
//   pagosTecnicos/{pago}        un pago a un técnico por un periodo (con sus tarifas y cantidades de ese momento)
//   ordenesPagadas/{orden}      cada orden incluida en un pago: así una orden no se paga dos veces
//   ajustesTecnicos/{ajuste}    descuentos y bonos por una orden que el administrador pasó de un técnico a otro (utils/ajustes): entran en el próximo pago
//   descuentosTecnicos/{id}     descuentos libres con motivo que Finanzas o el administrador le ponen a un técnico (utils/descuentos): se restan del próximo pago
//
// Qué se le paga al técnico (lo mismo que la columna "pagadas a técnico" del Registro de estadísticas):
//   INSTALACION  instalación finalizada
//   AVERIA       avería o visita (retiro de equipo) exonerada o cobrada, con un mismo precio; la garantía no se paga. Los pagos hechos cuando la visita
//                tenía precio aparte guardan su cantidad en VISITA: al sumarlos cuenta como avería
//   MUDANZA_INTERNA, MUDANZA_EXTERNA  mudanza exonerada o cobrada: cada tipo (el que se elige en el campo TIPO de la orden) con su propia tarifa; una mudanza
//                sin tipo (anterior a ese campo) no se paga hasta que la oficina le ponga el tipo: Finanzas las lista aparte (ver mudanzasSinTipo)
//   VALIDACION_NAP  una orden de tipo VALIDACION NAP finalizada (con el técnico de la orden) o una fila del registro de VN y TA (utils/registroVnTa) que tiene técnico: el técnico que
//                apoyó. Una fila sin técnico (lo hizo infraestructura sola) no se paga a nadie. Cada una lleva su propia tarifa
//   TRABAJO_ADICIONAL  una fila del registro de VN y TA con técnico o una orden escalada a infraestructura que la oficina cerró como trabajo adicional (ver conceptoDeEscalada)
//   RECABLEADO   avería o visita técnica (de las que se pagan) cuyo tipo de visita fue un recableado: lleva su propia tarifa en lugar de la de avería o visita técnica
//   LOW_SIGNAL   trabajo de low signal (siempre exonerado): su propia tarifa
//   CAMBIO_EQUIPO  cambio de equipo (el trabajo, o una visita cuyo tipo fue cambio de equipo): su propia tarifa
// Para mostrar, todo lo que no es instalación, validación de NAP ni trabajo adicional se agrupa como avería (ver gruposDelReporte); los precios sí se distinguen.
// Las canceladas y las sin cobro registrado no entran. Lo escalado a infraestructura sí llega a Revisión de órdenes (con una alerta, `escalada`) para que un administrador decida si se paga.
import { diaDe } from './totalesMes.js';
import { enRango, ensancharRango } from './periodoReporte.js';
import { fechaDeHoja, hojaPorTipo, ordenesDeHoja, tipoDeAveria, tipoDeVisita } from './reporteMensual.js';
import { RESULTADO_CERRADA, infraestructuraDe } from './infraestructura.js';
import { TIPO_CAMBIO_EQUIPO, esCambioEquipo, esCombinadoConCambio, esRecableado } from './tipoVisita.js';
import { TRABAJOS_VNTA } from './registroVnTa.js';
import { adelantosConSaldo, repartirAdelantos, saldoAdelanto } from './adelantos.js';
import { bonosConSaldo, descuentosConSaldo } from './ajustes.js';
import { aplicaYa, estaProgramado, textoCuota } from './descuentos.js';
import { adicionalesConSaldo, textoAdicional } from './adicionales.js';
import { fechaCorta } from './calendario.js';
import { MONEDA_BS } from './datosPago.js';
import { legible } from './nombreTecnico.js';

export const CONCEPTOS_PAGO = [
  { id: 'INSTALACION', nombre: 'Instalación', singular: 'instalación', plural: 'instalaciones' },
  { id: 'AVERIA', nombre: 'Avería o visita técnica', singular: 'avería', plural: 'averías' },
  { id: 'MUDANZA_INTERNA', nombre: 'Mudanza interna', singular: 'mudanza interna', plural: 'mudanzas internas' },
  { id: 'MUDANZA_EXTERNA', nombre: 'Mudanza externa', singular: 'mudanza externa', plural: 'mudanzas externas' },
  { id: 'VALIDACION_NAP', nombre: 'Validación de NAP', singular: 'validación de NAP', plural: 'validaciones de NAP' },
  { id: 'TRABAJO_ADICIONAL', nombre: 'Trabajo adicional', singular: 'trabajo adicional', plural: 'trabajos adicionales' },
  { id: 'RECABLEADO', nombre: 'Recableado', singular: 'recableado', plural: 'recableados' },
  { id: 'LOW_SIGNAL', nombre: 'Low signal', singular: 'low signal', plural: 'low signal' },
  { id: 'CAMBIO_EQUIPO', nombre: 'Cambio de equipo', singular: 'cambio de equipo', plural: 'cambios de equipo' },
];

// "1 orden" / "5 órdenes".
export const textoOrdenes = (n) => `${n} ${n === 1 ? 'orden' : 'órdenes'}`;
export const MAX_TARIFA = 100000;
// Finanzas y Revisión de órdenes cuentan lo que se le debe a los técnicos a partir de este día (lunes 26/10/2026): lo anterior no se muestra ni se paga aquí, aunque el periodo
// elegido lo incluya. Para probar con otra fecha en local: VITE_FINANZAS_CORTE=AAAA-MM-DD en .env.development.local (con VITE_FINANZAS_CORTE= vacío no hay corte).
export const FECHA_CORTE = import.meta.env?.VITE_FINANZAS_CORTE ?? '2026-10-26';

// Los avisos del corte ("Comienza a contar a partir del lunes...") solo se muestran mientras el corte no ha llegado: desde ese día se quitan solos, sin cambiar ni desplegar nada.
// El recorte de lo anterior sigue valiendo; solo se calla el aviso. `ahoraMs` es el instante a comparar (por defecto, ahora), en el día de Caracas.
export const corteTodaviaNoLlega = (ahoraMs = Date.now(), corte = FECHA_CORTE) => Boolean(corte) && diaDe(ahoraMs) < corte;

// "lunes 26/10/2026" del día de corte (vacío si no hay corte).
export const textoFechaCorte = (corte = FECHA_CORTE) => {
  if (!corte) return '';
  const dia = new Date(`${corte}T12:00:00-04:00`).toLocaleDateString('es-VE', { weekday: 'long', timeZone: 'America/Caracas' });
  return `${dia} ${corte.split('-').reverse().join('/')}`;
};

// El periodo elegido sin los días anteriores a la fecha de corte; si todo el periodo es anterior, queda vacío (desde mayor que hasta).
export const rangoPagable = (rango, corte = FECHA_CORTE) => ({ desde: corte && rango.desde < corte ? corte : rango.desde, hasta: rango.hasta });
// "Por pagar", el periodo con que abre Finanzas, y "Por revisar", el de Revisión de órdenes: los últimos DIAS_POR_PAGAR días (hoy incluido), con tope en la fecha de corte, para ver lo aprobado
// y sin pagar (Finanzas) o lo que falta por revisar (Revisión) sin elegir fechas. Es un límite a propósito: la revisión y los pagos se leen por día, y leer todo desde el corte costaría más lecturas
// cada mes. Lo anterior se busca con un Rango.
export const DIAS_POR_PAGAR = 35;
export const rangoPorPagar = (ahoraMs = Date.now()) => ({ desde: diaDe(ahoraMs - (DIAS_POR_PAGAR - 1) * 24 * 60 * 60 * 1000), hasta: diaDe(ahoraMs) });
export const rangoPorRevisar = rangoPorPagar;

// Lo que Revisión de órdenes lee de Firestore (las revisiones y las filas de VN y TA): siempre la ventana de "Pendientes" (los últimos 35 días) y, si se elige un Rango que sale de ella, lo que
// haga falta. Cada vez que cambia lo que se lee, Firestore cobra otra vez todos los documentos de esa ventana (221 revisiones el 9/11/2026, y crecen cada día), así que pasar de Pendientes a
// Hoy, 7 días o Este mes no debe cambiarlo: el periodo se filtra en pantalla. `rango`: el periodo elegido; `ahoraMs`: el día de la ventana de Pendientes.
export const rangoDeLectura = (rango, ahoraMs = Date.now()) => ensancharRango(rangoPorRevisar(ahoraMs), rango);

// Órdenes de antes del corte que, por esta vez, sí se revisan y se pagan (se terminaron antes del 26/10/2026 y quedaron sin pagar). Solo se ofrecen
// cuando el periodo elegido incluye su día: la revisión y los pagos se leen por día, así que fuera de ese periodo no se vería si ya se aprobaron o pagaron.
// Una vez pagadas dejan de salir solas; esta lista se puede vaciar después.
export const ORDENES_FUERA_DEL_CORTE = [
  { codigo: 'AO268', tecnico: 'JOSE' },
  { codigo: 'AO270', tecnico: 'JOSE' },
  { codigo: 'IO101', tecnico: 'JOSE' },
];

// Las órdenes de esa lista que caen en el periodo elegido (sin el recorte del corte) y son anteriores al corte; las demás ya entran por ordenesPagables.
// Mismo formato que ordenesPagables.
export function ordenesFueraDelCorte(ordenes, rango, { tecnico, tiposMudanza = null, tarifas = null, excepciones = ORDENES_FUERA_DEL_CORTE, corte = FECHA_CORTE } = {}) {
  if (!rango || !corte || excepciones.length === 0) return [];
  const clave = (codigo, tec) => `${String(codigo || '').trim().toUpperCase()}|${String(tec || '').trim().toUpperCase()}`;
  const permitidas = new Set(excepciones.map((e) => clave(e.codigo, e.tecnico)));
  const lista = [];
  for (const hoja of ['INSTALACIONES', 'VISITAS', 'AVERIAS']) {
    for (const orden of ordenesDeHoja(ordenes, hoja, rango, { tecnico })) {
      const dia = diaDe(fechaDeHoja(orden));
      if (dia >= corte || !permitidas.has(clave(orden.codigo, orden.tecnico))) continue;
      const concepto = conceptoDePago(orden, hoja, tiposMudanza, tarifas);
      if (concepto) lista.push({ orden, clave: claveOrden(orden), concepto, tecnico: String(orden.tecnico || '').trim() || SIN_TECNICO, dia });
    }
  }
  return lista;
}

// Una operación por lote de Firestore es de 500: el pago y sus órdenes caben en uno solo.
export const MAX_ORDENES_POR_PAGO = 450;
// El pago, cada orden pagada y cada fila de VN y TA que se marca: todo va en el mismo lote.
export const MAX_ESCRITURAS_POR_PAGO = 499;
export const SIN_TECNICO = 'SIN ASIGNAR';

// La clave con que una orden se guarda en ordenesPagadas (id de documento: sin "/" ni espacios).
export const claveOrden = (t) => String(t?.id ?? `${t?.codigo}-${t?.createdAt}`).replace(/[/\s]+/g, '_');
// La de una fila del registro de VN y TA: con prefijo para que nunca choque con la de una orden.
export const claveRegistro = (r) => `vnta_${String(r?.id ?? r?.codigo).replace(/[/\s]+/g, '_')}`;

const redondear = (valor) => Math.round((Number(valor) || 0) * 100) / 100;

// --- Tarifas ---

// "5" / "5,50" / "5.50" → número de dólares (0 a MAX_TARIFA, dos decimales) o { error }.
export function parseTarifa(texto) {
  const limpio = String(texto ?? '').trim().replace(',', '.');
  if (limpio === '') return { error: 'Escribe el monto (0 si no se paga).' };
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(limpio)) return { error: 'Escribe solo números, con hasta 2 decimales. Ejemplo: 5 o 5,50' };
  const valor = Number(limpio);
  if (valor > MAX_TARIFA) return { error: `El monto no puede pasar de ${MAX_TARIFA}.` };
  return { valor };
}

// Las tarifas guardadas → un monto por concepto (0 si falta).
export const tarifasCompletas = (guardadas) => Object.fromEntries(CONCEPTOS_PAGO.map(({ id }) => [id, redondear(guardadas?.[id])]));

// --- Qué se paga ---

const TIPOS_MUDANZA = { INTERNA: 'MUDANZA_INTERNA', EXTERNA: 'MUDANZA_EXTERNA' };
const normalizarTipoMudanza = (valor) => String(valor || '').trim().toUpperCase();
// El tipo de una mudanza: el que tiene la orden en su campo TIPO o, si no lo tiene (mudanza anterior a ese campo, ya en un cierre que no se edita), el que Finanzas
// le eligió (`tiposElegidos`: { [claveOrden]: 'INTERNA' | 'EXTERNA' }). '' si no tiene ninguno.
const tipoDeMudanza = (t, tiposElegidos) => {
  const propio = normalizarTipoMudanza(t?.falla);
  if (TIPOS_MUDANZA[propio]) return propio;
  const elegido = normalizarTipoMudanza(tiposElegidos?.[claveOrden(t)]);
  return TIPOS_MUDANZA[elegido] ? elegido : '';
};

// El concepto con que se le paga una orden al técnico, o null si no se paga (o si es una mudanza todavía sin tipo).
// Una avería o visita técnica que se paga y fue un recableado se paga con la tarifa de recableado, no con la de avería o visita técnica; una mudanza, con la suya.
// Una visita combinada con cambio de equipo (recableado, reconexión o conector interno + cambio de equipo) se paga con UNA sola tarifa: la mayor entre la de su visita y la de cambio de equipo
// (`tarifas`: el tabulador; sin él, se queda con la de su visita).
export function conceptoDePago(t, hoja, tiposElegidos = null, tarifas = null) {
  if (!t || t.estado !== 'FINALIZADO') return null;
  if (hoja === 'INSTALACIONES') return 'INSTALACION';
  // Una validación de NAP finalizada se paga con su propia tarifa, tenga o no cobro (es un trabajo interno). Lo escalado a infraestructura se decide aparte (conceptoDeEscalada).
  if (hoja === 'VNTA') return String(t.tipoTrabajo || '').trim().toUpperCase() === 'VALIDACION NAP' ? 'VALIDACION_NAP' : null;
  const pagada = hoja === 'VISITAS' ? ['EX', 'AC'].includes(tipoDeVisita(t)) : hoja === 'AVERIAS' ? ['EX', 'AC'].includes(tipoDeAveria(t)) : false;
  if (!pagada) return null;
  const concepto = conceptoDeLaVisita(t, tiposElegidos);
  if (!concepto || !esCombinadoConCambio(t.tipoVisita)) return concepto;
  return (tarifas?.CAMBIO_EQUIPO || 0) > (tarifas?.[concepto] || 0) ? 'CAMBIO_EQUIPO' : concepto;
}

// El concepto de una avería o visita que se paga, según su visita (sin mirar si lleva cambio de equipo añadido).
function conceptoDeLaVisita(t, tiposElegidos) {
  if (esRecableado(t.tipoVisita)) return 'RECABLEADO';
  const trabajo = String(t.tipoTrabajo || '').trim().toUpperCase();
  if (trabajo === 'LOW SIGNAL') return 'LOW_SIGNAL';
  if (trabajo === 'CAMBIO DE EQUIPO' || t.tipoVisita === TIPO_CAMBIO_EQUIPO) return 'CAMBIO_EQUIPO';
  if (trabajo === 'MUDANZA') return TIPOS_MUDANZA[tipoDeMudanza(t, tiposElegidos)] || null;
  return 'AVERIA';
}

// El concepto con que se pagaría una orden escalada a infraestructura, para que un administrador la apruebe, la corrija o la excluya al revisarla: cerrada como trabajo adicional →
// TRABAJO_ADICIONAL; finalizada de otra forma (volvió al técnico y la terminó) → el que le tocaría por su tipo si nunca se hubiera escalado; sin terminar → null (se elige al corregirla).
export function conceptoDeEscalada(t, tiposElegidos = null, tarifas = null) {
  if (!t || t.estado !== 'FINALIZADO') return null;
  if (infraestructuraDe(t)?.resultado === RESULTADO_CERRADA) return 'TRABAJO_ADICIONAL';
  return conceptoDePago(t, hojaPorTipo(t), tiposElegidos, tarifas);
}

// Las validaciones de NAP finalizadas y las órdenes escaladas a infraestructura del periodo (las dos van en la hoja 'VNTA'): [{ orden, clave, concepto, tecnico, dia, escalada? }]. Las escaladas llevan
// `escalada` (la marca de la orden) para que Revisión las avise, cuentan el día en que se escalaron y, si todavía no se pueden pagar (sin terminar), su `concepto` es null. Las canceladas no cuentan.
function vnYEscaladas(ordenes, rango, { tecnico, tiposMudanza = null, tarifas = null } = {}) {
  const lista = [];
  for (const orden of ordenesDeHoja(ordenes, 'VNTA', rango, { tecnico })) {
    if (orden.estado === 'CANCELADO') continue;
    const escalada = infraestructuraDe(orden);
    const concepto = escalada ? conceptoDeEscalada(orden, tiposMudanza, tarifas) : conceptoDePago(orden, 'VNTA');
    if (!concepto && !escalada) continue;
    lista.push({ orden, clave: claveOrden(orden), concepto, tecnico: String(orden.tecnico || '').trim() || SIN_TECNICO, dia: diaDe(fechaDeHoja(orden)), ...(escalada && { escalada }) });
  }
  return lista;
}

// Las escaladas que todavía no tienen concepto de pago (siguen sin terminar): Revisión las lista, con su alerta, para que el administrador las retenga, las excluya o les elija el concepto.
export const escaladasSinConcepto = (ordenes, rango, opciones) => vnYEscaladas(ordenes, rango, opciones).filter((i) => !i.concepto);

// Las filas del registro de VN y TA que se le pagan al técnico que apoyó: [{ orden, registro, clave, concepto, tecnico, dia }] con el mismo formato que las
// órdenes (`orden` trae el código y el trabajo para listarla). Las filas sin técnico no se pagan a nadie y no salen. El día es la fecha de la fila.
export function registrosPagables(registros, rango, { tecnico } = {}) {
  const buscado = String(tecnico || '').trim().toUpperCase();
  return (registros || [])
    .filter((r) => TRABAJOS_VNTA[r.trabajo] && String(r.tecnico || '').trim() && enRango(r.fecha, rango) && (!buscado || String(r.tecnico).trim().toUpperCase() === buscado))
    .map((r) => ({
      orden: { codigo: r.codigo, nombre: TRABAJOS_VNTA[r.trabajo].nombre, observacion: r.observacion || '' },
      registro: r,
      clave: claveRegistro(r),
      concepto: r.trabajo === 'VN' ? 'VALIDACION_NAP' : 'TRABAJO_ADICIONAL',
      tecnico: String(r.tecnico).trim(),
      dia: r.fecha,
    }));
}

// Las órdenes que se le pagan al técnico en el periodo, con su concepto: [{ orden, clave, concepto, tecnico, dia }]. El día es el mismo con que cuenta la
// orden en el Registro de estadísticas (cuando se terminó el trabajo). `registros`: las filas de VN y TA del periodo, que se pagan junto con las órdenes.
export function ordenesPagables(ordenes, rango, { tecnico, registros = [], tiposMudanza = null, tarifas = null } = {}) {
  const lista = registrosPagables(registros, rango, { tecnico });
  for (const hoja of ['INSTALACIONES', 'VISITAS', 'AVERIAS']) {
    for (const orden of ordenesDeHoja(ordenes, hoja, rango, { tecnico })) {
      const concepto = conceptoDePago(orden, hoja, tiposMudanza, tarifas);
      if (concepto) lista.push({ orden, clave: claveOrden(orden), concepto, tecnico: String(orden.tecnico || '').trim() || SIN_TECNICO, dia: diaDe(fechaDeHoja(orden)) });
    }
  }
  lista.push(...vnYEscaladas(ordenes, rango, { tecnico, tiposMudanza, tarifas }).filter((i) => i.concepto));
  return lista.sort((a, b) => a.dia.localeCompare(b.dia) || String(a.orden.codigo).localeCompare(String(b.orden.codigo)));
}

// Las mudanzas que se pagarían pero no tienen tipo (interna o externa): no se pagan hasta que la oficina se lo ponga. [{ orden, clave, tecnico, dia }].
export function mudanzasSinTipo(ordenes, rango, { tecnico, tiposMudanza = null } = {}) {
  return ordenesDeHoja(ordenes, 'VISITAS', rango, { tecnico })
    .filter((orden) => orden.estado === 'FINALIZADO' && String(orden.tipoTrabajo || '').trim().toUpperCase() === 'MUDANZA' && !tipoDeMudanza(orden, tiposMudanza) && !esRecableado(orden.tipoVisita) && !esCambioEquipo(orden.tipoVisita) && ['EX', 'AC'].includes(tipoDeVisita(orden)))
    .map((orden) => ({ orden, clave: claveOrden(orden), tecnico: String(orden.tecnico || '').trim() || SIN_TECNICO, dia: diaDe(fechaDeHoja(orden)) }))
    .sort((a, b) => a.dia.localeCompare(b.dia) || String(a.orden.codigo).localeCompare(String(b.orden.codigo)));
}

const vacio = () => Object.fromEntries(CONCEPTOS_PAGO.map(({ id }) => [id, 0]));

// Lo que se le debe a cada técnico: las órdenes pagables que todavía no están en ningún pago (`pagadas`: ids de ordenesPagadas).
// [{ tecnico, cantidades, total, pendientes: [item], pagadas: n }] de más a menos por pagar. El total son dólares.
// `adelantos`: los adelantos; `ajustes`: los descuentos y bonos por órdenes corregidas (un bono se suma al pago; un descuento se resta, igual que un adelanto);
// `descuentosLibres`: los descuentos con motivo que se le ponen a un técnico (se restan igual); `adicionales`: los pagos adicionales que Finanzas le suma (como un bono, entran enteros).
export function resumenPagos(items, tarifas, pagadas, adelantos = [], ajustes = [], todosLosDescuentos = [], hoy = diaDe(Date.now()), adicionales = []) {
  // Un descuento programado no cuenta hasta su fecha.
  const descuentosLibres = todosLosDescuentos.filter((d) => aplicaYa(d, hoy));
  const ya = pagadas instanceof Set ? pagadas : new Set(pagadas);
  const mapa = new Map();
  for (const item of items) {
    if (!mapa.has(item.tecnico)) mapa.set(item.tecnico, { tecnico: item.tecnico, cantidades: vacio(), total: 0, pendientes: [], pagadas: 0 });
    const fila = mapa.get(item.tecnico);
    if (ya.has(item.clave)) { fila.pagadas++; continue; }
    fila.cantidades[item.concepto]++;
    fila.total += tarifas[item.concepto] || 0;
    fila.pendientes.push(item);
  }
  // Un técnico con adelantos, descuentos (también los programados) o bonos por aplicar tiene tarjeta aunque no tenga órdenes por pagar.
  for (const a of [...adelantos, ...ajustes, ...todosLosDescuentos, ...adicionales]) {
    if (saldoAdelanto(a) > 0 && !mapa.has(a.tecnico)) mapa.set(a.tecnico, { tecnico: a.tecnico, cantidades: vacio(), total: 0, pendientes: [], pagadas: 0 });
  }
  const suma = (lista) => redondear(lista.reduce((s, a) => s + saldoAdelanto(a), 0));
  const marca = (a) => Number(a.pagadoEn) || Number(a.creadoEn) || 0;
  return [...mapa.values()]
    .map((f) => {
      const total = redondear(f.total);
      const delAdelanto = adelantosConSaldo(adelantos, f.tecnico);
      const descuentos = descuentosConSaldo(ajustes, f.tecnico);
      const libres = adelantosConSaldo(descuentosLibres, f.tecnico);
      const bonos = bonosConSaldo(ajustes, f.tecnico);
      const programados = todosLosDescuentos.filter((d) => d.tecnico === f.tecnico && estaProgramado(d, hoy));
      const montoGarantias = suma(bonos);
      const extras = adicionalesConSaldo(adicionales, f.tecnico);
      const montoExtras = suma(extras);
      // `bonos` es todo lo que se le suma al pago (garantías y pagos adicionales); cada clase tiene además su propio monto.
      const montoBonos = redondear(montoGarantias + montoExtras);
      // Lo que se resta (adelantos y descuentos, del más viejo al más nuevo) sale de las órdenes más los bonos, y nunca es más que eso: lo que sobra queda como saldo.
      const { descuento, partes: todas } = repartirAdelantos([...delAdelanto, ...descuentos, ...libres].sort((a, b) => marca(a) - marca(b)), redondear(total + montoBonos));
      const idsDescuentos = new Set(descuentos.map((a) => a.id));
      const idsLibres = new Set(libres.map((a) => a.id));
      // adelantos, descuentosOrden y descuentosLibres: lo que tiene por descontar de cada clase; bonos: lo que se le suma; descuento: lo que se resta de este pago; neto: lo que se le paga.
      return {
        ...f,
        total,
        adelantos: suma(delAdelanto),
        descuentosOrden: suma(descuentos),
        descuentosLibres: suma(libres),
        descuentosProgramados: suma(programados),
        bonos: montoBonos,
        bonosGarantia: montoGarantias,
        adicionales: montoExtras,
        partesAdicionales: extras.map((a) => ({ id: a.id, monto: saldoAdelanto(a), nombre: a.nombre, cantidad: Number(a.cantidad) || 1 })),
        descuento,
        partes: todas.filter((p) => !idsDescuentos.has(p.id) && !idsLibres.has(p.id)),
        partesLibres: todas.filter((p) => idsLibres.has(p.id)),
        partesAjustes: [...todas.filter((p) => idsDescuentos.has(p.id)).map((p) => ({ ...p, tipo: 'DESCUENTO' })), ...bonos.map((b) => ({ id: b.id, monto: saldoAdelanto(b), tipo: 'BONO' }))],
        neto: redondear(total + montoBonos - descuento),
      };
    })
    .sort((a, b) => (b.total + b.bonos) - (a.total + a.bonos) || b.pendientes.length - a.pendientes.length || a.tecnico.localeCompare(b.tecnico));
}

// Las órdenes que ya están en un pago del periodo (`pagadas`: documentos de ordenesPagadas), para verlas en el reporte de pagos como se veían antes de pagar:
// [{ orden, clave, concepto, tecnico, dia, monto, pagada: true, conDetalle }]. De `items` (ordenesPagables) salen el cliente y el detalle; si una orden pagada no
// está ahí (su día cae fuera de lo cargado) se arma solo con lo que guardó el pago (código, día, concepto y monto) y no tiene detalle. El monto es el que se pagó.
export function ordenesYaPagadas(pagadas, items) {
  const porClave = new Map(items.map((item) => [item.clave, item]));
  return pagadas
    .map((p) => {
      const item = porClave.get(p.id);
      const base = item || { orden: { codigo: p.codigo, nombre: '' }, clave: p.id, dia: p.dia };
      return { ...base, tecnico: p.tecnico, concepto: p.concepto, monto: redondear(p.monto), pagada: true, conDetalle: Boolean(item) };
    })
    .sort((a, b) => a.dia.localeCompare(b.dia) || String(a.orden.codigo).localeCompare(String(b.orden.codigo)));
}

// ¿Tiene algo por pagar? Órdenes o un bono por una orden corregida.
export const tienePorPagar = (fila) => fila.pendientes.length > 0 || (fila.bonos ?? 0) > 0;
// Cómo se ve su tarjeta: por pagar, con algo por descontar (adelantos, descuentos por órdenes corregidas o descuentos con motivo) o al día.
export const estadoDeFila = (fila) => (tienePorPagar(fila) ? 'POR_PAGAR' : (fila.adelantos ?? 0) > 0 || (fila.descuentosOrden ?? 0) > 0 || (fila.descuentosLibres ?? 0) > 0 ? 'CON_ADELANTO' : (fila.descuentosProgramados ?? 0) > 0 ? 'PROGRAMADO' : 'PAGADO');

// Lo que falta pagar: el total de las órdenes más los bonos, menos lo que se descuenta (adelantos y descuentos).
export const totalPendiente = (filas) => redondear(filas.reduce((s, f) => s + (f.neto ?? f.total), 0));

// Si el técnico tiene órdenes pendientes pero alguna tarifa en 0, avisa (para no pagar de menos sin darse cuenta).
export const conceptosSinTarifa = (fila, tarifas) => CONCEPTOS_PAGO.filter(({ id }) => fila.cantidades[id] > 0 && !(tarifas[id] > 0)).map(({ nombre }) => nombre);

// --- Registrar un pago ---

export const idDePago = (tecnico, ahora) => `${ahora}-${String(tecnico).toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 20) || 'TECNICO'}`;

// El pago y sus órdenes, listos para guardar en un lote: { pagoId, pago, ordenes: [{ id, datos }] } o { error }.
// `tasa`: bolívares por dólar (BCV) del momento del pago; se guarda para que el pago en Bs no cambie después.
// `datos` (de parseDatosPago): moneda, forma, referencia y fecha y hora del pago; `notificar`: si se le avisa al técnico. Los adelantos que se descuentan (`fila.partes`) van en el pago y en `adelantos`;
// los descuentos y bonos por órdenes corregidas (`fila.partesAjustes`), en `ajustes`, y los descuentos con motivo (`fila.partesLibres`), en `descuentosManuales`. Se puede pagar un técnico que solo tiene un bono (sin órdenes).
export function armarPago(fila, rango, tarifas, { por, ahora, nota = '', tasa = null, datos = null, notificar = false }) {
  const bonos = fila.bonos ?? 0;
  if (fila.tecnico === SIN_TECNICO) return { error: 'Estas órdenes no tienen técnico: no se pueden pagar.' };
  if (fila.pendientes.length === 0 && !(bonos > 0)) return { error: 'No hay órdenes por pagar.' };
  const registros = fila.pendientes.filter((item) => item.registro).length;
  const ajustes = fila.partesAjustes ?? [];
  const libres = fila.partesLibres ?? [];
  const adicionales = fila.partesAdicionales ?? [];
  // Cada orden escribe dos documentos: la orden pagada y la marca de su revisión (pendientePago false y el pago); las filas de VN y TA, además, su propia marca. Todo en un lote de 500.
  if (fila.pendientes.length > MAX_ORDENES_POR_PAGO || 1 + 2 * fila.pendientes.length + registros + ajustes.length + libres.length + adicionales.length + (fila.partes?.length ?? 0) > MAX_ESCRITURAS_POR_PAGO) return { error: 'Son demasiadas órdenes para un solo pago. Elige un periodo más corto.' };
  if (fila.pendientes.length > 0 && fila.total <= 0) return { error: 'Configura las tarifas antes de pagar: el total es 0.' };
  if (datos?.moneda === MONEDA_BS && !(tasa > 0)) return { error: 'No hay tasa BCV: elige dólares o actualiza la tasa.' };
  const descuento = fila.descuento ?? 0;
  const neto = fila.neto ?? fila.total;
  const partes = fila.partes ?? [];
  const pagoId = idDePago(fila.tecnico, ahora);
  const pago = {
    tecnico: fila.tecnico,
    desde: rango.desde,
    hasta: rango.hasta,
    cantidades: fila.cantidades,
    tarifas: Object.fromEntries(CONCEPTOS_PAGO.map(({ id }) => [id, tarifas[id] || 0])),
    total: fila.total,
    descuento,
    neto,
    ...(bonos > 0 && { bonos }),
    ...(partes.length > 0 && { adelantos: partes.map(({ id, monto }) => ({ id, monto })) }),
    ...(ajustes.length > 0 && { ajustes: ajustes.map(({ id, monto, tipo }) => ({ id, monto, tipo })) }),
    ...(libres.length > 0 && { descuentosManuales: libres.map(({ id, monto }) => ({ id, monto })) }),
    ...(adicionales.length > 0 && { adicionales: adicionales.map(({ id, monto, nombre, cantidad }) => ({ id, monto, nombre: String(nombre || '').slice(0, 60), cantidad })) }),
    ...(datos && { moneda: datos.moneda, forma: datos.forma, banco: datos.banco || '', referencia: datos.referencia, pagadoEn: datos.pagadoEn, montoPagado: datos.moneda === MONEDA_BS ? aBs(neto, tasa) : neto, notificado: Boolean(notificar) }),
    cantidadOrdenes: fila.pendientes.length,
    nota: String(nota || '').replace(/\s+/g, ' ').trim().slice(0, 300),
    por,
    creadoEn: ahora,
    anulado: false,
    ...(tasa > 0 && { tasa: redondear(tasa) }),
  };
  const ordenes = fila.pendientes.map((item) => ({
    id: item.clave,
    datos: { pagoId, tecnico: fila.tecnico, concepto: item.concepto, monto: tarifas[item.concepto] || 0, dia: item.dia, codigo: String(item.orden.codigo || '') },
  }));
  // Las filas de VN y TA que entran en el pago se marcan con él (así la oficina ve que ya se pagaron y no las cambia).
  const registrosMarcados = fila.pendientes.filter((item) => item.registro).map((item) => ({ id: item.registro.id, datos: { pagoId, pagadoEn: ahora } }));
  // La revisión de cada orden (el id es el mismo): deja de estar pendiente de pago y guarda con qué pago se pagó. Las reglas solo lo permiten en el mismo lote que crea el pago.
  const revisiones = fila.pendientes.map((item) => ({ id: item.clave, datos: { pendientePago: false, pagoId } }));
  return { pagoId, pago, ordenes, revisiones, registros: registrosMarcados, adelantos: partes, ajustes, descuentosLibres: libres, adicionales };
}

// El desglose de lo que se paga, una fila por concepto con órdenes: [{ id, nombre, cantidad, precio, subtotal }] en dólares (los bolívares los pone la pantalla con la tasa).
export const desglosePorConcepto = (cantidades, tarifas) => CONCEPTOS_PAGO
  .filter(({ id }) => (cantidades?.[id] || 0) > 0)
  .map(({ id, nombre }) => ({ id, nombre, cantidad: cantidades[id], precio: tarifas[id] || 0, subtotal: redondear(cantidades[id] * (tarifas[id] || 0)) }));

// --- Bolívares (tasa BCV del dólar) ---

// La respuesta de la API (ve.dolarapi.com/v1/dolares/oficial) → { tasa, fecha } o null si no trae una tasa usable.
export function parseTasaDolar(json) {
  const tasa = Number(json?.promedio ?? json?.venta);
  if (!(tasa > 0)) return null;
  const fecha = Date.parse(json?.fechaActualizacion);
  return { tasa: redondear(tasa), fecha: Number.isFinite(fecha) ? fecha : null };
}

// Dólares → bolívares con la tasa dada (null si no hay tasa).
export const aBs = (usd, tasa) => (tasa > 0 ? redondear((Number(usd) || 0) * tasa) : null);

// "113.980,00 Bs" (con espacio sin salto); "—" si no hay monto.
export const bolivares = (valor) => (valor == null ? '-' : `${valor.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${String.fromCharCode(160)}Bs`);

// --- Textos ---

// Con espacio sin salto: "109,00 $" no se parte en dos líneas en las tablas de los PDF y Word.
export const dolares = (valor) => `${(Number(valor) || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${String.fromCharCode(160)}$`;

const COLUMNAS_GRUPOS = [{ titulo: 'Instalaciones', derecha: true }, { titulo: 'Averías', derecha: true }, { titulo: 'Val. NAP', derecha: true }, { titulo: 'Trab. adicional', derecha: true }];
const celdasGrupos = (cantidades) => { const g = gruposDelReporte(cantidades); return [g.instalaciones, g.averias, g.validacionesNap, g.adicionales].map(String); };

export const columnasPagosTecnico = () => [{ titulo: 'Técnico' }, { titulo: 'Órdenes', derecha: true }, ...COLUMNAS_GRUPOS, { titulo: 'Total órdenes', derecha: true }, { titulo: 'Bonos y adicionales', derecha: true }, { titulo: 'Descuentos', derecha: true }, { titulo: 'Total por pagar', derecha: true }, { titulo: 'En Bs', derecha: true }];
export const filaPagoTecnico = (f, tasa = null) => [f.tecnico, String(f.pendientes.length), ...celdasGrupos(f.cantidades), dolares(f.total), dolares(f.bonos || 0), dolares(f.descuento || 0), dolares(f.neto ?? f.total), bolivares(aBs(f.neto ?? f.total, tasa))];

// Cómo se nombra el trabajo de una orden pagada: instalación, validación de NAP, trabajo adicional o avería (todo lo demás es avería).
export const grupoDePago = (concepto) => ({ INSTALACION: 'Instalación', VALIDACION_NAP: 'Validación de NAP', TRABAJO_ADICIONAL: 'Trabajo adicional' })[concepto] || 'Avería';

// { ordenes, monto } de varios técnicos de totalesPagados.
export const sumaPagado = (lista) => ({ ordenes: lista.reduce((s, v) => s + v.ordenes, 0), monto: redondear(lista.reduce((s, v) => s + v.total, 0)), bs: redondear(lista.reduce((s, v) => s + (v.bs || 0), 0)) });

// Lo ya pagado en el periodo, por técnico: { [técnico]: { ordenes, total, bs } } a partir de los documentos de ordenesPagadas. `tasaDe(pagoId)` da la tasa
// con que se hizo cada pago (los bolívares de un pago no cambian con la tasa de hoy).
export function totalesPagados(pagadas, tasaDe = () => null) {
  const por = {};
  for (const p of pagadas) {
    por[p.tecnico] ??= { ordenes: 0, total: 0, bs: 0 };
    por[p.tecnico].ordenes += 1;
    por[p.tecnico].total = redondear(por[p.tecnico].total + (Number(p.monto) || 0));
    por[p.tecnico].bs = redondear(por[p.tecnico].bs + (aBs(p.monto, tasaDe(p.pagoId)) || 0));
  }
  return por;
}

export const NOTA_PAGOS = 'Se paga lo que el Registro de estadísticas cuenta como pagado a técnico: instalaciones finalizadas y visitas o averías exoneradas o cobradas (low signal siempre); los recableados llevan su propia tarifa. Las validaciones de NAP y los trabajos adicionales salen del registro de VN y TA: se le pagan al técnico que apoyó, y si no tienen técnico no se pagan. La garantía, las canceladas, las órdenes sin cobro registrado y lo escalado a infraestructura no entran. Cada orden se paga una sola vez.';

// `yaPagado`: { ordenes, monto } de lo que ya se pagó en el periodo.
export function cifrasPagos(filas, yaPagado, tasa = null) {
  const conPendientes = filas.filter(tienePorPagar);
  const ordenesPendientes = conPendientes.reduce((s, f) => s + f.pendientes.length, 0);
  return [
    { etiqueta: 'Total a pagar', valor: dolares(totalPendiente(filas)), detalle: tasa > 0 ? bolivares(aBs(totalPendiente(filas), tasa)) : 'con las tarifas de hoy' },
    { etiqueta: 'Técnicos por pagar', valor: conPendientes.length, detalle: `${textoOrdenes(ordenesPendientes)} por pagar`, renglones: [['Técnicos por pagar', conPendientes.length], ['Órdenes por pagar', ordenesPendientes]] },
    { etiqueta: 'Pagado', valor: dolares(yaPagado.monto), detalle: yaPagado.bs > 0 ? bolivares(yaPagado.bs) : `${textoOrdenes(yaPagado.ordenes)} del periodo` },
  ];
}

export const columnasPagosRegistrados = () => [{ titulo: 'Fecha' }, { titulo: 'Técnico' }, { titulo: 'Periodo' }, { titulo: 'Órdenes', derecha: true }, { titulo: 'Total', derecha: true }, { titulo: 'Bonos y adicionales', derecha: true }, { titulo: 'Descuentos', derecha: true }, { titulo: 'Neto', derecha: true }, { titulo: 'En Bs', derecha: true }, { titulo: 'Pago' }, { titulo: 'Estado' }, { titulo: 'Nota' }];

// "Pago móvil · Ref. 1234 · 21/10/2026 3:45 p. m. · Bs" ('—' en los pagos de antes, que no guardaron estos datos).
export function textoDatosPago(p) {
  if (!p?.forma) return '-';
  const hora = new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(Number(p.pagadoEn) || Number(p.creadoEn))).replace(',', '').replace(/\s+/g, ' ');
  return [p.forma, p.banco, p.referencia && `Ref. ${p.referencia}`, hora, p.moneda === MONEDA_BS ? 'Bs' : '$'].filter(Boolean).join(' · ');
}
// `tasaHoy`: se usa solo si el pago no guardó la tasa de su momento (pagos hechos antes de mostrar bolívares).
export const filaPagoRegistrado = (p, tasaHoy = null) => [
  diaDe(Number(p.creadoEn)).split('-').reverse().join('/'), p.tecnico, `${p.desde.split('-').reverse().join('/')} – ${p.hasta.split('-').reverse().join('/')}`,
  String(p.cantidadOrdenes), dolares(p.total), dolares(p.bonos || 0), dolares(p.descuento || 0), dolares(p.neto ?? p.total), bolivares(aBs(p.neto ?? p.total, p.tasa > 0 ? p.tasa : tasaHoy)), textoDatosPago(p), p.anulado ? 'Anulado' : 'Pagado', p.nota || '',
];
// Los pagos hechos (no anulados primero) en el periodo.
export const pagosDelPeriodo = (pagos, rango) => pagos.filter((p) => enRango(diaDe(Number(p.creadoEn)), rango)).sort((a, b) => Number(b.creadoEn) - Number(a.creadoEn));

// --- Resumen de lo pagado ---

// Lo que se pagó en el periodo (los pagos registrados ese día y no anulados), en total y por técnico:
// { total, ordenes, pagos, porTecnico: [{ tecnico, pagos, ordenes, total, cantidades, ultimo }] } de más a menos pagado.
// `tasa`: la de hoy, para los pagos que no guardaron la suya. Cada pago convierte a bolívares con la tasa de su momento.
export function resumenPagado(pagos, rango, { tecnico, tasa = null } = {}) {
  const vigentes = pagosDelPeriodo(pagos, rango).filter((p) => !p.anulado && (!tecnico || String(p.tecnico).toUpperCase() === tecnico.toUpperCase()));
  const mapa = new Map();
  for (const p of vigentes) {
    if (!mapa.has(p.tecnico)) mapa.set(p.tecnico, { tecnico: p.tecnico, pagos: 0, ordenes: 0, total: 0, bonos: 0, descuento: 0, neto: 0, cantidades: vacio(), ultimo: 0, bs: 0 });
    const f = mapa.get(p.tecnico);
    // Las órdenes a las que se les anuló el pago ya no cuentan como pagadas (el pago conserva su registro original).
    const anuladas = totalAnuladoDelPago(p);
    f.pagos += 1;
    f.ordenes += (Number(p.cantidadOrdenes) || 0) - anuladas.ordenes;
    f.total = redondear(f.total + (Number(p.total) || 0) - anuladas.total);
    f.bonos = redondear(f.bonos + (Number(p.bonos) || 0));
    f.descuento = redondear(f.descuento + (Number(p.descuento) || 0));
    f.neto = redondear(f.neto + (Number(p.neto ?? p.total) || 0) - anuladas.total);
    f.bs = redondear(f.bs + (aBs((Number(p.neto ?? p.total) || 0) - anuladas.total, p.tasa > 0 ? p.tasa : tasa) || 0));
    for (const { id } of CONCEPTOS_PAGO) f.cantidades[id] += Number(p.cantidades?.[id]) || 0;
    f.cantidades.AVERIA += Number(p.cantidades?.VISITA) || 0;
    for (const a of anulacionesDeOrdenes(p)) if (f.cantidades[a.concepto === 'VISITA' ? 'AVERIA' : a.concepto] !== undefined) f.cantidades[a.concepto === 'VISITA' ? 'AVERIA' : a.concepto] -= 1;
    f.ultimo = Math.max(f.ultimo, Number(p.creadoEn) || 0);
  }
  const porTecnico = [...mapa.values()].sort((a, b) => b.total - a.total || a.tecnico.localeCompare(b.tecnico));
  return { total: redondear(porTecnico.reduce((s, f) => s + f.total, 0)), neto: redondear(porTecnico.reduce((s, f) => s + f.neto, 0)), bs: redondear(porTecnico.reduce((s, f) => s + f.bs, 0)), ordenes: porTecnico.reduce((s, f) => s + f.ordenes, 0), pagos: vigentes.length, porTecnico };
}

export const cifrasResumenPagado = (r) => [
  { etiqueta: 'Total pagado', valor: dolares(r.neto), detalle: r.bs > 0 ? bolivares(r.bs) : `${r.pagos} ${r.pagos === 1 ? 'pago' : 'pagos'} en el periodo` },
  { etiqueta: 'Órdenes pagadas', valor: r.ordenes },
  { etiqueta: 'Técnicos pagados', valor: r.porTecnico.length },
];

// En el reporte de lo pagado hay cuatro grupos: instalaciones, averías, validaciones de NAP y trabajos adicionales. Todo lo demás (visitas, mudanzas,
// recableados, low signal y cambios de equipo) cuenta como avería.
const GRUPO_PROPIO = ['INSTALACION', 'VALIDACION_NAP', 'TRABAJO_ADICIONAL'];
export const gruposDelReporte = (cantidades) => ({
  instalaciones: Number(cantidades?.INSTALACION) || 0,
  averias: CONCEPTOS_PAGO.filter(({ id }) => !GRUPO_PROPIO.includes(id)).reduce((suma, { id }) => suma + (Number(cantidades?.[id]) || 0), 0),
  validacionesNap: Number(cantidades?.VALIDACION_NAP) || 0,
  adicionales: Number(cantidades?.TRABAJO_ADICIONAL) || 0,
});

// "6 instalaciones · 18 averías · 2 validaciones de NAP · 1 trabajo adicional" (solo los grupos que tienen órdenes).
export function textoGrupos(cantidades) {
  const { instalaciones, averias, validacionesNap, adicionales } = gruposDelReporte(cantidades);
  const texto = (n, uno, varios) => n > 0 && `${n} ${n === 1 ? uno : varios}`;
  return [texto(instalaciones, 'instalación', 'instalaciones'), texto(averias, 'avería', 'averías'), texto(validacionesNap, 'validación de NAP', 'validaciones de NAP'), texto(adicionales, 'trabajo adicional', 'trabajos adicionales')].filter(Boolean).join(' · ');
}

export const columnasResumenPagado = () => [{ titulo: 'Técnico' }, { titulo: 'Órdenes pagadas', derecha: true }, ...COLUMNAS_GRUPOS, { titulo: 'Total órdenes', derecha: true }, { titulo: 'Bonos y adicionales', derecha: true }, { titulo: 'Descuentos', derecha: true }, { titulo: 'Neto pagado', derecha: true }, { titulo: 'Total en Bs', derecha: true }];
export const filaResumenPagado = (f) => [f.tecnico, String(f.ordenes), ...celdasGrupos(f.cantidades), dolares(f.total), dolares(f.bonos || 0), dolares(f.descuento || 0), dolares(f.neto ?? f.total), bolivares(f.bs || null)];

// "Se pagó 245,00 $ por 15 órdenes a REINEL BRAVO".
export const frasePagado = (f) => `Se pagó ${dolares(f.neto ?? f.total)} por ${textoOrdenes(f.ordenes)} a ${legible(f.tecnico)}`;

// --- Aviso al técnico (push) ---

const textoReferencia = (forma, referencia, banco) => [forma, banco, referencia && `Ref. ${referencia}`].filter(Boolean).join(' · ');

// El aviso de un pago registrado: { title, body } para la notificación del técnico.
export function avisoDePago(pago) {
  const monto = pago.moneda === MONEDA_BS && pago.montoPagado > 0 ? `${bolivares(pago.montoPagado)} (${dolares(pago.neto)})` : dolares(pago.neto ?? pago.total);
  const descuento = pago.descuento > 0 ? ` Se descontaron ${dolares(pago.descuento)} de adelantos y descuentos.` : '';
  return {
    title: 'Pago recibido',
    body: `Se te registró un pago de ${monto} por ${pago.cantidadOrdenes > 0 ? `${textoOrdenes(pago.cantidadOrdenes)}: ${textoGrupos(pago.cantidades) || 'sin detalle'}` : 'pagos adicionales'}.${(pago.adicionales ?? []).length > 0 ? ` Incluye: ${pago.adicionales.map(textoAdicional).join(', ')}.` : ''}${descuento}${pago.forma ? ` ${textoReferencia(pago.forma, pago.referencia, pago.banco)}.` : ''}`,
  };
}

// El aviso de un pago anulado (solo si al registrarlo se le había avisado al técnico).
export const avisoDeAnulacion = (pago) => ({
  title: 'Pago anulado',
  body: `Se anuló el pago de ${pago.moneda === MONEDA_BS && pago.montoPagado > 0 ? bolivares(pago.montoPagado) : dolares(pago.neto ?? pago.total)} (${textoOrdenes(pago.cantidadOrdenes)}). Esas órdenes vuelven a estar por pagar.`,
});

// --- Anular el pago de una sola orden ---

export const MAX_MOTIVO_ANULACION = 300;

// El motivo de anular el pago de una orden: obligatorio; el técnico lo ve.
export function parseMotivoAnulacion(raw) {
  const texto = String(raw ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
  if (!texto) return { error: 'Escribe el motivo: el técnico lo verá.' };
  if (texto.length > MAX_MOTIVO_ANULACION) return { error: `El motivo es demasiado largo (máximo ${MAX_MOTIVO_ANULACION} caracteres).` };
  return { valor: texto };
}

// Las órdenes de un pago a las que se les anuló el pago (cada una con su motivo, quién y cuándo).
export const anulacionesDeOrdenes = (pago) => (Array.isArray(pago?.anulacionesOrden) ? pago.anulacionesOrden : []);
export const ordenAnuladaEnPago = (pago, id) => anulacionesDeOrdenes(pago).some((a) => a.id === id);

// Lo que se escribe en el pago al anular el pago de una de sus órdenes: { cambios: { ultimaOrdenAnulada, anulacionesOrden }, anulacion } o { error }. `orden`: el documento de ordenesPagadas ({ id, concepto, monto, codigo }).
// Los totales del pago no se tocan (es el registro de lo que se pagó); las pantallas descuentan lo anulado.
export function armarAnulacionDeOrden(pago, orden, motivo, { por, ahora }) {
  if (!pago || pago.anulado) return { error: 'Este pago ya está anulado.' };
  if (!orden?.id || orden.pagoId !== pago.id) return { error: 'Esta orden no pertenece a este pago.' };
  if (ordenAnuladaEnPago(pago, orden.id)) return { error: 'El pago de esta orden ya está anulado.' };
  const m = parseMotivoAnulacion(motivo);
  if (m.error) return { error: m.error, campo: 'motivo' };
  const anulacion = { id: String(orden.id), codigo: String(orden.codigo || '').slice(0, 40), concepto: String(orden.concepto || '').slice(0, 30), monto: Number(orden.monto) || 0, motivo: m.valor, por, en: ahora };
  return {
    anulacion,
    cambios: { ultimaOrdenAnulada: anulacion.id, anulacionesOrden: [...anulacionesDeOrdenes(pago), anulacion] },
  };
}

// Lo que se anuló de un pago: cuántas órdenes y cuántos dólares.
export const totalAnuladoDelPago = (pago) => {
  const lista = anulacionesDeOrdenes(pago);
  return { ordenes: lista.length, total: redondear(lista.reduce((s, a) => s + (Number(a.monto) || 0), 0)) };
};

// El aviso que recibe el técnico (push y campana) con el motivo.
export const avisoDeAnulacionDeOrden = (a) => ({
  title: 'Pago de una orden anulado',
  body: `${a.codigo || 'Una orden'}: se anuló el pago de esta orden (${dolares(a.monto)}). Motivo: ${a.motivo}. La orden vuelve a estar por pagar.`,
});

// El aviso de un descuento o un bono por una garantía de otro técnico (solo se avisa al aprobar la garantía).
export const avisoDeAjuste = (a) => (a.tipo === 'BONO'
  ? { title: 'Pago por garantía', body: `Se te suman ${dolares(a.monto)} por la garantía ${a.codigo || 's/c'} de la orden ${a.codigoOrigen || 's/c'} (de ${legible(a.de)}). Entran en tu próximo pago.` }
  : { title: 'Descuento por garantía', body: `Se te descuentan ${dolares(a.monto)} de la orden ${a.codigoOrigen || 's/c'} por la garantía ${a.codigo || 's/c'} (hecha por ${legible(a.a)}). Se restan de tu próximo pago.` });

// El aviso de un pago adicional registrado.
export const avisoDeAdicional = (a) => ({
  title: 'Pago adicional',
  body: `Se te suman ${dolares(a.monto)} por ${textoAdicional(a)}${a.nota ? ` (${a.nota})` : ''}. Entran en tu próximo pago.`,
});

// El aviso de un adelanto registrado.
export const avisoDeAdelanto = (adelanto) => ({
  title: 'Adelanto registrado',
  body: `Se te registró un adelanto de ${dolares(adelanto.monto)} (${textoReferencia(adelanto.forma, adelanto.referencia, adelanto.banco)}). Se descontará de tu próximo pago.`,
});

// El aviso de un descuento con motivo que se le puso al técnico.
export const avisoDeDescuento = (d) => {
  if (Number(d.cuotas) > 1) return { title: 'Descuento programado', body: `Se te programó un descuento de ${dolares(d.totalPlan)} en ${d.cuotas} cuotas, desde el ${fechaCorta(d.desde)}. Motivo: ${d.motivo}. Cada cuota se resta del primer pago que se te haga desde su fecha.` };
  if (d.desde && d.desde > diaDe(Number(d.creadoEn) || Date.now())) return { title: 'Descuento programado', body: `Se te programó un descuento de ${dolares(d.monto)}, desde el ${fechaCorta(d.desde)}. Motivo: ${d.motivo}. Se resta del primer pago que se te haga desde esa fecha.` };
  return { title: 'Descuento registrado', body: `Se te registró un descuento de ${dolares(d.monto)}. Motivo: ${d.motivo}. Se resta de tu próximo pago.` };
};

// --- Adelantos en la pantalla y en los reportes ---

// "Por descontar" / "Descontado en parte (20,00 $)" / "Descontado" / "Anulado".
export function estadoDeAdelanto(a) {
  if (a.anulado) return 'Anulado';
  const aplicado = Number(a.aplicado) || 0;
  if (aplicado <= 0) return 'Por descontar';
  return aplicado >= Number(a.monto) ? 'Descontado' : `Descontado en parte (${dolares(aplicado)})`;
}

// Los adelantos dados en el periodo (por el día de la fecha y hora que se escribió), del más reciente al más viejo; del técnico elegido si se pasa.
export const adelantosDelPeriodo = (adelantos, rango, { tecnico } = {}) => adelantos
  .filter((a) => enRango(diaDe(Number(a.pagadoEn) || Number(a.creadoEn)), rango) && (!tecnico || String(a.tecnico).toUpperCase() === tecnico.toUpperCase()))
  .sort((a, b) => (Number(b.pagadoEn) || 0) - (Number(a.pagadoEn) || 0));

const fechaHoraLegiblePago = (marca) => new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(marca)).replace(',', '').replace(/\s+/g, ' ');
export const columnasAdelantos = () => [{ titulo: 'Fecha y hora' }, { titulo: 'Técnico' }, { titulo: 'Monto', derecha: true }, { titulo: 'Forma' }, { titulo: 'Banco' }, { titulo: 'Referencia' }, { titulo: 'Estado' }, { titulo: 'Nota' }];
export const filaAdelanto = (a) => [fechaHoraLegiblePago(Number(a.pagadoEn) || Number(a.creadoEn)), a.tecnico, dolares(a.monto), a.forma || '', a.banco || '', a.referencia || '', estadoDeAdelanto(a), a.nota || ''];
export { fechaHoraLegiblePago };

// Los descuentos con motivo puestos en el periodo (por el día en que se registraron), del más reciente al más viejo; del técnico elegido si se pasa.
export const descuentosDelPeriodo = (descuentos, rango, { tecnico } = {}) => descuentos
  .filter((d) => enRango(diaDe(Number(d.creadoEn)), rango) && (!tecnico || String(d.tecnico).toUpperCase() === tecnico.toUpperCase()))
  .sort((a, b) => (Number(b.creadoEn) || 0) - (Number(a.creadoEn) || 0));
// "Por descontar" / "Descontado en parte (20,00 $)" / "Descontado" / "Anulado": igual que un adelanto.
// Uno programado dice desde cuándo entra: "Programado (desde el 05/11/2026)".
export const estadoDeDescuento = (d, hoy = diaDe(Date.now())) => (estaProgramado(d, hoy) ? `Programado (desde el ${fechaCorta(d.desde)})` : estadoDeAdelanto(d));
export const columnasDescuentos = () => [{ titulo: 'Fecha y hora' }, { titulo: 'Técnico' }, { titulo: 'Monto', derecha: true }, { titulo: 'Aplica desde' }, { titulo: 'Motivo' }, { titulo: 'Registrado por' }, { titulo: 'Estado' }];
export const filaDescuento = (d) => [fechaHoraLegiblePago(Number(d.creadoEn)), d.tecnico, dolares(d.monto), d.desde ? fechaCorta(d.desde) : '', [d.motivo || '', textoCuota(d) && `(${textoCuota(d)})`].filter(Boolean).join(' '), d.por || '', estadoDeDescuento(d)];

// --- Las órdenes agrupadas como en los reportes ---

// Los grupos del reporte, en su orden: instalaciones, averías (todo lo demás), validaciones de NAP y trabajos adicionales.
export const GRUPOS_ORDENES = [
  { id: 'instalaciones', titulo: 'Instalaciones' },
  { id: 'averias', titulo: 'Averías' },
  { id: 'validacionesNap', titulo: 'Validaciones de NAP' },
  { id: 'adicionales', titulo: 'Trabajos adicionales' },
];
export const grupoDeConcepto = (concepto) => (concepto === 'INSTALACION' ? 'instalaciones' : concepto === 'VALIDACION_NAP' ? 'validacionesNap' : concepto === 'TRABAJO_ADICIONAL' ? 'adicionales' : 'averias');

// Las órdenes de un pago en los grupos del reporte, solo los que tienen órdenes y cada uno de la más antigua a la más nueva: [{ id, titulo, items }].
// `masNuevasPrimero`: cada grupo de la más nueva a la más antigua (y, el mismo día, el código mayor primero), como en Revisión.
export function agruparOrdenes(items, { masNuevasPrimero = false } = {}) {
  const ascendente = (a, b) => a.dia.localeCompare(b.dia) || String(a.orden.codigo).localeCompare(String(b.orden.codigo));
  const descendente = (a, b) => b.dia.localeCompare(a.dia) || String(b.orden.codigo).localeCompare(String(a.orden.codigo), 'es', { numeric: true });
  return GRUPOS_ORDENES
    .map((g) => ({ ...g, items: items.filter((i) => grupoDeConcepto(i.concepto) === g.id).sort(masNuevasPrimero ? descendente : ascendente) }))
    .filter((g) => g.items.length > 0);
}
