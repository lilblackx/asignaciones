import { Loader2 } from 'lucide-react';

// El indicador de carga de toda la app: esqueletos (barras grises que laten con la forma de lo que viene), con `role="status"` y el texto solo para el lector de pantalla.
//   variante="bloque" (por defecto): en el sitio de una sección que todavía no llegó (una tabla, un historial, un tabulador); una tarjeta con renglones.
//   variante="lista": tres tarjetas de esqueleto donde va a ir una lista de tarjetas.
//   variante="linea": dos barras cortas, para un dato suelto (un campo, una nota).
//   variante="pantalla": la app mientras arranca (encabezado, título, cifras y tarjetas); llena a su contenedor (ver LoadingScreen). Con `velo`, la rueda sobre una ventana que se está bajando:
//   ahí no hay forma que anticipar.
// Para el texto de un botón que está procesando se usa `Spinner` (ver Spinner.jsx); para el ícono de "actualizar" que gira, el propio ícono.
// `texto`: lo que se está cargando ("Cargando cobros..."). Con prefers-reduced-motion las barras no laten (ver .esqueleto en index.css) y la rueda parpadea en vez de girar.
const RUEDA = 'text-primary animate-spin motion-reduce:animate-pulse';

// Una tarjeta de esqueleto: título corto, línea larga, línea media y una fila de botones.
const TarjetaEsqueleto = () => (
  <div className="rounded-card bg-card shadow-card p-4 space-y-3" aria-hidden="true">
    <div className="esqueleto h-5 w-2/5" />
    <div className="esqueleto h-4 w-full" />
    <div className="esqueleto h-4 w-3/5" />
    <div className="flex gap-2 pt-1"><div className="esqueleto h-9 flex-1" /><div className="esqueleto h-9 flex-1" /></div>
  </div>
);

// Un renglón de tabla o historial: dos líneas a la izquierda y un dato corto a la derecha.
const RenglonEsqueleto = ({ ancho }) => (
  <div className="flex items-center gap-4 px-4 py-3.5">
    <div className="min-w-0 flex-1 space-y-2">
      <div className={`esqueleto h-4 ${ancho}`} />
      <div className="esqueleto h-3 w-2/5" />
    </div>
    <div className="esqueleto h-5 w-16 shrink-0" />
  </div>
);
const ANCHOS = ['w-3/5', 'w-4/5', 'w-1/2', 'w-2/3'];

const BloqueEsqueleto = () => (
  <div className="rounded-card bg-card shadow-card overflow-hidden" aria-hidden="true">
    <div className="flex items-center justify-between gap-4 border-b border-border px-4 py-3.5">
      <div className="esqueleto h-5 w-1/3" />
      <div className="esqueleto h-4 w-20" />
    </div>
    <div className="divide-y divide-border">{ANCHOS.map((a) => <RenglonEsqueleto key={a} ancho={a} />)}</div>
  </div>
);

const CifraEsqueleto = () => (
  <div className="rounded-card bg-card shadow-card p-4 space-y-2.5">
    <div className="esqueleto h-3 w-1/2" />
    <div className="esqueleto h-7 w-1/3" />
  </div>
);

// La app que va a aparecer: encabezado (nombre y dos botones redondos), título, dos cifras y tarjetas.
const PantallaEsqueleto = () => (
  <div className="flex-1 w-full flex flex-col" aria-hidden="true">
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border bg-card">
      <div className="esqueleto h-6 w-28" />
      <div className="flex gap-2"><div className="esqueleto h-10 w-10 rounded-full" /><div className="esqueleto h-10 w-10 rounded-full" /></div>
    </div>
    <div className="w-full max-w-3xl mx-auto px-4 py-5 space-y-3">
      <div className="esqueleto h-7 w-1/2" />
      <div className="grid grid-cols-2 gap-3"><CifraEsqueleto /><CifraEsqueleto /></div>
      <TarjetaEsqueleto />
      <TarjetaEsqueleto />
    </div>
  </div>
);

export default function Cargando({ texto = 'Cargando...', variante = 'bloque', velo = false, className = '' }) {
  if (variante === 'pantalla' && velo) {
    return (
      <div role="status" className={`fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4 text-center ${className}`}>
        <Loader2 className={`w-10 h-10 ${RUEDA}`} aria-hidden="true" />
        {texto ? <p className="text-sm font-bold text-white">{texto}</p> : <span className="sr-only">Cargando...</span>}
      </div>
    );
  }
  if (variante === 'linea') {
    return (
      <div role="status" className={`inline-flex flex-col gap-1.5 ${className}`}>
        <span className="sr-only">{texto}</span>
        <div className="esqueleto h-3 w-40 max-w-full" aria-hidden="true" />
        <div className="esqueleto h-3 w-24 max-w-full" aria-hidden="true" />
      </div>
    );
  }
  const forma = variante === 'pantalla' ? <PantallaEsqueleto />
    : variante === 'lista' ? [0, 1, 2].map((i) => <TarjetaEsqueleto key={i} />)
      : <BloqueEsqueleto />;
  return (
    <div role="status" className={`${variante === 'pantalla' ? 'flex-1 w-full flex flex-col' : 'space-y-2.5'} ${className}`}>
      <span className="sr-only">{texto}</span>
      {forma}
    </div>
  );
}
