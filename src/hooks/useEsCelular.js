import { useEffect, useState } from 'react';

// ¿La pantalla es de celular (menos de 640 px, el corte `sm`)? Para lo que en celular es otro componente y no solo otra medida (pintarlo dos veces repetiría los id).
const CONSULTA = '(max-width: 639.98px)';
export function useEsCelular() {
  const [celular, setCelular] = useState(() => typeof window !== 'undefined' && window.matchMedia(CONSULTA).matches);
  useEffect(() => {
    const mq = window.matchMedia(CONSULTA);
    const alCambiar = () => setCelular(mq.matches);
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, []);
  return celular;
}
