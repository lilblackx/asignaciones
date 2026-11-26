import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import Colapsable from './Colapsable';

const hayRed = () => typeof navigator === 'undefined' || navigator.onLine !== false;

// Franja bajo el encabezado mientras el dispositivo no tiene internet. Los datos y los cambios quedan en el teléfono
// (caché de Firestore) y se sincronizan al volver la red; lo que pasa por el servidor propio, no.
export default function AvisoSinConexion() {
  const [enLinea, setEnLinea] = useState(hayRed);

  useEffect(() => {
    const actualizar = () => setEnLinea(hayRed());
    window.addEventListener('online', actualizar);
    window.addEventListener('offline', actualizar);
    return () => {
      window.removeEventListener('online', actualizar);
      window.removeEventListener('offline', actualizar);
    };
  }, []);

  return (
    <Colapsable>
      {!enLinea && (
        // En tono de atención, no de error: la app sigue funcionando y nada se pierde.
        <div role="status" className="bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100 border-b border-amber-300 dark:border-amber-800">
          <div className="max-w-[1400px] mx-auto w-full px-4 sm:px-6 py-2 flex items-center gap-2.5 text-xs max-lg:text-sm leading-snug">
            <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
            <p><span className="font-black">Sin conexión.</span> Tus cambios se guardan aquí y se envían al volver internet.</p>
          </div>
        </div>
      )}
    </Colapsable>
  );
}
