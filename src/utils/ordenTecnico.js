import { estadoViaje } from './enCamino.js';
import { devolucionPendiente } from './devolucion.js';

// Orden de la lista del técnico: lo que tiene entre manos va arriba, sin buscarlo.
//   1. Órdenes con viaje en curso ("en camino" o "en sitio"), hasta que las pre-finalice, escale o cancelen.
//   2. Órdenes que la oficina le devolvió y todavía no vuelve a pre-finalizar.
// Entre las de cada grupo y entre las demás se conserva el orden que traían (prioridad alta incluida).
export const esTrabajando = (t, ahora) => Boolean(estadoViaje(t, ahora));
export const esDevueltaPorAtender = (t) => Boolean(devolucionPendiente(t));

const primero = (lista, cuenta) => [...lista.filter(cuenta), ...lista.filter((t) => !cuenta(t))];

export const trabajandoYDevueltasPrimero = (lista, ahora) =>
  primero(primero(lista, esDevueltaPorAtender), (t) => esTrabajando(t, ahora));
