import { useRef } from 'react';
import { AlertTriangle, Camera, ImagePlus, X } from 'lucide-react';
import Spinner from './Spinner';
import VerComprobante from './VerComprobante';
import { ETIQUETA_CAMPO } from './estilos';

// El campo del comprobante de una parte del pago: una sola imagen, de la galería (una captura) o de la cámara. Es controlado: la foto elegida vive en la parte del formulario.
//   foto: { estado: 'preparando' | 'lista' | 'error', url?, mensaje? } o null. `onElegir(archivo)` la reduce y la guarda; `onQuitar()` la quita.
//   guardado: el nombre del comprobante que la parte ya tenía (al corregir un pago); se conserva si no se elige otro.
export default function ComprobanteCampo({ id, ticketId, foto, guardado = '', obligatorio = false, bloqueado = false, onElegir, onQuitar }) {
  const entradaGaleria = useRef(null);
  const entradaCamara = useRef(null);
  const alElegir = (evento) => {
    const archivo = evento.target.files?.[0];
    evento.target.value = '';
    if (archivo) onElegir(archivo);
  };
  const BOTON = 'inline-flex items-center justify-center gap-2 h-12 rounded-campo border-2 border-dashed border-input text-sm font-bold text-foreground hover:bg-secondary disabled:opacity-50 transition-colors';
  return (
    <div className="space-y-1.5">
      <p className={ETIQUETA_CAMPO}>Comprobante de pago <span className="font-normal">({obligatorio ? 'obligatorio' : 'opcional'})</span></p>
      <input ref={entradaGaleria} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Elegir el comprobante de la galería" onChange={alElegir} />
      <input ref={entradaCamara} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="Tomar foto del comprobante" onChange={alElegir} />

      {foto?.estado === 'preparando' && <p role="status" className="flex items-center gap-2 text-xs font-bold text-muted-foreground"><Spinner className="w-4 h-4" /> Preparando la imagen...</p>}
      {foto?.estado === 'error' && <p role="alert" className="flex items-start gap-1.5 text-xs font-bold text-red-700 dark:text-red-400"><AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />{foto.mensaje}</p>}
      {foto?.estado === 'lista' && (
        <div className="relative w-40 max-w-full">
          <img src={foto.url} alt="Comprobante elegido" className="w-full max-h-56 object-contain rounded-campo border border-border bg-secondary" />
          <button type="button" onClick={onQuitar} disabled={bloqueado} aria-label="Quitar el comprobante" className="absolute right-1 top-1 inline-flex items-center justify-center w-11 h-11 rounded-full bg-black/70 text-white hover:bg-red-700 transition-colors">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      )}
      {!foto && guardado && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-foreground">Ya tiene un comprobante.</span>
          <VerComprobante ticketId={ticketId} nombre={guardado} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" id={id} onClick={() => entradaGaleria.current?.click()} disabled={bloqueado} className={BOTON}>
          <ImagePlus className="w-5 h-5 shrink-0" aria-hidden="true" /> {foto || guardado ? 'Cambiar' : 'Galería'}
        </button>
        <button type="button" onClick={() => entradaCamara.current?.click()} disabled={bloqueado} className={BOTON}>
          <Camera className="w-5 h-5 shrink-0" aria-hidden="true" /> Tomar foto
        </button>
      </div>
    </div>
  );
}
