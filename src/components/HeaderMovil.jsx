import { useEffect, useRef, useState } from 'react';
import { Menu, Plus } from 'lucide-react';
import MenuCuenta from './MenuCuenta';
import { legible } from '../utils/nombreTecnico';
import { ROLES } from '../constants';
import { logosDeTemporada } from '../utils/temporada';
import NotificationBell from './NotificationBell';

// El encabezado del celular (estilo D): sin barra negra. A la izquierda el logo y un saludo con el rol, a la derecha la campana, "Nuevo" (oficina) y
// la persona: un círculo con sus iniciales que abre "Mi cuenta" (MenuCuenta): en el celular, un panel desde abajo.
// El administrador no lleva ese círculo: tiene todo eso en el menú lateral. En PC se usa el Header de siempre.
const ETIQUETA_ROL = { CAJA: 'Caja', ADMIN: 'Administrador', USUARIO: 'Oficina', TECNICO: 'Técnico', ALMACEN: 'Almacén', PROMOTORA: 'Promotora', FINANZAS: 'Finanzas', INFRAESTRUCTURA: 'Infraestructura', ADMINISTRACION: 'Administración', ADMIN_LECTURA: 'Admin solo lectura' };

const primerNombre = (nombre) => {
  const palabra = String(nombre || '').trim().split(/\s+/)[0] || '';
  return palabra ? palabra[0].toUpperCase() + palabra.slice(1).toLowerCase() : '';
};
const iniciales = (nombre) => String(nombre || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || '?';

export default function HeaderMovil({
  currentUser, currentUserName, role, canEditTickets, isDarkMode, setIsDarkMode,
  onOpenReports, onOpenReportes, onOpenHistory, veInventario = false, alertasInventario = 0, onOpenInventario, onOpenFormasPago,
  onOpenCreate, onOpenSidebar, canCerrar, handleLogout, preFinalizadoCount = 0, onOpenPreFinalizados, onOpenNotification, onGoHome, notifications,
}) {
  const isAdmin = role === ROLES.ADMIN || role === ROLES.ADMIN_LECTURA;
  const isTecnico = role === ROLES.TECNICO;
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  const logo = logosDeTemporada().login192;
  const nombre = currentUserName || currentUser;

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false); };
    const tecla = (e) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    document.addEventListener('keydown', tecla);
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', tecla); };
  }, [abierto]);

  return (
    <header className={`sticky top-0 bg-background ${abierto ? 'z-40' : 'z-10'}`}>
    {/* El mismo ancho y relleno que el contenido de la página: en pantallas anchas el título empieza donde empieza la tabla. */}
    <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 pt-3 lg:pt-6 pb-3 lg:pb-4 flex items-center gap-3 lg:gap-4">
      {isAdmin && (
        <button onClick={onOpenSidebar} aria-label="Abrir menú" className="lg:hidden relative shrink-0 inline-flex items-center justify-center w-12 h-12 rounded-boton bg-card text-foreground shadow-card">
          <Menu className="w-5 h-5" aria-hidden="true" />
          {veInventario && alertasInventario > 0 && <span className="absolute top-1 right-1 w-3 h-3 rounded-full bg-primary border-2 border-card" aria-hidden="true" />}
        </button>
      )}
      {isAdmin && (
        <div className="hidden lg:block min-w-0 flex-1">
          <h1 className="text-3xl font-black tracking-tight text-foreground truncate">Panel principal</h1>
          <div className="mt-2 h-1 w-10 rounded-full bg-primary" aria-hidden="true" />
        </div>
      )}
      <button type="button" onClick={onGoHome} aria-label="Volver al inicio" className={`flex items-center gap-3 min-w-0 flex-1 text-left ${isAdmin ? 'lg:hidden' : ''}`}>
        {!isAdmin && <img src={logo} alt="" width="44" height="44" className="w-11 h-11 rounded-campo shrink-0" />}
        <span className="min-w-0 leading-tight">
          <span className="block text-base font-black text-foreground truncate">{isAdmin ? 'Asignaciones' : `Hola, ${primerNombre(nombre)}`}</span>
          <span className="block text-xs font-bold text-muted-foreground truncate">{isAdmin ? primerNombre(nombre) : (ETIQUETA_ROL[role] || role)}</span>
        </span>
      </button>

      {(canEditTickets || isTecnico) && notifications && (
        <NotificationBell
          notifications={notifications.notifications}
          unreadCount={notifications.unreadCount}
          isOpen={notifications.isOpen}
          setIsOpen={notifications.setIsOpen}
          dismissNotification={notifications.dismissNotification}
          clearAll={notifications.clearAll}
          preFinalizadoCount={canEditTickets ? preFinalizadoCount : 0}
          onOpenPreFinalizados={canEditTickets ? onOpenPreFinalizados : undefined}
          onOpenNotification={onOpenNotification}
        />
      )}

      {canEditTickets && (
        <button onClick={onOpenCreate} aria-label="Nueva orden" className="shrink-0 inline-flex items-center justify-center w-12 h-12 rounded-boton bg-primary hover:bg-primary-hover text-primary-foreground shadow-boton transition-colors">
          <Plus className="w-5 h-5" aria-hidden="true" />
        </button>
      )}

      {!isAdmin && (
        <div className="relative shrink-0" ref={ref}>
          <button
            type="button"
            onClick={() => setAbierto(!abierto)}
            aria-label="Mi cuenta y más acciones"
            aria-expanded={abierto}
            className="relative inline-flex items-center justify-center w-12 h-12 rounded-boton bg-foreground text-background text-sm font-black"
          >
            {iniciales(nombre)}
            {veInventario && alertasInventario > 0 && <span className="absolute top-0 right-0 w-3 h-3 rounded-full bg-primary border-2 border-background" aria-hidden="true" />}
          </button>
          {abierto && (
            <MenuCuenta
              iniciales={iniciales(nombre)}
              nombre={legible(nombre || '')}
              detalle={[ETIQUETA_ROL[role] || role, currentUser].filter(Boolean).join(' · ')}
              isDarkMode={isDarkMode}
              setIsDarkMode={setIsDarkMode}
              cerrar={() => setAbierto(false)}
              onFormasPago={isTecnico ? onOpenFormasPago : null}
              onCierre={canCerrar ? onOpenReports : null}
              onReportes={canCerrar ? onOpenReportes : null}
              onHistorial={canCerrar ? onOpenHistory : null}
              onInventario={veInventario ? onOpenInventario : null}
              alertasInventario={alertasInventario}
              onCerrarSesion={handleLogout}
            />
          )}
        </div>
      )}
    </div>
    </header>
  );
}
