import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Mail } from 'lucide-react';
import ResumenCifras from './ResumenCifras';
import Colapsable from '../Colapsable';
import DetalleOrdenFinanzas from './DetalleOrdenFinanzas';
import { CHIP, ESTADO, TARJETA, TEXTO_SUAVE, TITULO_SECCION } from './estilos';
import { legible } from '../../utils/nombreTecnico';
import { agruparOrdenes, bolivares, cifrasResumenPagado, dolares, frasePagado, grupoDePago, textoGrupos, textoOrdenes } from '../../utils/finanzas';
import { diaDe } from '../../utils/totalesMes';
import { diaLegible, etiquetaRango } from '../../utils/periodoReporte';
import InsigniaJM from '../InsigniaJM';
import PagoDelCliente from '../PagoDelCliente';
import EstadoVacio from '../EstadoVacio';
import Insignia from '../Insignia';
import Boton from '../Boton';
import ConfirmModal from '../modals/ConfirmModal';

// El reporte de Finanzas: lo que se pagó en el periodo, por técnico (cuánto y por cuántas órdenes), en filas grandes y sin cajas. "Ver órdenes" muestra las órdenes ya pagadas del
// técnico agrupadas como en los reportes, con la marca Pagada. `ordenesPagadas`: las órdenes ya pagadas del periodo (ordenesYaPagadas).
// `pagos`: los pagos del periodo cuyo PDF se puede volver a enviar por correo (los que registró quien mira; el administrador, todos); `onReenviar(pago)` lo envía.
export default function ResumenPagado({ resumen, rango, ordenesPagadas = [], tarifas = {}, tasa = null, pagos = [], onReenviar }) {
  const [abierto, setAbierto] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [porReenviar, setPorReenviar] = useState(null);
  return (
    <div className="space-y-5">
      <ResumenCifras items={cifrasResumenPagado(resumen)} />

      <h2 className={TITULO_SECCION}>Pagado a cada técnico · {etiquetaRango(rango)}</h2>
      {resumen.porTecnico.length === 0 ? (
        <EstadoVacio titulo="Ningún pago registrado en este periodo">Amplía el rango de fechas para ver pagos anteriores.</EstadoVacio>
      ) : (
        <ul className={`${TARJETA} px-4 divide-y divide-border`}>
          {resumen.porTecnico.map((f) => {
            const ordenes = ordenesPagadas.filter((o) => o.tecnico === f.tecnico);
            const expandido = abierto === f.tecnico;
            const reenviables = onReenviar ? pagos.filter((p) => p.tecnico === f.tecnico) : [];
            return (
              <li key={f.tecnico} className="py-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="text-base font-bold text-foreground break-words">{legible(f.tecnico)}</h3>
                      <span className={`${CHIP} ${ESTADO.PAGADO.clase}`}>Pagado</span>
                    </div>
                    <p className="text-sm text-foreground mt-1">{frasePagado({ ...f, tecnico: legible(f.tecnico) })}</p>
                    <p className={TEXTO_SUAVE}>{textoGrupos(f.cantidades) || '-'} · {f.pagos === 1 ? '1 pago' : `${f.pagos} pagos`} · último {diaLegible(diaDe(f.ultimo))}</p>
                    {/* Solo si hubo algo que sumar o restar a las órdenes: así el total de la derecha se puede comprobar. */}
                    {(f.bonos > 0 || f.descuento > 0) && <p className="text-sm font-bold text-sky-800 dark:text-sky-300 mt-1">Órdenes {dolares(f.total)}{f.bonos > 0 ? ` · Adicionales y garantías +${dolares(f.bonos)}` : ''}{f.descuento > 0 ? ` · Descuentos −${dolares(f.descuento)}` : ''}</p>}
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-xs font-bold text-muted-foreground">Total pagado</p>
                    <p className="text-xl font-black tabular-nums text-foreground whitespace-nowrap">{dolares(f.neto)}</p>
                    {f.bs > 0 && <p className="text-sm font-bold tabular-nums text-foreground whitespace-nowrap">{bolivares(f.bs)}</p>}
                  </div>
                </div>

                {reenviables.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {reenviables.map((p) => (
                      <Boton key={p.id} variante="secundario" tamano="normal" type="button" onClick={() => setPorReenviar(p)}>
                        <Mail className="w-5 h-5" aria-hidden="true" /> Reenviar PDF{reenviables.length > 1 ? ` · ${diaLegible(diaDe(Number(p.creadoEn))).slice(0, 5)} · ${dolares(p.neto ?? p.total)}` : ''}
                      </Boton>
                    ))}
                  </div>
                )}

                {ordenes.length > 0 && (
                  <>
                    <Boton variante="secundario" tamano="normal" type="button" onClick={() => setAbierto(expandido ? null : f.tecnico)} aria-expanded={expandido}>
                      {expandido ? <ChevronUp className="w-5 h-5" aria-hidden="true" /> : <ChevronDown className="w-5 h-5" aria-hidden="true" />} {expandido ? 'Ocultar las órdenes' : `Ver las ${ordenes.length} órdenes`}
                    </Boton>
                    <Colapsable>{expandido && (
                      <div className="space-y-5 pt-2">
                        {agruparOrdenes(ordenes).map((g) => (
                          <div key={g.id}>
                            <h4 className="flex items-center justify-between gap-3 text-sm font-bold text-foreground pb-1 border-b border-input">
                              <span>{g.titulo} · {g.items.length}</span>
                              <span className="tabular-nums">{dolares(g.items.reduce((suma, i) => suma + i.monto, 0))}</span>
                            </h4>
                            <ul className="divide-y divide-border">
                              {g.items.map((item) => (
                                <li key={item.clave} className="py-2.5 flex flex-wrap items-center justify-between gap-3">
                                  <span className="min-w-0">
                                    <span className="block text-sm text-foreground break-words">
                                      {item.conDetalle ? (
                                        <button type="button" onClick={() => setDetalle(item)} aria-label={`Ver el detalle de la orden ${item.orden.codigo || 'sin código'}`} className="font-bold underline decoration-2 underline-offset-2 hover:text-red-600 dark:hover:text-red-400">{item.orden.codigo || 'S/C'}</button>
                                      ) : <span className="font-bold">{item.orden.codigo || 'S/C'}</span>}
                                      {item.orden.nombre ? ` · ${item.orden.nombre}` : ''}
                                      <InsigniaJM orden={item.orden} className="ml-2" />
                                    </span>
                                    <span className={TEXTO_SUAVE}>{diaLegible(item.dia).slice(0, 5)} · {grupoDePago(item.concepto)}</span>
                                    <PagoDelCliente orden={item.orden} paraFinanzas className="mt-0.5" />
                                  </span>
                                  <span className="flex items-center gap-3">
                                    <Insignia tono="verde" fuerte><CheckCircle2 className="w-4 h-4" aria-hidden="true" />Pagada</Insignia>
                                    <span className="text-sm font-bold tabular-nums text-foreground">{dolares(item.monto)}</span>
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}</Colapsable>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {porReenviar && (
        <ConfirmModal
          color="blue"
          icon={Mail}
          title="¿Reenviar el PDF por correo?"
          dato={dolares(porReenviar.neto ?? porReenviar.total)}
          datoDetalle={`${legible(porReenviar.tecnico)} · pago del ${diaLegible(diaDe(Number(porReenviar.creadoEn)))}`}
          description="Le llega al correo que el administrador cargó en Usuarios. Cada pago se puede enviar hasta 3 veces."
          confirmLabel="Sí, enviar"
          processingLabel="Enviando..."
          onCancel={() => setPorReenviar(null)}
          onConfirm={async () => { await onReenviar(porReenviar); setPorReenviar(null); }}
        />
      )}
      {detalle && <DetalleOrdenFinanzas item={detalle} tarifas={tarifas} tasa={tasa} onClose={() => setDetalle(null)} />}
      <p className={`${TEXTO_SUAVE} text-center pt-2`}>{textoOrdenes(resumen.ordenes)} pagadas en total. Los pagos anulados no suman.</p>
    </div>
  );
}
