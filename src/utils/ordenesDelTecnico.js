import { enInfraestructura } from './infraestructura.js';

// Lo que un técnico ve en su lista: sus órdenes, sin las que esperan a infraestructura (no puede atenderlas hasta que la oficina las resuelva).
// La usan la pantalla del técnico y "Ver como" del administrador, para que las dos muestren lo mismo.
export const ordenesDelTecnico = (tickets, tecnico) => {
  const nombre = String(tecnico || '').toUpperCase();
  return tickets.filter((t) => t.tecnico?.toUpperCase() === nombre && !enInfraestructura(t));
};
