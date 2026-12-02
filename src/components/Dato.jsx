// Un dato de solo lectura: la etiqueta chica arriba y el valor debajo, siempre con la misma letra. Es el único: ninguna pantalla pinta el suyo.
// `etiqueta`: el nombre del dato. `children`: el valor; sin valor (vacío, null, undefined o false) no se muestra, salvo con `vacio` ("-"), que es lo que se escribe en su lugar. El 0 sí es un valor.
// `icono`: un icono de lucide a la izquierda. `mono`: letra de máquina (seriales, números). `fila`: el dato es un renglón de una lista, con su raya debajo (la última no la lleva).
// `accion`: un botón (copiar) junto al valor; con `fila` va a la derecha del renglón y sin `fila` queda al lado del valor. `className`: medidas del contenedor (col-span en una cuadrícula).
export default function Dato({ etiqueta, children, icono: Icono = null, vacio = null, mono = false, fila = false, accion = null, className = '' }) {
  const sinValor = children === undefined || children === null || children === '' || children === false;
  if (sinValor && vacio === null) return null;
  const valor = sinValor ? vacio : children;
  const claseValor = `text-sm text-foreground break-words ${mono ? 'font-mono font-black' : 'font-bold'}`;
  const cuerpo = (
    <div className="min-w-0">
      <div className="text-etiqueta font-bold text-muted-foreground">{etiqueta}</div>
      {accion && !fila ? (
        <div className="flex flex-wrap items-center gap-2 mt-0.5">
          <span className={claseValor}>{valor}</span>
          {accion}
        </div>
      ) : (
        <div className={claseValor}>{valor}</div>
      )}
    </div>
  );
  const raya = fila ? 'py-2 border-b border-border last:border-b-0' : '';
  if (Icono) {
    return (
      <div className={`flex items-start gap-2.5 ${raya} ${className}`}>
        <Icono className="w-4 h-4 mt-0.5 text-muted-foreground shrink-0" aria-hidden="true" />
        {cuerpo}
      </div>
    );
  }
  if (accion && fila) {
    return (
      <div className={`flex items-center justify-between gap-3 ${raya} ${className}`}>
        {cuerpo}
        {accion}
      </div>
    );
  }
  return <div className={`min-w-0 ${raya} ${className}`}>{cuerpo}</div>;
}
