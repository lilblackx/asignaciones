import { useId, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText, FileType, Loader2, X } from 'lucide-react';
import { useSoloLectura } from '../../../utils/contextoSoloLectura';
import { claseSelector, SELECTOR_ABIERTO } from '../../estilos';
import SelectMenu from '../../SelectMenu';
import Campo from '../../Campo';
import Boton from '../../Boton';
import BotonIcono from '../../BotonIcono';
import Menu from '../../Menu';

const OPCIONES = {
  pdf: { etiqueta: 'PDF', corta: 'PDF', detalle: 'Para presentar o imprimir', Icono: FileText },
  docx: { etiqueta: 'Word', corta: 'Word', detalle: 'Documento editable (.docx)', Icono: FileType },
  csv: { etiqueta: 'Excel (CSV)', corta: 'Excel', detalle: 'Solo los datos, para analizar', Icono: FileSpreadsheet },
};

// El botón "Exportar".
//   formatos: ['pdf', 'docx', 'csv'] (los que tiene el reporte): se abre una lista con un toque por formato. ocupado: el formato que se está armando, o null.
//   grupos: cuando la pantalla tiene más de un reporte para bajar, en vez de `formatos`: [{ clave, titulo, detalle, formatos }]. Se abre un panel con dos pasos: el reporte (desplegable) y el formato
//     (botones grandes: al tocar uno se descarga). `onElegir` recibe el formato y la clave del reporte. En el celular el panel sale pegado abajo y ocupa el ancho de la pantalla.
//   bloqueado: el botón queda apagado (quien lo usa explica por qué).
//   extra: clases que se suman al botón; alinear: de qué lado se abre ('derecha' por defecto: pegado al borde derecho del botón).
// El panel es el Menu de la app: no se sale de la pantalla ni lo recorta la ventana que lo contiene.
export default function MenuExportar(props) {
  return useSoloLectura() ? null : <Exportar {...props} />;
}

function Exportar({ formatos, grupos, onElegir, ocupado, extra = '', alinear = 'derecha', soloIconoEnMovil = false, bloqueado = false }) {
  const [clave, setClave] = useState(grupos?.[0]?.clave);
  const idReporte = useId();
  const conPanel = Boolean(grupos);
  const grupo = conPanel ? (grupos.find((g) => g.clave === clave) || grupos[0]) : null;

  return (
    <Menu
      rol={conPanel ? 'dialog' : 'menu'}
      etiqueta={conPanel ? 'Exportar un reporte' : 'Exportar'}
      alinear={alinear}
      ancho={conPanel ? 320 : 256}
      alto={conPanel ? 360 : formatos.length * 56}
      hojaEnMovil={conPanel}
      className={conPanel ? 'p-4 space-y-4 shadow-2xl' : ''}
      boton={({ ref, abierto, alternar }) => (
        <Boton
          ref={ref}
          onClick={alternar}
          disabled={Boolean(ocupado) || bloqueado}
          aria-haspopup={conPanel ? 'dialog' : 'menu'}
          aria-expanded={abierto}
          aria-label={soloIconoEnMovil ? 'Exportar' : undefined}
          className={`${soloIconoEnMovil ? 'max-sm:px-3' : ''} ${extra}`}
        >
          {ocupado ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Download className="w-3.5 h-3.5" aria-hidden="true" />}
          <span className={soloIconoEnMovil ? 'max-sm:hidden' : ''}>{ocupado ? 'Generando...' : 'Exportar'}</span>
          {!ocupado && <ChevronDown className={`w-3.5 h-3.5 ${soloIconoEnMovil ? 'max-sm:hidden' : ''}`} aria-hidden="true" />}
        </Boton>
      )}
    >
      {({ cerrar }) => {
        const elegir = (formato, claveDelReporte) => { cerrar(); onElegir(formato, claveDelReporte); };
        return conPanel ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <p className="text-base font-bold text-foreground">Exportar</p>
              <BotonIcono icono={X} etiqueta="Cerrar" tamano="grande" className="-mr-1" onClick={cerrar} />
            </div>

            <Campo id={idReporte} etiqueta="1. Reporte">
              <SelectMenu id={idReporte} ariaLabel="Reporte a exportar" value={grupo.clave} onChange={setClave} items={grupos.map((g) => ({ value: g.clave, label: g.titulo }))} className={`${claseSelector('normal')} w-full ${SELECTOR_ABIERTO}`} />
              {grupo.detalle && <p className="text-xs text-muted-foreground">{grupo.detalle}</p>}
            </Campo>

            <div className="space-y-1.5">
              <p className="text-xs font-bold text-muted-foreground">2. Formato</p>
              <div className="grid grid-cols-3 gap-2">
                {grupo.formatos.map((f) => {
                  const { etiqueta, corta, detalle, Icono } = OPCIONES[f];
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => elegir(f, grupo.clave)}
                      aria-label={`${etiqueta}: ${detalle}`}
                      className="flex flex-col items-center justify-center gap-1.5 min-h-16 px-2 py-3 rounded-boton border-2 border-border text-sm font-bold text-foreground hover:border-red-600 hover:bg-secondary transition-colors"
                    >
                      <Icono className="w-6 h-6 text-red-600" aria-hidden="true" />
                      {corta}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        ) : (
          formatos.map((f) => {
            const { etiqueta, detalle, Icono } = OPCIONES[f];
            return (
              <button
                key={f}
                role="menuitem"
                type="button"
                onClick={() => elegir(f)}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-secondary transition-colors border-b last:border-b-0 border-border"
              >
                <Icono className="w-5 h-5 shrink-0 text-red-600" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-foreground">{etiqueta}</span>
                  <span className="block text-etiqueta text-muted-foreground">{detalle}</span>
                </span>
              </button>
            );
          })
        );
      }}
    </Menu>
  );
}
