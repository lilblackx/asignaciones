import { ListChecks } from 'lucide-react';
import Modal from '../../Modal';
import TablaReporte from './TablaReporte';
import BotonCerrar from '../../BotonCerrar';

// El detalle de las órdenes que forman una cifra o una fila de un reporte (por ejemplo, las no realizadas o las que usaron un material).
//   titulo, subtitulo: lo que se muestra arriba; columnas y filas: la tabla (ver TablaReporte)
export default function DetalleOrdenesModal({ titulo, subtitulo, columnas, filas, vacio = 'Ninguna orden en este periodo.', onClose }) {
  return (
    <Modal onClose={onClose} zIndexClass="z-[70]">
      <div className="bg-card rounded-card shadow-2xl w-full max-w-5xl max-h-[90dvh] overflow-hidden border border-border flex flex-col">
        <div className="encabezado-d bg-black px-4 py-3.5 border-b-2 border-red-600 flex justify-between items-center shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-black text-white flex items-center gap-2"><ListChecks className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0" aria-hidden="true" /> <span className="truncate">{titulo}</span></h2>
            {subtitulo && <p className="text-etiqueta font-medium text-red-400">{subtitulo}</p>}
          </div>
          <BotonCerrar onClick={onClose} />
        </div>
        <div className="p-4 overflow-y-auto bg-fondo">
          <TablaReporte titulo={`${filas.length} ${filas.length === 1 ? 'orden' : 'órdenes'}`} columnas={columnas} filas={filas} columnaFija={0} vacio={vacio} />
        </div>
      </div>
    </Modal>
  );
}
