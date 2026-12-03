// Escala de la empresa para la potencia recibida (dBm): Bueno de -15 a -28, Regular hasta -31 y Crítico por debajo.
// Los huecos se resuelven hacia el lado más cauto: entre -28 y -29 cuenta como Regular, -31 exacto como Regular, y por
// encima de -15 se avisa que sobrepasa la escala (no es una falla, pero no es "Bueno"). "Señal débil" es todo lo menor a -28.
export const POTENCIA_MIN_DBM = -28;
export const POTENCIA_MAX_DBM = -15;
const POTENCIA_CRITICA_DBM = -31;
const POTENCIA_LIMITE_DBM = -40;

// Texto escrito por el técnico -> número. Acepta coma o punto decimal y tolera
// que omita el signo: la potencia recibida en GPON siempre es negativa, así que
// "19.5" se guarda como -19.5.
export function parsePotencia(raw) {
  const txt = String(raw ?? '').trim().replace(',', '.');
  if (txt === '') return { vacio: true };
  if (!/^-?\d{1,2}(\.\d{1,2})?$/.test(txt)) return { error: 'Formato inválido. Ejemplo: -19.5' };
  const valor = -Math.abs(parseFloat(txt));
  if (valor < POTENCIA_LIMITE_DBM) return { error: `La potencia debe estar entre 0 y ${POTENCIA_LIMITE_DBM} dBm.` };
  return { valor };
}

export function calidadValor(valor) {
  const n = Number(valor);
  if (valor === null || valor === undefined || valor === '' || Number.isNaN(n)) return null;
  if (n > POTENCIA_MAX_DBM) return { nivel: 'alta', texto: `Sobre ${POTENCIA_MAX_DBM} dBm`, clase: 'text-amber-700 dark:text-amber-400' };
  if (n >= POTENCIA_MIN_DBM) return { nivel: 'bueno', texto: 'Bueno', clase: 'text-emerald-700 dark:text-emerald-400' };
  if (n >= POTENCIA_CRITICA_DBM) return { nivel: 'regular', texto: 'Regular', clase: 'text-amber-700 dark:text-amber-400' };
  return { nivel: 'critico', texto: 'Crítico', clase: 'text-red-700 dark:text-red-400' };
}

// La misma calidad con su rango, para el campo de potencia de la orden.
const RANGOS = { bueno: `${POTENCIA_MAX_DBM} a ${POTENCIA_MIN_DBM} dBm`, regular: `menor a ${POTENCIA_MIN_DBM} dBm`, critico: `menor a ${POTENCIA_CRITICA_DBM} dBm` };

export function evaluarPotencia(valor) {
  const calidad = calidadValor(valor);
  if (!calidad) return null;
  return RANGOS[calidad.nivel] ? { ...calidad, texto: `${calidad.texto} (${RANGOS[calidad.nivel]})` } : calidad;
}
