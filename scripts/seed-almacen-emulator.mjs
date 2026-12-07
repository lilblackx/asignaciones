// Datos de prueba de la recepción de equipos en Almacén, solo en el emulador local. Requiere `npm run emulators` y haber corrido `npm run seed:emulator` (los usuarios). Uso: `npm run seed:almacen`.
// Para ver en local los casos de días anteriores, en .env.development.local: VITE_ALMACEN_DESDE=AAAA-MM-DD (una semana atrás o más). Se puede repetir: reemplaza lo que creó antes.
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { armarReciboEquipo, queSeEntrega } from '../src/utils/almacen.js';

initializeApp({ projectId: 'seguimientons-f2026' });
const db = getFirestore();
const base = db.collection('artifacts').doc('default-app-id').collection('public').doc('data');
const AHORA = Date.now();
const HORA = 3600 * 1000;
const fechaDe = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(new Date(ms));

// recibido: lo que Almacén ya marcó (sin eso queda pendiente). Van exoneradas, para que en Revisión solo las frene Almacén.
const CASOS = [
  { n: 1, codigo: 'AE901', nombre: 'Cambio de equipo', tecnico: 'GERARDO MOLERO', tipoVisita: 'CAMBIO_EQUIPO', hace: 2 * HORA, serial: 'HWTC1A2B3C4D', tipoEquipo: 'MRTV', retirado: 'MR', nota: 'Se llevó el equipo dañado' },
  { n: 2, codigo: 'AE902', nombre: 'Recableado con cambio de equipo', tecnico: 'REINEL BRAVO', tipoVisita: 'RECABLEADO_CAMBIO_EQUIPO', hace: 3 * HORA, serial: 'HWTC5E6F7A8B', tipoEquipo: 'MTV', retirado: 'MTV' },
  { n: 3, codigo: 'RE903', nombre: 'Retiro de equipos', tecnico: 'GERARDO MOLERO', tipoTrabajo: 'RETIRO EQUIPO', tipoVisita: 'RETIRO_EQUIPOS', hace: 5 * HORA, retirado: 'SM', nota: 'Retiró el equipo del cliente' },
  { n: 4, codigo: 'AE904', nombre: 'Cambio de hace 4 días', tecnico: 'REINEL BRAVO', tipoVisita: 'CAMBIO_EQUIPO', hace: 96 * HORA, serial: 'HWTC9C0D1E2F', tipoEquipo: 'MR' },
  { n: 5, codigo: 'AE905', nombre: 'Ya recibido', tecnico: 'GERARDO MOLERO', tipoVisita: 'CAMBIO_EQUIPO', hace: 6 * HORA, serial: 'HWTC3A4B5C6D', tipoEquipo: 'SM', retirado: 'MRTV', recibido: {} },
  { n: 6, codigo: 'RE906', nombre: 'Recibido con diferencia', tecnico: 'REINEL BRAVO', tipoTrabajo: 'RETIRO EQUIPO', tipoVisita: 'RETIRO_EQUIPOS', hace: 7 * HORA, retirado: 'MTV', recibido: { diferencia: true, motivo: 'Entregó el equipo sin el cargador' } },
  { n: 7, codigo: 'AE907', nombre: 'Cliente no devolvió', tecnico: 'GERARDO MOLERO', tipoVisita: 'CAMBIO_EQUIPO', hace: 8 * HORA, serial: 'HWTC7E8F9A0B', tipoEquipo: 'MR', retirado: 'MRTV', recibido: { resultado: 'NO_DEVOLVIO', razon: 'Dice que el equipo es suyo (lo compró)', motivo: 'Tiene la factura' } },
  { n: 8, codigo: 'AN908', nombre: 'Reconexión con cambio de equipo', tecnico: 'REINEL BRAVO', tipoVisita: 'RECONEXION_CAMBIO_EQUIPO', hace: 1 * HORA, serial: 'HWTC4D5E6F7A', tipoEquipo: 'MR', retirado: 'MR' },
  { n: 9, codigo: 'AD909', nombre: 'Reconexión ya recibida', tecnico: 'GERARDO MOLERO', tipoTrabajo: 'RECONEXIÓN', tipoVisita: 'CAMBIO_EQUIPO', hace: 4 * HORA, serial: 'HWTC8B9C0D1E', tipoEquipo: 'SM', retirado: 'SM', recibido: {} },
];

for (const caso of CASOS) {
  const id = `almacen-${caso.n}`;
  const en = AHORA - caso.hace;
  const orden = {
    id, codigo: caso.codigo, nombre: caso.nombre, cedula: `V-2100090${caso.n}`, telefono: '0414-5550142', direccion: 'Dirección de prueba (Almacén)', tecnico: caso.tecnico,
    tipoTrabajo: caso.tipoTrabajo || 'AVERÍA', falla: caso.tipoTrabajo ? '' : 'LOS', tipoVisita: caso.tipoVisita, estado: 'FINALIZADO', cobroTipo: 'EXONERADO', cobroBs: null,
    ...(caso.serial && { serialEquipo: caso.serial, tipoEquipoNuevo: caso.tipoEquipo }), ...(caso.retirado && { tipoEquipoRetirado: caso.retirado }), observacionTecnico: caso.nota || '', observacion: '',
    // El serial que el cliente tenía en SmartOLT al agendar la orden (Almacén lo muestra); AE904 queda sin él, para ver "Serial no registrado".
    ...(caso.codigo !== 'AE904' && { serialSmartOlt: `${['HWTC', 'TPLG', 'VSOL'][caso.n % 3]}${(0x10184360 + caso.n * 7919).toString(16).toUpperCase().padStart(8, '0')}` }),
    fecha: fechaDe(en).split('-').reverse().join('/'), createdAt: en - 3 * HORA, finalizadoEn: en, creadoPor: 'usuario',
  };
  await base.collection('tickets').doc(id).set(orden);
  await base.collection('recibosAlmacen').doc(id).delete();
  if (caso.recibido) {
    const r = armarReciboEquipo(orden, caso.recibido, { por: 'almacen', ahora: en + HORA / 2 });
    if (r.error) throw new Error(`${caso.codigo}: ${r.error}`);
    await base.collection('recibosAlmacen').doc(id).set(r.datos);
  }
  console.log(`OK  ${caso.codigo} ${caso.tecnico.padEnd(15)} ${queSeEntrega(orden).padEnd(30)} ${caso.recibido ? 'ya recibido' : 'pendiente'}`);
}

console.log('    almacen / Almacen1234 -> Almacén > Equipos (también en el menú del admin)');
process.exit(0);
