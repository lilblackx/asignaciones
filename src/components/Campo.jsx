import { cloneElement, isValidElement, useId } from 'react';
import Colapsable from './Colapsable';

// Un campo de formulario completo: la etiqueta, el control, la ayuda y el error, siempre iguales y con el mismo espaciado. Es el único: ninguna pantalla pinta su propia etiqueta ni su propio mensaje de error.
// `etiqueta`: el texto de arriba (en minúscula normal; puede llevar un icono o una insignia). `nota`: lo que va pegado a la etiqueta en letra normal, como "(opcional)". `ayuda`: una línea de explicación bajo el
// control. `error`: lo que falta o está mal, en rojo y junto al campo; se despliega al aparecer y reemplaza a la ayuda. `children`: el control. Si es un <input>, <textarea> o <select> directo, Campo le pone el `id`
// de la etiqueta, `aria-invalid` y `aria-describedby` (si ya los trae, respeta los suyos); si es otro componente (SelectMenu, CampoFecha...) se le pasa el `id` aparte, el mismo del Campo.
// `grupo`: el control no es un campo con etiqueta enlazada sino un grupo de opciones (un Segmentado): la etiqueta se pinta como texto y no como <label>.
// Con `id` el error tiene el id `${id}-error` y la ayuda `${id}-ayuda`. `className`: medidas del contenedor (ancho en una cuadrícula, `col-span-2`).
export default function Campo({ id, etiqueta, nota = null, ayuda = null, error = null, grupo = false, className = '', children }) {
  const auto = useId();
  const idCampo = id || auto;
  const idMensaje = error ? `${idCampo}-error` : ayuda ? `${idCampo}-ayuda` : undefined;
  const control = isValidElement(children) && typeof children.type === 'string'
    ? cloneElement(children, {
      id: children.props.id ?? idCampo,
      'aria-invalid': children.props['aria-invalid'] ?? (error ? true : undefined),
      'aria-describedby': children.props['aria-describedby'] ?? idMensaje,
    })
    : children;
  return (
    <div className={`space-y-1 ${className}`} role={grupo ? 'group' : undefined} aria-labelledby={grupo ? `${idCampo}-etiqueta` : undefined}>
      {grupo ? (
        <p id={`${idCampo}-etiqueta`} className="text-xs font-bold text-muted-foreground ml-1">{etiqueta}{nota && <span className="font-normal"> {nota}</span>}</p>
      ) : (
        <label htmlFor={idCampo} className="block text-xs font-bold text-muted-foreground ml-1">
          {etiqueta}{nota && <span className="font-normal"> {nota}</span>}
        </label>
      )}
      {control}
      <Colapsable animarAlMontar={false}>
        {error ? <p id={`${idCampo}-error`} role="alert" className="text-etiqueta font-bold text-red-700 dark:text-red-400 ml-1">{error}</p> : null}
      </Colapsable>
      {!error && ayuda && <p id={`${idCampo}-ayuda`} className="text-etiqueta text-muted-foreground ml-1">{ayuda}</p>}
    </div>
  );
}
