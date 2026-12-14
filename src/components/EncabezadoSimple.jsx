import { lazy, Suspense, useState } from 'react';
import { LogOut, Menu, Moon, Plus, Sun } from 'lucide-react';
import { ID_ACCIONES_ENCABEZADO } from './AccionesEncabezado';
import AvisoSinConexion from './AvisoSinConexion';
import BotonIcono from './BotonIcono';
import Boton from './Boton';
import MenuCuenta from './MenuCuenta';
import { iniciales } from '../utils/iniciales';
import { legible } from '../utils/nombreTecnico';
import { logosDeTemporada } from '../utils/temporada';

const ConfirmModal = lazy(() => import('./modals/ConfirmModal'));

// Encabezado de las pantallas de solo lectura (almacén y promotora): mismo estilo que el de la app, sin menú ni
// acciones de edición. Cerrar sesión pide confirmación, como en el resto de la app.
// `tituloCorto` (opcional): el título para pantallas muy angostas.
// El título va solo, en letra pesada y apretada, sobre la línea roja gruesa (la firma de la app): sin icono al lado.
// `accion` (opcional): el botón rojo con "+" del encabezado de la app ({ texto, onClick, deshabilitado, ayuda }; `ayuda` es el nombre completo para el tooltip y los lectores); en celular solo el "+".
// `contexto` (opcional): una línea de contexto bajo el título, solo en PC (p. ej. la última actualización).
// Las acciones principales del módulo en PC van en el lugar que deja AccionesEncabezado, a la derecha del título. En PC la derecha son dos grupos separados por una raya: las acciones del módulo (Actualizar, Exportar, el botón rojo) y la cuenta (nombre, campana, tema y salir, estos dos sin borde); `lg:order-N` los ordena sin mover nada en el celular.
// `onAbrirMenu` (opcional): el botón ☰ que abre el menú lateral en el celular (el administrador que está en este módulo dentro del menú lateral).
export default function EncabezadoSimple({ titulo, tituloCorto = null, nombre, rol, isDarkMode, setIsDarkMode, handleLogout, accion = null, onAbrirMenu = null, contexto = '', campana = null }) {
  const [confirmando, setConfirmando] = useState(false);
  const [cuentaAbierta, setCuentaAbierta] = useState(false);
  // Dentro del menú lateral del administrador (`onAbrirMenu`), su nombre, el tema y cerrar sesión están en el pie de ese menú.
  const enMarco = !!onAbrirMenu;

  return (
    <>
      <header className={`encabezado-d encabezado-pagina bg-black text-white shadow-md sticky top-0 border-b-4 border-red-600 ${cuentaAbierta ? 'z-40' : 'z-10'}`}>
        <div className="px-4 sm:px-6 py-2 lg:pt-6 lg:pb-3 min-h-[60px] lg:min-h-0 flex justify-between items-center gap-2 max-w-[1400px] mx-auto w-full">
          {onAbrirMenu && (
            <BotonIcono icono={Menu} etiqueta="Abrir menú" titulo="Menú" tono="encabezado" tamano="encabezado" className="lg:hidden" onClick={onAbrirMenu} />
          )}
          {/* En celular, el mismo orden que en el resto de la app: el logo (o ☰), el título a la izquierda y la persona en su círculo. */}
          {!enMarco && <img src={logosDeTemporada().login192} alt="" width="44" height="44" className="lg:hidden w-11 h-11 rounded-campo shrink-0" />}
          <div className="min-w-0 flex-1">
            <h1 className={`min-w-0 shrink flex items-center gap-2 text-base min-[400px]:text-lg sm:text-2xl font-black tracking-tight lg:text-3xl lg:leading-tight`}>
              {/* `tituloCorto`: en pantallas de menos de 400 px el título largo no cabe junto a los botones. */}
              <span className="truncate">{tituloCorto ? <><span className="min-[400px]:hidden">{tituloCorto}</span><span className="hidden min-[400px]:inline">{titulo}</span></> : titulo}</span>
            </h1>
            {contexto && <p className="hidden lg:block text-etiqueta leading-tight mt-0.5 text-muted-foreground truncate">{contexto}</p>}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <div id={ID_ACCIONES_ENCABEZADO} className="hidden lg:contents" />
            {!enMarco && <div className="hidden lg:flex flex-col items-end leading-tight min-w-0 lg:order-3 lg:ml-1 lg:pl-4 lg:border-l lg:border-zinc-700">
              <span className="text-xs sm:text-sm font-bold leading-none text-red-700 dark:text-red-400 max-w-[8rem] sm:max-w-[16rem] truncate">{nombre}</span>
              <span className="text-etiqueta font-bold text-muted-foreground">{rol}</span>
            </div>}
            {campana && <div className="flex items-center lg:order-4">{campana}</div>}
            {!enMarco && <BotonIcono icono={isDarkMode ? Sun : Moon} etiqueta="Cambiar tema" tono="encabezado" tamano="encabezado" className="max-lg:hidden lg:order-5" onClick={() => setIsDarkMode(!isDarkMode)} />}
            {accion && (
              <Boton variante="principal" className="px-3 text-sm" type="button" onClick={accion.onClick} disabled={accion.deshabilitado} aria-label={accion.ayuda || accion.texto} title={accion.ayuda || accion.texto}>
                <Plus className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">{accion.texto}</span>
              </Boton>
            )}
            {!enMarco && (
              <>
                <BotonIcono icono={LogOut} etiqueta="Cerrar sesión" tono="encabezado" tamano="encabezado" className="max-lg:hidden lg:order-6" onClick={() => setConfirmando(true)} />
                <div className="relative shrink-0 lg:hidden">
                  <button type="button" onClick={() => setCuentaAbierta((v) => !v)} aria-label="Mi cuenta y más acciones" aria-expanded={cuentaAbierta} className="inline-flex items-center justify-center w-12 h-12 rounded-boton bg-foreground text-background text-sm font-black">{iniciales(nombre)}</button>
                  {cuentaAbierta && (
                    <MenuCuenta iniciales={iniciales(nombre)} nombre={legible(nombre || '')} detalle={rol} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} cerrar={() => setCuentaAbierta(false)} onCerrarSesion={() => setConfirmando(true)} />
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>
      <AvisoSinConexion />

      {confirmando && (
        <Suspense fallback={null}>
          <ConfirmModal
            color="red"
            title="¿Cerrar la sesión?"
            description="Deberás volver a ingresar tu usuario y clave para continuar."
            confirmLabel="Cerrar la sesión"
            zIndexClass="z-[70]"
            onCancel={() => setConfirmando(false)}
            onConfirm={handleLogout}
          />
        </Suspense>
      )}
    </>
  );
}
