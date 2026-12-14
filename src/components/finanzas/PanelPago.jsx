import { useState } from 'react';
import { legible } from '../../utils/nombreTecnico';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import Segmentado from '../Segmentado';
import Campo from '../Campo';
import Casilla from '../Casilla';
import Colapsable from '../Colapsable';
import NumeroPulso from '../NumeroPulso';
import SelectMenu from '../SelectMenu';
import Spinner from '../Spinner';
import CampoBanco from './CampoBanco';
import AvisoFueraDelPeriodo from './AvisoFueraDelPeriodo';
import { CAMPO, CAMPO_FECHA, CHIP, ESTADO, ETIQUETA, SELECTOR, TEXTO_SUAVE } from './estilos';
import CampoFecha from '../CampoFecha';
import CampoHora from '../CampoHora';
import { aBs, bolivares, dolares, textoOrdenes } from '../../utils/finanzas';
import { MAX_REFERENCIA, MONEDA_BS, MONEDA_USD, esZelle, exigeBanco, exigeReferencia, fechaHoraDeMarca, formasDeMoneda, parseDatosPago } from '../../utils/datosPago';
import { etiquetaRango } from '../../utils/periodoReporte';
import { stripEmojis } from '../../utils/sanitizeInput';
import Boton from '../Boton';

// El segundo paso de pagar: los datos del pago (moneda, forma, banco, referencia, fecha y hora, nota y si se le avisa al técnico). Va en la misma pantalla que el detalle (no es una
// ventana), con el total pendiente siempre a la vista. Solo "Confirmar pago" guarda. `onConfirmar({ datosPago, notificar, enviarCorreo, nota })` devuelve true si se guardó
// (`enviarCorreo`: mandarle al técnico el PDF de este pago a su correo).
// `etiquetaTasa`: de qué día es la tasa cuando no es la de hoy ("tasa del lun 09/11"); se dice junto a los bolívares para que se vea con cuál se paga.
// `fueraDelPeriodo`: las órdenes aprobadas de este técnico de días anteriores al periodo, que este pago no incluye (se avisa, con "Ver" → `onVerPorPagar`).
export default function PanelPago({ fila, fueraDelPeriodo = [], onVerPorPagar, rango, etiqueta, tasa, etiquetaTasa = '', ocupado, onConfirmar, onVolver }) {
  const [form, setForm] = useState(() => ({ moneda: tasa > 0 ? MONEDA_BS : MONEDA_USD, forma: '', banco: '', referencia: '', nota: '', ...fechaHoraDeMarca(Date.now()) }));
  const [hoy] = useState(() => fechaHoraDeMarca(Date.now()).fecha);
  const [notificar, setNotificar] = useState(true);
  const [enviarCorreo, setEnviarCorreo] = useState(true);
  const [error, setError] = useState(null);

  const neto = fila.neto ?? fila.total;
  const descuento = fila.descuento ?? 0;
  const cambiar = (campo, valor) => { setForm((f) => ({ ...f, [campo]: valor })); setError(null); };
  const cambiarMoneda = (moneda) => setForm((f) => ({ ...f, moneda, forma: formasDeMoneda(moneda).includes(f.forma) ? f.forma : '' }));
  const entregar = form.moneda === MONEDA_BS ? (tasa > 0 ? bolivares(aBs(neto, tasa)) : '-') : dolares(neto);

  const confirmar = async () => {
    const r = parseDatosPago(form);
    if (r.error) { setError({ texto: r.error, campo: r.campo }); return; }
    if (r.valor.moneda === MONEDA_BS && !(tasa > 0)) { setError({ texto: 'No hay tasa BCV: elige dólares o actualiza la tasa.', campo: 'moneda' }); return; }
    if (await onConfirmar({ datosPago: r.valor, notificar, enviarCorreo, nota: form.nota })) onVolver();
  };
  const texto = (campo) => (error?.campo === campo ? error.texto : '');

  return (
    <div className="space-y-4 animate-fade-in">
      <div>
        <Boton variante="secundario" tamano="normal" className="mb-3" type="button" onClick={onVolver} disabled={ocupado}><ArrowLeft className="w-5 h-5" aria-hidden="true" /> Volver al detalle</Boton>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-base font-bold text-foreground">Registrar el pago a {legible(fila.tecnico)}</h2>
          <span className={`${CHIP} ${ESTADO.POR_PAGAR.clase}`}>Paso 2 de 2</span>
        </div>
        <p className={`${TEXTO_SUAVE} mt-1`}>{[etiqueta || etiquetaRango(rango), fila.pendientes.length > 0 && textoOrdenes(fila.pendientes.length), fila.bonosGarantia > 0 && `garantías ${dolares(fila.bonosGarantia)}`, fila.adicionales > 0 && `adicionales ${dolares(fila.adicionales)}`, descuento > 0 && `descuentos ${dolares(descuento)}`].filter(Boolean).join(' · ')}</p>
      </div>

      <AvisoFueraDelPeriodo ordenes={fueraDelPeriodo} tecnico={fila.tecnico} onVerPorPagar={onVerPorPagar} />

      <div className="border-y border-input py-4">
        <p className={ETIQUETA}>Total pendiente por pagar</p>
        <p className="text-xl font-black tabular-nums text-foreground leading-tight">{dolares(neto)}</p>
        {tasa > 0 && <p className="text-sm font-bold tabular-nums text-foreground">{bolivares(aBs(neto, tasa))}</p>}
      </div>

      <div className="grid gap-5 lg:grid-cols-2 max-w-4xl">
        <div className="space-y-5">
          <Campo grupo etiqueta="Moneda" error={error?.campo === 'moneda' ? error.texto : null}>
            <Segmentado llena grande ariaLabel="Moneda del pago" opciones={[{ id: MONEDA_BS, etiqueta: 'Bolívares (Bs)', deshabilitado: !(tasa > 0) }, { id: MONEDA_USD, etiqueta: 'Dólares ($)' }]} valor={form.moneda} onCambiar={cambiarMoneda} />
            <Colapsable>{!(tasa > 0) && <p className="text-xs text-amber-700 dark:text-amber-300 ml-1">No hay tasa BCV: solo se puede pagar en dólares hasta que se actualice.</p>}</Colapsable>
          </Campo>

          <div className="border border-input rounded-campo px-4 py-3">
            <p className={ETIQUETA}>Monto a entregar</p>
            <p className="text-lg font-bold tabular-nums text-foreground"><NumeroPulso valor={entregar} /></p>
            {form.moneda === MONEDA_BS && tasa > 0 && <p className={`${TEXTO_SUAVE} tabular-nums`}>{dolares(neto)} a {tasa.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Bs por dólar{etiquetaTasa && ` (${etiquetaTasa})`}</p>}
          </div>

          <Campo id="pago-forma" etiqueta="Forma de pago" error={texto('forma')}>
            <SelectMenu id="pago-forma" ariaLabel="Forma de pago" className={SELECTOR} value={form.forma} onChange={(v) => setForm((f) => ({ ...f, forma: v, banco: esZelle(f.forma) === esZelle(v) ? f.banco : '' }))} items={[{ value: '', label: 'Elige la forma de pago' }, ...formasDeMoneda(form.moneda).map((f) => ({ value: f, label: f }))]} />
          </Campo>

          <Colapsable>{form.forma && form.forma !== 'Efectivo' && <CampoBanco key={esZelle(form.forma) ? 'eeuu' : 'venezuela'} id="pago-banco" forma={form.forma} value={form.banco} onChange={(v) => cambiar('banco', v)} opcional={!exigeBanco(form.forma)} error={texto('banco')} />}</Colapsable>
        </div>

        <div className="space-y-5">
          <Campo id="pago-referencia" etiqueta="Referencia" nota={form.forma && !exigeReferencia(form.forma) ? '(no aplica en efectivo)' : null} error={texto('referencia')}>
            <input value={form.referencia} onChange={(e) => cambiar('referencia', stripEmojis(e.target.value))} maxLength={MAX_REFERENCIA} autoComplete="off" className={CAMPO} />
          </Campo>

          <Campo id="pago-fecha" etiqueta="Fecha" error={texto('fecha')}>
            <CampoFecha id="pago-fecha" ariaLabel="Fecha del pago" valor={form.fecha} max={hoy} onChange={(v) => cambiar('fecha', v)} grande clase={CAMPO_FECHA} />
          </Campo>
          <Campo id="pago-hora" etiqueta="Hora">
            <CampoHora id="pago-hora" ariaLabel="Hora del pago" valor={form.hora} onChange={(v) => cambiar('hora', v)} claseSelector={SELECTOR.replace('pl-3 pr-9', 'pl-2.5 pr-7')} alto="h-9" />
          </Campo>

          <Campo id="pago-nota" etiqueta="Nota" requisito="opcional">
            <input id="pago-nota" value={form.nota} onChange={(e) => cambiar('nota', stripEmojis(e.target.value))} maxLength={300} autoComplete="off" className={CAMPO} />
          </Campo>

          <div className="space-y-3">
            <Casilla id="pago-notificar" checked={notificar} onChange={(v) => setNotificar(v)}>Notificar al técnico</Casilla>
            <Casilla id="pago-correo" checked={enviarCorreo} onChange={(v) => setEnviarCorreo(v)} ayuda="Le llega el PDF con el detalle de este pago al correo que el administrador cargó en Usuarios.">Enviar el PDF por correo</Casilla>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Boton variante="principal" tamano="grande" type="button" onClick={confirmar} disabled={ocupado}>
          {ocupado ? <Spinner /> : <CheckCircle2 className="w-5 h-5" aria-hidden="true" />} Confirmar pago
        </Boton>
        <Boton variante="secundario" tamano="grande" type="button" onClick={onVolver} disabled={ocupado}>Cancelar</Boton>
      </div>
    </div>
  );
}
