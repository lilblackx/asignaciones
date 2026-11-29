import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import Modal from '../Modal';
import BotonCerrar from '../BotonCerrar';
import Spinner from '../Spinner';
import Aviso from '../Aviso';
import { AREA_TEXTO, CAMPO_FORMULARIO, ETIQUETA_CAMPO } from '../estilos';
import { MAX_MOTIVO_CAJA, efectivoDe, textoEfectivo } from '../../utils/caja';
import { montoCalculadora, montoDelCampo, montoParaCampo } from '../../utils/montoCalculadora';
import { formatoMontoBs, parseMontoBs, textoMonto } from '../../utils/cobro';
import { partesDePago } from '../../utils/pagoCliente';
import { stripEmojis } from '../../utils/sanitizeInput';
import { legible } from '../../utils/nombreTecnico';

const MONEDAS = [['USD', 'usd', 'Recibido en dólares ($)'], ['BS', 'bs', 'Recibido en bolívares (Bs)']];

// Caja anota cuánto efectivo le entregó el técnico. Los campos vienen con lo que se registró: si coincide, es un solo toque; si no, se cambia el monto y se escribe el motivo.
// `fila`: la de filasDeCaja; `onRecibir({ usd, bs, motivo })` guarda y devuelve { ok } o { error, campo }.
export default function RecibirEfectivoModal({ fila, onRecibir, onClose }) {
  const { pago } = fila;
  const esperado = efectivoDe(pago);
  const [escrito, setEscrito] = useState(() => ({ usd: esperado.USD > 0 ? montoParaCampo(esperado.USD) : '', bs: esperado.BS > 0 ? montoParaCampo(esperado.BS) : '', motivo: '' }));
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const cambiar = (campo, valor) => { setEscrito((e) => ({ ...e, [campo]: valor })); setError(null); };

  const leido = (clave) => { const m = parseMontoBs(montoDelCampo(escrito[clave])); return m.error ? 0 : m.valor; };
  const distinto = MONEDAS.some(([moneda, clave]) => esperado[moneda] > 0 && Math.abs(leido(clave) - esperado[moneda]) > 0.005);
  const otras = partesDePago(pago).filter((p) => p.forma !== 'Efectivo');

  const guardar = async (e) => {
    e.preventDefault();
    setGuardando(true);
    try {
      const r = await onRecibir(escrito);
      if (r?.ok) { onClose(); return; }
      setError({ texto: r?.error || 'No se pudo guardar.', campo: r?.campo });
      if (r?.campo) document.getElementById(`caja-${r.campo}`)?.focus();
    } finally {
      setGuardando(false);
    }
  };
  const textoError = (campo) => error?.campo === campo && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400 mt-1">{error.texto}</p>;

  return (
    <Modal onClose={guardando ? () => {} : onClose} zIndexClass="z-50">
      <div role="dialog" aria-labelledby="caja-titulo" className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-card rounded-card shadow-2xl border border-border">
        <div className="encabezado-d bg-black px-4 py-3.5 border-b-2 border-red-600 flex items-center justify-between gap-3 sticky top-0 z-10">
          <div className="min-w-0">
            <h2 id="caja-titulo" className="text-base font-black text-white">Recibir efectivo</h2>
            <p className="text-xs font-bold text-zinc-300 truncate">{pago.codigo || 'S/C'} · {pago.nombre}</p>
          </div>
          <BotonCerrar onClick={onClose} />
        </div>
        <form onSubmit={guardar} noValidate className="p-4 space-y-4">
          <div className="rounded-campo border border-border bg-muted p-3">
            <p className="text-xs font-bold text-muted-foreground">{legible(pago.tecnico)} registró en efectivo</p>
            <p className="text-3xl font-black text-foreground tabular-nums break-words">{textoEfectivo(esperado)}</p>
            {otras.length > 0 && <p className="mt-1 text-xs text-card-foreground">Pago mixto: además {otras.map((p) => `${textoMonto(formatoMontoBs(Number(p.monto) || 0), p.moneda)} por ${p.forma}`).join(' y ')}, que no se entrega en caja.</p>}
            {pago.nota && <p className="mt-1 text-xs text-card-foreground break-words">Nota del pago: {pago.nota}</p>}
          </div>

          {MONEDAS.filter(([moneda]) => esperado[moneda] > 0).map(([, clave, etiqueta]) => (
            <div key={clave}>
              <label htmlFor={`caja-${clave}`} className={ETIQUETA_CAMPO}>{etiqueta}</label>
              <input id={`caja-${clave}`} value={escrito[clave]} onFocus={(e) => e.target.select()} onChange={(e) => cambiar(clave, montoCalculadora(e.target.value))} inputMode="numeric" autoComplete="off" placeholder="0,00" aria-invalid={error?.campo === clave} className={`${CAMPO_FORMULARIO} mt-1 text-right text-lg font-black tabular-nums`} />
              {textoError(clave)}
            </div>
          ))}

          {distinto && (
            <div className="space-y-2">
              <Aviso nivel="atencion" compact>El monto no coincide con lo registrado. La orden pasará a Revisión marcada con la diferencia.</Aviso>
              <div>
                <label htmlFor="caja-motivo" className={ETIQUETA_CAMPO}>Motivo de la diferencia (obligatorio)</label>
                <textarea id="caja-motivo" value={escrito.motivo} onChange={(e) => cambiar('motivo', stripEmojis(e.target.value))} maxLength={MAX_MOTIVO_CAJA} rows={2} aria-invalid={error?.campo === 'motivo'} className={`${AREA_TEXTO} mt-1`} />
                {textoError('motivo')}
              </div>
            </div>
          )}
          {error && !error.campo && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400">{error.texto}</p>}

          <button type="submit" disabled={guardando} className="w-full inline-flex items-center justify-center gap-2 min-h-12 px-4 py-2 rounded-boton bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-black text-sm transition-colors">
            {guardando ? <Spinner /> : <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />} {distinto ? 'Marcar recibido con diferencia' : 'Recibí el efectivo completo'}
          </button>
        </form>
      </div>
    </Modal>
  );
}
