import { useContext, useState } from 'react';
import { Receipt } from 'lucide-react';
import VisorFotos from './VisorFotos';
import Spinner from './Spinner';
import { useUrlsDeFotos } from '../hooks/useUrlsDeFotos';
import { rutaComprobante } from '../utils/comprobante';
import { PuedeVerComprobantes } from '../utils/contextoComprobantes';

// El botón "Ver comprobante" de una parte del pago (ver utils/comprobante). No pide nada a Cloud Storage hasta que se toca. Solo lo ven los roles que pueden (ver contextoComprobantes).
function Boton({ ruta, titulo }) {
  const [pedido, setPedido] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const urls = useUrlsDeFotos(pedido ? [ruta] : []);
  const url = urls[ruta];
  const cargando = pedido && url === undefined;
  return (
    <>
      <button
        type="button"
        onClick={() => { setPedido(true); setAbierto(true); }}
        disabled={cargando || url === false}
        className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3 rounded-boton border border-input bg-card text-foreground text-xs font-bold hover:bg-secondary disabled:opacity-60 transition-colors"
      >
        {cargando ? <Spinner className="w-4 h-4" /> : <Receipt className="w-4 h-4" aria-hidden="true" />}
        {url === false ? 'Comprobante no disponible (se borran a los 60 días)' : 'Ver comprobante'}
      </button>
      {abierto && url && <VisorFotos titulo="Comprobante de pago" subtitulo={titulo} fotos={[{ url, titulo }]} indice={0} onCambiar={() => {}} onClose={() => setAbierto(false)} />}
    </>
  );
}

export default function VerComprobante({ ticketId, nombre, titulo = 'Comprobante de pago' }) {
  const puede = useContext(PuedeVerComprobantes);
  const ruta = rutaComprobante(ticketId, nombre);
  return puede && ruta ? <Boton key={ruta} ruta={ruta} titulo={titulo} /> : null;
}
