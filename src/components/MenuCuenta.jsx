import { BarChart, Bell, ChevronRight, ClipboardList, History, Landmark, LogOut, Moon, PackageCheck, Sun } from 'lucide-react';
import Segmentado from './Segmentado';
import PieVersion from './PieVersion';

// "Mi cuenta": en el celular, un panel que sube desde abajo (quién es, la apariencia, los accesos, las notificaciones, cerrar sesión y la versión); en PC, el menú junto al círculo.
// Lo abre el encabezado (HeaderMovil), que también lo cierra al tocar fuera o con Escape. `cerrar()` lo cierra; los accesos lo cierran antes de abrir lo suyo.
const FILA = 'w-full flex items-center gap-3 px-5 min-h-12 text-sm font-bold text-foreground hover:bg-secondary transition-colors';
const ICONO = 'w-5 h-5 shrink-0 text-muted-foreground';

// Solo se lee el permiso del navegador; activarlas se hace desde el aviso de la pantalla.
const notificacionesActivas = () => typeof Notification !== 'undefined' && Notification.permission === 'granted';

export default function MenuCuenta({
  iniciales, nombre, detalle, isDarkMode, setIsDarkMode, cerrar, onFormasPago = null, onCierre = null, onReportes = null, onHistorial = null,
  onInventario = null, alertasInventario = 0, onCerrarSesion,
}) {
  const activas = notificacionesActivas();
  const acceso = (Icono, texto, onClick, extra = null) => (
    <button type="button" onClick={() => { cerrar(); onClick(); }} className={FILA}>
      <Icono className={ICONO} aria-hidden="true" /> {texto}
      {extra || <ChevronRight className="w-4 h-4 ml-auto text-muted-foreground" aria-hidden="true" />}
    </button>
  );

  return (
    <>
      <div className="lg:hidden fixed inset-0 bg-black/55 animate-fade-in" aria-hidden="true" onClick={cerrar} />
      <div
        role="dialog"
        aria-label="Mi cuenta"
        className="bg-card border border-border overflow-y-auto shadow-2xl max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:max-h-[88dvh] max-lg:rounded-t-[28px] max-lg:animate-fade-in-up lg:absolute lg:right-0 lg:top-full lg:mt-2 lg:w-80 lg:max-h-[80dvh] lg:rounded-card lg:shadow-card"
      >
        <div aria-hidden="true" className="lg:hidden mx-auto mt-2 h-1.5 w-10 rounded-full bg-border" />
        <div className="px-5 py-4 flex items-center gap-3 border-b border-border">
          <span aria-hidden="true" className="shrink-0 w-12 h-12 rounded-full bg-foreground text-background inline-flex items-center justify-center text-base font-black">{iniciales}</span>
          <div className="min-w-0">
            <p className="text-base font-black text-foreground truncate">{nombre}</p>
            <p className="text-xs font-bold text-muted-foreground truncate">{detalle}</p>
          </div>
        </div>

        <div className="px-5 py-4 border-b border-border">
          <p className="text-xs font-bold text-muted-foreground mb-2">Apariencia</p>
          <Segmentado llena tactil ariaLabel="Tema" opciones={[{ id: 'claro', etiqueta: 'Claro', icono: Sun }, { id: 'oscuro', etiqueta: 'Oscuro', icono: Moon }]} valor={isDarkMode ? 'oscuro' : 'claro'} onCambiar={(tema) => setIsDarkMode(tema === 'oscuro')} />
        </div>

        <div className="py-2 border-b border-border">
          {onFormasPago && acceso(Landmark, 'Formas de pago', onFormasPago)}
          {onCierre && acceso(BarChart, 'Cierre', onCierre)}
          {onReportes && acceso(ClipboardList, 'Reportes', onReportes)}
          {onHistorial && acceso(History, 'Historial', onHistorial)}
          {onInventario && acceso(PackageCheck, 'Envíos al inventario', onInventario, alertasInventario > 0 ? <span className="ml-auto min-w-[1.25rem] text-center rounded-full bg-primary text-primary-foreground px-1.5 py-0.5 text-xs font-black">{alertasInventario}</span> : null)}
          <p className={`${FILA} hover:bg-transparent`}>
            <Bell className={ICONO} aria-hidden="true" /> Notificaciones
            <span className={`ml-auto text-xs font-bold ${activas ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-800 dark:text-amber-300'}`}>{activas ? 'Activas' : 'Sin activar'}</span>
          </p>
        </div>

        <div className="py-2">
          <button type="button" onClick={() => { cerrar(); onCerrarSesion(); }} className={`${FILA} text-destructive`}><LogOut className="w-5 h-5 shrink-0" aria-hidden="true" /> Cerrar sesión</button>
        </div>
        <PieVersion />
      </div>
    </>
  );
}
