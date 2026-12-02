import { cloneElement, isValidElement, useId } from 'react';
import Colapsable from './Colapsable';

// Un campo de formulario completo: la etiqueta, el control, la ayuda y el error, siempre iguales y con el mismo espaciado. Es el único: ninguna pantalla pinta su propia etiqueta ni su propio mensaje de error.
// `etiqueta`: el texto de arriba (en minúscula normal; puede llevar un icono o una insignia). `requisito`: 'obligatorio' (en rojo) u 'opcional' pegado a la etiqueta. `nota`: otra aclaración pegada a la etiqueta en letra normal. `icono`: un icono de lucide antes del texto. `tono`: 'peligro' o 'aviso' pinta la etiqueta en rojo o naranja (motivo de una cancelación o de una escalada). `ayuda`: una línea de explicación bajo el
// control. `error`: lo que falta o está mal, en rojo y junto al campo; se despliega al aparecer y reemplaza a la ayuda. `children`: el control. Si es un <input>, <textarea> o <select> directo (no un contenedor), Campo le pone el `id`
// de la etiqueta, `aria-invalid` y `aria-describedby` (si ya los trae, respeta los suyos); si es otro componente (SelectMenu, CampoFecha...) se le pasa el `id` aparte, el mismo del Campo.
// `grupo`: el control no es un campo con etiqueta enlazada sino un grupo de opciones (un Segmentado): la etiqueta se pinta como texto y no como <label>.
// `accion`: un botón o enlace a la derecha de la etiqueta (buscar en Tomodat, la casilla de observación interna). Campo pone el espaciado vertical: los space-y-* de `className` se ignoran.
// Con `id` el error tiene el id `${id}-error` y la ayuda `${id}-ayuda`. `className`: medidas del contenedor (ancho en una cuadrícula, `col-span-2`).
const TONOS = { normal: 'text-muted-foreground', peligro: 'text-red-700 dark:text-red-400', aviso: 'text-orange-700 dark:text-orange-400' };

export default function Campo({ id, etiqueta, requisito = null, nota = null, icono: Icono = null, tono = 'normal', ayuda = null, error = null, grupo = false, accion = null, className = '', children }) {
  const auto = useId();
  const idCampo = id || auto;
  const idMensaje = error ? `${idCampo}-error` : ayuda ? `${idCampo}-ayuda` : undefined;
  const control = isValidElement(children) && ['input', 'textarea', 'select'].includes(children.type)
    ? cloneElement(children, {
      id: children.props.id ?? idCampo,
      'aria-invalid': children.props['aria-invalid'] ?? (error ? true : undefined),
      'aria-describedby': children.props['aria-describedby'] ?? idMensaje,
    })
    : children;
  const texto = (
    <>
      {Icono && <Icono className="inline w-3.5 h-3.5 mr-1 -mt-0.5" aria-hidden="true" />}
      {etiqueta}
      {requisito === 'obligatorio' && <span className="font-normal text-red-700 dark:text-red-400"> (obligatorio)</span>}
      {requisito === 'opcional' && <span className="font-normal text-muted-foreground"> (opcional)</span>}
      {nota && <span className="font-normal"> {nota}</span>}
    </>
  );
  const claseContenedor = className.split(/\s+/).filter((c) => c && !c.startsWith('space-y-')).join(' ');
  const claseEtiqueta = `block text-xs font-bold ${TONOS[tono] || TONOS.normal} ml-1`;
  return (
    <div className={`space-y-1 ${claseContenedor}`} role={grupo ? 'group' : undefined} aria-labelledby={grupo ? `${idCampo}-etiqueta` : undefined}>
      {grupo ? (
        <p id={`${idCampo}-etiqueta`} className={claseEtiqueta}>{texto}</p>
      ) : accion ? (
        <div className="flex items-end justify-between gap-2">
          <label htmlFor={idCampo} className={claseEtiqueta}>{texto}</label>
          {accion}
        </div>
      ) : (
        <label htmlFor={idCampo} className={claseEtiqueta}>{texto}</label>
      )}
      {control}
      <Colapsable animarAlMontar={false}>
        {error ? <p id={`${idCampo}-error`} role="alert" className="text-etiqueta font-bold text-red-700 dark:text-red-400 ml-1">{error}</p> : null}
      </Colapsable>
      {!error && ayuda && <p id={`${idCampo}-ayuda`} className="text-etiqueta text-muted-foreground ml-1">{ayuda}</p>}
    </div>
  );
}
