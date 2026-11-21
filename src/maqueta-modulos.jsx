/* eslint-disable */
// MAQUETA TEMPORAL (no se sube): el antes y la propuesta de los módulos que faltan (Orden creada, Plantilla final, Ruta del día, Mi cuenta,
// Instala la app y los avisos de sistema). El "antes" usa el componente real cuando se puede abrir solo; si no, copia su marcado.
import { createRoot } from 'react-dom/client';
import {
  ArrowDown, ArrowUp, Bell, Check, CheckCircle2, ChevronRight, Copy, Download, Flag, Landmark, LogOut, MapPin, MessageCircle, Moon,
  Navigation, RefreshCw, Route, Share, Smartphone, SquarePlus, Sun, WifiOff, X,
} from 'lucide-react';
import './index.css';
import WhatsAppMessageModal from './components/modals/WhatsAppMessageModal';
import PlantillaFinalModal from './components/modals/PlantillaFinalModal';
import RutaDelDiaModal from './components/modals/RutaDelDiaModal';
import Segmentado from './components/Segmentado';

const params = new URLSearchParams(location.search);
const vista = params.get('vista') || 'orden-creada';
const oscuro = params.get('tema') === 'oscuro';
document.documentElement.classList.toggle('dark', oscuro);
const noop = () => {};

const MENSAJE = `Hola, Adolrobin. Le saluda Network Speed Fibra.\n\nSu orden AS3 quedó registrada:\n• Avería: sin señal\n• Dirección: Av 66F, Barrio Cuatricentenario, casa 95E-42\n\nEl técnico Gerardo Molero lo contactará hoy. Cualquier duda, responda este mensaje.`;
const PLANTILLA = `CLIENTE: ADOLROBIN ALONSO RODRIGUEZ\nC.I: 30.130.815\nDIRECCIÓN: AV 66F, BARRIO CUATRICENTENARIO\nPLAN: 300 MB\nONU: HWTC1A2B3C4D\nNAP: N10D14 · PUERTO 3\nPOTENCIA: -19.85 / -22.84\nMETROS DE CABLE: 120\nTÉCNICO: GERARDO MOLERO`;
const PARADAS = [
  { id: 1, codigo: 'AO142', nombre: 'Adolrobin Alonso', tipoTrabajo: 'AVERÍA', prioridad: true, punto: { lat: 10.65, lng: -71.62, fuente: 'cliente' } },
  { id: 2, codigo: 'AS3', nombre: 'Cliente de Reinel', tipoTrabajo: 'INSTALACIÓN', prioridad: false, punto: { lat: 10.66, lng: -71.63, fuente: 'nap' } },
  { id: 3, codigo: 'AS1', nombre: 'Cliente de Gerardo', tipoTrabajo: 'AVERÍA', prioridad: false, punto: { lat: 10.67, lng: -71.61, fuente: 'cliente' } },
];

// Fondo oscuro de una ventana, para las propuestas (las de "antes" usan el Modal real).
const Velo = ({ children, abajo = false }) => (
  <div className={`min-h-[844px] w-full flex ${abajo ? 'items-end' : 'items-center'} justify-center p-4`} style={{ background: 'rgba(0,0,0,.55)' }}>{children}</div>
);
const Ventana = ({ children, ancho = 'max-w-md' }) => <div className={`w-full ${ancho} bg-card rounded-card shadow-2xl border border-border overflow-hidden`}>{children}</div>;
const BOTON = 'min-h-12 px-4 rounded-boton text-sm font-black inline-flex items-center justify-center gap-2';
const SECUNDARIO = `${BOTON} border border-input bg-card text-foreground`;

// ---------- Orden creada ----------
function OrdenCreada() {
  return (
    <Velo>
      <Ventana>
        <div className="p-6 text-center">
          <span className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400 inline-flex items-center justify-center"><CheckCircle2 className="w-8 h-8" aria-hidden="true" /></span>
          <h2 className="mt-3 text-xl font-black text-foreground">Orden creada</h2>
          <p className="mt-1 text-sm text-muted-foreground"><span className="font-black text-foreground">AS3</span> · Adolrobin Alonso · asignada a Gerardo M.</p>
        </div>
        <div className="px-5 pb-2">
          <p className="text-xs font-bold text-muted-foreground mb-1.5">Mensaje para el cliente</p>
          <div className="relative rounded-campo bg-sunken border border-border p-3 text-sm text-foreground whitespace-pre-wrap leading-relaxed max-h-40 overflow-hidden">
            {MENSAJE}
            <div className="absolute inset-x-0 bottom-0 h-10" style={{ background: `linear-gradient(transparent, ${oscuro ? '#292524' : '#f5f5f4'})` }} />
          </div>
          <button type="button" className="mt-1 min-h-11 text-xs font-bold text-muted-foreground inline-flex items-center gap-1">Ver todo el mensaje<ChevronRight className="w-3.5 h-3.5" aria-hidden="true" /></button>
        </div>
        <div className="p-5 pt-2 grid gap-2.5">
          <button type="button" className={`${BOTON} bg-red-600 text-white shadow-boton`}><Copy className="w-4 h-4" aria-hidden="true" />Copiar mensaje</button>
          <button type="button" className={SECUNDARIO}>Listo</button>
          <p className="text-center text-xs text-muted-foreground">Pégalo en CZdesk para enviárselo al cliente.</p>
        </div>
      </Ventana>
    </Velo>
  );
}

// ---------- Plantilla final ----------
function Plantilla() {
  return (
    <Velo>
      <Ventana ancho="max-w-lg">
        <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-border">
          <div className="min-w-0">
            <h2 className="text-lg font-black text-foreground">Plantilla final</h2>
            <div className="mt-1.5 h-1 w-8 rounded-full bg-primary" />
            <p className="mt-2 text-sm text-muted-foreground"><span className="font-black text-foreground">AS3</span> · Adolrobin Alonso · instalación finalizada</p>
          </div>
          <button type="button" aria-label="Cerrar" className="w-11 h-11 rounded-full bg-secondary inline-flex items-center justify-center text-foreground"><X className="w-5 h-5" aria-hidden="true" /></button>
        </div>
        <div className="p-5">
          <p className="text-xs font-bold text-muted-foreground mb-1.5">Así se copia</p>
          <div className="rounded-campo bg-sunken border border-border px-4 py-3 text-sm text-foreground whitespace-pre-wrap break-words" style={{ lineHeight: 1.75 }}>{PLANTILLA}</div>
        </div>
        <div className="px-5 pb-5 grid grid-cols-[1fr_2fr] gap-2.5">
          <button type="button" className={SECUNDARIO}>Cerrar</button>
          <button type="button" className={`${BOTON} bg-red-600 text-white shadow-boton`}><Copy className="w-4 h-4" aria-hidden="true" />Copiar plantilla</button>
        </div>
      </Ventana>
    </Velo>
  );
}

// ---------- Ruta del día ----------
function Ruta() {
  return (
    <Velo>
      <Ventana>
        <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-foreground inline-flex items-center gap-2"><Route className="w-5 h-5 text-red-700 dark:text-red-400" aria-hidden="true" />Ruta del día</h2>
            <p className="mt-1 text-sm text-muted-foreground">3 paradas · unos 4 km · desde donde estás</p>
          </div>
          <button type="button" aria-label="Cerrar" className="w-11 h-11 rounded-full bg-secondary inline-flex items-center justify-center text-foreground"><X className="w-5 h-5" aria-hidden="true" /></button>
        </div>
        <ol className="px-5 pb-2">
          {PARADAS.map((p, i) => (
            <li key={p.id} className="relative flex gap-3 pb-3">
              {i < PARADAS.length - 1 && <span aria-hidden="true" className="absolute left-[15px] top-9 bottom-0 w-0.5 bg-border" />}
              <span className={`relative z-[1] shrink-0 w-8 h-8 rounded-full text-sm font-black inline-flex items-center justify-center tabular-nums ${i === 0 ? 'bg-red-600 text-white' : 'bg-card border-2 border-input text-foreground'}`}>{i + 1}</span>
              <div className="min-w-0 flex-1 rounded-campo border border-border bg-card p-3 flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-black text-foreground">
                    {p.codigo}
                    <span className={`text-etiqueta font-bold px-2 py-0.5 rounded-full ${p.tipoTrabajo === 'AVERÍA' ? 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300' : 'bg-blue-100 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300'}`}>{p.tipoTrabajo === 'AVERÍA' ? 'Avería' : 'Instalación'}</span>
                    {p.prioridad && <span className="inline-flex items-center gap-1 text-etiqueta font-black text-red-700 dark:text-red-400"><Flag className="w-3 h-3 fill-current" aria-hidden="true" />Prioridad</span>}
                  </p>
                  <p className="text-sm text-foreground truncate">{p.nombre}</p>
                  <p className="text-xs text-muted-foreground inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" aria-hidden="true" />{p.punto.fuente === 'nap' ? 'Hasta la NAP' : 'Casa del cliente'}</p>
                </div>
                <div className="shrink-0 flex flex-col -my-1 -mr-1">
                  <button type="button" aria-label="Subir" disabled={i === 0} className="w-11 h-9 inline-flex items-center justify-center rounded-campo text-foreground disabled:opacity-30"><ArrowUp className="w-4 h-4" aria-hidden="true" /></button>
                  <button type="button" aria-label="Bajar" disabled={i === PARADAS.length - 1} className="w-11 h-9 inline-flex items-center justify-center rounded-campo text-foreground disabled:opacity-30"><ArrowDown className="w-4 h-4" aria-hidden="true" /></button>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <div className="p-5 pt-2 border-t border-border grid gap-2">
          <button type="button" className={`${BOTON} bg-red-600 text-white shadow-boton`}><Navigation className="w-4 h-4" aria-hidden="true" />Abrir en Google Maps</button>
          <p className="text-center text-xs text-muted-foreground">Primero la prioridad alta; luego de la más cercana a la más lejana.</p>
        </div>
      </Ventana>
    </Velo>
  );
}

// ---------- Mi cuenta ----------
function Cuenta() {
  const fila = 'w-full min-h-12 px-4 flex items-center gap-3 text-sm font-bold text-foreground';
  return (
    <div className="min-h-[844px] w-full flex items-end" style={{ background: 'rgba(0,0,0,.55)' }}>
      <div className="w-full bg-card rounded-t-[28px] shadow-2xl pb-4">
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-border" />
        <div className="px-5 pt-4 pb-4 flex items-center gap-3 border-b border-border">
          <span className="w-12 h-12 rounded-full bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-500/20 dark:text-fuchsia-300 inline-flex items-center justify-center text-base font-black">GM</span>
          <div className="min-w-0">
            <p className="text-base font-black text-foreground">Gerardo Molero</p>
            <p className="text-xs font-bold text-muted-foreground">Técnico · gerardo</p>
          </div>
        </div>
        <div className="px-5 py-4 border-b border-border">
          <p className="text-xs font-bold text-muted-foreground mb-2">Apariencia</p>
          <Segmentado llena tactil ariaLabel="Tema" opciones={[{ id: 'claro', etiqueta: 'Claro', icono: Sun }, { id: 'oscuro', etiqueta: 'Oscuro', icono: Moon }]} valor={oscuro ? 'oscuro' : 'claro'} onCambiar={noop} />
        </div>
        <div className="py-2 border-b border-border">
          <button type="button" className={fila}><Landmark className="w-5 h-5 text-muted-foreground" aria-hidden="true" />Formas de pago<ChevronRight className="w-4 h-4 ml-auto text-muted-foreground" aria-hidden="true" /></button>
          <button type="button" className={fila}><Bell className="w-5 h-5 text-muted-foreground" aria-hidden="true" />Notificaciones<span className="ml-auto text-xs font-bold text-emerald-700 dark:text-emerald-400">Activas</span></button>
        </div>
        <div className="py-2">
          <button type="button" className={`${fila} text-red-700 dark:text-red-400`}><LogOut className="w-5 h-5" aria-hidden="true" />Cerrar sesión</button>
        </div>
        <p className="px-5 pt-1 text-center text-etiqueta text-muted-foreground">Asignaciones · v1.0.0 · 21 nov 2026</p>
      </div>
    </div>
  );
}

// ---------- Instala la app (antes: copia del marcado de InstallGate) ----------
function InstalarAntes() {
  return (
    <div className="min-h-[844px] bg-fondo flex flex-col font-sans">
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="bg-card p-6 sm:p-8 rounded-card shadow-xl max-w-md w-full border border-border text-center">
          <div className="flex justify-center mb-5"><div className="bg-red-100 dark:bg-red-900/30 p-4 rounded-full"><Download className="w-10 h-10 text-red-600 dark:text-red-500" /></div></div>
          <h2 className="text-xl font-black text-foreground mb-2">Instala la app para continuar</h2>
          <p className="text-muted-foreground text-sm mb-6">En el teléfono, las notificaciones de nuevas órdenes y cambios de estado solo llegan con la app instalada en la pantalla de inicio - así funcionan con la pantalla bloqueada.</p>
          <div className="text-left bg-sunken border border-border rounded-campo p-4 space-y-3 text-sm text-card-foreground">
            <p className="flex items-center gap-2"><Share className="w-4 h-4 text-red-600 shrink-0" /> 1. Toca el botón <strong>Compartir</strong> de Safari.</p>
            <p className="flex items-center gap-2"><SquarePlus className="w-4 h-4 text-red-600 shrink-0" /> 2. Elige <strong>"Agregar a inicio"</strong>.</p>
            <p>3. Abre la app desde el ícono nuevo, no desde Safari.</p>
          </div>
          <button type="button" className="mt-4 text-xs font-bold text-muted-foreground underline">Ya la instalé, continuar</button>
        </div>
      </div>
    </div>
  );
}

function Instalar() {
  const paso = (n, Icono, texto) => (
    <li className="flex items-start gap-3">
      <span className="shrink-0 w-8 h-8 rounded-full bg-secondary text-foreground text-sm font-black inline-flex items-center justify-center">{n}</span>
      <p className="pt-1 text-sm text-foreground">{texto}{Icono && <Icono className="inline w-4 h-4 ml-1 -mt-0.5 text-muted-foreground" aria-hidden="true" />}</p>
    </li>
  );
  return (
    <div className="min-h-[844px] bg-fondo flex flex-col">
      <div className="bg-black px-6 pt-10 pb-8 text-center rounded-b-[32px]">
        <img src="/login-transparente.webp" alt="Network Speed" className="mx-auto w-44 h-auto" />
        <p className="mt-3 text-lg font-black text-white">Instala la app</p>
        <p className="mt-1 text-sm text-zinc-400">Así te llegan las órdenes nuevas aunque el teléfono esté bloqueado.</p>
      </div>
      <div className="flex-1 p-5 space-y-4">
        <div className="bg-card rounded-card shadow-card p-5">
          <p className="text-xs font-bold text-muted-foreground mb-3 inline-flex items-center gap-1.5"><Smartphone className="w-4 h-4" aria-hidden="true" />En iPhone (Safari)</p>
          <ol className="space-y-3">
            {paso(1, Share, 'Toca Compartir')}
            {paso(2, SquarePlus, 'Elige “Agregar a inicio”')}
            {paso(3, null, 'Abre la app desde el ícono nuevo')}
          </ol>
        </div>
        <button type="button" className={`${SECUNDARIO} w-full`}>Ya la instalé, continuar</button>
      </div>
    </div>
  );
}

// ---------- Avisos de sistema: actualización y sin conexión ----------
function AvisosAntes() {
  return (
    <div className="min-h-[844px] bg-fondo relative">
      <div className="h-16 bg-card border-b border-border" />
      <div role="status" className="bg-red-700 text-white">
        <div className="px-4 py-2 flex items-center gap-2.5 text-sm font-bold leading-snug"><WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" /><p>Sin conexión. Ves los últimos datos guardados y tus cambios se envían cuando vuelva internet.</p></div>
      </div>
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-sm flex items-center gap-3 bg-black text-white border border-red-600/60 rounded-campo shadow-2xl px-4 py-3">
        <RefreshCw className="w-5 h-5 shrink-0 text-red-500" aria-hidden="true" />
        <div className="flex-1 min-w-0"><p className="text-sm font-bold leading-tight">Actualización disponible</p><p className="text-etiqueta text-zinc-400 leading-tight">Recarga para ver los últimos cambios.</p></div>
        <button type="button" className="min-w-[8rem] px-3 py-1.5 rounded-boton bg-primary text-xs font-bold shadow-boton">Actualizar</button>
      </div>
    </div>
  );
}

function Avisos() {
  return (
    <div className="min-h-[844px] bg-fondo relative">
      <div className="h-16 bg-card border-b border-border" />
      <div role="status" className="bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200 border-b border-amber-300 dark:border-amber-500/30">
        <div className="px-4 py-2.5 flex items-center gap-2.5 text-sm leading-snug">
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <p><span className="font-black">Sin conexión.</span> Tus cambios se guardan aquí y se envían al volver internet.</p>
        </div>
      </div>
      <div className="absolute bottom-4 inset-x-4 bg-card rounded-card shadow-2xl border border-border p-4 flex items-center gap-3">
        <span className="shrink-0 w-10 h-10 rounded-campo bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300 inline-flex items-center justify-center"><Download className="w-5 h-5" aria-hidden="true" /></span>
        <div className="flex-1 min-w-0"><p className="text-sm font-black text-foreground leading-tight">Hay una versión nueva</p><p className="text-xs text-muted-foreground leading-tight mt-0.5">Se instala en un segundo.</p></div>
        <button type="button" className={`${BOTON} min-h-11 bg-red-600 text-white shadow-boton`}><RefreshCw className="w-4 h-4" aria-hidden="true" />Actualizar</button>
      </div>
    </div>
  );
}

const VISTAS = {
  'orden-creada-antes': () => <WhatsAppMessageModal mensaje={MENSAJE} onCopy={noop} onClose={noop} />,
  'orden-creada': OrdenCreada,
  'plantilla-antes': () => <PlantillaFinalModal orden={{ codigo: 'AS3', nombre: 'Adolrobin Alonso' }} texto={PLANTILLA} onCopy={noop} onClose={noop} />,
  plantilla: Plantilla,
  'ruta-antes': () => <RutaDelDiaModal paradas={PARADAS} sinPunto={[]} onClose={noop} />,
  ruta: Ruta,
  cuenta: Cuenta,
  'instalar-antes': InstalarAntes,
  instalar: Instalar,
  'avisos-antes': AvisosAntes,
  avisos: Avisos,
};

function Maqueta() {
  const Vista = VISTAS[vista];
  return <div id="maqueta" className="w-[390px] min-h-[844px] bg-fondo text-foreground"><Vista /></div>;
}

createRoot(document.getElementById('raiz')).render(<Maqueta />);
