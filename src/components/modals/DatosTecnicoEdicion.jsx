import TipoRetiradoCampo from './TipoRetiradoCampo';
import { pideTipoRetirado } from '../../utils/almacen';
import { Plus, X } from 'lucide-react';
import SelectMenu from '../SelectMenu';
import ConectoresRecableado, { CantidadesConectorVisita } from './ConectoresRecableado';
import SerialEquipoCampo from './SerialEquipoCampo';
import VlanVisitaCampo from './VlanVisitaCampo';
import MetrajeInicialFinal from './MetrajeInicialFinal';
import { MAX_LARGO_POSTE, MAX_LARGO_PUERTOS_DISPONIBLES, MAX_LARGO_SERIAL, MAX_POSTES } from '../../utils/instalacion';
import { TEXTO_DROP_EXISTENTE, TIPO_MUDANZA_EXTERNA, llevaCable, TIPOS_VISITA, avisaCobroAlPreFinalizar, esCambioEquipo, esConfigVlan, esVisitaConector, pideSerialEquipo } from '../../utils/tipoVisita';
import { stripEmojis } from '../../utils/sanitizeInput';
import { esSerialOlt, evaluarSerialCaja, serialParaOlt } from '../../utils/serialOlt';
import { SELECTOR_ORDEN, claseCampo } from '../estilos';

const claseEtiqueta = 'text-etiqueta font-bold text-muted-foreground ml-1';
const claseInput = (error, correcto = false) => `min-w-0 ${claseCampo('compacto', error ? 'error' : correcto ? 'ok' : 'normal')}`;

function Campo({ id, etiqueta, error, ayuda, className = 'col-span-1', children }) {
  return (
    <div className={`${className} space-y-1`}>
      <label htmlFor={id} className={claseEtiqueta}>{etiqueta}</label>
      {children}
      {error ? <p id={`${id}-error`} role="alert" className="text-etiqueta text-red-700 dark:text-red-400 font-bold ml-1">{error}</p> : ayuda && <p className="text-etiqueta text-muted-foreground ml-1">{ayuda}</p>}
    </div>
  );
}

// Solo para los admins, en órdenes finalizadas: si el serial es correcto (verde) o no (rojo), con la misma verificación que ve el
// técnico, y cómo se enviará al inventario del almacén (el que ve la OLT) cuando se puede convertir.
// `soloEnvio`: sin el veredicto (el campo ya lo muestra, como el del técnico), solo cómo se enviará al almacén.
function AvisoSerialOlt({ serial, soloEnvio = false }) {
  const evaluacion = evaluarSerialCaja(serial);
  if (evaluacion.estado === 'vacio') return null;
  const olt = serialParaOlt(serial);
  const envio = esSerialOlt(olt) ? `Se enviará al almacén como: ${olt}` : '';
  if (soloEnvio) return envio ? <p role="status" className="text-etiqueta text-muted-foreground font-bold ml-1">{envio}</p> : null;
  const color = evaluacion.estado === 'ok' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400';
  return <p role="status" className={`text-etiqueta ${color} font-bold ml-1`}>{evaluacion.mensaje} {envio}</p>;
}

const soloDigitos = (v, largo) => v.replace(/\D/g, '').slice(0, largo);

// Cantidad de conectores de una instalación: un campo de texto numérico por tipo y color.
function CampoConectores({ id, etiqueta, valor, onChange, error }) {
  return (
    <div className="space-y-1 min-w-0">
      <label htmlFor={id} className={claseEtiqueta}>{etiqueta}</label>
      <input id={id} type="text" inputMode="numeric" autoComplete="off" maxLength="2" placeholder="0" value={valor} onChange={(e) => onChange(soloDigitos(e.target.value, 2))} aria-invalid={!!error} className={`${claseInput(error)} text-center`} />
    </div>
  );
}

// Los datos que cargó el técnico al pre-finalizar, para que la oficina los corrija en "Editar orden". Una instalación lleva
// serial, VLAN, NAP y puerto, metraje, posteadura, puertos disponibles y conectores; el resto de las órdenes, su tipo de visita
// con los datos que ese tipo pide. Se rellena en el mismo formulario del técnico: las mismas reglas (ver utils/edicionDatosTecnico).
// `ticketMetros`: los metros que ya tenía un recableado (las órdenes anteriores a las marcas solo guardaron el total).
export default function DatosTecnicoEdicion({ instalacion, form, onChange, errores, finalizada, avisoSerial = false, ticketMetros = null }) {
  const conectoresError = errores.conectores?.mensaje || '';
  const cambiarPoste = (i, valor) => onChange({ postes: form.postes.map((p, j) => (j === i ? valor : p)) });
  const tipoVisita = form.tipoVisita;
  const evaluacionSerial = evaluarSerialCaja(form.serial);

  return (
    <section aria-label="Datos que cargó el técnico" className="col-span-2 rounded-campo border border-amber-300 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 p-3 grid grid-cols-2 gap-3">
      <div className="col-span-2">
        <h3 className="text-etiqueta font-black text-amber-800 dark:text-amber-300">Datos que cargó el técnico</h3>
        <p className="text-etiqueta text-muted-foreground mt-0.5">
          Corrige lo que el técnico escribió.{instalacion ? ' La plantilla de la orden se actualiza con estos datos.' : ''}
          {finalizada ? ' Si la orden ya se envió al inventario del almacén, el cambio no se reenvía solo: usa "Reenviar" o "Corregir" en Envíos al inventario.' : ''}
        </p>
      </div>

      {instalacion ? (
        <>
          <Campo id="ed-serial" etiqueta="Serial" error={errores.serial} className="col-span-2">
            <input id="ed-serial" type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={MAX_LARGO_SERIAL} placeholder="Ej. HWTC1A2B3C4D" value={form.serial} onChange={(e) => onChange({ serial: e.target.value.replace(/[^0-9a-zA-Z-]/g, '').toUpperCase() })} aria-invalid={!!errores.serial} aria-describedby={errores.serial ? 'ed-serial-error' : undefined} className={claseInput(errores.serial || (avisoSerial && evaluacionSerial.estado === 'error'), avisoSerial && evaluacionSerial.estado === 'ok')} />
            {avisoSerial && !errores.serial && <AvisoSerialOlt serial={form.serial} />}
          </Campo>
          <Campo id="ed-vlan" etiqueta="VLAN" error={errores.vlan} className="col-span-2">
            <input id="ed-vlan" type="text" inputMode="numeric" autoComplete="off" maxLength="4" placeholder="Ej. 100" value={form.vlan} onChange={(e) => onChange({ vlan: soloDigitos(e.target.value, 4) })} aria-invalid={!!errores.vlan} aria-describedby={errores.vlan ? 'ed-vlan-error' : undefined} className={claseInput(errores.vlan)} />
          </Campo>
          <div className="col-span-2 space-y-1">
            <p className={claseEtiqueta}>Metraje del drop <span className="font-normal text-muted-foreground">marca inicial y final del cable</span></p>
            <MetrajeInicialFinal
              idInicial="ed-metraje-inicial"
              idFinal="ed-metraje-final"
              inicial={form.metrajeInicial}
              final={form.metrajeFinal}
              onInicial={(v) => onChange({ metrajeInicial: v })}
              onFinal={(v) => onChange({ metrajeFinal: v })}
              errorInicial={errores.metrajeInicial || errores.metraje}
              errorFinal={errores.metrajeFinal}
              deshabilitado={form.metrajeExistente === true}
              totalGuardado={form.metraje && !form.metrajeInicial && !form.metrajeFinal ? form.metraje : null}
              compacto
            />
            <label htmlFor="ed-metraje-existente" className="flex items-center gap-2.5 min-h-11 cursor-pointer">
              <input id="ed-metraje-existente" type="checkbox" checked={form.metrajeExistente === true} onChange={(e) => onChange({ metrajeExistente: e.target.checked, ...(e.target.checked ? { metrajeInicial: '', metrajeFinal: '' } : {}) })} className="w-5 h-5 shrink-0 accent-red-600" />
              <span className="text-xs font-bold text-card-foreground">Metraje existente</span>
            </label>
          </div>
          <Campo id="ed-nap" etiqueta="NAP" error={errores.nap}>
            <input id="ed-nap" type="text" maxLength="40" placeholder="Ej. NAP 08" value={form.nap} onChange={(e) => onChange({ nap: stripEmojis(e.target.value) })} aria-invalid={!!errores.nap} aria-describedby={errores.nap ? 'ed-nap-error' : undefined} className={claseInput(errores.nap)} />
          </Campo>
          <Campo id="ed-puerto" etiqueta="Puerto" error={errores.puerto}>
            <input id="ed-puerto" type="text" inputMode="numeric" autoComplete="off" maxLength="3" placeholder="Ej. 3" value={form.puerto} onChange={(e) => onChange({ puerto: soloDigitos(e.target.value, 3) })} aria-invalid={!!errores.puerto} aria-describedby={errores.puerto ? 'ed-puerto-error' : undefined} className={claseInput(errores.puerto)} />
          </Campo>

          <div className="col-span-2 space-y-1.5" role="group" aria-labelledby="ed-postes-etiqueta">
            <p id="ed-postes-etiqueta" className={claseEtiqueta}>Posteadura <span className="font-normal text-muted-foreground">uno o varios postes</span></p>
            {form.postes.map((poste, i) => (
              <div key={i} className="flex items-center gap-2">
                <input id={`ed-poste-${i + 1}`} type="text" autoComplete="off" maxLength={MAX_LARGO_POSTE} placeholder={i === 0 ? 'Ej. DM SN N01B01' : `Poste ${i + 1}`} aria-label={`Poste ${i + 1}`} aria-invalid={i === 0 && !!errores.posteadura} value={poste} onChange={(e) => cambiarPoste(i, stripEmojis(e.target.value))} className={`flex-1 ${claseInput(i === 0 && errores.posteadura)}`} />
                {form.postes.length > 1 && (
                  <button type="button" onClick={() => onChange({ postes: form.postes.filter((_, j) => j !== i) })} aria-label={`Quitar poste ${i + 1}`} className="shrink-0 p-2 rounded-campo bg-card dark:bg-secondary border border-input text-muted-foreground hover:text-red-600 dark:hover:text-red-400 transition-colors">
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            <button type="button" onClick={() => onChange({ postes: [...form.postes, ''] })} disabled={form.postes.length >= MAX_POSTES} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-campo border border-dashed border-input text-etiqueta font-bold text-muted-foreground hover:border-red-600 hover:text-red-700 dark:hover:text-red-400 transition-colors disabled:opacity-50">
              <Plus className="w-3 h-3" aria-hidden="true" /> Agregar otro poste
            </button>
            {errores.posteadura && <p role="alert" className="text-etiqueta text-red-700 dark:text-red-400 font-bold ml-1">{errores.posteadura}</p>}
          </div>

          <Campo id="ed-puertos-disponibles" etiqueta="Puertos disponibles" error={errores.puertosDisponibles} ayuda="Los que quedan libres en la NAP (0 si ninguno)." className="col-span-2">
            <input id="ed-puertos-disponibles" type="text" autoComplete="off" maxLength={MAX_LARGO_PUERTOS_DISPONIBLES} placeholder="Ej. 6" value={form.puertosDisponibles} onChange={(e) => onChange({ puertosDisponibles: stripEmojis(e.target.value) })} aria-invalid={!!errores.puertosDisponibles} aria-describedby={errores.puertosDisponibles ? 'ed-puertos-disponibles-error' : undefined} className={claseInput(errores.puertosDisponibles)} />
          </Campo>

          <div className="col-span-2 space-y-1.5" role="group" aria-labelledby="ed-conectores-etiqueta">
            <p id="ed-conectores-etiqueta" className={claseEtiqueta}>Conectores usados <span className="font-normal text-muted-foreground">cuántos de cada tipo y color</span></p>
            <div className="grid grid-cols-3 gap-2">
              <CampoConectores id="ed-cant-ext-verde" etiqueta="Ext. verdes" valor={form.extVerde} onChange={(v) => onChange({ extVerde: v })} error={errores.conectores?.campo === 'externoVerde' ? conectoresError : ''} />
              <CampoConectores id="ed-cant-int-verde" etiqueta="Int. verdes" valor={form.intVerde} onChange={(v) => onChange({ intVerde: v })} error={errores.conectores?.campo === 'internoVerde' ? conectoresError : ''} />
              <CampoConectores id="ed-cant-int-azul" etiqueta="Int. azules" valor={form.intAzul} onChange={(v) => onChange({ intAzul: v })} error={errores.conectores?.campo === 'internoAzul' ? conectoresError : ''} />
            </div>
            <p className="text-etiqueta text-muted-foreground ml-1">El externo es solo verde; el interno, verde o azul.</p>
            {conectoresError && <p role="alert" className="text-etiqueta text-red-700 dark:text-red-400 font-bold ml-1">{conectoresError}</p>}
          </div>
        </>
      ) : (
        <>
          <div className="col-span-2 space-y-1">
            <label htmlFor="ed-tipo-visita" className={claseEtiqueta}>Tipo de visita</label>
            <SelectMenu
              id="ed-tipo-visita"
              ariaLabel="Tipo de visita"
              value={tipoVisita}
              onChange={(v) => onChange({ tipoVisita: v })}
              items={TIPOS_VISITA}
              className={SELECTOR_ORDEN}
              chevronClassName="w-3.5 h-3.5 right-2"
            />
          </div>

          {llevaCable(tipoVisita) && (
            <div className="col-span-2 space-y-3">
              <div className="space-y-1">
                <p className={claseEtiqueta}>Metraje del cable <span className="font-normal text-muted-foreground">marca inicial y final del cable</span></p>
                <MetrajeInicialFinal
                  idInicial="pf-metros-inicial"
                  idFinal="pf-metros-final"
                  inicial={form.metrajeInicial}
                  final={form.metrajeFinal}
                  onInicial={(v) => onChange({ metrajeInicial: v })}
                  onFinal={(v) => onChange({ metrajeFinal: v })}
                  errorInicial={errores.metrajeInicial}
                  errorFinal={errores.metrajeFinal}
                  totalGuardado={ticketMetros && !form.metrajeInicial && !form.metrajeFinal ? ticketMetros : null}
                  deshabilitado={tipoVisita === TIPO_MUDANZA_EXTERNA && form.dropExistente === true}
                  compacto
                />
                {tipoVisita === TIPO_MUDANZA_EXTERNA && (
                  <label htmlFor="ed-drop-existente" className="flex items-center gap-2.5 min-h-11 cursor-pointer">
                    <input id="ed-drop-existente" type="checkbox" checked={form.dropExistente === true} onChange={(e) => onChange({ dropExistente: e.target.checked, ...(e.target.checked ? { metrajeInicial: '', metrajeFinal: '' } : {}) })} className="w-5 h-5 shrink-0 accent-red-600" />
                    <span className="text-xs font-bold text-card-foreground">{TEXTO_DROP_EXISTENTE}</span>
                  </label>
                )}
              </div>
              <ConectoresRecableado colorExterno={form.colorExterno} colorInterno={form.colorInterno} onExterno={(v) => onChange({ colorExterno: v })} onInterno={(v) => onChange({ colorInterno: v })} />
            </div>
          )}

          {esConfigVlan(tipoVisita) && (
            <div className="col-span-2">
              <VlanVisitaCampo vlan={form.vlanVisita} onVlan={(v) => onChange({ vlanVisita: v })} error={errores.vlanVisita} />
            </div>
          )}

          {pideTipoRetirado(form.tipoTrabajo, tipoVisita) && (
            <div className="col-span-2">
              <TipoRetiradoCampo valor={form.tipoEquipoRetirado} onValor={(v) => onChange({ tipoEquipoRetirado: v })} error={errores.tipoEquipoRetirado} />
            </div>
          )}

          {pideSerialEquipo(tipoVisita) && (
            <div className="col-span-2">
              <SerialEquipoCampo nuevo={esCambioEquipo(tipoVisita)} serial={form.serialEquipo} onSerial={(v) => onChange({ serialEquipo: v })} error={errores.serialEquipo} tipoEquipo={form.tipoEquipoNuevo} onTipoEquipo={esCambioEquipo(tipoVisita) ? (v) => onChange({ tipoEquipoNuevo: v }) : null} errorTipo={errores.tipoEquipoNuevo} verificar={avisoSerial} aviso={avisoSerial && esCambioEquipo(tipoVisita) ? <AvisoSerialOlt serial={form.serialEquipo} soloEnvio /> : null} />
            </div>
          )}

          {esVisitaConector(tipoVisita) && (
            <div className="col-span-2">
              <CantidadesConectorVisita
                interno={avisaCobroAlPreFinalizar(tipoVisita)}
                verde={form.cantVerde}
                azul={form.cantAzul}
                onVerde={(v) => onChange({ cantVerde: v })}
                onAzul={(v) => onChange({ cantAzul: v })}
                error={errores.cantidades || {}}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
