import { useState } from 'react';
import { Check, CheckCircle2 } from 'lucide-react';
import Modal from '../Modal';
import BotonCerrar from '../BotonCerrar';
import Spinner from '../Spinner';
import Aviso from '../Aviso';
import SelectMenu from '../SelectMenu';
import { AREA_TEXTO, ETIQUETA_CAMPO, claseSelector } from '../estilos';
import {
  MAX_MOTIVO_ALMACEN, RAZONES_NO_DEVOLVIO, RAZON_OTRA, RESULTADO_DIFERENCIA, RESULTADO_NO_DEVOLVIO, RESULTADO_RECIBIDO, SIN_SERIAL, SIN_TIPO_DE_EQUIPO, esDeReconexion, queSeEntrega, serialPorRecibir, tipoPorRecibir,
} from '../../utils/almacen';
import { stripEmojis } from '../../utils/sanitizeInput';
import { legible } from '../../utils/nombreTecnico';
import Campo from '../Campo';
import Boton from '../Boton';
import Insignia from '../Insignia';

const OPCIONES = [
  [RESULTADO_RECIBIDO, 'Recibí el equipo', 'Todo cuadra.'],
  [RESULTADO_NO_DEVOLVIO, 'El cliente no lo devolvió', 'Se queda registrado.'],
  [RESULTADO_DIFERENCIA, 'Otro','El técnico no lo entregó, falta una parte o es otro.'],
];
const TEXTO_BOTON = { [RESULTADO_RECIBIDO]: 'Recibí el equipo', [RESULTADO_NO_DEVOLVIO]: 'Registrar y aprobar', [RESULTADO_DIFERENCIA]: 'Aprobar con diferencia' };

// Almacén anota qué pasó con el equipo de una orden: lo recibió (un solo toque), el cliente no lo devolvió (con la razón) o algo no cuadra (con lo que pasó).
// `fila`: la de filasDeAlmacen; `onRecibir({ resultado, razon, motivo })` guarda y devuelve { ok } o { error, campo }.
export default function RecibirEquipoModal({ fila, onRecibir, onClose }) {
  const { orden } = fila;
  const [resultado, setResultado] = useState(RESULTADO_RECIBIDO);
  const [razon, setRazon] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const noDevolvio = resultado === RESULTADO_NO_DEVOLVIO;
  const notaObligatoria = resultado === RESULTADO_DIFERENCIA || (noDevolvio && razon === RAZON_OTRA);

  const elegir = (valor) => { setResultado(valor); setError(null); };
  const guardar = async (e) => {
    e.preventDefault();
    setGuardando(true);
    try {
      const r = await onRecibir({ resultado, razon, motivo });
      if (r?.ok) { onClose(); return; }
      setError({ texto: r?.error || 'No se pudo guardar.', campo: r?.campo });
      if (r?.campo) document.getElementById(`almacen-${r.campo}`)?.focus();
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
            <p className="mt-2 text-xs font-bold text-muted-foreground">Serial del equipo del cliente (SmartOLT)</p>
            <p className={`break-all ${serialPorRecibir(orden) ? 'font-mono text-lg font-black text-foreground' : 'text-sm font-bold text-muted-foreground'}`}>{serialPorRecibir(orden) || SIN_SERIAL}</p>
            {esDeReconexion(orden) && <p className="mt-1"><Insignia tono="azul" fuerte>Reconexión</Insignia></p>}
            {orden.observacionTecnico && <p className="mt-1 text-xs text-card-foreground break-words whitespace-pre-wrap">Nota del técnico: {orden.observacionTecnico}</p>}
          </div>

          <div className="space-y-2">
            <p id="almacen-resultado" className={`${ETIQUETA_CAMPO} ml-1`}>Qué pasó con el equipo</p>
            <div role="radiogroup" aria-labelledby="almacen-resultado" className="space-y-2">
              {OPCIONES.map(([valor, titulo, detalle]) => {
                const activa = resultado === valor;
                return (
                  <button
                    key={valor}
                    type="button"
                    role="radio"
                    aria-checked={activa}
                    onClick={() => elegir(valor)}
                    className={`w-full flex items-center gap-3 text-left px-3 py-3 rounded-campo border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
                      activa ? 'border-red-600 bg-red-50 dark:bg-red-950/30' : 'border-input bg-card hover:border-muted-foreground'
                    }`}
                  >
                    <span className={`w-5 h-5 shrink-0 rounded-full border-2 flex items-center justify-center ${activa ? 'bg-red-600 border-red-600 text-white' : 'border-input'}`} aria-hidden="true">
                      {activa && <Check className="w-3 h-3" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-foreground">{titulo}</span>
                      <span className="block text-xs text-muted-foreground">{detalle}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {noDevolvio && (
            <div className="space-y-2">
              <Aviso nivel="info" compact>La orden pasa a Revisión con esta nota, sin marcar al técnico.</Aviso>
              <Campo id="almacen-razon" etiqueta="Por qué no lo devolvió" requisito="obligatorio">
                <SelectMenu
                  id="almacen-razon"
                  ariaLabel="Por qué no lo devolvió"
                  className={`${claseSelector('grande', error?.campo === 'razon' ? 'error' : 'normal')} mt-1`}
                  value={razon}
                  onChange={(v) => { setRazon(v); setError(null); }}
                  items={[{ value: '', label: 'Elige la razón' }, ...RAZONES_NO_DEVOLVIO.map((r) => ({ value: r, label: r }))]}
                />
              </Campo>
            </div>
          )}
          {resultado === RESULTADO_DIFERENCIA && <Aviso nivel="atencion" compact>La orden pasará a Revisión marcada con la diferencia.</Aviso>}

          {resultado !== RESULTADO_RECIBIDO && (
            <Campo id="almacen-motivo" etiqueta={noDevolvio ? 'Nota' : 'Qué pasó'} requisito={notaObligatoria ? 'obligatorio' : 'opcional'}>
              <textarea id="almacen-motivo" value={motivo} onChange={(e) => { setMotivo(stripEmojis(e.target.value)); setError(null); }} maxLength={MAX_MOTIVO_ALMACEN} rows={2} aria-invalid={error?.campo === 'motivo'} className={`${AREA_TEXTO} mt-1`} />
            </Campo>
          )}
          {error && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400">{error.texto}</p>}

          <Boton variante="exito" tamano="grande" type="submit" disabled={guardando} className="w-full min-h-12 font-black">
            {guardando ? <Spinner /> : <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />} {TEXTO_BOTON[resultado]}
          </Boton>
        </form>
      </div>
    </Modal>
  );
}
