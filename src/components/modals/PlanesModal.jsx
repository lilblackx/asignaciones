import { useState } from 'react';
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import Modal from '../Modal';
import Boton from '../Boton';
import BotonCerrar from '../BotonCerrar';
import SelectMenu from '../SelectMenu';
import Spinner from '../Spinner';
import Aviso from '../Aviso';
import EstadoVacio from '../EstadoVacio';
import Cargando from '../Cargando';
import DialogoConfirmacion from './DialogoConfirmacion';
import { ETIQUETA_CAMPO, claseCampo, claseSelector } from '../estilos';
import { montoCalculadora, montoParaCampo } from '../../utils/montoCalculadora';
import { stripEmojis } from '../../utils/sanitizeInput';
import { MAX_NOMBRE_PLAN, precioDePlan, validarPlan } from '../../utils/planes';

const PLAN_NUEVO = { id: '', nombre: '', costo: 0, moneda: 'USD' };
const BOTON_FILA = 'shrink-0 inline-flex items-center justify-center w-11 h-11 lg:w-9 lg:h-9 rounded-boton border border-input bg-card hover:bg-secondary transition-colors';
const ERROR = 'text-xs font-bold text-red-700 dark:text-red-400 ml-1';

// "Planes y precios": el tabulador de planes de las instalaciones (ADMIN y ventas, desde el módulo Ventas). `catalogo`: lo que da usePlanes ({ planes, cargado, error, guardarPlan, borrarPlan }).
export default function PlanesModal({ catalogo, onClose }) {
  const { planes, cargado, error, guardarPlan, borrarPlan } = catalogo;
  // null = la lista; si no, lo que se está escribiendo en el formulario (con `id` vacío es un plan nuevo).
  const [form, setForm] = useState(null);
  const [porBorrar, setPorBorrar] = useState(null);
  const [falla, setFalla] = useState(null); // { error, campo }
  const [trabajando, setTrabajando] = useState(false);

  const abrirForm = (plan) => {
    setFalla(null);
    setForm({ id: plan.id, nombre: plan.nombre, costo: montoParaCampo(plan.costo), moneda: plan.moneda });
  };
  const poner = (campo, valor) => { setFalla(null); setForm((f) => ({ ...f, [campo]: valor })); };

  const guardar = async (e) => {
    e.preventDefault();
    const r = validarPlan(form, planes, form.id);
    if (r.error) {
      setFalla(r);
      document.getElementById(`plan-${r.campo}`)?.focus();
      return;
    }
    setTrabajando(true);
    const guardado = await guardarPlan(r.valor, form.id);
    setTrabajando(false);
    if (guardado) setForm(null);
    else setFalla({ error: 'No se pudo guardar el plan. Revisa tu conexión e intenta de nuevo.' });
  };

  const borrar = async () => {
    setTrabajando(true);
    const borrado = await borrarPlan(porBorrar.id);
    setTrabajando(false);
    setPorBorrar(null);
    setFalla(borrado ? null : { error: 'No se pudo borrar el plan. Revisa tu conexión e intenta de nuevo.' });
  };

  // "Atrás" y Escape suben un nivel: cierran la confirmación, después el formulario y al final la ventana.
  const volver = () => {
    if (porBorrar) setPorBorrar(null);
    else if (form) setForm(null);
    else onClose();
  };

  return (
    <>
      <Modal onClose={onClose} onVolver={volver} zIndexClass="z-50">
        <div className="bg-card rounded-card shadow-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden border border-border">
          <div className="encabezado-d bg-black px-4 py-3 border-b-2 border-red-600 flex justify-between items-center gap-3 shrink-0">
            <h2 className="text-sm font-black text-white">{form ? (form.id ? 'Editar plan' : 'Nuevo plan') : 'Planes y precios'}</h2>
            <BotonCerrar onClick={onClose} />
          </div>

          {form ? (
            <form onSubmit={guardar} noValidate className="flex flex-col min-h-0 flex-1">
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                <div className="space-y-1">
                  <label htmlFor="plan-nombre" className={`${ETIQUETA_CAMPO} ml-1`}>Nombre del plan</label>
                  <input id="plan-nombre" type="text" autoComplete="off" maxLength={MAX_NOMBRE_PLAN} value={form.nombre} onChange={(e) => poner('nombre', stripEmojis(e.target.value))} aria-invalid={falla?.campo === 'nombre' ? 'true' : undefined} placeholder="Ej. Hasta 1 GB" className={claseCampo('grande', falla?.campo === 'nombre' ? 'error' : 'normal')} />
                </div>
                <div className="space-y-1">
                  <label htmlFor="plan-costo" className={`${ETIQUETA_CAMPO} ml-1`}>Costo de la instalación</label>
                  <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
                    <input id="plan-costo" type="text" inputMode="numeric" autoComplete="off" placeholder="0,00" value={form.costo} onChange={(e) => poner('costo', montoCalculadora(e.target.value))} aria-invalid={falla?.campo === 'costo' ? 'true' : undefined} className={`${claseCampo('grande', falla?.campo === 'costo' ? 'error' : 'normal')} text-right font-bold tabular-nums`} />
                    <SelectMenu id="plan-moneda" ariaLabel="Moneda del costo" value={form.moneda} onChange={(v) => poner('moneda', v)} items={[{ value: 'USD', label: '$' }, { value: 'BS', label: 'Bs' }]} className={`${claseSelector('grande').replace('w-full', 'w-20')}`} />
                  </div>
                  <p className="text-xs text-muted-foreground ml-1">Solo los números: los dos últimos son los decimales (3000 se ve 30,00).</p>
                </div>
                {form.id && <p className="text-xs text-muted-foreground ml-1">Las órdenes que ya usan este plan conservan el precio que guardaron.</p>}
                {falla && <p role="alert" className={ERROR}>{falla.error}</p>}
              </div>
              <div className="shrink-0 border-t border-border px-4 py-3 flex justify-end gap-2">
                <Boton variante="secundario" tamano="grande" className="max-lg:h-11" onClick={() => setForm(null)} disabled={trabajando}>Volver</Boton>
                <Boton variante="principal" tamano="grande" className="min-w-[8.5rem] max-lg:h-11" type="submit" disabled={trabajando}>{trabajando && <Spinner />}{trabajando ? 'Guardando...' : 'Guardar'}</Boton>
              </div>
            </form>
          ) : (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
                {error ? (
                  <Aviso nivel="error" titulo="No se pudieron cargar los planes">Revisa tu conexión y vuelve a abrir esta ventana.</Aviso>
                ) : !cargado ? (
                  <Cargando variante="linea" texto="Cargando los planes..." />
                ) : planes.length === 0 ? (
                  <EstadoVacio compacto icono={Tag} titulo="Todavía no hay planes">Sin planes no se puede crear ninguna instalación. Agrega el primero.</EstadoVacio>
                ) : (
                  <ul className="divide-y divide-border">
                    {planes.map((p) => (
                      <li key={p.id} className="flex items-center gap-2 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-foreground break-words">{p.nombre}</p>
                          <p className="text-sm text-muted-foreground tabular-nums">{precioDePlan(p)}</p>
                        </div>
                        <button type="button" onClick={() => abrirForm(p)} aria-label={`Editar el plan ${p.nombre}`} title="Editar" className={`${BOTON_FILA} text-foreground`}><Pencil className="w-4 h-4" aria-hidden="true" /></button>
                        <button type="button" onClick={() => { setFalla(null); setPorBorrar(p); }} aria-label={`Borrar el plan ${p.nombre}`} title="Borrar" className={`${BOTON_FILA} text-red-700 dark:text-red-400`}><Trash2 className="w-4 h-4" aria-hidden="true" /></button>
                      </li>
                    ))}
                  </ul>
                )}
                {falla && <p role="alert" className={ERROR}>{falla.error}</p>}
              </div>
              <div className="shrink-0 border-t border-border px-4 py-3">
                <Boton variante="principal" tamano="grande" icono={Plus} className="w-full max-lg:h-11" onClick={() => abrirForm(PLAN_NUEVO)} disabled={!cargado || error}>Agregar plan</Boton>
              </div>
            </>
          )}
        </div>
      </Modal>

      {porBorrar && (
        <DialogoConfirmacion nivel="error" icono={Trash2} titulo="¿Borrar el plan?" subtitulo={`${porBorrar.nombre} · ${precioDePlan(porBorrar)}`} confirmLabel="Sí, borrar" procesando={trabajando} procesandoLabel="Borrando..." onCancel={() => setPorBorrar(null)} onConfirm={borrar}>
          <p>Ya no se podrá elegir. Las órdenes que ya lo usan conservan el precio que guardaron.</p>
        </DialogoConfirmacion>
      )}
    </>
  );
}
