import { useState } from 'react';
import EquiposAlmacen from './EquiposAlmacen';
import MaterialesModal from '../modals/MaterialesModal';
import { ALMACEN_RECIBE_EQUIPOS } from '../../constants';

const VISTAS = [['EQUIPOS', 'Equipos'], ['HISTORIAL', 'Historial'], ['MATERIALES', 'Materiales']];

// El módulo de Almacén (rol ALMACEN, y el ADMIN desde su menú): los equipos que los técnicos tienen que entregar, el historial de lo recibido y los materiales usados. Con la recepción de equipos
// apagada es solo Materiales, como antes. `materiales`: las props de MaterialesModal; lo demás, las de EquiposAlmacen.
export default function ModuloAlmacen({ materiales, ...equipos }) {
  const [vista, setVista] = useState('EQUIPOS');
  if (!ALMACEN_RECIBE_EQUIPOS) return <MaterialesModal enPagina {...materiales} />;
  return (
    <div className="w-full">
      <div className="px-4 sm:px-6 pt-2 max-w-[1400px] mx-auto w-full">
        <div role="tablist" aria-label="Vistas de Almacén" className="flex border-b border-border">
          {VISTAS.map(([id, nombre]) => (
            <button key={id} type="button" role="tab" aria-selected={vista === id} onClick={() => setVista(id)} className={`flex-1 sm:flex-none h-11 px-2 sm:px-5 text-sm font-bold border-b-2 -mb-px transition-colors ${vista === id ? 'border-red-600 text-red-700 dark:text-red-400' : 'border-transparent text-muted-foreground hover:text-foreground hover:border-input'}`}>{nombre}</button>
          ))}
        </div>
      </div>
      {vista === 'MATERIALES' ? <MaterialesModal enPagina {...materiales} /> : (
        <div className="p-4 sm:p-6 max-w-[1400px] mx-auto w-full">
          <EquiposAlmacen vista={vista} {...equipos} />
        </div>
      )}
    </div>
  );
}
