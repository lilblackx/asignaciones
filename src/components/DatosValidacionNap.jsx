import { datosNapDe } from '../utils/validacionNap';

// Lo que el técnico anotó al validar la NAP (ver utils/validacionNap), en solo lectura. Las fotos las muestra FotosDeOrden.
export default function DatosValidacionNap({ ticket }) {
  const caja = datosNapDe(ticket);
  if (!caja) return null;
  const datos = [
    ['Nomenclatura', ticket.nap],
    ['Tamaño', `${caja.capacidad} puertos`],
    ['Puertos libres', caja.libres],
    ['Puertos ocupados', caja.ocupados],
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
      {datos.map(([etiqueta, valor]) => (
        <div key={etiqueta} className="min-w-0">
          <dt className="text-etiqueta font-bold text-muted-foreground">{etiqueta}</dt>
          <dd className="text-sm font-black text-foreground break-words">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}
