import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import Modal from '../Modal';
import BotonCerrar from '../BotonCerrar';
import Spinner from '../Spinner';
import Aviso from '../Aviso';
import { AREA_TEXTO, ETIQUETA_CAMPO } from '../estilos';
import { MAX_MOTIVO_ALMACEN, SIN_TIPO_DE_EQUIPO, queSeEntrega, tipoPorRecibir } from '../../utils/almacen';
import { stripEmojis } from '../../utils/sanitizeInput';
import { legible } from '../../utils/nombreTecnico';

// Almacén marca que recibió el equipo de una orden: si todo cuadra es un solo toque; si no, se marca la casilla y se escribe qué pasó.
// `fila`: la de filasDeAlmacen; `onRecibir({ diferencia, motivo })` guarda y devuelve { ok } o { error, campo }.
export default function RecibirEquipoModal({ fila, onRecibir, onClose }) {
  const { orden } = fila;
  const [diferencia, setDiferencia] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    setGuardando(true);
    try {
      const r = await onRecibir({ diferencia, motivo });
      if (r?.ok) { onClose(); return; }
      setError({ texto: r?.error || 'No se pudo guardar.', campo: r?.campo });
      if (r?.campo === 'motivo') document.getElementById('almacen-motivo')?.focus();
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal onClose={guardando ? () => {} : onClose} zIndexClass="z-50">
      <div role="dialog" aria-labelledby="almacen-titulo" className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-card rounded-card shadow-2xl border border-border">
        <div className="encabezado-d bg-black px-4 py-3.5 border-b-2 border-red-600 flex items-center justify-between gap-3 sticky top-0 z-10">
          <div className="min-w-0">
            <h2 id="almacen-titulo" className="text-base font-black text-white">Recibir equipo</h2>
            <p className="text-xs font-bold text-zinc-300 truncate">{orden.codigo || 'S/C'} · {orden.nombre}</p>
          </div>
          <BotonCerrar onClick={onClose} />
        </div>
        <form onSubmit={guardar} noValidate className="p-4 space-y-4">
          <div className="rounded-campo border border-border bg-muted p-3">
            <p className="text-xs font-bold text-muted-foreground">{legible(fila.tecnico)} tiene que entregar el equipo que le quitó al cliente</p>
            <p className="mt-1 text-3xl font-black text-foreground break-words">{tipoPorRecibir(orden) || SIN_TIPO_DE_EQUIPO}</p>
            <p className="text-sm font-bold text-card-foreground break-words">{queSeEntrega(orden)}</p>
            {orden.serialEquipo && <p className="mt-1 text-xs text-card-foreground break-words">Equipo nuevo que instaló: {[orden.tipoEquipoNuevo, orden.serialEquipo].filter(Boolean).join(' · ')}</p>}
            {orden.observacionTecnico && <p className="mt-1 text-xs text-card-foreground break-words whitespace-pre-wrap">Nota del técnico: {orden.observacionTecnico}</p>}
          </div>

          <label className="flex items-start gap-3 min-h-11 text-sm font-bold text-foreground cursor-pointer">
            <input type="checkbox" checked={diferencia} onChange={(e) => { setDiferencia(e.target.checked); setError(null); }} className="mt-0.5 w-5 h-5 accent-red-600" />
            <span>Algo no cuadra<span className="block text-xs font-normal text-muted-foreground">No entregó el equipo, falta una parte o es otro.</span></span>
          </label>

          {diferencia && (
            <div className="space-y-2">
              <Aviso nivel="atencion" compact>La orden pasará a Revisión marcada con la diferencia.</Aviso>
              <div>
                <label htmlFor="almacen-motivo" className={ETIQUETA_CAMPO}>Qué pasó (obligatorio)</label>
                <textarea id="almacen-motivo" value={motivo} onChange={(e) => { setMotivo(stripEmojis(e.target.value)); setError(null); }} maxLength={MAX_MOTIVO_ALMACEN} rows={2} aria-invalid={error?.campo === 'motivo'} className={`${AREA_TEXTO} mt-1`} />
              </div>
            </div>
          )}
          {error && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400">{error.texto}</p>}

          <button type="submit" disabled={guardando} className="w-full inline-flex items-center justify-center gap-2 min-h-12 px-4 py-2 rounded-boton bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-black text-sm transition-colors">
            {guardando ? <Spinner /> : <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />} {diferencia ? 'Aprobar con diferencia' : 'Recibí el equipo'}
          </button>
        </form>
      </div>
    </Modal>
  );
}
