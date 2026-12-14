import { useState } from 'react';
import Modal from '../Modal';
import { AccionesConfirmacion } from '../modals/DialogoConfirmacion';
import { claseCampo } from '../estilos';
import Aviso from '../Aviso';
import BotonCerrar from '../BotonCerrar';
import Boton from '../Boton';
import Campo from '../Campo';
import CampoFecha from '../CampoFecha';
import { etiquetaDiaLarga, parseTasaAMano, primerDiaGuardado, saltoGrande } from '../../utils/tasasDolar';

const numero = (n) => n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Cargar a mano la tasa BCV del dólar de un día (de los últimos 7), para cuando la API no la trae. Queda guardada para todos y la API no la pisa.
export default function TasaAManoModal({ hoy, opciones, onGuardar, onQuitar, onElegir, onClose }) {
  const [dia, setDia] = useState(hoy);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [confirmar, setConfirmar] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const actual = opciones.find((o) => o.dia === dia);
  const referencia = actual?.tasa ?? opciones[0]?.tasa ?? null;
  const limpiar = () => { setError(''); setConfirmar(null); };

  const terminar = async (accion, diaElegido) => {
    setEnviando(true);
    const ok = await accion();
    setEnviando(false);
    if (!ok) { setError('No se pudo guardar la tasa. Revisa tu conexión e intenta de nuevo.'); return; }
    onElegir(diaElegido);
    onClose();
  };

  const guardar = () => {
    const revisado = parseTasaAMano(texto);
    if (revisado.error) { setError(revisado.error); return; }
    if (saltoGrande(revisado.valor, referencia) && confirmar !== revisado.valor) { setConfirmar(revisado.valor); return; }
    // La más reciente es la que se usa sola: solo se deja elegido el día si hay uno posterior.
    terminar(() => onGuardar(dia, revisado.valor), opciones.some((o) => o.dia > dia) ? dia : null);
  };

  return (
    <Modal onClose={onClose} zIndexClass="z-[70]">
      <div className="bg-card rounded-card shadow-2xl w-full max-w-sm max-h-[92dvh] overflow-y-auto border border-border">
        <div className="encabezado-d bg-black px-4 py-3 border-b-2 border-red-600 flex justify-between items-center gap-3 sticky top-0 z-10">
          <h2 className="text-sm font-black text-white">Cargar la tasa a mano</h2>
          <BotonCerrar onClick={onClose} />
        </div>

        <form className="p-4 space-y-4" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
          <Campo id="tasa-mano-dia" etiqueta="Día de la tasa">
            <CampoFecha id="tasa-mano-dia" ariaLabel="Día de la tasa" valor={dia} min={primerDiaGuardado(hoy)} max={hoy} onChange={(v) => { setDia(v || hoy); limpiar(); }} grande />
          </Campo>
          <Campo id="tasa-mano-valor" etiqueta="Tasa BCV (Bs por dólar)" error={error}>
            <input id="tasa-mano-valor" type="text" inputMode="decimal" autoComplete="off" autoFocus value={texto} onChange={(e) => { setTexto(e.target.value); limpiar(); }} aria-invalid={!!error} placeholder="Ej. 901,62" className={`${claseCampo('grande')} tabular-nums`} />
          </Campo>
          {actual && <p className="text-xs text-muted-foreground">El {etiquetaDiaLarga(dia)} tiene {numero(actual.tasa)} Bs{actual.aMano ? ', cargada a mano' : ''}. Se reemplaza.</p>}
          {confirmar !== null && (
            <Aviso nivel="atencion" compact>
              {numero(confirmar)} Bs se aparta mucho de {numero(referencia)} Bs. Revisa el número y vuelve a guardar si está bien.
            </Aviso>
          )}
          {actual?.aMano && (
            <Boton variante="secundario" tamano="normal" type="button" className="w-full" disabled={enviando} onClick={() => terminar(() => onQuitar(dia), null)}>Quitar y volver a la automática</Boton>
          )}
          <AccionesConfirmacion
            nivel="info"
            cancelLabel="Cancelar"
            confirmLabel={confirmar !== null ? 'Guardar de todos modos' : 'Guardar tasa'}
            procesando={enviando}
            procesandoLabel="Guardando..."
            onCancel={onClose}
            onConfirm={guardar}
            className="pt-1"
          />
        </form>
      </div>
    </Modal>
  );
}
