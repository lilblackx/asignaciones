import { useState } from 'react';
import { usePresencia } from '../hooks/usePresencia';
import { ICONOS_SALUDO } from '../utils/iconosSaludo';

// El saludo al entrar (ver utils/saludo y hooks/useSaludo): una pastilla pequeña y discreta arriba al centro (abajo se perdía entre las listas y los avisos), sin botones, que no tapa ni intercepta clics y se desvanece sola. Va aparte del Toast de avisos
// (que es más grande y se puede arrastrar) para no competir con ellos. Los colores salen de las variables del tema; como el tema oscuro cuelga de la clase `dark` del contenedor de la app y este saludo
// se pinta fuera de él (en Root), lleva su propio contenedor con esa clase según el tema del usuario (`oscuro`).
export default function SaludoDeEntrada({ saludo, oscuro }) {
  // Se conserva el último saludo mientras dura la salida animada.
  const { montado, saliendo } = usePresencia(Boolean(saludo), 200);
  const [ultimo, setUltimo] = useState(saludo);
  if (saludo && saludo !== ultimo) setUltimo(saludo);
  if (!montado || !ultimo) return null;
  const { Icono, tono } = ICONOS_SALUDO[ultimo.type] || ICONOS_SALUDO['saludo-dia'];

  return (
    <div className={oscuro ? 'dark' : ''}>
      <div role="status" aria-live="polite" className={`fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.75rem)] lg:top-[max(0.75rem,env(safe-area-inset-top))] z-[110] flex justify-center px-4 pointer-events-none ${saliendo ? 'animate-fade-out-up' : 'animate-fade-in-down'}`}>
        <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card/90 backdrop-blur-sm px-3.5 py-1.5 text-sm font-semibold text-muted-foreground shadow-sm">
          <Icono className={`w-4 h-4 shrink-0 ${tono}`} aria-hidden="true" />
          <span className="truncate">{ultimo.text}</span>
        </p>
      </div>
    </div>
  );
}
