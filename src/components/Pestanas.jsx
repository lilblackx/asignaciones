// Las pestañas de sección de TODA la app (hojas de un registro, vistas de Caja y Almacén, secciones de Finanzas, de Infraestructura y de la Tasa): texto con el subrayado rojo en la activa, sobre una línea fina.
// Es el único componente de pestañas: ninguna pantalla pinta las suyas. Distintas de los chips de filtro (`Chip`) y de `Segmentado` (pocas opciones excluyentes de lo mismo).
// `opciones`: [{ id, etiqueta, corto? }] (`corto`: el texto que se ve en el celular si la etiqueta es larga). `valor` / `onCambiar(id)`. `ariaLabel`: qué se está eligiendo.
// Medidas únicas: 44 px de alto, relleno de 12 px (20 px desde sm). En el celular se reparten el ancho por igual y, si no caben, se desplazan de lado; desde lg ocupan solo lo suyo.
// `derecha`: algo a la derecha de las pestañas sobre la misma línea (el tamaño de letra de Finanzas, "Actualizado hace…" del historial). `idBase`: si el panel de cada pestaña es un `role="tabpanel"`, enlaza
// cada pestaña (`${idBase}-tab-${id}`) con su panel (`${idBase}-panel-${id}`).
export default function Pestanas({ opciones, valor, onCambiar, ariaLabel, derecha = null, idBase = '', className = '' }) {
  return (
    <div className={`border-b border-border ${derecha ? 'flex items-end justify-between gap-4' : ''} ${className}`}>
      <div role="tablist" aria-label={ariaLabel} className={`flex overflow-x-auto [scrollbar-width:none] ${derecha ? 'min-w-0 w-full lg:w-auto' : ''}`}>
        {opciones.map(({ id, etiqueta, corto }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={idBase ? `${idBase}-tab-${id}` : undefined}
            aria-controls={idBase ? `${idBase}-panel-${id}` : undefined}
            aria-selected={valor === id}
            onClick={() => onCambiar(id)}
            className={`flex-1 shrink-0 lg:flex-none min-w-max h-11 px-3 sm:px-5 text-sm font-bold whitespace-nowrap border-b-2 -mb-px transition-colors ${valor === id ? 'border-red-600 text-red-700 dark:text-red-400' : 'border-transparent text-muted-foreground hover:text-foreground hover:border-input'}`}
          >
            {corto ? <><span className="sm:hidden">{corto}</span><span className="hidden sm:inline">{etiqueta}</span></> : etiqueta}
          </button>
        ))}
      </div>
      {derecha}
    </div>
  );
}
