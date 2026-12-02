import { useEffect, useRef, useState } from 'react';
import { Banknote, BarChart, Cable, ChevronsLeft, ClipboardCheck, ClipboardList, Coins, History, Home, Landmark, LocateFixed, LogOut, MonitorSmartphone, Moon, Network, PackageCheck, Settings, ShieldCheck, Sun, TrendingUp, Users, Wallet, X } from 'lucide-react';
import { ADMINISTRACION_ACTIVA, CAJA_ACTIVA, etiquetaRol } from '../constants';
import { logosDeTemporada } from '../utils/temporada';
import { iniciales } from '../utils/nombreTecnico';
import { usePresencia } from '../hooks/usePresencia';

const CLAVE_COLAPSADO = 'sidebar-colapsado';
// Los botones del pie (tema y cerrar sesión): cuadrados redondeados con su propio fondo y borde, no iconos sueltos.
const BOTON_PIE = 'shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-boton bg-card text-muted-foreground hover:text-foreground hover:bg-accent shadow-card transition-colors';

// Todo lo que se mueve al contraer o expandir el menú (el ancho, el encabezado, los textos, el pie) usa la misma duración y la misma curva: así se siente como un solo movimiento y no como piezas que
// saltan; la curva es simétrica (arranca y frena suave) porque una que arranca de golpe se nota a tirones cuando la pantalla no da todos los cuadros. Solo en pantallas grandes (en el celular el menú es un panel que se desliza) y sin movimiento para quien lo tiene desactivado en su sistema.
const MOV = 'lg:duration-[280ms] lg:ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none';

const leerColapsado = () => { try { return localStorage.getItem(CLAVE_COLAPSADO) === '1'; } catch { return false; } };
const guardarColapsado = (valor) => { try { localStorage.setItem(CLAVE_COLAPSADO, valor ? '1' : '0'); } catch { /* sin almacenamiento: queda solo en esta sesión */ } };

// El menú lateral del administrador: todos los módulos de la app agrupados por tema. En pantallas grandes queda fijo a la izquierda (expandido o compacto, solo íconos, y recuerda
// cuál dejaste); en el celular es un panel que se abre con el botón ☰ del encabezado. Los de la oficina abren su ventana; Finanzas y Ventas abren su pantalla completa; Almacén es la
// misma pantalla de Materiales. "Envíos al inventario" solo sale para quien tiene ese acceso (`veInventario`).
//   acciones: { inicio, modulo(id) }: `inicio` vuelve a la oficina y `modulo(id)` abre el módulo (CIERRE, REPORTES, HISTORIAL, REVISION, ADMINISTRACION, FINANZAS, TASA, TECNICOS, USUARIOS, ALMACEN, INFRAESTRUCTURA, INVENTARIO, CAJA o PROMOTORA) como página dentro del marco.
//   nombre, rol, isDarkMode, onCambiarTema, onSalir: el pie del menú (quién está conectado, el tema y cerrar sesión).
//   activo: el módulo que está a la vista ('oficina', 'revision', 'finanzas', 'almacen' o 'ventas'); los demás son ventanas que se abren encima.
export default function Sidebar({ acciones, veInventario = false, veEstaciones = false, veUbicacion = false, alertasInventario = 0, abierto = false, activo = 'oficina', nombre = '', rol = '', isDarkMode = true, onCambiarTema, onSalir, onCerrar }) {
  const [colapsado, setColapsado] = useState(leerColapsado);
  // El menú del celular se desliza al abrir y al cerrar: se mantiene montado mientras dura la salida.
  const { montado, saliendo } = usePresencia(abierto, 200);
  // El logo de Navidad solo en el menú (y en el login), por fechas; el ícono de la app instalada no cambia (ver utils/temporada).
  const logos = logosDeTemporada();
  // Si la lista de módulos no cabe, un degradado sobre el pie avisa de que sigue hacia abajo (se quita al llegar al final).
  const listaRef = useRef(null);
  const [masAbajo, setMasAbajo] = useState(false);
  const medirLista = () => { const e = listaRef.current; if (e) setMasAbajo(e.scrollHeight - e.scrollTop - e.clientHeight > 4); };
  useEffect(() => {
    const e = listaRef.current;
    if (!e || typeof ResizeObserver === 'undefined') return undefined;
    const obs = new ResizeObserver(() => medirLista());
    obs.observe(e);
    if (e.firstElementChild) obs.observe(e.firstElementChild);
    return () => obs.disconnect();
  }, [colapsado, abierto, veInventario, veEstaciones, veUbicacion]);

  const alternar = () => setColapsado((c) => { guardarColapsado(!c); return !c; });

  // En el celular el panel se cierra con Escape.
  useEffect(() => {
    if (!abierto) return undefined;
    const tecla = (e) => { if (e.key === 'Escape') onCerrar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [abierto, onCerrar]);

  const grupos = [
    { titulo: 'Operación', items: [
      { id: 'oficina', Icono: Home, nombre: 'Panel principal', accion: acciones.inicio },
      { id: 'cierre', Icono: BarChart, nombre: 'Cierre', accion: () => acciones.modulo('CIERRE') },
      { id: 'reportes', Icono: ClipboardList, nombre: 'Reportes', accion: () => acciones.modulo('REPORTES') },
      { id: 'historial', Icono: History, nombre: 'Historial', accion: () => acciones.modulo('HISTORIAL') },
    ] },
    { titulo: 'Dinero', items: [
      ...(CAJA_ACTIVA ? [{ id: 'caja', Icono: Banknote, nombre: 'Caja', accion: () => acciones.modulo('CAJA') }] : []),
      { id: 'revision', Icono: ClipboardCheck, nombre: 'Revisión de órdenes', accion: () => acciones.modulo('REVISION') },
      ...(ADMINISTRACION_ACTIVA ? [{ id: 'administracion', Icono: Landmark, nombre: 'Administración', accion: () => acciones.modulo('ADMINISTRACION') }] : []),
      { id: 'finanzas', Icono: Wallet, nombre: 'Finanzas', accion: () => acciones.modulo('FINANZAS') },
      { id: 'tasa', Icono: Coins, nombre: 'Tasa y pagos', accion: () => acciones.modulo('TASA') },
    ] },
    { titulo: 'Equipo', items: [
      { id: 'tecnicos', Icono: Users, nombre: 'Técnicos', accion: () => acciones.modulo('TECNICOS') },
      { id: 'usuarios', Icono: ShieldCheck, nombre: 'Usuarios', accion: () => acciones.modulo('USUARIOS') },
      ...(veUbicacion ? [{ id: 'ubicacion', Icono: LocateFixed, nombre: 'Ubicación', accion: () => acciones.modulo('UBICACION') }] : []),
      ...(veEstaciones ? [{ id: 'estaciones', Icono: MonitorSmartphone, nombre: 'Estaciones', accion: () => acciones.modulo('ESTACIONES') }] : []),
    ] },
    { titulo: 'Inventario y ventas', items: [
      { id: 'almacen', Icono: Cable, nombre: 'Almacén', accion: () => acciones.modulo('ALMACEN') },
      ...(veInventario ? [{ id: 'inventario', Icono: PackageCheck, nombre: 'Envíos al inventario', alertas: alertasInventario, accion: () => acciones.modulo('INVENTARIO') }] : []),
      { id: 'infraestructura', Icono: Network, nombre: 'Infraestructura', accion: () => acciones.modulo('INFRAESTRUCTURA') },
      { id: 'ventas', Icono: TrendingUp, nombre: 'Ventas', accion: () => acciones.modulo('PROMOTORA') },
    ] },
    { titulo: 'Sistema', items: [
      { id: 'configuracion', Icono: Settings, nombre: 'Configuración', accion: () => acciones.modulo('CONFIGURACION') },
    ] },
  ];

  const abrir = (fn) => () => { onCerrar(); fn(); };

  return (
    <>
      {montado && <div className={`fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden ${saliendo ? 'animate-modal-fondo-salida' : 'animate-modal-fondo'}`} onClick={onCerrar} aria-hidden="true" />}
      <aside
        aria-label="Módulos"
        className={`${montado ? `fixed inset-y-0 left-0 z-40 w-64 flex ${saliendo ? 'animate-drawer-salida' : 'animate-drawer-entrada'} lg:animate-none` : 'hidden'} lg:flex lg:sticky lg:top-4 lg:h-[calc(100dvh-2rem)] lg:m-4 lg:rounded-card lg:z-20 lg:shrink-0 lg:transition-[width] ${MOV} ${colapsado ? 'lg:w-[4.5rem]' : 'lg:w-60'} flex-col bg-card max-lg:rounded-r-card shadow-card max-lg:overflow-hidden text-foreground overflow-hidden`}
      >
        {/* En PC el encabezado es un lienzo con el logo y el botón puestos en posiciones fijas: al contraer, el logo se corre al centro y el botón baja debajo de él, deslizándose (antes cambiaban de golpe). */}
        <div className={`relative flex items-center justify-between gap-2 px-3 h-16 shrink-0 border-b border-border text-foreground lg:block lg:px-0 lg:transition-[height] ${MOV} ${colapsado ? 'lg:h-[6.25rem]' : 'lg:h-16'}`}>
          <button type="button" onClick={abrir(acciones.inicio)} title="Volver al dashboard principal" aria-label="Network Speed: volver al dashboard principal" className={`flex items-center min-w-0 rounded-boton hover:opacity-80 transition-opacity lg:absolute lg:top-3 lg:transition-[left,opacity] ${MOV} ${colapsado ? 'lg:left-4' : 'lg:left-3'}`}>
            <span className="flex items-center gap-2.5 min-w-0"><img src={logos.login192} alt="" width="40" height="40" className="w-10 h-10 rounded-campo shrink-0" /><span className={`min-w-0 text-left leading-tight lg:transition-[opacity,max-width] ${MOV} ${colapsado ? 'lg:max-w-0 lg:opacity-0' : 'lg:max-w-[7.5rem]'}`}><span className="block text-sm font-black text-foreground truncate">Network Speed</span><span className="block text-xs text-muted-foreground truncate">Asignaciones</span></span></span>
          </button>
          <button
            type="button"
            onClick={alternar}
            aria-label={colapsado ? 'Expandir menú' : 'Contraer menú'}
            title={colapsado ? 'Expandir menú' : 'Contraer menú'}
            className={`hidden lg:flex lg:absolute shrink-0 items-center justify-center w-7 h-7 rounded-boton text-muted-foreground hover:text-foreground hover:bg-accent lg:[transition:left_280ms_cubic-bezier(0.4,0,0.2,1),top_280ms_cubic-bezier(0.4,0,0.2,1),background-color_150ms,color_150ms] motion-reduce:[transition:none] ${colapsado ? 'lg:left-[1.375rem] lg:top-14' : 'lg:left-[12.5rem] lg:top-[1.125rem]'}`}
          >
            {/* Una sola flecha que gira: antes se cambiaba una por otra de golpe. */}
            <ChevronsLeft className={`w-4 h-4 lg:transition-transform ${MOV} ${colapsado ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          <button type="button" onClick={onCerrar} aria-label="Cerrar menú" className="relative flex items-center justify-center p-1.5 rounded-boton after:absolute after:-inset-2 text-muted-foreground hover:bg-accent lg:hidden"><X className="w-5 h-5" aria-hidden="true" /></button>
        </div>

        <div className="relative flex-1 min-h-0 flex flex-col">
        <nav ref={listaRef} onScroll={medirLista} className="flex-1 min-h-0 px-2 py-2 overflow-y-auto overflow-x-hidden lista-menu">
          {grupos.map((g) => (
            <section key={g.titulo} aria-label={g.titulo}>
              {/* El título del grupo se pliega (alto, relleno y opacidad) mientras aparece la línea que lo reemplaza en el menú compacto: así las filas de abajo suben y bajan sin saltos. */}
              <h2 className={`px-3 pt-3 pb-1 text-etiqueta font-bold text-muted-foreground lg:overflow-hidden lg:whitespace-nowrap lg:transition-[max-height,padding,opacity] ${MOV} ${colapsado ? 'lg:max-h-0 lg:py-0 lg:opacity-0' : 'lg:max-h-10'}`}>{g.titulo}</h2>
              <div className={`hidden lg:block h-px bg-accent mx-2 transition-[margin,opacity] ${MOV} ${colapsado ? 'my-3 opacity-100' : 'my-0 opacity-0'}`} aria-hidden="true" />
              <ul className="flex flex-col gap-0.5">
                {g.items.map(({ id, Icono, nombre, alertas, accion }) => {
                  const actual = id === activo;
                  return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={abrir(accion)}
                      title={nombre}
                      aria-current={actual ? 'page' : undefined}
                      className={`relative w-full flex items-center gap-3 rounded-boton px-3 py-1.5 max-lg:py-3 text-sm font-bold transition-colors lg:[transition:padding_280ms_cubic-bezier(0.4,0,0.2,1),background-color_150ms,color_150ms] motion-reduce:[transition:none] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 ${colapsado ? 'lg:px-[18px]' : ''} ${actual ? 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-200 font-black' : 'text-foreground hover:bg-secondary'}`}
                    >
                      <Icono className="w-5 h-5 shrink-0" aria-hidden="true" />
                      {/* El texto se desvanece y se recorta en lugar de desaparecer de golpe; sigue en el documento, así que el botón conserva su nombre accesible aunque el menú esté compacto. */}
                      <span className={`truncate lg:transition-[opacity,max-width] ${MOV} ${colapsado ? 'lg:max-w-0 lg:opacity-0' : alertas > 0 ? 'lg:max-w-[8.5rem]' : 'lg:max-w-[10.5rem]'}`}>{nombre}</span>
                      {alertas > 0 && (
                        <span className={`min-w-[1.25rem] text-center rounded-full px-1.5 py-0.5 text-etiqueta font-black max-lg:ml-auto lg:absolute lg:transition-[top,right,transform] ${MOV} ${actual ? 'bg-white text-red-600' : 'bg-red-600 text-white'} ${colapsado ? 'lg:top-0.5 lg:right-2 lg:translate-y-0' : 'lg:top-1/2 lg:right-3 lg:-translate-y-1/2'}`}>{alertas}</span>
                      )}
                    </button>
                  </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
        <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-card to-transparent transition-opacity duration-200 ${masAbajo ? 'opacity-100' : 'opacity-0'}`} />
        </div>

        {/* El pie es una tarjeta redondeada que flota dentro del menú (como las demás tarjetas de la app), no una franja recta. */}
        <div className="shrink-0 p-2">
          {/* El fondo de la tarjeta queda fijo y lo de adentro entra con un desvanecido corto al cambiar de forma (fila a columna): así el cambio no se ve como un salto. */}
          <div className="rounded-campo bg-secondary">
          <div key={colapsado ? 'compacto' : 'completo'} className={`p-1.5 flex items-center gap-2 lg:animate-fade-in ${colapsado ? 'lg:flex-col' : ''}`}>
            {/* Las iniciales en un círculo (como los técnicos de la lista) con el punto verde de "conectado" en la esquina; el nombre y el rol al lado. */}
            <span aria-hidden="true" className="relative shrink-0 w-8 h-8 rounded-full bg-foreground text-background inline-flex items-center justify-center text-etiqueta font-black leading-none">
              {iniciales(nombre)}
              <span className="absolute -right-0.5 -bottom-0.5 w-2.5 h-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400 border-2 border-secondary" />
            </span>
            <div className={`min-w-0 flex-1 leading-tight ${colapsado ? 'lg:hidden' : ''}`} title={`${nombre} · conectado`}>
              <p className="truncate text-sm font-black text-foreground">{nombre}</p>
              <p className="truncate text-etiqueta font-bold text-muted-foreground">{etiquetaRol(rol)}</p>
            </div>
            <button type="button" onClick={onCambiarTema} aria-label="Cambiar tema" title="Cambiar tema" className={BOTON_PIE}>
              {isDarkMode ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>
            <button type="button" onClick={onSalir} aria-label="Cerrar sesión" title="Cerrar sesión" className={BOTON_PIE}>
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          </div>
        </div>

      </aside>
    </>
  );
}
