import { useState } from 'react';
import { PlusCircle } from 'lucide-react';
import Aviso from './Aviso';
import Boton from './Boton';
import ConfirmModal from './modals/ConfirmModal';
import Campo from './Campo';
import Colapsable from './Colapsable';
import SelectMenu from './SelectMenu';
import Spinner from './Spinner';
import Cargando from './Cargando';
import { CAMPO, SELECTOR, TARJETA, TEXTO_SUAVE, TITULO_SECCION } from './estilos';
import { MAX_MONTO_INFRA, MAX_MOTIVO_INFRA, parseAdicionalInfra } from '../utils/adicionales';
import { dolares } from '../utils/finanzas';
import { stripEmojis } from '../utils/sanitizeInput';
import { legible } from '../utils/nombreTecnico';
import { montoCalculadora } from '../utils/montoCalculadora';

const hora = (ms) => new Date(ms).toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
const VACIO = { tecnico: '', monto: '', motivo: '' };

// Pantalla de INFRAESTRUCTURA (con el permiso de pagos adicionales): se elige el técnico, el monto en dólares y el motivo. Queda registrado como un pago adicional, que Finanzas suma entero al próximo pago del
// técnico; entra directo y no se le avisa al técnico. Abajo quedan los que se registraron en esta sesión. `pago`: lo que devuelve usePagoAdicionalInfra.
export default function PagoAdicionalInfra({ pago }) {
  const { tecnicos, errorLista, reintentar, ocupado, registrados, guardar } = pago;
  const [form, setForm] = useState(VACIO);
  const [error, setError] = useState(null);
  const [porConfirmar, setPorConfirmar] = useState(null);

  const cambiar = (campo, valor) => { setForm((f) => ({ ...f, [campo]: valor })); setError(null); };
  const nombres = (tecnicos || []).map((t) => t.nombre);
  const vista = parseAdicionalInfra(form, nombres).valor;
  const texto = (campo) => (error?.campo === campo ? error.texto : '');

  const alGuardar = () => {
    const r = parseAdicionalInfra(form, nombres);
    if (r.error) { setError({ texto: r.error, campo: r.campo }); return; }
    setPorConfirmar(r.valor);
  };
  const registrar = async () => {
    const r = await guardar(form);
    setPorConfirmar(null);
    if (r === true) { setForm(VACIO); setError(null); } else if (r && r.error) setError({ texto: r.error, campo: r.campo });
  };

  if (errorLista) {
    return (
      <Aviso nivel="atencion" className="max-w-xl" accion={{ etiqueta: 'Reintentar', onClick: reintentar }}>No se pudo cargar la lista de técnicos. Revisa tu conexión e intenta de nuevo.</Aviso>
    );
  }
  if (!tecnicos) return <Cargando variante="lista" texto="Cargando técnicos..." />;

  return (
    <div className="space-y-4 animate-fade-in">
      <div>
        <h2 className={TITULO_SECCION}>Pago adicional a un técnico</h2>
        <p className={`${TEXTO_SUAVE} mt-1`}>Finanzas lo suma entero al próximo pago del técnico. Es en dólares, hasta {dolares(MAX_MONTO_INFRA)}, y no se le avisa al técnico. Si te equivocas, díselo a Finanzas para que lo anule.</p>
      </div>

      <div className={`${TARJETA} p-4 space-y-5 max-w-xl`}>
        <Campo id="infra-pago-tecnico" etiqueta="Técnico" error={texto('tecnico')}>
          <SelectMenu
            id="infra-pago-tecnico"
            ariaLabel="Técnico"
            className={SELECTOR}
            value={form.tecnico}
            onChange={(v) => cambiar('tecnico', v)}
            items={[{ value: '', label: 'Elige el técnico' }, ...tecnicos.map((t) => ({ value: t.nombre, label: `${legible(t.nombre)}${t.activo ? '' : ' (inactivo)'}` }))]}
          />
        </Campo>

        <Campo id="infra-pago-monto" etiqueta="Monto en dólares" error={texto('monto')}>
          <div className="relative">
            <input id="infra-pago-monto" value={form.monto} onChange={(e) => cambiar('monto', montoCalculadora(e.target.value))} aria-invalid={error?.campo === 'monto'} inputMode="numeric" autoComplete="off" placeholder="0,00" className={`${CAMPO} pr-10 text-sm font-bold text-right tabular-nums`} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-base font-bold text-muted-foreground pointer-events-none" aria-hidden="true">$</span>
          </div>
        </Campo>

        <Campo id="infra-pago-motivo" etiqueta="Motivo" nota="(lo ve Finanzas y el técnico)" error={texto('motivo')}>
          <input value={form.motivo} onChange={(e) => cambiar('motivo', stripEmojis(e.target.value))} maxLength={MAX_MOTIVO_INFRA} autoComplete="off" className={CAMPO} />
        </Campo>

        <Colapsable>{vista && (
          <p className="rounded-campo border border-border px-3 py-2 flex items-baseline justify-between gap-3 text-sm">
            <span className="font-bold text-foreground min-w-0 break-words">{legible(vista.tecnico)}</span>
            <span className="font-black tabular-nums text-foreground shrink-0">{dolares(vista.monto)}</span>
          </p>
        )}</Colapsable>

        <Boton variante="principal" tamano="grande" onClick={alGuardar} disabled={ocupado} className="w-full sm:w-auto">
          {ocupado ? <Spinner /> : <PlusCircle className="w-5 h-5" aria-hidden="true" />} Registrar pago adicional
        </Boton>
      </div>

      {porConfirmar && (
        <ConfirmModal color="yellow" icon={PlusCircle} title="¿Registrar el pago adicional?" description="Finanzas lo suma a su próximo pago. Solo Finanzas puede anularlo." confirmLabel="Sí, registrar" processingLabel="Guardando..." cancelLabel="Volver" onCancel={() => setPorConfirmar(null)} onConfirm={registrar} dato={dolares(porConfirmar.monto)} datoDetalle={`${legible(porConfirmar.tecnico)} · ${porConfirmar.motivo}`} />
      )}

      {registrados.length > 0 && (
        <section aria-label="Registrados en esta sesión" className="max-w-xl space-y-2">
          <h3 className="text-sm font-black text-foreground">Registrados ahora</h3>
          <ul className="space-y-2">
            {registrados.map((r) => (
              <li key={`${r.en}-${r.tecnico}`} className={`${TARJETA} p-3 flex items-start justify-between gap-3`}>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground break-words">{legible(r.tecnico)}</p>
                  <p className={`${TEXTO_SUAVE} break-words`}>{r.motivo}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-black tabular-nums text-foreground">{dolares(r.monto)}</p>
                  <p className={TEXTO_SUAVE}>{hora(r.en)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
