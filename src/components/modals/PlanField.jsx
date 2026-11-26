import SelectMenu from '../SelectMenu';
import Aviso from '../Aviso';
import { claseSelector } from '../estilos';
import { MENSAJE_PLAN_OBLIGATORIO, avisoSinPlanes } from '../../utils/planes';

const ETIQUETA = 'text-xs font-bold text-muted-foreground ml-1';

// El plan de una instalación (Nueva venta, Nueva asignación y Editar orden): se elige de la lista de planes. Un plan es solo su nombre; el monto se escribe aparte (CostoInstalacionField).
//   catalogo: { planes, cargado, error }. value: el id elegido ('' ninguno). onChange(id).
//   actual: solo al editar. { etiqueta }: la opción '' que deja la orden como está; sin `actual`, la opción '' pide elegir.
export default function PlanField({ id, catalogo, value, onChange, actual = null, obligatorio = true, falta = false, wrapperClassName = '' }) {
  const elegido = catalogo.planes.find((p) => p.id === value) || null;
  const aviso = avisoSinPlanes(catalogo);
  const items = [
    { value: '', label: actual ? actual.etiqueta : 'Elige un plan...' },
    ...catalogo.planes.map((p) => ({ value: p.id, label: p.nombre })),
  ];

  return (
    <div className={`space-y-1 ${wrapperClassName}`}>
      <label htmlFor={id} className={ETIQUETA}>
        Plan{obligatorio
          ? <span className="font-normal text-red-700 dark:text-red-400"> (obligatorio)</span>
          : <span className="font-normal text-muted-foreground"> (opcional)</span>}
      </label>
      <SelectMenu
        id={id}
        ariaLabel="Plan"
        disabled={catalogo.planes.length === 0}
        value={elegido ? value : ''}
        onChange={onChange}
        items={items}
        className={`${claseSelector('compacto', falta ? 'error' : 'normal')} max-lg:h-11`}
        chevronClassName="w-3.5 h-3.5 right-3"
      />
      {aviso && <Aviso nivel={catalogo.error ? 'error' : catalogo.cargado ? 'atencion' : 'info'} compact>{aviso}</Aviso>}
      {falta && !aviso && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400 ml-1">{MENSAJE_PLAN_OBLIGATORIO}</p>}
    </div>
  );
}
