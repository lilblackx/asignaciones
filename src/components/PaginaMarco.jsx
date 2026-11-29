import EncabezadoSimple from './EncabezadoSimple';
import PieVersion from './PieVersion';

// Un módulo del administrador como página dentro del marco, a la derecha del menú lateral: el encabezado de la app (con el botón ☰ en el celular), el contenido y el pie de versión.
//   contexto (opcional): la línea bajo el título en PC.
//   encabezado: { nombre, rol, isDarkMode, setIsDarkMode, handleLogout, onAbrirMenu }
//   pieDentro: el módulo tiene su propia área de desplazamiento y pone el pie al final de ella (ver ContenidoConPie): puesto aquí quedaría siempre a la vista.
export default function PaginaMarco({ titulo, Icono, encabezado, contexto = '', pieDentro = false, children }) {
  return (
    <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
      <EncabezadoSimple titulo={titulo} icono={Icono} contexto={contexto} {...encabezado} />
      <main className="flex-1 w-full animate-fade-in">{children}</main>
      {!pieDentro && <PieVersion />}
    </div>
  );
}
