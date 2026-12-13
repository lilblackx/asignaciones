// Borrador de las Novedades antes de desplegar: qué commits desde lo publicado todavía no dicen qué cambió para el administrador.
//   npm run novedades                     lista los commits desde la versión publicada (el commit de /version.json) según tengan o no texto
//   npm run novedades -- --desde abc1234  lo mismo, desde ese commit
//   npm run novedades -- --aplicar        agrega a novedades-redactadas.json una entrada con "REDACTAR" por cada commit probablemente visible sin texto
// El texto lo redactas tú (o Claude) y lo apruebas antes de desplegar: aquí solo se arma la lista y el esqueleto. `[]` en lugar de un texto dice "este commit no es una novedad".
// Mientras quede un "REDACTAR" en novedades-redactadas.json, `npm run desplegar -- --ejecutar` no despliega y la prueba de novedades falla.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { moduloDe, novedadesDeCommit, partirTexto } from '../src/utils/novedades.js';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ARCHIVO = join(RAIZ, 'novedades-redactadas.json');
export const MARCA_PENDIENTE = 'REDACTAR';

// Lo que no llega a la pantalla de nadie: herramientas, pruebas, documentación, la propia lista de novedades.
const INTERNO = /^(scripts\/|docs\/|\.github\/|\.claude\/|anti-slop\/|respaldos\/|README|DESIGN|novedades-redactadas\.json$|package(-lock)?\.json$|eslint\.config|\.nvmrc|\.gitignore)/;
// Lo que sí se ve: pantallas, avisos, estilos, la entrada de la app.
const VISIBLE = /^(src\/(components|hooks|styles)\/|src\/(App|Root|main)\.jsx$|src\/(index|App)\.css$|src\/sw\.js$|public\/|index\.html$)/;

// 'interno' (nadie lo ve), 'probable' (toca pantallas) o 'dudoso' (lógica, Worker, reglas o funciones: puede cambiar lo que ve alguien).
export function tipoDeCommit(archivos) {
  const lista = archivos.map((a) => a.replace(/\\/g, '/')).filter(Boolean);
  if (lista.every((a) => INTERNO.test(a))) return 'interno';
  return lista.some((a) => VISIBLE.test(a)) ? 'probable' : 'dudoso';
}

// El resumen de un commit: ya tiene texto, está marcado como "no es novedad" (`[]`), o falta decidir (con su tipo).
export function estadoDeCommit({ h, mensaje, archivos }, redactadas = {}) {
  const clave = Object.keys(redactadas).find((k) => k && (h.startsWith(k) || k.startsWith(h)));
  if (clave && Array.isArray(redactadas[clave]) && redactadas[clave].length === 0) return { estado: 'descartado' };
  if (novedadesDeCommit(mensaje, clave ? redactadas[clave] : null).length) return { estado: 'listo' };
  return { estado: 'falta', tipo: tipoDeCommit(archivos) };
}

// El asunto de un commit para reconocerlo: su primera frase, corta.
export function asuntoDe(mensaje, largo = 90) {
  const { titulo } = partirTexto(String(mensaje || '').split(/\r?\n/)[0]);
  return titulo.length > largo ? `${titulo.slice(0, largo - 1).trimEnd()}…` : titulo;
}

export const esqueleto = (commit) => ({ modulo: moduloDe(asuntoDe(commit.mensaje, 200)), titulo: `${MARCA_PENDIENTE}: ${asuntoDe(commit.mensaje, 60)}`, detalle: MARCA_PENDIENTE });

// El texto de novedades-redactadas.json con las entradas nuevas agregadas al final, sin tocar el resto (cada entrada va en su línea, con el fin de línea del archivo).
export function agregarEntradas(texto, entradas) {
  const nuevas = Object.entries(entradas);
  if (!nuevas.length) return texto;
  const fin = texto.includes('\r\n') ? '\r\n' : '\n';
  const cierre = texto.lastIndexOf('}');
  const cuerpo = texto.slice(0, cierre).trimEnd();
  const lineas = nuevas.map(([h, n]) => `  ${JSON.stringify(h)}: ${JSON.stringify(n).replace(/^\{/, '{ ').replace(/\}$/, ' }').replace(/","/g, '", "').replace(/":"/g, '": "')}`);
  return `${cuerpo}${cuerpo.endsWith('{') ? '' : ','}${fin}${lineas.join(`,${fin}`)}${fin}${texto.slice(cierre)}`;
}

export const hayMarcasPendientes = (texto) => texto.includes(MARCA_PENDIENTE);

const git = (...args) => execFileSync('git', args, { cwd: RAIZ, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 50 * 1024 * 1024 }).toString('utf8').trim();

// Los commits desde `base` (sin incluirlo), del más nuevo al más viejo: [{ h, f, mensaje, archivos }]. Sin base, los últimos 30.
export function commitsDesde(base) {
  const salida = git('log', ...(base ? [`${base}..HEAD`] : ['-30']), '--no-merges', '--format=%h%x1f%cI%x1f%B%x1e');
  return salida.split('\x1e').map((r) => r.trim()).filter(Boolean).map((r) => {
    const [h, f, mensaje] = r.split('\x1f');
    return { h, f, mensaje: (mensaje || '').trim(), archivos: git('diff-tree', '--no-commit-id', '--name-only', '-r', '--root', h).split('\n').filter(Boolean) };
  });
}

export function leerRedactadas() {
  try { return JSON.parse(readFileSync(ARCHIVO, 'utf8')); } catch { return {}; }
}

export async function commitPublicadoAhora() {
  const res = await fetch(`https://seguimientons-f2026.web.app/version.json?t=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } });
  if (!res.ok) throw new Error(`/version.json respondió ${res.status}`);
  return String((await res.json()).v || '').split('-').slice(1).join('-');
}

// Agrupa los commits según lo que falta decidir.
export function clasificarCommits(commits, redactadas) {
  const grupos = { listo: [], descartado: [], probable: [], dudoso: [], interno: [] };
  for (const c of commits) {
    const e = estadoDeCommit(c, redactadas);
    grupos[e.estado === 'falta' ? e.tipo : e.estado].push(c);
  }
  return grupos;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const desde = args.includes('--desde') ? args[args.indexOf('--desde') + 1] : await commitPublicadoAhora();
  const redactadas = leerRedactadas();
  const commits = commitsDesde(desde);
  const g = clasificarCommits(commits, redactadas);
  const linea = (c) => console.log(`   ${c.h}  ${asuntoDe(c.mensaje)}`);
  console.log(`Commits desde ${desde || 'los últimos 30'}: ${commits.length}`);
  console.log(`\nCon texto para Novedades (${g.listo.length}):`);
  for (const c of g.listo) for (const n of novedadesDeCommit(c.mensaje, redactadas[Object.keys(redactadas).find((k) => c.h.startsWith(k) || k.startsWith(c.h))] ?? null)) console.log(`   ${c.h}  [${n.modulo}] ${n.titulo}`);
  console.log(`\nSIN texto y probablemente visibles (${g.probable.length}):`);
  g.probable.forEach(linea);
  console.log(`\nSIN texto, a revisar: tocan lógica, Worker, reglas o funciones (${g.dudoso.length}):`);
  g.dudoso.forEach(linea);
  console.log(`\nInternos, no salen en Novedades (${g.interno.length}); marcados como no novedad (${g.descartado.length}).`);
  if (hayMarcasPendientes(readFileSync(ARCHIVO, 'utf8'))) console.log(`\nOJO: novedades-redactadas.json todavía tiene "${MARCA_PENDIENTE}" por redactar.`);
  if (args.includes('--aplicar')) {
    const nuevas = Object.fromEntries(g.probable.map((c) => [c.h, esqueleto(c)]));
    writeFileSync(ARCHIVO, agregarEntradas(readFileSync(ARCHIVO, 'utf8'), nuevas));
    console.log(`\nSe agregaron ${Object.keys(nuevas).length} entradas con "${MARCA_PENDIENTE}" a novedades-redactadas.json: redáctalas (o pon [] si no es novedad) antes de desplegar.`);
  } else if (g.probable.length) console.log('\nPara agregar el esqueleto de los probables: npm run novedades -- --aplicar');
}
