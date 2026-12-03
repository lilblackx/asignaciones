import { RefreshCw, UserRound } from 'lucide-react';
import { PERIODOS } from '../../../utils/periodoReporte';
import MenuExportar from './MenuExportar';
import Boton from '../../Boton';
import SelectMenu from '../../SelectMenu';
import { SELECTOR } from '../../estilos';
import BarraFiltros from '../../BarraFiltros';
import { legible } from '../../../utils/nombreTecnico';
import CampoFiltros from '../../CampoFiltros';
import { useEsCelular } from '../../../hooks/useEsCelular';

// La barra de arriba, igual para todos los reportes (diseño común en BarraFiltros): periodo, técnico y, a la derecha, actualizar y exportar si el reporte los tiene.
// En celular periodo y técnico van tras un solo campo (CampoFiltros, como en Finanzas y Revisión), con Actualizar y Exportar al lado.
export default function FiltrosReporte({ soloAcciones = false, periodo, onPeriodo, personalizado, onPersonalizado, hoy, tecnico, onTecnico, tecnicos, cargando, onRecargar, formatosExportar = [], onExportar, exportando = null, exportarBloqueado = false }) {
  const celular = useEsCelular();
  const filtros = {
    periodos: PERIODOS,
    periodo,
    onPeriodo,
    rango: { desde: personalizado.desde, hasta: personalizado.hasta, onDesde: (v) => onPersonalizado({ ...personalizado, desde: v }), onHasta: (v) => onPersonalizado({ ...personalizado, hasta: v }), maximo: hoy },
    selector: soloAcciones ? null : <SelectMenu id="reporte-tecnico" ariaLabel="Técnico" icon={UserRound} className={SELECTOR} value={tecnico} onChange={onTecnico} items={[{ value: '', label: 'Todos los técnicos' }, ...tecnicos.map((t) => ({ value: t, label: legible(t) }))]} />,
  };
  const enCampo = celular && !soloAcciones;
  const forma = enCampo ? 'w-11 !px-0 shrink-0' : 'w-9 !px-0';
  const acciones = (
    <>
      {onRecargar && (
        <Boton variante="secundario" tamano="normal" icono={RefreshCw} girando={cargando} className={forma} onClick={onRecargar} disabled={cargando} aria-label="Actualizar" title="Actualizar" />
      )}
      {formatosExportar.length > 0 && <MenuExportar formatos={formatosExportar} onElegir={onExportar} ocupado={exportando} bloqueado={exportarBloqueado} soloIconoEnMovil />}
    </>
  );
  return (
    <div className="sticky [@media(max-height:600px)]:static top-0 z-10 -mx-4 sm:-mx-6 lg:mx-0 px-4 sm:px-6 lg:px-0 py-3 max-sm:py-2 mb-4 bg-background border-b border-border">
      {enCampo ? (
        <CampoFiltros className={SELECTOR} acciones={acciones} resumen={`${PERIODOS.find(([id]) => id === periodo)?.[1] ?? ''} · ${tecnico ? legible(tecnico) : 'Todos'}`}><BarraFiltros {...filtros} /></CampoFiltros>
      ) : (
        <BarraFiltros {...filtros} sinPeriodos={soloAcciones} accionesALaDerecha acciones={acciones} />
      )}
    </div>
  );
}
