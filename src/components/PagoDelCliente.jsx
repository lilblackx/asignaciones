import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { ETIQUETA } from './estilos';
import { formatoMontoBs, textoMonto } from '../utils/cobro';
import { faltaElPago, partesDePago, textoMontosPago } from '../utils/pagoCliente';
import { TIPO_PAGO, avisosDePago, lineaDePago, pagoClienteDe, pagoVisibleEnFinanzas } from '../utils/pagoEnOrden';
import { EtiquetaFalta } from './FaltaPorCompletar';
import { legible } from '../utils/nombreTecnico';
import VerComprobante from './VerComprobante';
import { useSoloLectura } from '../utils/contextoSoloLectura';

const fechaHora = (ms) => (ms ? new Date(Number(ms)).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' }) : '');

// Verde: el pago está registrado y cuadra. Ámbar: pide atención (el cliente paga después, otra moneda u otro monto). Azul: pagó junto con otra orden.
const TONO = {
  ok: { linea: 'text-emerald-800 dark:text-emerald-300', caja: 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30' },
  atencion: { linea: 'text-amber-800 dark:text-amber-300', caja: 'border-amber-500 bg-amber-50 dark:bg-amber-950/30' },
  info: { linea: 'text-sky-800 dark:text-sky-300', caja: 'border-sky-600 bg-sky-50 dark:bg-sky-950/30' },
};
const tonoDe = (p) => (p.tipo === TIPO_PAGO.JUNTO ? 'info' : p.tipo === TIPO_PAGO.DESPUES || avisosDePago(p).length > 0 ? 'atencion' : 'ok');
const TAMANO = { normal: 'text-xs', compacto: 'text-etiqueta', grande: 'text-sm' };

// Referencia del pago con su botón para copiarla (para buscarla en el banco o pegarla donde haga falta).
function FilaCopiable({ etiqueta, valor }) {
  const [copiado, setCopiado] = useState(false);
  const soloLectura = useSoloLectura();
  if (!valor) return null;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(String(valor)); setCopiado(true); setTimeout(() => setCopiado(false), 1800); } catch { /* sin portapapeles: la referencia está a la vista */ }
  };
  return (
    <div className="min-w-0">
      <p className={ETIQUETA}>{etiqueta}</p>
      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <p className="min-w-0 flex-1 basis-40 text-base font-black tracking-wide text-foreground break-all">{valor}</p>
        {!soloLectura && <button type="button" onClick={copiar} aria-label={`Copiar ${etiqueta.toLowerCase()}`} className="shrink-0 inline-flex items-center justify-center gap-1.5 h-10 min-w-[6.25rem] px-3 rounded-boton border border-border text-foreground text-xs font-bold hover:bg-secondary active:scale-95 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400">
          {copiado ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />} {copiado ? 'Copiado' : 'Copiar'}
        </button>}
      </div>
    </div>
  );
}

function Fila({ etiqueta, children }) {
  if (!children && children !== 0) return null;
  return (
    <div className="min-w-0">
      <p className={ETIQUETA}>{etiqueta}</p>
      <p className="text-sm font-bold text-foreground break-words">{children}</p>
    </div>
  );
}

// Los datos de un pago ({ tipo, pago, pagos?, nota, compartidoCon, monedaDistinta, diferencia }, ver utils/pagoEnOrden), uno por uno: el monto grande y debajo la forma de pago, el banco, el titular, la referencia, la
// cuenta de la empresa donde llegó, cuándo se pagó y la nota. En pagos mixtos muestra el total por moneda y cada parte por separado. La usan el detalle del pago en cada pantalla y la confirmación del técnico antes de registrarlo.
// `ticketId` (con el pago ya guardado): cada parte con comprobante muestra su botón para verlo.
export function FichaDelPago({ pago: p, copiable = false, ticketId = '' }) {
  if (!p) return null;
  const avisos = avisosDePago(p);
  const partes = p.tipo === TIPO_PAGO.PAGO ? partesDePago(p) : [];
  return (
    <div className="space-y-2.5">
      {p.tipo === TIPO_PAGO.PAGO ? (
        partes.length > 1 ? (
          <div className="space-y-2.5">
            <div>
              <p className={ETIQUETA}>Pago mixto ({partes.length} formas)</p>
              <p className="text-xl font-black text-foreground leading-tight break-words">{textoMontosPago(p)}</p>
            </div>
            <div className="space-y-2">
              {partes.map((parte, idx) => (
                <div key={`${parte.forma}-${idx}`} className="rounded-campo border border-border bg-card/60 p-2.5 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="shrink-0 whitespace-nowrap text-xs font-black text-muted-foreground">Pago {idx + 1}</span>
                    <span className="text-base font-black text-foreground tabular-nums">{textoMonto(formatoMontoBs(Number(parte.monto) || 0), parte.moneda)}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2">
                    <Fila etiqueta="Forma de pago">{parte.forma}</Fila>
                    <Fila etiqueta="Banco">{parte.banco}</Fila>
                    <Fila etiqueta="Titular de la cuenta">{parte.titular}</Fila>
                    <div className={copiable ? 'col-span-full min-w-0' : 'min-w-0'}>{copiable ? <FilaCopiable etiqueta="Referencia" valor={parte.referencia} /> : <Fila etiqueta="Referencia">{parte.referencia}</Fila>}</div>
                    <div className="col-span-full min-w-0"><Fila etiqueta="Cuenta de la empresa">{parte.cuentaEmpresa}</Fila></div>
                    <div className="col-span-full min-w-0"><Fila etiqueta="Pagado el">{fechaHora(parte.pagadoEn)}</Fila></div>
                    {ticketId && parte.comprobante && <div className="col-span-full min-w-0"><VerComprobante ticketId={ticketId} nombre={parte.comprobante} titulo={`Pago ${idx + 1} · ${parte.forma}`} /></div>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            <p className="text-2xl font-black text-foreground leading-tight break-words">{textoMonto(formatoMontoBs(Number(p.pago.monto) || 0), p.pago.moneda)}</p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
              <Fila etiqueta="Forma de pago">{p.pago.forma}</Fila>
              <Fila etiqueta="Banco">{p.pago.banco}</Fila>
              <Fila etiqueta="Titular de la cuenta">{p.pago.titular}</Fila>
              <div className={copiable ? 'col-span-2 min-w-0' : 'min-w-0'}>{copiable ? <FilaCopiable etiqueta="Referencia" valor={p.pago.referencia} /> : <Fila etiqueta="Referencia">{p.pago.referencia}</Fila>}</div>
              <div className="col-span-2 min-w-0"><Fila etiqueta="Cuenta de la empresa">{p.pago.cuentaEmpresa}</Fila></div>
              <div className="col-span-2 min-w-0"><Fila etiqueta="Pagado el">{fechaHora(p.pago.pagadoEn)}</Fila></div>
              {ticketId && p.pago.comprobante && <div className="col-span-2 min-w-0"><VerComprobante ticketId={ticketId} nombre={p.pago.comprobante} titulo={p.pago.forma} /></div>}
            </div>
          </>
        )
      ) : (
        <p className="text-base font-black text-foreground break-words">{lineaDePago(p)}</p>
      )}
      {avisos.map((a) => <p key={a} role="status" className="text-xs font-bold text-amber-800 dark:text-amber-300">{a}</p>)}
      {p.nota && <div className="min-w-0"><Fila etiqueta={p.aNombreDelTecnico ? 'Por qué lo registró la oficina' : p.tipo === TIPO_PAGO.PAGO ? 'Nota del técnico' : 'Nota'}>{p.nota}</Fila></div>}
    </div>
  );
}

// El pago que el técnico registró por una orden o un cobro (ver utils/pagoEnOrden), sin ícono: una línea para las listas o, con `bloque`, una caja con todos sus datos para los detalles.
// No muestra nada si no hay pago. `tamano`: 'normal', 'compacto' (tablas: dos líneas como máximo, el texto completo en el título) o 'grande' (tarjetas del celular).
// `paraFinanzas`: en Finanzas solo se ve el pago de las instalaciones y los cambios de equipo (lo mismo que Finanzas ya ve de los pagos de clientes); en las demás órdenes no se muestra.
export default function PagoDelCliente({ orden, bloque = false, tamano = 'normal', paraFinanzas = false, avisarFalta = false, className = '' }) {
  const p = pagoClienteDe(orden);
  // `avisarFalta` (las listas de órdenes): una orden finalizada que debe pago y todavía no lo tiene lo dice, para que se vea cuáles están pendientes de registrarlo.
  if (!p && avisarFalta && !paraFinanzas && faltaElPago(orden)) {
    return <div className={className}><EtiquetaFalta texto="Falta pago" completo="Falta registrar el pago del cliente" /></div>;
  }
  if (!p || (paraFinanzas && !pagoVisibleEnFinanzas(orden))) return null;
  const tono = TONO[tonoDe(p)];
  if (bloque) {
    return (
      <div className={`rounded-campo border px-3 py-2.5 ${tono.caja} ${className}`}>
        <p className="text-sm font-black text-foreground">Pago del cliente <span className="font-bold text-card-foreground">({p.aNombreDelTecnico ? `registrado por la oficina (${p.registradoPor || 'administrador'}) a nombre de ${legible(orden.tecnico || '') || 'el técnico'}` : `registrado por ${legible(orden.tecnico || '') || p.registradoPor || 'el técnico'}`})</span></p>
        <div className="mt-2"><FichaDelPago pago={p} copiable ticketId={orden.ticketId || orden.id} /></div>
        <p className="mt-2 text-xs text-card-foreground">
          {p.registradoEn ? `Registrado el ${fechaHora(p.registradoEn)}` : ''}
          {p.corregidoPor ? ` · Corregido por ${p.corregidoPor}${p.corregidoEn ? ` · ${fechaHora(p.corregidoEn)}` : ''}` : ''}
        </p>
      </div>
    );
  }
  const texto = [p.tipo === TIPO_PAGO.PAGO ? `Pagó: ${lineaDePago(p)}` : lineaDePago(p), p.nota && `Nota: ${p.nota}`, p.aNombreDelTecnico && 'Registrado por la oficina'].filter(Boolean).join(' · ');
  return (
    <div className={`min-w-0 break-words font-bold ${TAMANO[tamano]} ${tono.linea} ${tamano === 'compacto' ? 'line-clamp-2' : ''} ${className}`} title={tamano === 'compacto' ? texto : undefined}>
      {texto}
    </div>
  );
}
