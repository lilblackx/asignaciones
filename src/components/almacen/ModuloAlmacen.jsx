import { useState } from 'react';
import EquiposAlmacen from './EquiposAlmacen';
import MaterialesModal from '../modals/MaterialesModal';
import Pestanas from '../Pestanas';
import Segmentado from '../Segmentado';
import { ALMACEN_RECIBE_EQUIPOS } from '../../constants';

const VISTAS = [['EQUIPOS', 'Equipos'], ['HISTORIAL', 'Recibidos'], ['MATERIALES', 'Materiales']];

// El módulo de Almacén (rol ALMACEN, y el ADMIN desde su menú): los equipos que los técnicos tienen que entregar, el historial de lo recibido y los materiales usados. Con la recepción de equipos
// apagada es solo Materiales, como antes. `materiales`: las props de MaterialesModal; lo demás, las de EquiposAlmacen.
// `enSegmentado`: cuando el módulo va dentro de otra pestaña (Infraestructura), las vistas van en un Segmentado y no en una segunda fila de pestañas; `acciones` va a su derecha
// y `contexto` (el "Actualizado hace…") debajo.
export default function ModuloAlmacen({ materiales, enSegmentado = false, acciones = null, contexto = null, ...equipos }) {
  const [vista, setVista] = useState('EQUIPOS');
  if (!ALMACEN_RECIBE_EQUIPOS) return <MaterialesModal enPagina {...materiales} />;
  return (
    <div className="w-full">
      {enSegmentado ? (
        <div className="px-4 sm:px-6 pt-3 max-w-[1400px] mx-auto w-full space-y-1">
          <div className="flex items-center gap-2">
            <Segmentado ariaLabel="Vistas de Almacén" opciones={VISTAS.map(([id, etiqueta]) => ({ id, etiqueta }))} valor={vista} onCambiar={setVista} llena ajustar tactil className="min-w-0 flex-1 sm:flex-none sm:w-auto" />
            {acciones}
          </div>
          {contexto}
        </div>
      ) : (
        <div className="px-4 sm:px-6 pt-2 max-w-[1400px] mx-auto w-full">
          <Pestanas ariaLabel="Vistas de Almacén" opciones={VISTAS.map(([id, etiqueta]) => ({ id, etiqueta }))} valor={vista} onCambiar={setVista} />
        </div>
      )}
      {vista === 'MATERIALES' ? <MaterialesModal enPagina {...materiales} /> : (
        <div className="p-4 sm:p-6 max-w-[1400px] mx-auto w-full">
          <EquiposAlmacen vista={vista} {...equipos} />
        </div>
      )}
    </div>
  );
}
