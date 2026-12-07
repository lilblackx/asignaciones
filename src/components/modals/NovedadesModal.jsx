import { Sparkles } from 'lucide-react';
import Modal from '../Modal';
import BotonCerrar from '../BotonCerrar';
import Boton from '../Boton';
import BotonCopiar from '../BotonCopiar';
import Cargando from '../Cargando';
import EstadoVacio from '../EstadoVacio';
import { useCopiado } from '../../hooks/useCopiado';
import { agruparPorModulo, fechaNovedad, textoParaCopiar } from '../../utils/novedades';

// Lo que trajo la actualización (solo ADMIN, ver hooks/useNovedades): por módulo, cada cambio con su título y una línea que lo explica. "Copiar detalles" copia todo.
//   novedades: [{ h, f, modulo, titulo, detalle }]; nuevas: si se abrió sola por una actualización (cambia el título); onCopy(texto, mensaje): el copiado de la app.
export default function NovedadesModal({ novedades = [], nuevas = false, cargando = false, error = false, onCopy, onClose }) {
  const { copiado, copiar } = useCopiado(onCopy);
  return (
    <Modal onClose={onClose}>
      <div className="bg-card rounded-card shadow-2xl w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden border border-border">
        <div className="encabezado-d bg-black px-4 py-3 border-b-2 border-red-600 flex justify-between items-center gap-3 shrink-0">
          <div className="min-w-0 flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 shrink-0 text-white" aria-hidden="true" />
            <div className="min-w-0">
              <h2 className="text-base font-black text-white">{nuevas ? 'Novedades de esta actualización' : 'Novedades'}</h2>
              {!cargando && novedades.length > 0 && <p className="text-xs text-zinc-300">{novedades.length} {novedades.length === 1 ? 'cambio' : 'cambios'}</p>}
            </div>
          </div>
          <BotonCerrar onClick={onClose} />
        </div>

        <div className="overflow-y-auto flex-1 min-h-[140px]">
          {cargando ? (
            <div className="p-4"><Cargando variante="lista" texto="Cargando novedades..." /></div>
          ) : error ? (
            <p role="alert" className="p-6 text-sm text-center text-red-700 dark:text-red-400">No se pudieron cargar las novedades. Revisa tu conexión e intenta de nuevo.</p>
          ) : !novedades.length ? (
            <EstadoVacio titulo="No hay novedades">Aparecen aquí después de cada actualización.</EstadoVacio>
          ) : (
            agruparPorModulo(novedades).map(([modulo, lista]) => (
              <section key={modulo} aria-label={modulo}>
                <h3 className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-secondary px-4 py-2 text-xs font-black uppercase tracking-wide text-foreground border-b border-border">
                  <span>{modulo}</span>
                  <span className="font-bold normal-case tracking-normal text-muted-foreground">{lista.length} {lista.length === 1 ? 'cambio' : 'cambios'}</span>
                </h3>
                <ul className="divide-y divide-border">
                  {lista.map(({ h, f, titulo, detalle }) => (
                    <li key={`${h}-${titulo}`} className="px-4 py-3">
                      <p className="text-sm font-bold text-foreground break-words">{titulo}</p>
                      {detalle && <p className="mt-0.5 text-sm leading-snug text-card-foreground break-words">{detalle}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">{fechaNovedad(f)}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>

        <div className="flex items-center justify-between gap-2.5 px-4 py-3 sm:px-5 border-t border-border shrink-0">
          <BotonCopiar
            copiado={copiado === 'novedades'}
            onClick={() => copiar('novedades', textoParaCopiar(novedades), 'Novedades copiadas.')}
            etiqueta="Copiar todos los detalles"
            disabled={cargando || !novedades.length}
            className="inline-flex items-center gap-1.5 h-11 px-3 text-xs font-bold whitespace-nowrap rounded-campo disabled:opacity-50"
            tono="text-muted-foreground hover:text-foreground hover:bg-accent"
            tonoCopiado="text-emerald-700 dark:text-emerald-400"
          >
            {copiado === 'novedades' ? 'Copiado' : 'Copiar detalles'}
          </BotonCopiar>
          <Boton variante="principal" tamano="grande" className="max-lg:h-12 px-6" onClick={onClose}>Entendido</Boton>
        </div>
      </div>
    </Modal>
  );
}
