import PieVersion from './PieVersion';

// Para los módulos con un área de desplazamiento propia (la búsqueda o los filtros quedan fijos y solo se desplaza la lista): el pie de versión va al final de lo que se desplaza, así se ve solo
// al bajar hasta el fondo. Con poco contenido queda abajo. Va como único hijo del área que se desplaza. `activo`: solo como página (en una ventana no hay pie). `className`: lo que antes
// ordenaba el contenido en esa área (por ejemplo "space-y-3").
export default function ContenidoConPie({ activo, className = '', children }) {
  if (!activo) return className ? <div className={className}>{children}</div> : children;
  return (
    <div className="min-h-full flex flex-col">
      <div className={`flex-1 ${className}`}>{children}</div>
      <PieVersion className="shrink-0 mt-3" />
    </div>
  );
}
