import { useId } from 'react';

// La casilla de marcar de toda la app: la caja (20 px, en el rojo de marca), el texto en negrita y, si hace falta, una línea de ayuda debajo. Todo el renglón es tocable y en el celular mide al menos 44 px.
// Es la única: ninguna pantalla pinta su propia casilla. `onChange(marcada, evento)`. `ayuda`: la línea de explicación bajo el texto. `compacto`: letra de 12 px (renglones apretados).
// Sin texto (`children`) es solo la caja, con un área táctil holgada para una tabla; en ese caso pasa un `aria-label`. `inputClassName`: clases extra para la caja (una animación); el resto de las props
// (name, aria-label...) pasan a la caja.
export default function Casilla({ id, checked, onChange, disabled = false, ayuda = null, compacto = false, className = '', inputClassName = '', children, ...resto }) {
  const auto = useId();
  const idCasilla = id || auto;
  const sinTexto = children === undefined || children === null || children === false || children === '';
  const disposicion = sinTexto
    ? 'inline-flex items-center p-1 max-lg:p-2.5'
    : `flex ${ayuda ? 'items-start' : 'items-center'} gap-2.5 py-1 max-lg:min-h-11`;
  return (
    <label htmlFor={idCasilla} className={`${disposicion} ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'} ${className}`}>
      <input
        id={idCasilla}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked, e)}
        className={`w-5 h-5 shrink-0 accent-red-600 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'} ${ayuda && !sinTexto ? 'mt-0.5' : ''} ${inputClassName}`}
        {...resto}
      />
      {!sinTexto && (
        <span className="min-w-0">
          <span className={`block font-bold text-foreground ${compacto ? 'text-xs' : 'text-sm'}`}>{children}</span>
          {ayuda && <span className="block text-etiqueta font-normal text-muted-foreground">{ayuda}</span>}
        </span>
      )}
    </label>
  );
}
