import { createContext } from 'react';

// ¿Quien usa la app puede ver los comprobantes de pago? Lo fija Root según el rol (las reglas de Storage son las que de verdad lo impiden).
export const PuedeVerComprobantes = createContext(false);
