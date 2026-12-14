import { useState } from 'react';
import { legible } from '../../utils/nombreTecnico';
import { ArrowLeft, PlusCircle } from 'lucide-react';
import Campo from '../Campo';
import Casilla from '../Casilla';
import Colapsable from '../Colapsable';
import SelectMenu from '../SelectMenu';
import Spinner from '../Spinner';
import { CAMPO, CHIP, ESTADO, SELECTOR, TEXTO_SUAVE } from './estilos';
import { aBs, bolivares, dolares } from '../../utils/finanzas';
import { MAX_NOTA_ADICIONAL, parseAdicional } from '../../utils/adicionales';
import { stripEmojis } from '../../utils/sanitizeInput';
import Aviso from '../Aviso';
import Boton from '../Boton';
import ConfirmModal from '../modals/ConfirmModal';

// Sumarle un pago adicional a un técnico: eliges un ítem del tabulador, la cantidad y, si quieres, una nota. El monto es el precio por la cantidad, siempre en dólares, y entra entero en su próximo
// pago. La fecha y la hora son las de ahora. Va en la misma pantalla (no es una ventana). `items`: los ítems del tabulador; `onGuardar(entrada, { notificar })` devuelve true si se guardó.
export default function PanelAdicional({ tecnico, items = [], porPagar = 0, tasa, ocupado, onGuardar, onVolver, volverTexto = 'Volver al detalle' }) {
  const [form, setForm] = useState({ itemId: items.length === 1 ? items[0].id : '', cantidad: '1', nota: '' });
  const [notificar, setNotificar] = useState(true);
  const [error, setError] = useState(null);
  const [porConfirmar, setPorConfirmar] = useState(null);

  const cambiar = (campo, valor) => { setForm((f) => ({ ...f, [campo]: valor })); setError(null); };
  const vista = parseAdicional(form, items).valor;
  const texto = (campo) => (error?.campo === campo ? error.texto : '');

  const guardar = async () => {
    const r = parseAdicional(form, items);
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
          <h2 className="text-base font-bold text-foreground">Sumar un pago adicional a {legible(tecnico)}</h2>
          <span className={`${CHIP} ${ESTADO.PAGADO.clase}`}>Pago adicional</span>
        </div>
        <p className={`${TEXTO_SUAVE} mt-1`}>Se suma entero a lo que se le paga en su próximo pago. El precio sale del ítem en el Tabulador de precios.{porPagar > 0 ? ` Ya tiene ${dolares(porPagar)} de pagos adicionales por pagar.` : ''}</p>
      </div>

      {items.length === 0 ? (
        <Aviso nivel="atencion" className="max-w-xl">Todavía no hay ítems de pagos adicionales. Créalos primero en el Tabulador de precios, en la sección «Pagos adicionales».</Aviso>
      ) : (
        <div className="space-y-5 max-w-xl">
          <Campo id="adicional-item" etiqueta="Ítem" error={texto('item')}>
            <SelectMenu id="adicional-item" ariaLabel="Ítem del pago adicional" className={SELECTOR} value={form.itemId} onChange={(v) => cambiar('itemId', v)} items={[{ value: '', label: 'Elige el ítem' }, ...items.map((i) => ({ value: i.id, label: `${i.nombre} · ${dolares(i.precio)}` }))]} />
          </Campo>

          <Campo id="adicional-cantidad" etiqueta="Cantidad" nota="(por ejemplo, cuántos domingos)" error={texto('cantidad')}>
            <input id="adicional-cantidad" value={form.cantidad} onChange={(e) => cambiar('cantidad', stripEmojis(e.target.value))} inputMode="numeric" autoComplete="off" aria-invalid={error?.campo === 'cantidad'} className={`${CAMPO} text-sm font-bold`} />
          </Campo>

          <Colapsable>{vista && (
            <p className="rounded-campo border border-border px-3 py-2 flex items-baseline justify-between gap-3 text-sm">
              <span className="font-bold text-foreground">{vista.cantidad} × {dolares(vista.item.precio)}</span>
              <span className="text-right"><span className="block font-bold tabular-nums text-foreground">{dolares(vista.monto)}</span>{tasa > 0 && <span className="block text-xs font-bold tabular-nums text-muted-foreground">{bolivares(aBs(vista.monto, tasa))}</span>}</span>
            </p>
          )}</Colapsable>

          <Campo id="adicional-nota" etiqueta="Nota" nota="(opcional, la ve el técnico)" error={texto('nota')}>
            <input id="adicional-nota" value={form.nota} onChange={(e) => cambiar('nota', stripEmojis(e.target.value))} maxLength={MAX_NOTA_ADICIONAL} autoComplete="off" aria-invalid={error?.campo === 'nota'} className={CAMPO} />
          </Campo>

          <Casilla id="adicional-notificar" checked={notificar} onChange={(v) => setNotificar(v)}>Avisar al técnico</Casilla>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {items.length > 0 && (
          <Boton variante="principal" tamano="grande" type="button" onClick={guardar} disabled={ocupado}>
            {ocupado ? <Spinner /> : <PlusCircle className="w-5 h-5" aria-hidden="true" />} Registrar pago adicional
          </Boton>
        )}
        <Boton variante="secundario" tamano="grande" type="button" onClick={onVolver} disabled={ocupado}>Cancelar</Boton>
      </div>

      {porConfirmar && (
        <ConfirmModal color="yellow" icon={PlusCircle} title="¿Registrar el pago adicional?" description="Se suma a su próximo pago." confirmLabel="Sí, registrar" processingLabel="Guardando..." cancelLabel="Volver" onCancel={() => setPorConfirmar(null)} onConfirm={registrar} dato={dolares(porConfirmar.monto)} datoDetalle={`${legible(tecnico)} · ${porConfirmar.cantidad} × ${porConfirmar.item.nombre}`} />
      )}
    </div>
  );
}
