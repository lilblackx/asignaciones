import { useEffect, useRef } from 'react';
import { claveNombre, MENSAJE_PROMOTOR_CAMPO } from '../../utils/promotora';
import Campo from '../Campo';

// Promotor de una instalación o una reconexión (el nombre de la línea "Promotor:" de la plantilla). Es obligatorio en Nueva venta (los perfiles de ventas):
// sin él, el promotor no la ve. En la oficina es opcional (`obligatorio={false}`). `required` solo no basta: deja pasar un campo con espacios o con "N/A",
// que no es un nombre; por eso se valida con la misma regla que usa la app para guardarlo. `error`: el aviso en texto junto al campo.
export default function PromotorField({ id, value, onChange, wrapperClassName, inputClassName, ayuda, error = '', obligatorio = true }) {
  const ref = useRef(null);
  const falta = obligatorio && !claveNombre(value);
  useEffect(() => {
    ref.current?.setCustomValidity(falta ? MENSAJE_PROMOTOR_CAMPO : '');
  });
  return (
    <Campo id={id} etiqueta="Promotor" requisito={obligatorio ? 'obligatorio' : 'opcional'} nota={ayuda} className={wrapperClassName}>
      <input ref={ref} id={id} required={obligatorio} type="text" maxLength="100" name="promotora" value={value} onChange={onChange} aria-invalid={error ? 'true' : undefined} className={inputClassName} />
      {error && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400 ml-1">{error}</p>}
    </Campo>
  );
}
