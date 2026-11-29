import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, ImageOff, ImagePlus, RefreshCw, X } from 'lucide-react';
import Spinner from './Spinner';
import { urlDeFoto } from '../lib/fotosOrden';

// La cuadrícula de fotos con sus botones "Tomar foto" y "Galería" (ver hooks/useFotosElegidas, que guarda la lista). La cámara toma una por toque; la galería (u otra app) deja elegir varias.
// Cada foto se puede quitar o cambiar por otra.

// Una foto ya guardada: se pide a Cloud Storage con la sesión de quien mira. A los 60 días el bucket la borra: se ve "Foto vencida" (y se puede cambiar o quitar).
function MiniaturaGuardada({ ruta, numero }) {
  const [estado, setEstado] = useState({ url: '', vencida: false });
  useEffect(() => {
    let vigente = true;
    urlDeFoto(ruta)
      .then((url) => { if (vigente) setEstado({ url, vencida: false }); })
      .catch(() => { if (vigente) setEstado({ url: '', vencida: true }); });
    return () => { vigente = false; };
  }, [ruta]);
  if (estado.vencida) {
    return <div className="w-full h-full flex flex-col items-center justify-center gap-1 text-center p-1"><ImageOff className="w-5 h-5 text-muted-foreground" aria-hidden="true" /><span className="text-etiqueta font-bold text-muted-foreground">Foto vencida</span></div>;
  }
  return estado.url ? <img src={estado.url} alt={`Foto ${numero} guardada`} className="w-full h-full object-cover" /> : <div className="w-full h-full animate-pulse" />;
}

// `apremia`: resalta en ámbar los botones mientras falten fotos. `textoCuenta`: la línea bajo los botones.
export default function SelectorFotos({ seleccion, textoCuenta, apremia = false, bloqueado = false, idTomar }) {
  const { fotos, agregar, quitar, maximo } = seleccion;
  const entradaGaleria = useRef(null);
  const entradaCamara = useRef(null);
  const cambiando = useRef(null);

  const alElegir = (evento) => {
    const elegidas = Array.from(evento.target.files || []);
    evento.target.value = '';
    const indice = cambiando.current;
    cambiando.current = null;
    agregar(elegidas, indice);
  };
  const elegir = (indice = null) => {
    cambiando.current = indice;
    if (entradaGaleria.current) {
      entradaGaleria.current.multiple = indice === null;
      entradaGaleria.current.click();
    }
  };
  const tomar = () => {
    cambiando.current = null;
    entradaCamara.current?.click();
  };

  const lleno = fotos.length >= maximo;
  const BOTON_AGREGAR = `inline-flex items-center justify-center gap-2 h-12 rounded-campo border-2 border-dashed text-sm font-bold text-foreground hover:bg-secondary disabled:opacity-50 transition-colors ${apremia ? 'border-amber-500' : 'border-input'}`;

  return (
    <>
      {/* La galería (y las otras apps) deja elegir varias; la cámara toma una por toque, directo con la cámara trasera. */}
      <input ref={entradaGaleria} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-label="Elegir fotos de la galería" onChange={alElegir} />
      <input ref={entradaCamara} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="Tomar una foto con la cámara" onChange={alElegir} />

      {fotos.length > 0 && (
        <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2" aria-label="Fotos de la orden">
          {fotos.map((f, i) => (
            <li key={f.id} className={`relative aspect-square rounded-campo overflow-hidden border bg-secondary ${f.estado === 'error' ? 'border-red-500' : 'border-border'}`}>
              {f.tipo === 'guardada' ? <MiniaturaGuardada ruta={f.ruta} numero={i + 1} />
                : f.estado === 'error' ? (
                  <div data-error={f.mensaje} className="w-full h-full flex flex-col items-center justify-center gap-1 text-center p-1.5 pr-9">
                    <AlertTriangle className="w-6 h-6 text-red-700 dark:text-red-400 shrink-0" aria-hidden="true" />
                    <span className="text-etiqueta leading-tight font-bold text-red-700 dark:text-red-300">No se pudo abrir</span>
                  </div>
                )
                  : f.estado === 'preparando' ? <div className="w-full h-full flex items-center justify-center" role="status" aria-label={`Preparando la foto ${i + 1}`}><Spinner className="w-6 h-6" /></div>
                    : <img src={f.url} alt={`Foto ${i + 1}`} className="w-full h-full object-cover" />}
              <span className="absolute left-1 bottom-1 text-etiqueta font-black text-white bg-black/70 rounded px-1.5 py-0.5">{i + 1}</span>
              {!bloqueado && (
                <>
                  <button type="button" onClick={() => quitar(i)} aria-label={`Quitar la foto ${i + 1}`} className="absolute right-1 top-1 inline-flex items-center justify-center w-8 h-8 rounded-full bg-black/70 text-white hover:bg-red-700 transition-colors">
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => elegir(i)} aria-label={`Cambiar la foto ${i + 1} por otra`} className="absolute right-1 bottom-1 inline-flex items-center justify-center w-8 h-8 rounded-full bg-black/70 text-white hover:bg-sky-700 transition-colors">
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Qué pasó con cada foto que el teléfono no pudo abrir (el recuadro de la foto solo cabe en pocas palabras). */}
      {fotos.some((f) => f.estado === 'error') && (
        <ul role="alert" className="space-y-1 text-xs font-bold text-red-700 dark:text-red-400">
          {fotos.map((f, i) => (f.estado === 'error' ? <li key={f.id}>Foto {i + 1}: {f.mensaje}</li> : null))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" id={idTomar} onClick={tomar} disabled={bloqueado || lleno} className={BOTON_AGREGAR}>
          <Camera className="w-5 h-5 shrink-0" aria-hidden="true" /> Tomar foto
        </button>
        <button type="button" onClick={() => elegir()} disabled={bloqueado || lleno} className={BOTON_AGREGAR}>
          <ImagePlus className="w-5 h-5 shrink-0" aria-hidden="true" /> Galería
        </button>
      </div>

      <p className={`text-xs font-bold text-center ${apremia ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}`} aria-live="polite">{textoCuenta}</p>
    </>
  );
}
