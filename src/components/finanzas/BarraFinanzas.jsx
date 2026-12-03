import { useState } from 'react';
import { ChevronDown, RefreshCw, SlidersHorizontal, UserRound } from 'lucide-react';
import Boton from '../Boton';
import { PERIODOS } from '../../utils/periodoReporte';
import SelectMenu from '../SelectMenu';
import MenuExportar from '../modals/reports/MenuExportar';
import { SELECTOR } from './estilos';
import BarraFiltros from '../BarraFiltros';
import Colapsable from '../Colapsable';
import { useEsCelular } from '../../hooks/useEsCelular';

// Actualizar y Exportar de Finanzas en pantallas angostas (en PC están en el encabezado, ver FinanzasApp).
export function AccionesFinanzas({ cargando, onRecargar, formatosExportar, gruposExportar, onExportar, exportando }) {
  return (
    <div className="flex items-center gap-2 lg:hidden">
      <Boton icono={RefreshCw} girando={cargando} onClick={onRecargar} disabled={cargando} aria-label="Actualizar" title="Actualizar" className="whitespace-nowrap max-sm:!px-0 max-sm:w-11">
        <span className="max-sm:hidden">{cargando ? 'Actualizando...' : 'Actualizar'}</span>
      </Boton>
      <MenuExportar formatos={formatosExportar} grupos={gruposExportar} onElegir={onExportar} ocupado={exportando} alinear="derecha" soloIconoEnMovil />
    </div>
  );
}

// Los filtros de Finanzas: periodo, técnico y la tasa del dólar. Periodo y técnico valen para las tres secciones.
//  - Desde `sm`: el diseño común (BarraFiltros), con Actualizar y Exportar en pantallas angostas.
//  - Celular: un solo campo "Filtros" que dice lo elegido y despliega periodo y técnico, y debajo la tasa, con la misma forma y ancho. Actualizar y Exportar van arriba, junto a la hora (ver FinanzasApp).
export default function BarraFinanzas({ tasa = null, periodo, onPeriodo, conPorPagar = false, personalizado, onPersonalizado, hoy, tecnico, onTecnico, tecnicos, ...acciones }) {
  const celular = useEsCelular();
  const [abierto, setAbierto] = useState(false);
  const periodos = conPorPagar ? [['POR_PAGAR', 'Por pagar'], ...PERIODOS] : PERIODOS;
  const filtros = {
    periodos,
    periodo,
    onPeriodo,
    rango: { desde: personalizado.desde, hasta: personalizado.hasta, onDesde: (v) => onPersonalizado({ ...personalizado, desde: v }), onHasta: (v) => onPersonalizado({ ...personalizado, hasta: v }), maximo: hoy, grande: true },
    selector: <SelectMenu id="finanzas-tecnico" ariaLabel="Técnico" icon={UserRound} className={SELECTOR} value={tecnico} onChange={onTecnico} items={[{ value: '', label: 'Todos los técnicos' }, ...tecnicos.map((t) => ({ value: t, label: t }))]} />,
  };

  if (!celular) return <BarraFiltros {...filtros} derecha={tasa} acciones={<AccionesFinanzas {...acciones} />} />;

  const resumen = `${periodos.find(([id]) => id === periodo)?.[1] ?? ''} · ${tecnico || 'Todos'}`;
  return (
    <div className="space-y-2">
      <div className="relative">
        <button type="button" aria-expanded={abierto} aria-label={`Filtros: ${resumen}`} onClick={() => setAbierto((a) => !a)} className={`${SELECTOR} block text-left pl-9!`}>
          <span className="block truncate">{resumen}</span>
        </button>
        <SlidersHorizontal className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" aria-hidden="true" />
        <ChevronDown className={`absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden="true" />
      </div>
      <Colapsable>{abierto && <div className="rounded-card bg-card shadow-card p-3"><BarraFiltros {...filtros} /></div>}</Colapsable>
      {tasa}
    </div>
  );
}
