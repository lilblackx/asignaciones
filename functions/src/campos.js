// Compara un documento antes y después de un cambio y deja cada diferencia como texto corto. JavaScript puro (sin Firebase).
export const MAX_TEXTO = 300;
export const MAX_CAMPOS = 30;

// Las fechas de Firestore pasan a milisegundos y las claves de los mapas se ordenan: así dos valores iguales se escriben igual.
function normal(v) {
  if (v === undefined || v === null) return null;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (Array.isArray(v)) return v.map(normal);
  if (typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, normal(v[k])]));
  return v;
}

export function resumir(valor) {
  const v = normal(valor);
  if (v === null) return '';
  const texto = typeof v === 'string' ? v : JSON.stringify(v);
  return texto.length > MAX_TEXTO ? `${texto.slice(0, MAX_TEXTO - 1)}…` : texto;
}

export const igual = (a, b) => JSON.stringify(normal(a)) === JSON.stringify(normal(b));

export function cambiosDe(antes, despues, ignorar = []) {
  const campos = new Set([...Object.keys(antes || {}), ...Object.keys(despues || {})]);
  const cambios = [];
  for (const campo of campos) {
    if (ignorar.includes(campo) || igual(antes?.[campo], despues?.[campo])) continue;
    cambios.push({ campo, antes: resumir(antes?.[campo]), despues: resumir(despues?.[campo]) });
    if (cambios.length === MAX_CAMPOS) break;
  }
  return cambios;
}
