import Modal from '../Modal';
import BotonCopiar from '../BotonCopiar';
import { useCopiado } from '../../hooks/useCopiado';
import BotonCerrar from '../BotonCerrar';
import Boton from '../Boton';
import Cargando from '../Cargando';

// La plantilla final de una instalación finalizada, ya llena por el técnico, para que la promotora la lea y la copie
// (por ejemplo para pegarla en WhatsApp). Solo lectura. `onCopy(texto, mensaje)` copia y avisa con el toast (devuelve si pudo).
// El texto se ve en letra normal y se copia exactamente como está.
export default function PlantillaFinalModal({ orden, texto, cargando = false, onCopy, onClose, zIndexClass = 'z-50', titulo = 'Plantilla final' }) {
  const { copiado, copiar } = useCopiado(onCopy);
  if (!orden) return null;
  return (
    <Modal onClose={onClose} zIndexClass={zIndexClass}>
      <div className="bg-card rounded-card shadow-2xl w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden border border-border">
        <div className="encabezado-d bg-black px-4 py-3 border-b-2 border-red-600 flex justify-between items-center gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-black text-white">{titulo}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground truncate"><span className="font-black text-foreground">{orden.codigo || 'S/C'}</span>{orden.nombre ? ` · ${orden.nombre}` : ''}</p>
          </div>
          <BotonCerrar onClick={onClose} />
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto flex-1 min-h-[140px]">
          {cargando ? (
            <Cargando variante="linea" texto="Cargando plantilla..." />
          ) : (
            <>
              <p className="text-xs font-bold text-muted-foreground mb-1.5">Así se copia</p>
              <div className="whitespace-pre-wrap break-words text-sm leading-7 text-foreground bg-sunken border border-border rounded-campo px-4 py-3">{texto || 'Sin plantilla registrada.'}</div>
            </>
          )}
        </div>

        <div className="grid grid-cols-[1fr_2fr] gap-2.5 px-4 py-3 sm:px-5 border-t border-border shrink-0">
          <Boton variante="secundario" tamano="grande" className="max-lg:h-12" onClick={onClose}>Cerrar</Boton>
          <BotonCopiar
            copiado={copiado === 'plantilla'}
            onClick={() => copiar('plantilla', texto, 'Plantilla copiada.')}
            etiqueta="Copiar plantilla"
            disabled={cargando || !texto}
            className="inline-flex items-center justify-center gap-2 h-10 max-lg:h-12 px-4 text-sm font-bold rounded-campo disabled:opacity-50"
            iconoClase="w-4 h-4"
            tono="bg-primary hover:bg-primary-hover text-white shadow-boton"
            tonoCopiado="bg-emerald-700 text-white"
          >
            {copiado === 'plantilla' ? 'Copiada' : 'Copiar plantilla'}
          </BotonCopiar>
        </div>
      </div>
    </Modal>
  );
}
