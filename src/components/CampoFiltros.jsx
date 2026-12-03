import { useState } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import Colapsable from './Colapsable';

// El campo "Filtros" del celular: un solo campo que dice lo elegido (`resumen`) y, al tocarlo, despliega debajo los filtros (`children`). Ocupa una fila en vez de los chips de periodo y el selector.
// `className`: la forma del campo, para que sea igual al que tiene al lado (un selector o el buscador). `acciones`: botones en la misma fila; lo desplegado sigue ocupando todo el ancho.
export default function CampoFiltros({ resumen, className, acciones = null, children }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
      <div className="relative flex-1 min-w-0">
        <button type="button" aria-expanded={abierto} aria-label={`Filtros: ${resumen}`} onClick={() => setAbierto((a) => !a)} className={`${className} block text-left pl-9!`}>
          <span className="block truncate">{resumen}</span>
        </button>
        <SlidersHorizontal className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
        <ChevronDown className={`absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </div>
      {acciones}
      </div>
      <Colapsable>{abierto && <div className="rounded-card bg-card shadow-card p-3">{children}</div>}</Colapsable>
    </div>
  );
}
