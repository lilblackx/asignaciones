import { RefreshCw, UserRound } from 'lucide-react';
import Boton from '../Boton';
import { PERIODOS } from '../../utils/periodoReporte';
import SelectMenu from '../SelectMenu';
import MenuExportar from '../modals/reports/MenuExportar';
import { SELECTOR } from './estilos';
import BarraFiltros from '../BarraFiltros';
import CampoFiltros from '../CampoFiltros';
import { useEsCelular } from '../../hooks/useEsCelular';
import { legible } from '../../utils/nombreTecnico';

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
// `sinTecnico`: la sección no se filtra por técnico (Promotores): no sale el selector.
export default function BarraFinanzas({ tasa = null, periodo, onPeriodo, conPorPagar = false, personalizado, onPersonalizado, hoy, tecnico, onTecnico, tecnicos, sinTecnico = false, ...acciones }) {
  const celular = useEsCelular();
  const periodos = conPorPagar ? [['POR_PAGAR', 'Por pagar'], ...PERIODOS] : PERIODOS;
  const filtros = {
    periodos,
    periodo,
    onPeriodo,
    rango: { desde: personalizado.desde, hasta: personalizado.hasta, onDesde: (v) => onPersonalizado({ ...personalizado, desde: v }), onHasta: (v) => onPersonalizado({ ...personalizado, hasta: v }), maximo: hoy, grande: true },
    selector: sinTecnico ? null : <SelectMenu id="finanzas-tecnico" ariaLabel="Técnico" icon={UserRound} className={SELECTOR} value={tecnico} onChange={onTecnico} items={[{ value: '', label: 'Todos los técnicos' }, ...tecnicos.map((t) => ({ value: t, label: legible(t) }))]} />,
  };

  if (!celular) return <BarraFiltros {...filtros} derecha={tasa} acciones={<AccionesFinanzas {...acciones} />} />;

  return (
    <div className="space-y-2">
      <CampoFiltros className={SELECTOR} resumen={`${periodos.find(([id]) => id === periodo)?.[1] ?? ''}${sinTecnico ? '' : ` · ${tecnico ? legible(tecnico) : 'Todos'}`}`}><BarraFiltros {...filtros} /></CampoFiltros>
      {tasa}
    </div>
  );
}
