import SelectMenu from '../SelectMenu';
import { ETIQUETA_ORDEN, claseArea, claseCampo, claseSelector } from '../estilos';
import { MAX_NOTA_COSTO } from '../../utils/planes';
import { montoCalculadora } from '../../utils/montoCalculadora';
import { stripEmojis } from '../../utils/sanitizeInput';

const MONEDAS = [{ value: 'USD', label: '$' }, { value: 'BS', label: 'Bs' }];

// El monto de una instalación y su nota (Nueva venta, Nueva asignación y Editar orden): lo escribe quien crea la orden y es el monto que le llega a Administración, junto con la nota.
//   monto: el texto del campo ("30,00"). error: el mensaje a mostrar ('' ninguno). La nota es siempre opcional.
export default function CostoInstalacionField({ idPrefix, monto, moneda, nota, onMonto, onMoneda, onNota, obligatorio = true, error = '', wrapperClassName = '' }) {
  const idMonto = `${idPrefix}-costo`;
  const idNota = `${idPrefix}-costo-nota`;
  return (
    <div className={`space-y-2 ${wrapperClassName}`}>
      <div className="space-y-1">
        <label htmlFor={idMonto} className={ETIQUETA_ORDEN}>
          Monto de la instalación{obligatorio
            ? <span className="font-normal text-red-700 dark:text-red-400"> (obligatorio)</span>
            : <span className="font-normal text-muted-foreground"> (opcional)</span>}
        </label>
        <div className="flex gap-2">
          <input
            id={idMonto}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            placeholder="0,00"
            value={monto}
            onChange={(e) => onMonto(montoCalculadora(e.target.value))}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? `${idMonto}-error` : undefined}
            className={`min-w-0 flex-1 ${claseCampo('compacto', error ? 'error' : 'normal')} max-lg:h-11 text-right font-bold tabular-nums`}
          />
          <div className="shrink-0 w-20">
            <SelectMenu
              id={`${idPrefix}-costo-moneda`}
              ariaLabel="Moneda del monto"
              value={moneda}
              onChange={onMoneda}
              items={MONEDAS}
              className={`${claseSelector('compacto')} max-lg:h-11`}
              chevronClassName="w-3.5 h-3.5 right-3"
            />
          </div>
        </div>
        {error && <p id={`${idMonto}-error`} role="alert" className="text-xs font-bold text-red-700 dark:text-red-400 ml-1">{error}</p>}
      </div>
      <div className="space-y-1">
        <label htmlFor={idNota} className={ETIQUETA_ORDEN}>Nota del monto<span className="font-normal text-muted-foreground"> (opcional)</span></label>
        <textarea
          id={idNota}
          rows="2"
          maxLength={MAX_NOTA_COSTO}
          autoComplete="off"
          placeholder="Ej. Cancela 25$ por la instalación + 20$ por un MR"
          value={nota}
          onChange={(e) => onNota(stripEmojis(e.target.value))}
          className={`${claseArea('compacto')} resize-none`}
        />
      </div>
    </div>
  );
}
