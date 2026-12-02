import { useState } from 'react';
import EquiposAlmacen from './EquiposAlmacen';
import MaterialesModal from '../modals/MaterialesModal';
import Pestanas from '../Pestanas';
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
        <Pestanas ariaLabel="Vistas de Almacén" opciones={VISTAS.map(([id, etiqueta]) => ({ id, etiqueta }))} valor={vista} onCambiar={setVista} />
      </div>
      {vista === 'MATERIALES' ? <MaterialesModal enPagina {...materiales} /> : (
        <div className="p-4 sm:p-6 max-w-[1400px] mx-auto w-full">
          <EquiposAlmacen vista={vista} {...equipos} />
        </div>
      )}
    </div>
  );
}
