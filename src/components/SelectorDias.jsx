import { Check } from 'lucide-react';
import { DIAS_SEMANA } from '../utils/diasSemana';

// Los días de la semana como botones que se marcan (cierre automático y horario laboral). `dias`: los elegidos; `onAlternar(valor)`; `idEtiqueta`: el texto que los nombra.
export default function SelectorDias({ idEtiqueta, dias, onAlternar, disabled = false }) {
  return (
    <div role="group" aria-labelledby={idEtiqueta} className="flex flex-wrap gap-1.5">
      {DIAS_SEMANA.map((d) => {
        const activo = dias.includes(d.valor);
        return (
          <button
            key={d.valor}
            type="button"
            disabled={disabled}
            aria-pressed={activo}
            aria-label={d.largo}
            onClick={() => onAlternar(d.valor)}
            className={`min-w-12 min-h-11 px-3 rounded-boton border text-sm font-bold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${activo ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300' : 'border-input bg-card text-muted-foreground hover:text-foreground hover:border-muted-foreground'}`}
          >
            {activo && <Check className="w-3.5 h-3.5" aria-hidden="true" />}{d.corto}
          </button>
        );
      })}
    </div>
  );
}
