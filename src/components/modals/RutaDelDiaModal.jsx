import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Flag, MapPin, Navigation, Route, RotateCcw, MapPinOff } from 'lucide-react';
import Modal from '../Modal';
import Boton from '../Boton';
import { FUENTE_NAP, enlacesDeRuta, kmDeRuta, ordenSugerido } from '../../utils/rutaDelDia';
import Aviso from '../Aviso';
import BotonCerrar from '../BotonCerrar';
import Cargando from '../Cargando';
import EstadoVacio from '../EstadoVacio';
import { oracion } from '../../utils/oracion';

// La Ruta del día del técnico (ver utils/rutaDelDia.js): sus paradas en el orden sugerido (primero la prioridad alta, luego de la más cercana a la
// más lejana desde donde está), con flechas para cambiarlo y el botón que abre el recorrido en Google Maps. Al abrirse pide la ubicación una sola vez;
// sin ella (permiso negado, sin señal GPS) el orden parte de la primera parada y lo avisa.
const ESPERA_UBICACION_MS = 8000;
const TIPO = {
  'AVERÍA': 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
  'INSTALACIÓN': 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  'RECONEXIÓN': 'bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300',
  'MUDANZA': 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
};
// Las flechas van discretas, sin borde, al lado de cada parada (44 px para el dedo).
const BOTON_FLECHA = 'shrink-0 inline-flex items-center justify-center w-11 h-11 rounded-campo text-foreground hover:bg-secondary disabled:opacity-30 disabled:hover:bg-transparent transition-colors';

export default function RutaDelDiaModal({ paradas, sinPunto, onClose }) {
  // undefined: buscando la ubicación; null: no se pudo saber; { lat, lng }: la del técnico.
  const [posicion, setPosicion] = useState(() => (typeof navigator !== 'undefined' && navigator.geolocation ? undefined : null));
  // El orden que el técnico armó con las flechas (null: el sugerido). El sugerido no se guarda: se calcula con la ubicación.
  const [manual, setManual] = useState(null);

  useEffect(() => {
    if (!navigator.geolocation) return undefined;
    let vigente = true;
    navigator.geolocation.getCurrentPosition(
      (r) => { if (vigente) setPosicion({ lat: r.coords.latitude, lng: r.coords.longitude }); },
      () => { if (vigente) setPosicion(null); },
      { timeout: ESPERA_UBICACION_MS, maximumAge: 60000 },
    );
    return () => { vigente = false; };
  }, []);

  const sugerido = useMemo(() => (posicion === undefined ? [] : ordenSugerido(paradas, posicion)), [paradas, posicion]);
  const orden = manual || sugerido;
  const enlaces = useMemo(() => enlacesDeRuta(orden), [orden]);
  const mover = (i, d) => { const n = [...orden]; [n[i], n[i + d]] = [n[i + d], n[i]]; setManual(n); };
  const km = orden.length > 1 ? Math.round(kmDeRuta(orden, posicion)) : 0;
  const buscando = posicion === undefined;

  return (
    <Modal onClose={onClose}>
      <div className="bg-card rounded-card shadow-2xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden border border-border">
        <div className="encabezado-d bg-black px-4 py-3.5 border-b-2 border-red-600 flex items-center gap-3 shrink-0">
          <h2 className="text-lg font-black text-white flex items-center gap-2 min-w-0"><Route className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0" aria-hidden="true" /><span className="truncate">Ruta del día</span></h2>
          <BotonCerrar onClick={onClose} className="ml-auto" />
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {buscando ? (
            <Cargando variante="linea" texto="Buscando tu ubicación..." />
          ) : paradas.length === 0 ? (
            <EstadoVacio compacto icono={MapPinOff} titulo="No hay ruta que armar">Ninguna de tus órdenes de hoy tiene ubicación del cliente ni de la NAP.</EstadoVacio>
          ) : (
            <>
              {/* El resumen en una línea; la regla del orden va abajo, junto al botón. */}
              <p className="text-sm text-muted-foreground">
                {[orden.length === 1 ? '1 parada' : `${orden.length} paradas`, km > 0 ? `unos ${km} km en línea recta` : '', posicion ? 'desde donde estás' : 'desde la primera parada'].filter(Boolean).join(' · ')}
              </p>
              {!posicion && <p className="text-xs font-bold text-amber-800 dark:text-amber-300">No se pudo saber dónde estás. Activa la ubicación del navegador para ordenarlas desde donde estás.</p>}
              {/* Las paradas en una línea de tiempo numerada: la primera, que es a la que se va ahora, en rojo. */}
              <ol>
                {orden.map((p, i) => (
                  <li key={p.id} className="relative flex gap-3 pb-3 last:pb-0">
                    {i < orden.length - 1 && <span aria-hidden="true" className="absolute left-[15px] top-9 bottom-0 w-0.5 bg-border" />}
                    <span className={`relative z-[1] shrink-0 w-8 h-8 rounded-full text-sm font-black inline-flex items-center justify-center tabular-nums ${i === 0 ? 'bg-red-600 text-white' : 'bg-card border-2 border-input text-foreground'}`}>{i + 1}</span>
                    <div className="min-w-0 flex-1 rounded-campo border border-border p-3 flex items-center gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-black text-foreground">
                          <span>{p.codigo}</span>
                          {p.tipoTrabajo && <span className={`text-etiqueta font-bold px-2 py-0.5 rounded-full ${TIPO[p.tipoTrabajo] || 'bg-accent text-foreground'}`}>{oracion(p.tipoTrabajo)}</span>}
                          {p.prioridad && <span className="inline-flex items-center gap-1 text-etiqueta font-black text-red-700 dark:text-red-400"><Flag className="w-3 h-3 fill-current" aria-hidden="true" />Prioridad alta</span>}
                        </p>
                        {p.nombre && <p className="text-sm text-foreground break-words">{p.nombre}</p>}
                        <p className="text-xs text-muted-foreground inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />{p.punto.fuente === FUENTE_NAP ? 'Llega a la NAP' : 'Casa del cliente'}</p>
                      </div>
                      {orden.length > 1 && (
                        <div className="shrink-0 flex flex-col -my-2 -mr-2">
                          <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir ${p.codigo}`} className={BOTON_FLECHA}><ArrowUp className="w-4 h-4" aria-hidden="true" /></button>
                          <button type="button" onClick={() => mover(i, 1)} disabled={i === orden.length - 1} aria-label={`Bajar ${p.codigo}`} className={BOTON_FLECHA}><ArrowDown className="w-4 h-4" aria-hidden="true" /></button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              {manual && <Boton variante="secundario" tamano="normal" icono={RotateCcw} className="w-full max-lg:h-11" onClick={() => setManual(null)}>Volver al orden sugerido</Boton>}
            </>
          )}

          {!buscando && sinPunto.length > 0 && (
            <Aviso plegable nivel="atencion" titulo={sinPunto.length === 1 ? '1 orden no entra en la ruta' : `${sinPunto.length} órdenes no entran en la ruta`}>
              {sinPunto.map((e) => <span key={e.id} className="block"><span className="font-bold">{e.codigo}{e.nombre ? ` · ${e.nombre}` : ''}:</span> no tiene ubicación del cliente ni de la NAP.</span>)}
            </Aviso>
          )}
        </div>

        {!buscando && enlaces.length > 0 && (
          <div className="shrink-0 p-4 border-t border-border space-y-2">
            {enlaces.map((e) => (
              <a key={e.desde} href={e.url} target="_blank" rel="noreferrer" className="inline-flex w-full items-center justify-center gap-2 h-12 px-4 rounded-boton bg-primary hover:bg-primary-hover text-sm font-bold text-white transition-colors shadow-boton">
                <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
                {enlaces.length === 1 ? 'Abrir en Google Maps' : `Ruta ${enlaces.indexOf(e) + 1}: paradas ${e.desde} a ${e.hasta}`}
              </a>
            ))}
            {orden.length > 1 && <p className="text-center text-xs text-muted-foreground">Primero la prioridad alta; luego de la más cercana a la más lejana.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}
