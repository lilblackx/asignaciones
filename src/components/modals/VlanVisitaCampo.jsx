import { claseCampo } from '../estilos';
import Campo from '../Campo';

// VLAN configurada en una visita de "Configuración de VLAN": número de 1 a 4094, obligatorio. Lo usan el Pre-finalizar del técnico
// y Editar orden de la oficina.
export default function VlanVisitaCampo({ vlan, onVlan, error = '' }) {
  return (
    <Campo id="pf-vlan-visita" etiqueta="VLAN configurada" requisito="obligatorio" error={error} className="rounded-campo border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 p-3">
      <input
        id="pf-vlan-visita"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        placeholder="Ej. 100"
        value={vlan}
        onChange={(e) => onVlan(e.target.value.replace(/\D/g, '').slice(0, 4))}
        aria-invalid={!!error}
        aria-describedby={error ? 'pf-vlan-visita-error' : undefined}
        className={`${claseCampo('grande', error ? 'error' : 'normal')} min-w-0 font-bold`}
      />
    </Campo>
  );
}
