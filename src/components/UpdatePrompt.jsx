import { useState, useSyncExternalStore } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { aplicarActualizacion, hayActualizacion, suscribirActualizacion } from '../lib/updateAvailable';
import Spinner from './Spinner';

export default function UpdatePrompt() {
  const disponible = useSyncExternalStore(suscribirActualizacion, hayActualizacion);
  const [aplicando, setAplicando] = useState(false);

  if (!disponible) return null;

  const handleClick = () => {
    setAplicando(true);
    aplicarActualizacion();
  };

  // Este aviso se dibuja fuera de la pantalla que lleva el tema: toma el que esté puesto en la app en este momento.
  const oscuro = Boolean(document.querySelector('.dark'));

  return (
    <div className={oscuro ? 'dark' : ''}>
      <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[100] animate-fade-in-up w-[calc(100%-2rem)] max-w-sm flex items-center gap-3 bg-card text-foreground border border-border rounded-card shadow-2xl p-3 sm:p-4">
        <span aria-hidden="true" className="shrink-0 w-10 h-10 rounded-campo bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 inline-flex items-center justify-center max-[359px]:hidden"><Download className="w-5 h-5" /></span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black leading-tight">Hay una versión nueva</p>
          <p className="text-xs text-muted-foreground leading-tight mt-0.5">Se instala en un segundo.</p>
        </div>
        <button type="button" onClick={handleClick} disabled={aplicando} className="shrink-0 inline-flex items-center justify-center gap-2 h-11 px-4 rounded-boton bg-primary hover:bg-primary-hover disabled:opacity-60 text-sm font-bold text-white transition-colors shadow-boton">
          {aplicando ? <Spinner /> : <RefreshCw className="w-4 h-4" aria-hidden="true" />}{aplicando ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>
    </div>
  );
}
