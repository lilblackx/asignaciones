// Las iniciales del círculo de "Mi cuenta": las de las dos primeras palabras del nombre.
export const iniciales = (nombre) => String(nombre || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || '?';
