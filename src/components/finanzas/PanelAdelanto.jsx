import { useState } from 'react';
import { legible } from '../../utils/nombreTecnico';
import { montoCalculadora } from '../../utils/montoCalculadora';
import { ArrowLeft, HandCoins } from 'lucide-react';
import Colapsable from '../Colapsable';
import SelectMenu from '../SelectMenu';
import Spinner from '../Spinner';
import CampoBanco from './CampoBanco';
import { CAMPO, CAMPO_FECHA, CHIP, ESTADO, SELECTOR, TEXTO_SUAVE } from './estilos';
import CampoFecha from '../CampoFecha';
import CampoHora from '../CampoHora';
import { aBs, bolivares, dolares } from '../../utils/finanzas';
import { MAX_NOTA, MAX_REFERENCIA, MONEDA_USD, esZelle, exigeBanco, exigeReferencia, fechaHoraDeMarca, formasDeMoneda, parseAdelanto, parseMontoAdelanto } from '../../utils/datosPago';
import { stripEmojis } from '../../utils/sanitizeInput';
import Campo from '../Campo';
import Casilla from '../Casilla';
import Boton from '../Boton';
import ConfirmModal from '../modals/ConfirmModal';

// Registrar un adelanto a un técnico: siempre en dólares. Queda por descontar y se resta de lo que tenga pendiente en su próximo pago. Va en la misma pantalla (no es una ventana).
// `onGuardar(entrada, { notificar })` devuelve true si se guardó.
export default function PanelAdelanto({ tecnico, porDescontar = 0, tasa, ocupado, onGuardar, onVolver, volverTexto = 'Volver al detalle' }) {
  const [hoy] = useState(() => fechaHoraDeMarca(Date.now()).fecha);
  const [form, setForm] = useState(() => ({ monto: '', forma: '', banco: '', referencia: '', nota: '', ...fechaHoraDeMarca(Date.now()) }));
  const [notificar, setNotificar] = useState(true);
  const [error, setError] = useState(null);
  const [porConfirmar, setPorConfirmar] = useState(null);

  const cambiar = (campo, valor) => { setForm((f) => ({ ...f, [campo]: valor })); setError(null); };
  const monto = parseMontoAdelanto(form.monto).valor;
  const texto = (campo) => (error?.campo === campo ? error.texto : '');

  const guardar = async () => {
    const r = parseAdelanto(form);
    if (r.error) { setError({ texto: r.error, campo: r.campo }); return; }
    setPorConfirmar(r.valor);
  };
  const registrar = async () => {
    const hecho = await onGuardar(porConfirmar, { notificar });
    setPorConfirmar(null);
    if (hecho) onVolver();
  };

  return (
    <div className="space-y-4 animate-fade-in">
      <div>
        <Boton variante="secundario" tamano="normal" className="mb-3" type="button" onClick={onVolver} disabled={ocupado}><ArrowLeft className="w-5 h-5" aria-hidden="true" /> {volverTexto}</Boton>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-bold text-foreground">Registrar un adelanto a {legible(tecnico)}</h2>
          <span className={`${CHIP} ${ESTADO.CON_ADELANTO.clase}`}>Adelanto</span>
        </div>
        <p className={`${TEXTO_SUAVE} mt-1`}>Un adelanto es siempre en dólares y se resta de lo que el técnico tenga pendiente en su próximo pago.{porDescontar > 0 ? ` Ya tiene ${dolares(porDescontar)} de adelantos por descontar.` : ''}</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2 max-w-4xl">
        <div className="space-y-5">
          <Campo id="adelanto-monto" etiqueta="Monto en dólares" error={texto('monto')} ayuda={monto > 0 && tasa > 0 ? bolivares(aBs(monto, tasa)) : null}>
            <div className="relative">
              <input id="adelanto-monto" value={form.monto} onChange={(e) => cambiar('monto', montoCalculadora(e.target.value))} inputMode="numeric" autoComplete="off" placeholder="0,00" aria-invalid={error?.campo === 'monto'} className={`${CAMPO} pr-10 text-sm font-bold text-right tabular-nums`} />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-base font-bold text-muted-foreground pointer-events-none">$</span>
            </div>
          </Campo>

          <Campo id="adelanto-forma" etiqueta="Forma de pago" error={texto('forma')}>
            <SelectMenu id="adelanto-forma" ariaLabel="Forma de pago" className={SELECTOR} value={form.forma} onChange={(v) => setForm((f) => ({ ...f, forma: v, banco: esZelle(f.forma) === esZelle(v) ? f.banco : '' }))} items={[{ value: '', label: 'Elige la forma de pago' }, ...formasDeMoneda(MONEDA_USD).map((f) => ({ value: f, label: f }))]} />
          </Campo>

          <Colapsable>{form.forma && form.forma !== 'Efectivo' && <CampoBanco key={esZelle(form.forma) ? 'eeuu' : 'venezuela'} id="adelanto-banco" forma={form.forma} value={form.banco} onChange={(v) => cambiar('banco', v)} opcional={!exigeBanco(form.forma)} error={texto('banco')} />}</Colapsable>
        </div>

        <div className="space-y-5">
          <Campo id="adelanto-referencia" etiqueta="Referencia" nota={form.forma && !exigeReferencia(form.forma) ? '(no aplica en efectivo)' : null} error={texto('referencia')}>
            <input value={form.referencia} onChange={(e) => cambiar('referencia', stripEmojis(e.target.value))} maxLength={MAX_REFERENCIA} autoComplete="off" className={CAMPO} />
          </Campo>

          <Campo id="adelanto-fecha" etiqueta="Fecha" error={texto('fecha')}>
            <CampoFecha id="adelanto-fecha" ariaLabel="Fecha del adelanto" valor={form.fecha} max={hoy} onChange={(v) => cambiar('fecha', v)} grande clase={CAMPO_FECHA} />
          </Campo>
          <Campo id="adelanto-hora" etiqueta="Hora">
            <CampoHora id="adelanto-hora" ariaLabel="Hora del adelanto" valor={form.hora} onChange={(v) => cambiar('hora', v)} claseSelector={SELECTOR.replace('pl-3 pr-9', 'pl-2.5 pr-7')} alto="h-9" />
          </Campo>

          <Campo id="adelanto-nota" etiqueta="Nota" requisito="opcional" error={texto('nota')}>
            <input id="adelanto-nota" value={form.nota} onChange={(e) => cambiar('nota', stripEmojis(e.target.value))} maxLength={MAX_NOTA} autoComplete="off" className={CAMPO} />
          </Campo>

          <Casilla id="adelanto-notificar" checked={notificar} onChange={(v) => setNotificar(v)}>Notificar al técnico</Casilla>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Boton variante="principal" tamano="grande" type="button" onClick={guardar} disabled={ocupado}>
          {ocupado ? <Spinner /> : <HandCoins className="w-5 h-5" aria-hidden="true" />} Registrar adelanto
        </Boton>
        <Boton variante="secundario" tamano="grande" type="button" onClick={onVolver} disabled={ocupado}>Cancelar</Boton>
      </div>

      {porConfirmar && (
        <ConfirmModal color="yellow" icon={HandCoins} title="¿Registrar el adelanto?" description="Se resta de lo pendiente en su próximo pago." confirmLabel="Sí, registrar" processingLabel="Guardando..." cancelLabel="Volver" onCancel={() => setPorConfirmar(null)} onConfirm={registrar} dato={dolares(porConfirmar.monto)} datoDetalle={`${legible(tecnico)} · ${porConfirmar.forma}`} />
      )}
    </div>
  );
}
