import DatosValidacionNap from '../DatosValidacionNap';
import { datosNapDe } from '../../utils/validacionNap';
import { ClipboardList } from 'lucide-react';
import VentanaFinanzas from './VentanaFinanzas';
import { BOTON } from './estilos';
import { formatearCedula } from '../../utils/cedula';
import { estaExonerado, monedaDe, textoMonto } from '../../utils/cobro';
import { esInstalacion } from '../../utils/instalacion';
import { textoCostoDeOrden } from '../../utils/planes';
import { esCambioDeEquipo } from '../../utils/pagoCliente';
import { etiquetaTipoVisita } from '../../utils/tipoVisita';
import { fechaHoraLegible } from '../../utils/formatoFecha';
import { culminadaEn } from '../../utils/reporteMensual';
import { aBs, bolivares, dolares, grupoDePago } from '../../utils/finanzas';
import { TRABAJOS_VNTA, fechaLegible } from '../../utils/registroVnTa';
import InsigniaJM from '../InsigniaJM';
import PagoDelCliente from '../PagoDelCliente';
import CobroClienteDetalle from '../CobroClienteDetalle';
import FotosDeOrden from '../FotosDeOrden';
import { fotosVisibles } from '../../utils/detallesOrden';
import Aviso from '../Aviso';
import { legible } from '../../utils/nombreTecnico';
import { oracion } from '../../utils/oracion';

// El detalle de una orden que se le paga al técnico: quién es el cliente, qué trabajo fue, cómo se cobró y con qué precio se le paga. Solo lectura.
// Una fila del registro de VN y TA (item.registro) no es una orden: muestra el código, el trabajo, la fecha, quién la registró y la observación.
const ETIQUETA = 'text-xs font-bold text-muted-foreground';
const VALOR = 'text-sm text-foreground mt-0.5 break-words';

function Dato({ etiqueta, children }) {
  return (
    <div className="min-w-0">
      <p className={ETIQUETA}>{etiqueta}</p>
      <p className={VALOR}>{children || '-'}</p>
    </div>
  );
}

// Qué tipo de avería fue, porque el precio cambia según el tipo (ver el tabulador de precios).
const TIPO_DE_AVERIA = { MUDANZA_INTERNA: 'Mudanza interna', MUDANZA_EXTERNA: 'Mudanza externa', RECABLEADO: 'Recableado', LOW_SIGNAL: 'Low signal', CAMBIO_EQUIPO: 'Cambio de equipo' };

// En una instalación el cobro es el costo que guarda la orden (con su plan); las anteriores no lo guardan y el dato no se muestra.
function textoCobro(orden) {
  if (esInstalacion(orden.tipoTrabajo)) return textoCostoDeOrden(orden);
  if (estaExonerado(orden)) return 'Exonerado';
  if (orden.cobroBs) return textoMonto(orden.cobroBs, monedaDe(orden));
  return 'Sin cobro registrado';
}

// `item`: { orden, concepto, tecnico } de ordenesPagables; `tarifas`: el tabulador de precios. `verTodoPago`: Revisión (solo ADMIN) ve el pago del cliente de cualquier orden; Finanzas, solo el de las instalaciones y los cambios de equipo.
// `onVerCompleto(orden)`: solo Revisión; agrega el botón que abre el Detalle de la orden completo (lo que cargó el técnico, observaciones, fotos, historial). No aplica a una fila del registro de VN y TA.
export default function DetalleOrdenFinanzas({ item, tarifas, tasa = null, onClose, ajustes = [], verTodoPago = false, onVerCompleto = null }) {
  const { orden, concepto, registro } = item;
  // Una orden ya pagada muestra lo que se le pagó; una por pagar, el precio de hoy.
  const precio = item.pagada ? item.monto : tarifas[concepto] || 0;
  const terminada = culminadaEn(orden) || Number(orden.finalizadoEn) || 0;
  const trabajo = [oracion(orden.tipoTrabajo), orden.falla].filter(Boolean).join(' · ');

  // Garantías de otro técnico ligadas a esta orden: lo que se le descuenta (si es la original) o lo que se le paga (si es la garantía).
  const delDescuento = ajustes.filter((a) => a.tipo === 'DESCUENTO' && a.claveOrigen === item.clave);
  const dePago = ajustes.filter((a) => a.tipo === 'BONO' && a.clave === item.clave);
  const garantiaDe = orden.garantiaDe?.id ? orden.garantiaDe : null;

  const pie = (
    <>
      {onVerCompleto && !registro && <button type="button" onClick={() => onVerCompleto(orden)} className={BOTON}><ClipboardList className="w-4 h-4" aria-hidden="true" /> Ver detalle completo</button>}
      <button type="button" onClick={onClose} className={BOTON}>Cerrar</button>
    </>
  );

  return (
    <VentanaFinanzas titulo={orden.codigo || 'S/C'} estado={{ texto: registro ? 'Registro' : item.pagada ? 'Pagada' : 'Por pagar', clase: item.pagada ? 'bg-emerald-700 text-white' : 'bg-amber-400 text-black' }} onClose={onClose} pie={pie} zIndexClass="z-[70]">
          <p className="text-lg font-bold text-foreground break-words -mb-1">{orden.nombre || 'Sin nombre'} <InsigniaJM orden={orden} className="ml-1" /></p>
          {registro ? (
            <div className="grid grid-cols-2 gap-4">
              <Dato etiqueta="Trabajo realizado">{TRABAJOS_VNTA[registro.trabajo]?.nombre}</Dato>
              <Dato etiqueta="Técnico que apoyó">{legible(registro.tecnico)}</Dato>
              <Dato etiqueta="Fecha">{fechaLegible(registro.fecha)}</Dato>
              <Dato etiqueta="Registrado por">{registro.operador}</Dato>
            </div>
          ) : (
          <div className="grid grid-cols-2 gap-4">
            <Dato etiqueta="Cliente">{orden.nombre}</Dato>
            <Dato etiqueta="Cédula">{formatearCedula(orden.cedula, orden.tipoDocumento)}</Dato>
            <Dato etiqueta="Técnico">{legible(orden.tecnico)}</Dato>
            <Dato etiqueta="Terminada">{terminada ? fechaHoraLegible(terminada) : ''}</Dato>
            <Dato etiqueta="Trabajo">{trabajo}</Dato>
            <Dato etiqueta="Tipo de visita">{etiquetaTipoVisita(orden.tipoVisita)}</Dato>
            {textoCobro(orden) && <Dato etiqueta="Cobro al cliente">{textoCobro(orden)}</Dato>}
            <Dato etiqueta="Dirección">{orden.direccion}</Dato>
          </div>
          )}

          {!registro && (esInstalacion(orden.tipoTrabajo) || esCambioDeEquipo(orden)) && (
            <div className="rounded-campo border border-border px-3 py-2.5 space-y-1.5">
              <p className={ETIQUETA}>{esInstalacion(orden.tipoTrabajo) ? 'Cobro al cliente por la instalación' : 'Cobro al cliente por el cambio de equipo'}</p>
              <CobroClienteDetalle ticketId={orden.id ?? item.clave} paraFinanzas />
            </div>
          )}

          {!registro && <PagoDelCliente orden={orden} bloque paraFinanzas={!verTodoPago} />}

          {!registro && datosNapDe(orden) && (
            <div className="rounded-campo border border-border px-3 py-2.5 space-y-1.5">
              <p className={ETIQUETA}>Validación de NAP</p>
              <DatosValidacionNap ticket={orden} />
            </div>
          )}

          {!registro && fotosVisibles(orden).length > 0 && (
            <div className="rounded-campo border border-border px-3 py-2.5 space-y-1.5">
              <p className={ETIQUETA}>Fotos del técnico</p>
              <FotosDeOrden ticket={orden} />
            </div>
          )}

          <div className="flex items-center justify-between gap-3 rounded-campo bg-secondary border border-border px-3 py-2.5">
            <div className="min-w-0">
              <p className={ETIQUETA}>{item.pagada ? 'Se le pagó al técnico como' : 'Se le paga al técnico como'}</p>
              <p className="text-base font-bold text-foreground">{grupoDePago(concepto)}{TIPO_DE_AVERIA[concepto] ? ` · ${TIPO_DE_AVERIA[concepto]}` : ''}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xl font-bold text-foreground tabular-nums whitespace-nowrap leading-tight">{dolares(precio)}</p>
              {tasa > 0 && <p className="text-base font-bold text-foreground tabular-nums whitespace-nowrap">{bolivares(aBs(precio, tasa))}</p>}
            </div>
          </div>

          {garantiaDe && (
            <Aviso nivel="atencion" titulo="Garantía de otro técnico">De la orden {garantiaDe.codigo || 's/c'} ({garantiaDe.tecnico}).{dePago.length > 0 ? ` Se le paga ${dolares(dePago[0].monto)} al técnico de esta garantía, descontados de la orden original; esta orden no se paga como orden.` : ''}</Aviso>
          )}
          {delDescuento.map((a) => (
            <Aviso key={a.id} nivel="info" titulo={`Descuento por garantía: − ${dolares(a.monto)}`}>Por la garantía {a.codigo || 's/c'} hecha por {a.a}. A esta orden le quedan {dolares(Math.max(0, precio - a.monto))} de los {dolares(precio)}.{Number(a.aplicado) > 0 ? ` Ya se descontó ${dolares(a.aplicado)} en un pago.` : ''}</Aviso>
          ))}

          {orden.observacion && <Dato etiqueta="Observación">{orden.observacion}</Dato>}
    </VentanaFinanzas>
  );
}
