// Compara la señal del cliente con la mediana de sus vecinos de NAP (`resumenNap`, la trae el Worker de integraciones).
import { valorSenal } from './senalOnu.js';
import { calidadValor } from './valoresCliente.js';

export const DIFERENCIA_NAP_DB = 3;
const SENALES = ['senal1310', 'senal1490'];
const esBaja = (v) => ['regular', 'critico'].includes(calidadValor(v)?.nivel);

// null si no hay con qué comparar. Un valor que no es en vivo no se compara: puede ser de antes de una reparación.
export function compararConNap(onu) {
  const pares = SENALES
    .filter((clave) => !onu?.noEnVivo?.includes(clave) && Number.isFinite(onu?.resumenNap?.[clave]) && valorSenal(onu[clave]) !== null)
    .map((clave) => ({ cliente: Number(valorSenal(onu[clave])), vecinos: onu.resumenNap[clave] }));
  if (pares.length === 0) return null;
  // Basta con que una de las dos esté claramente por debajo (o por encima, y ninguna por debajo).
  const aFavor = pares.map((p) => Math.round((p.cliente - p.vecinos) * 100) / 100);
  if (aFavor.some((d) => d <= -DIFERENCIA_NAP_DB)) {
    return { tipo: 'mejorable', texto: 'Se puede mejorar' };
  }
  if (pares.some((p) => esBaja(p.cliente) && esBaja(p.vecinos))) return { tipo: 'baja', texto: 'La NAP completa llega baja' };
  if (aFavor.some((d) => d >= DIFERENCIA_NAP_DB)) return { tipo: 'mejor', texto: 'Está mejor que los vecinos' };
  return { tipo: 'igual', texto: 'Igual que los demás de la NAP' };
}
