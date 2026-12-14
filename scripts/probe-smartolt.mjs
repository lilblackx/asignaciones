// Prueba la búsqueda de cliente en SmartOLT desde tu PC, con tu llave, sin pasar por
// el Worker ni por la app. Muestra cómo vienen los datos de la ONU, qué campos
// de la orden se llenarían y qué serial guardaría la orden para Almacén.
//
//   SMARTOLT_API_KEY=tu_llave node scripts/probe-smartolt.mjs 12345678
//
// (PowerShell:  $env:SMARTOLT_API_KEY="tu_llave"; node scripts/probe-smartolt.mjs 12345678)
// Sin la variable, la toma de cf-worker-tomodat/.dev.vars (línea SMARTOLT_API_KEY=...; ese archivo no se sube a git).
// Solo lee. La llave no se imprime. Ojo: la API de SmartOLT puede limitar por IP.
import { readFileSync } from 'node:fs';
import { buscarOnus } from '../cf-worker-tomodat/src/index.js';
import { camposDeOnu, serialUnico } from '../src/utils/clienteSmartolt.js';

const deDevVars = () => {
  try {
    const linea = readFileSync(new URL('../cf-worker-tomodat/.dev.vars', import.meta.url), 'utf8').split(/\r?\n/).find((l) => l.startsWith('SMARTOLT_API_KEY='));
    return linea ? linea.slice('SMARTOLT_API_KEY='.length).trim().replace(/^"|"$/g, '') : '';
  } catch { return ''; }
};

const cedula = process.argv[2];
const env = {
  SMARTOLT_API_KEY: process.env.SMARTOLT_API_KEY || deDevVars(),
  SMARTOLT_BASE_URL: process.env.SMARTOLT_BASE_URL || 'https://networkspeed.smartolt.com',
};
if (!env.SMARTOLT_API_KEY || !cedula) {
  console.error('Uso: SMARTOLT_API_KEY=... node scripts/probe-smartolt.mjs <cedula>  (o la llave en cf-worker-tomodat/.dev.vars)');
  process.exit(1);
}

try {
  const resultados = await buscarOnus(env, cedula);
  console.log(`ONU con la cédula ${cedula}: ${resultados.length}`);
  resultados.forEach((r, i) => console.log(`\n#${i + 1}`, r));
  if (resultados.length === 0) console.log('\nNo hubo coincidencias. Revisa cómo guarda SmartOLT el documento (nombre o ID externo).');
  else {
    console.log('\nSerial que guardaría la orden (lo que Almacén ve como "Serial a recibir"):');
    if (resultados.length === 1) console.log(`  ${camposDeOnu(resultados[0], cedula).serialSmartOlt || '(SmartOLT no trae serial)'}`);
    else console.log(`  la oficina elige una de las ${resultados.length} ONU en el formulario; si no elige, ${serialUnico(resultados) || 'ninguno'}`);
  }
} catch (err) {
  console.error('Error:', err.message);
  process.exit(1);
}
