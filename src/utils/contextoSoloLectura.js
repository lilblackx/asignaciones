import { createContext, useContext } from 'react';

// ¿La cuenta es de solo lectura (rol ADMIN_LECTURA)? Lo fija Root. Con ella se ocultan las acciones que cambian datos y las de sacarlos (exportar y copiar).
// Lo que de verdad impide escribir son las reglas de Firestore y Storage y los Workers.
export const SoloLectura = createContext(false);

export const useSoloLectura = () => useContext(SoloLectura);
