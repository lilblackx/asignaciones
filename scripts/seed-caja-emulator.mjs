// Datos de prueba de CAJA (el efectivo antes de Revisión), solo en el emulador local. Requiere `npm run emulators` y haber corrido `npm run seed:emulator` (los usuarios).
// Uso: `npm run seed:caja`. Corre después de seed-pagos-cliente-emulator.mjs (ese borra todos los pagos). Se puede repetir: reemplaza lo que creó antes.
// Para ver el módulo en local, en .env.development.local: VITE_CAJA_ACTIVA=si y VITE_CAJA_DESDE=AAAA-MM-DD (una semana atrás o más).
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { armarPagoRegistrado, parsePagoCliente } from '../src/utils/pagoCliente.js';
import { resumenDePago } from '../src/utils/pagoEnOrden.js';
import { armarRecibo, efectivoDe, textoEfectivo } from '../src/utils/caja.js';

initializeApp({ projectId: 'seguimientons-f2026' });
const db = getFirestore();
const base = db.collection('artifacts').doc('default-app-id').collection('public').doc('data');
const AHORA = Date.now();
const HORA = 3600 * 1000;
const DIA = 24 * HORA;
const fechaDe = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date(ms));

const parte = (forma, moneda, monto, extra = {}) => ({ forma, moneda, monto, banco: '', titular: '', cuentaEmpresa: '', referencia: '', ...extra });
const efectivo = (moneda, monto) => parte('Efectivo', moneda, monto);
const movil = (monto, referencia) => parte('Pago móvil', 'BS', monto, { banco: 'Banesco', referencia });

// cobro: lo que la oficina pidió cobrar. partes: cómo pagó el cliente. recibido: lo que Caja ya anotó (sin eso queda pendiente).
const CASOS = [
  { n: 1, codigo: 'AC901', nombre: 'Efectivo en dólares', tecnico: 'GERARDO MOLERO', cobro: [10, 'USD'], partes: [efectivo('USD', '10')], hace: 2 * HORA },
  { n: 2, codigo: 'AC902', nombre: 'Efectivo en bolívares', tecnico: 'REINEL BRAVO', cobro: [5696, 'BS'], partes: [efectivo('BS', '5696')], hace: 3 * HORA },
  { n: 3, codigo: 'AC903', nombre: 'Pago mixto (móvil y efectivo)', tecnico: 'GERARDO MOLERO', cobro: [10, 'USD'], partes: [movil('3000', '903001'), efectivo('USD', '5')], hace: 4 * HORA, nota: 'Pagó una parte por pago móvil' },
  { n: 4, codigo: 'AC904', nombre: 'Registrado por la oficina', tecnico: 'REINEL BRAVO', cobro: [20, 'USD'], partes: [efectivo('USD', '20')], hace: 5 * HORA, oficina: true, nota: 'El técnico no pudo registrarlo' },
  { n: 5, codigo: 'AC905', nombre: 'Ya recibido completo', tecnico: 'GERARDO MOLERO', cobro: [15, 'USD'], partes: [efectivo('USD', '15')], hace: 6 * HORA, recibido: { usd: '15,00' } },
  { n: 6, codigo: 'AC906', nombre: 'Recibido con diferencia', tecnico: 'REINEL BRAVO', cobro: [25, 'USD'], partes: [efectivo('USD', '25')], hace: 7 * HORA, recibido: { usd: '20,00', motivo: 'Entregó 20 $; trae el resto mañana' } },
  { n: 7, codigo: 'AC907', nombre: 'Pago móvil (no pasa por Caja)', tecnico: 'GERARDO MOLERO', cobro: [5696, 'BS'], partes: [movil('5696', '907001')], hace: 8 * HORA },
  { n: 8, codigo: 'AC908', nombre: 'Efectivo de hace 4 días', tecnico: 'REINEL BRAVO', cobro: [30, 'USD'], partes: [efectivo('USD', '30')], hace: 4 * DIA },
];

for (const caso of CASOS) {
  const id = `caja-${caso.n}`;
  const en = AHORA - caso.hace;
  const [monto, moneda] = caso.cobro;
  const orden = {
    id, codigo: caso.codigo, nombre: caso.nombre, cedula: `V-2000090${caso.n}`, telefono: '0414-5550142', direccion: 'Dirección de prueba (Caja)',
    tecnico: caso.tecnico, tipoTrabajo: 'AVERÍA', falla: 'LOS', tipoVisita: '', estado: 'FINALIZADO', cobroBs: String(monto), cobroMoneda: moneda, cobroTipo: 'OTRO',
    fecha: fechaDe(en).split('-').reverse().join('/'), createdAt: en - 3 * HORA, finalizadoEn: en - 10 * 60 * 1000, creadoPor: 'usuario', observacion: '',
  };
  // El cliente pagó 10 minutos antes de registrarse (en hora de Caracas, para que nunca quede en el futuro).
  const pagado = en - 10 * 60 * 1000;
  const hora = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Caracas', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(pagado));
  const fechas = caso.partes.map((p) => ({ ...p, fecha: fechaDe(pagado), hora }));
  const leido = parsePagoCliente(fechas.length > 1 ? { pagos: fechas, nota: caso.nota || '' } : { ...fechas[0], nota: caso.nota || '' }, { cobro: { monto, moneda }, ahora: en });
  if (leido.error) throw new Error(`${caso.codigo}: ${leido.error}`);
  const documento = armarPagoRegistrado(orden, leido.valor, { por: caso.oficina ? 'admin' : caso.tecnico === 'GERARDO MOLERO' ? 'tecnico1' : 'tecnico2', ahora: en, aNombreDelTecnico: Boolean(caso.oficina) });

  await base.collection('pagosOrdenes').doc(id).set(documento);
  await base.collection('tickets').doc(id).set({ ...orden, pagoCliente: resumenDePago(documento) });
  await base.collection('cajaRecibos').doc(id).delete();
  if (caso.recibido) {
    const r = armarRecibo(documento, caso.recibido, { por: 'caja', ahora: en + HORA / 2 });
    if (r.error) throw new Error(`${caso.codigo}: ${r.error}`);
    await base.collection('cajaRecibos').doc(id).set(r.datos);
  }
  const queda = !efectivoDe(documento) ? 'no pasa por Caja' : caso.recibido ? 'ya recibido' : `pendiente: ${textoEfectivo(efectivoDe(documento))}`;
  console.log(`OK  ${caso.codigo} ${caso.tecnico.padEnd(15)} ${queda}`);
}
await base.collection('config').doc('caja').delete();

console.log('    caja / Caja1234 -> módulo Caja (también está en el menú del admin)');
process.exit(0);
