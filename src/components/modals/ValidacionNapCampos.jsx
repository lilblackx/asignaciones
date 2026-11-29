import { claseCampo } from '../estilos';
import { CAPACIDADES_NAP } from '../../utils/validacionNap';

const ETIQUETA = 'text-xs font-bold text-card-foreground ml-1';
const AVISO = 'text-etiqueta font-bold text-red-700 dark:text-red-400 ml-1';

function Numero({ id, etiqueta, valor, onValor, error }) {
  return (
    <div className="space-y-1 min-w-0">
      <label htmlFor={id} className={`${ETIQUETA} block`}>{etiqueta}</label>
      <input id={id} type="text" inputMode="numeric" maxLength="2" value={valor} onChange={(e) => onValor(e.target.value.replace(/\D/g, ''))} aria-invalid={!!error} className={claseCampo('grande', error ? 'error' : 'normal')} />
      {error && <p role="alert" className={AVISO}>{error}</p>}
    </div>
  );
}

// Lo que el técnico anota de la NAP que valida (ver utils/validacionNap). `onCambio(campo, valor)`; `errores`: los de parseValidacionNap.
export default function ValidacionNapCampos({ nap, capacidad, libres, ocupados, errores = {}, onCambio }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <label htmlFor="pf-vn-nap" className={`${ETIQUETA} block`}>Nomenclatura de la NAP</label>
        <input id="pf-vn-nap" type="text" maxLength="50" autoCapitalize="characters" placeholder="Ej. N10D14" value={nap} onChange={(e) => onCambio('nap', e.target.value)} aria-invalid={!!errores.nap} className={claseCampo('grande', errores.nap ? 'error' : 'normal')} />
        {errores.nap && <p role="alert" className={AVISO}>{errores.nap}</p>}
      </div>
      <fieldset className="space-y-1">
        <legend className={`${ETIQUETA} mb-1`}>La NAP es de</legend>
        <div className="grid grid-cols-2 gap-2">
          {CAPACIDADES_NAP.map((n) => {
            const elegida = String(capacidad) === String(n);
            return (
              <label key={n} className={`flex items-center justify-center h-12 rounded-campo border-2 text-sm font-black cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-red-500 ${elegida ? 'border-red-600 bg-red-600 text-white' : errores.capacidad ? 'border-red-500 text-foreground' : 'border-input text-foreground hover:bg-secondary'}`}>
                <input id={`pf-vn-capacidad-${n}`} type="radio" name="pf-vn-capacidad" value={n} checked={elegida} onChange={() => onCambio('capacidad', String(n))} className="sr-only" />
                {n} puertos
              </label>
            );
          })}
        </div>
        {errores.capacidad && <p role="alert" className={AVISO}>{errores.capacidad}</p>}
      </fieldset>
      <div className="grid grid-cols-2 gap-2 items-start">
        <Numero id="pf-vn-libres" etiqueta="Puertos libres" valor={libres} onValor={(v) => onCambio('libres', v)} error={errores.libres} />
        <Numero id="pf-vn-ocupados" etiqueta="Puertos ocupados" valor={ocupados} onValor={(v) => onCambio('ocupados', v)} error={errores.ocupados} />
      </div>
    </div>
  );
}
