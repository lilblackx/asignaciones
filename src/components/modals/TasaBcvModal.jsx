import { useState } from 'react';
import { Coins, RefreshCw } from 'lucide-react';
import Modal, { CENTRADO_AMPLIO, PANEL_COMPLETO, PANEL_PAGINA } from '../Modal';
import EncabezadoModulo from '../EncabezadoModulo';
import FormasPagoEditor from './FormasPagoEditor';
import { diasDesactualizada } from '../../utils/tasa';
import { useSoloLectura } from '../../utils/contextoSoloLectura';
import Spinner from '../Spinner';
import PieVersion from '../PieVersion';
import Boton from '../Boton';
import { TARJETA, TITULO_SECCION, claseCampo } from '../estilos';
import Aviso from '../Aviso';
import ResumenCifras from '../finanzas/ResumenCifras';

// Convierte una tasa/monto (número) a los dígitos que representarían sus centavos,
// para poder editarlos como una calculadora: cada dígito que se escribe entra por la derecha.
function toDigits(value) {
  return Math.round((Number(value) || 0) * 100).toString();
}

// Toma cualquier texto (lo que quedó en el input tras la edición) y se queda solo
// con los dígitos, para recalcular el valor formateado desde cero en cada tecla.
function digitsFromInput(rawInput) {
  return rawInput.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
}

function digitsToDisplay(digits) {
  const num = digits === '' ? 0 : parseInt(digits, 10);
  return (num / 100).toFixed(2);
}

function digitsToNumber(digits) {
  const num = digits === '' ? 0 : parseInt(digits, 10);
  return num / 100;
}

const NUMBER_INPUT_CLASS = `${claseCampo('grande')} text-right font-mono`;

const numero = (n) => n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const textoFuente = (fuente) => ({ AUTOMATICA: 'automática', MANUAL: 'manual' }[String(fuente || '').toUpperCase()] || String(fuente || '').toLowerCase());

const PESTANAS = [
  { id: 'tasa', etiqueta: 'Tasa BCV' },
  { id: 'formas', etiqueta: 'Formas de pago' },
];

export default function TasaBcvModal({ tasaConfig, onActualizarAutomatica, onActualizarManual, formasPago, onGuardarFormasPago, onClose, enPagina = false }) {
  const soloLectura = useSoloLectura();
  const [pestana, setPestana] = useState('tasa');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [tasaDigits, setTasaDigits] = useState(toDigits(tasaConfig?.tasa));
  const [montoDigits, setMontoDigits] = useState(toDigits(tasaConfig?.montoBaseEUR));

  // Resincroniza el buffer editable cuando tasaConfig cambia por fuera (refresh
  // automático, guardado, o snapshot en vivo de Firestore). Se ajusta durante el
  // render (no en un efecto) para evitar el repintado extra de un setState en efecto.
  const [prevTasaConfig, setPrevTasaConfig] = useState(tasaConfig);
  if (tasaConfig?.tasa !== prevTasaConfig?.tasa || tasaConfig?.montoBaseEUR !== prevTasaConfig?.montoBaseEUR) {
    setPrevTasaConfig(tasaConfig);
    setTasaDigits(toDigits(tasaConfig?.tasa));
    setMontoDigits(toDigits(tasaConfig?.montoBaseEUR));
  }

  const montoBsActual = tasaConfig?.montoBaseEUR && tasaConfig?.tasa
    ? (tasaConfig.montoBaseEUR * tasaConfig.tasa).toLocaleString('es-VE', { maximumFractionDigits: 0 })
    : null;

  const actualizada = tasaConfig?.actualizadoEn ? new Date(tasaConfig.actualizadoEn) : null;
  const dias = diasDesactualizada(tasaConfig?.actualizadoEn);
  const estaDesactualizada = dias === null || dias >= 1;

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await onActualizarAutomatica();
    setIsRefreshing(false);
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    await onActualizarManual(digitsToNumber(tasaDigits), digitsToNumber(montoDigits));
    setIsSaving(false);
  };

  return (
    <Modal enPagina={enPagina} onClose={onClose} zIndexClass="z-[60]" completa>
      <div className={enPagina ? PANEL_PAGINA : `bg-card rounded-card shadow-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto border border-border ${PANEL_COMPLETO}`}>
        <EncabezadoModulo Icono={Coins} titulo="Tasa y pagos" onClose={onClose} enPagina={enPagina} />

        <div className={`border-b border-border ${CENTRADO_AMPLIO}`}>
        <div role="tablist" aria-label="Secciones de Tasa y pagos" className="flex">
          {PESTANAS.map(p => (
            <button
              key={p.id}
              type="button"
              role="tab"
              id={`tab-${p.id}`}
              aria-selected={pestana === p.id}
              aria-controls={`panel-${p.id}`}
              onClick={() => setPestana(p.id)}
              className={`flex-1 lg:flex-none px-3 lg:px-5 py-3 text-sm font-bold border-b-2 -mb-px transition-colors ${pestana === p.id ? 'border-red-600 text-red-700 dark:text-red-400' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              {p.etiqueta}
            </button>
          ))}
        </div>
        </div>

        {pestana === 'formas' ? (
          <div role="tabpanel" id="panel-formas" aria-labelledby="tab-formas" className={`p-4 sm:p-6 ${CENTRADO_AMPLIO}`}>
            <fieldset disabled={soloLectura} className="min-w-0">
              <FormasPagoEditor formasPago={formasPago} onGuardar={onGuardarFormasPago} />
            </fieldset>
          </div>
        ) : (
          <div role="tabpanel" id="panel-tasa" aria-labelledby="tab-tasa" className={`p-4 sm:p-6 space-y-4 ${CENTRADO_AMPLIO}`}>
            {estaDesactualizada && (
              <Aviso nivel="atencion" compact>{dias === null ? 'Nunca se ha configurado la tasa.' : dias === 1 ? 'Tasa desactualizada: es de ayer.' : `Tasa desactualizada: tiene ${dias} días.`}</Aviso>
            )}
            <ResumenCifras
              variante="tarjetas"
              items={[
                { etiqueta: 'Cobro resultante', valor: montoBsActual ? `${montoBsActual} Bs` : '-', detalle: 'lo que se cobra hoy' },
                { etiqueta: 'Tasa actual', valor: tasaConfig?.tasa ? numero(tasaConfig.tasa) : '-', detalle: tasaConfig?.tasa ? 'Bs por euro' : 'sin configurar' },
                { etiqueta: 'Monto base', valor: tasaConfig?.montoBaseEUR ? numero(tasaConfig.montoBaseEUR) : '-', detalle: 'en euros' },
                { etiqueta: 'Última actualización', valor: actualizada ? actualizada.toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '-', detalle: actualizada ? `${actualizada.toLocaleTimeString('es-VE', { hour: 'numeric', minute: '2-digit' })} · ${textoFuente(tasaConfig?.fuente)}` : 'todavía no se ha actualizado' },
              ]}
            />

            {!soloLectura && <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
              <section aria-labelledby="tasa-automatica" className={`${TARJETA} p-4 sm:p-5 space-y-3`}>
                <h3 id="tasa-automatica" className={TITULO_SECCION}>Tasa automática</h3>
                <p className="text-sm text-muted-foreground">La app toma la tasa del BCV sola. Usa este botón si necesitas traerla ahora.</p>
                <Boton variante="secundario" tamano="grande" className="w-full sm:w-auto" type="button" onClick={handleRefresh} disabled={isRefreshing}>
                  <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" /> {isRefreshing ? 'Actualizando...' : 'Actualizar automático'}
                </Boton>
              </section>

              <form onSubmit={handleManualSubmit} aria-labelledby="tasa-ajuste" className={`${TARJETA} p-4 sm:p-5 space-y-3`}>
                <h3 id="tasa-ajuste" className={TITULO_SECCION}>Ajuste manual</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label htmlFor="tasa-manual" className="text-xs font-bold text-muted-foreground ml-1">Tasa (Bs por EUR)</label>
                    <input
                      id="tasa-manual"
                      required
                      type="text"
                      inputMode="numeric"
                      value={digitsToDisplay(tasaDigits)}
                      onChange={(e) => setTasaDigits(digitsFromInput(e.target.value))}
                      className={NUMBER_INPUT_CLASS}
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="monto-manual" className="text-xs font-bold text-muted-foreground ml-1">Monto base (EUR)</label>
                    <input
                      id="monto-manual"
                      required
                      type="text"
                      inputMode="numeric"
                      value={digitsToDisplay(montoDigits)}
                      onChange={(e) => setMontoDigits(digitsFromInput(e.target.value))}
                      className={NUMBER_INPUT_CLASS}
                    />
                  </div>
                </div>
                <Boton variante="principal" tamano="grande" className="w-full sm:w-auto" type="submit" disabled={isSaving}>{isSaving && <Spinner />}{isSaving ? 'Guardando...' : 'Guardar manual'}</Boton>
              </form>
            </div>}
          </div>
        )}
        {enPagina && <PieVersion className="mt-auto shrink-0" />}
      </div>
    </Modal>
  );
}
