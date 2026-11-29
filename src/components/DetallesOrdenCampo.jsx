import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import Spinner from './Spinner';
import SelectorFotos from './SelectorFotos';
import { textoFotosConError, useFotosElegidas } from '../hooks/useFotosElegidas';
import { MAX_FOTOS, MIN_FOTOS } from '../utils/detallesOrden';

// Los "Detalles de la orden": el técnico agrega 7 fotos de su trabajo (exactamente 7) y las sube. Puede tomarlas en el momento con la cámara ("Tomar foto", una por toque) o elegirlas de la galería o de otra app ("Galería",
// varias a la vez). Cada foto se reduce apenas se elige (así se ve enseguida si el teléfono no la puede abrir, y se sube liviana); `onSubir` solo las sube.
// Cada foto se puede quitar o cambiar por otra. `iniciales` son las fotos que la orden ya tiene guardadas (para corregirlas: se ven, se quitan o se cambian, y se agregan nuevas).
// `onSubir(fotos, onProgreso)` recibe la lista final en orden: { tipo: 'guardada', ruta, bytes } (ya está en el bucket) o { tipo: 'nueva', blob } (hay que subirla); devuelve { ok: true } o { error }.
// Las fotos elegidas se conservan si falla, para volver a intentar.
export default function DetallesOrdenCampo({ onSubir, iniciales = [], textoGuardar = 'Guardar los detalles de la orden' }) {
  const seleccion = useFotosElegidas(iniciales, MAX_FOTOS, `Son ${MAX_FOTOS} fotos y ya estaban completas: se quedaron las primeras.`);
  const { fotos, preparando, conError, montado } = seleccion;
  const [errorSubida, setError] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState(0);

  const faltan = Math.max(0, MIN_FOTOS - fotos.length);
  // Hay algo que guardar: una foto nueva, o una de las ya guardadas que se quitó.
  const huboCambios = fotos.some((f) => f.tipo === 'nueva') || fotos.length !== iniciales.length;

  const subir = async () => {
    seleccion.setAviso('');
    // El botón no se apaga con pocas fotos (parecería que no hace nada): al tocarlo dice qué falta.
    if (conError > 0) { setError(textoFotosConError(conError)); return; }
    if (fotos.length < MIN_FOTOS) { setError(`${faltan === 1 ? 'Falta 1 foto' : `Faltan ${faltan} fotos`}: toca «Tomar foto» o «Galería» y agrega ${faltan === 1 ? 'otra' : 'más'}. Son exactamente ${MIN_FOTOS}.`); return; }
    setError('');
    setProgreso(0);
    setSubiendo(true);
    try {
      const r = await onSubir(seleccion.paraSubir(), (hechas) => setProgreso(hechas));
      if (r?.error) setError(r.error);
    } catch (e) {
      console.error('No se pudieron subir los detalles de la orden:', e);
      setError('No se pudo subir las fotos. Revisa tu conexión e inténtalo de nuevo (las fotos se conservan).');
    } finally {
      if (montado.current) setSubiendo(false);
    }
  };

  const aSubir = fotos.filter((f) => f.tipo === 'nueva').length;
  const error = seleccion.aviso || errorSubida;

  return (
    <div className="space-y-3">
      <SelectorFotos
        seleccion={seleccion}
        bloqueado={subiendo}
        apremia={fotos.length > 0 && faltan > 0}
        textoCuenta={`${fotos.length} de ${MAX_FOTOS} fotos${faltan > 0 ? ` · faltan ${faltan}` : ' · completas'}`}
      />

      {error && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400 text-center">{error}</p>}

      <button
        type="button"
        onClick={subir}
        disabled={subiendo || preparando || !huboCambios}
        className="w-full inline-flex items-center justify-center gap-2 h-12 rounded-boton bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-black text-sm transition-colors"
      >
        {subiendo || preparando ? <Spinner /> : <CheckCircle2 className="w-5 h-5" aria-hidden="true" />}
        {subiendo ? (aSubir > 0 ? `Subiendo ${progreso} de ${aSubir}...` : 'Guardando...') : preparando ? 'Preparando las fotos...' : textoGuardar}
      </button>
    </div>
  );
}
