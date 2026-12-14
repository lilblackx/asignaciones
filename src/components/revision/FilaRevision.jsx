import { clienteNoDevolvio, razonNoDevolvio, tipoPorRecibir } from '../../utils/almacen';
import { useSoloLectura } from '../../utils/contextoSoloLectura';
import { efectivoDe, esperadoDelRecibo, recepcionVigente, recibidoDelRecibo, textoEfectivo } from '../../utils/caja';
import { useState } from 'react';
import { CheckCircle2, PauseCircle, Pencil, RotateCcw, ShieldAlert, XCircle } from 'lucide-react';
import BuscadorOrden from '../BuscadorOrden';
import AvisoCargarAnteriores from '../AvisoCargarAnteriores';
import SelectMenu from '../SelectMenu';
import Colapsable from '../Colapsable';
import { CAMPO, CHIP, ETIQUETA, SELECTOR, TEXTO_SUAVE, colorInsignia } from '../finanzas/estilos';
import RowMenu from '../RowMenu';
import { CONCEPTOS_PAGO, aBs, bolivares, dolares } from '../../utils/finanzas';
import VerFotosOrden from '../VerFotosOrden';
import { tieneDetalles } from '../../utils/detallesOrden';
import { ETIQUETA_REVISION, MAX_MOTIVO_REVISION, motivoNoAprobable, motivoSinAlmacen, motivoSinCaja, motivoSinDetalles, motivoSinPago, textoEscaladaRevision } from '../../utils/revisionPagos';
import { parseMontoAjuste } from '../../utils/ajustes';
import { montoCalculadora, montoParaCampo } from '../../utils/montoCalculadora';
import { buscarOrdenesGarantia, datosGarantia } from '../../utils/garantia';
import { diaLegible } from '../../utils/periodoReporte';
import { stripEmojis } from '../../utils/sanitizeInput';
import Boton from '../Boton';
import Chip from '../Chip';
import InsigniaJM from '../InsigniaJM';
import PagoDelCliente from '../PagoDelCliente';
import Aviso from '../Aviso';
import { legible } from '../../utils/nombreTecnico';
import Campo from '../Campo';
import ConfirmModal from '../modals/ConfirmModal';

// Una orden en la revisión de pagos: lo que se paga por ella, su estado y las acciones del administrador (aprobar, retener, excluir, corregir o volver a pendiente). Retener y excluir
// piden un motivo y corregir deja elegir otro técnico y otro concepto: esos formularios se despliegan debajo de la fila. Una garantía de otro técnico (o cualquier orden, si la oficina olvidó marcarla) se
// resuelve en su propio formulario: se elige la orden original de la que se descuenta y el monto, o se deja sin descuento con un motivo. Una garantía sin resolver no se puede aprobar.
// `onAccion(item, accion, { motivo, correccion })` devuelve true si se guardó; `onDeshacer(item)`; `onVerOrden(item)`.
const CHIP_ESTADO = {
  PENDIENTE: colorInsignia('ambar', true),
  APROBADA: colorInsignia('verde', true),
  RETENIDA: colorInsignia('cielo', true),
  EXCLUIDA: colorInsignia('rojo', true),
};

// `ordenesBusqueda`: las órdenes entre las que se busca la original; `precioOrigen(id)`: lo que cobra esa original (null si no se sabe); `tecnicoDe(orden)`: su técnico efectivo en la revisión.

export default function FilaRevision({ item, precio, tasa, tecnicos, ocupado, onAccion, onDeshacer, onVerOrden, onRegistrarPago = null, ordenesBusqueda = [], precioOrigen = () => null, tecnicoDe = (o) => o.tecnico, cierres = null }) {
  const soloLectura = useSoloLectura();
  const [abierto, setAbierto] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [correccion, setCorreccion] = useState({ tecnico: '', concepto: '' });
  // La decisión de la garantía: modo 'DESCONTAR' (con la original y el monto) o 'SIN' (con motivo).
  const [garantia, setGarantia] = useState({ modo: '', origen: null, monto: '', sinDescuento: '' });
  const [error, setError] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const [deshaciendo, setDeshaciendo] = useState(false);

  const estado = item.estadoRevision;
  const abrir = (que) => {
    setAbierto((a) => (a === que ? null : que));
    setMotivo('');
    setError('');
    setCorreccion({ tecnico: item.revision?.tecnicoCorregido || '', concepto: item.revision?.conceptoCorregido || '' });
    // Si la oficina marcó la garantía, la original ya viene elegida; si ya se había decidido, se ve lo decidido.
    const marcada = item.descuentoDe || item.garantiaDe;
    setGarantia({
      modo: item.descuento > 0 ? 'DESCONTAR' : item.garantiaSinDescuento ? 'SIN' : item.garantiaDe ? '' : 'DESCONTAR',
      origen: marcada ? { id: marcada.id, codigo: marcada.codigo, tecnico: item.descuentoDe ? marcada.tecnico : (ordenesBusqueda.find((o) => (o.id ?? `${o.codigo}-${o.createdAt}`) === marcada.id) ? tecnicoDe(ordenesBusqueda.find((o) => (o.id ?? `${o.codigo}-${o.createdAt}`) === marcada.id)) : marcada.tecnico), cliente: marcada.cliente || '' } : null,
      monto: item.descuento > 0 ? montoParaCampo(item.descuento) : '',
      sinDescuento: item.garantiaSinDescuento || '',
    });
  };
  const cerrar = () => { setAbierto(null); setMotivo(''); setError(''); };

  const confirmar = async (accion) => {
    // "Aprobar sin detalles" es una aprobación que lleva el motivo de no tener las fotos.
    const ok = accion === 'SIN_DETALLES' ? await onAccion(item, 'APROBAR', { sinDetalles: motivo }) : await onAccion(item, accion, accion === 'CORREGIR' ? { correccion } : { motivo });
    if (ok === true) cerrar(); else if (typeof ok === 'string') setError(ok);
  };
  const guardarGarantia = async () => {
    let decision;
    if (garantia.modo === 'SIN') {
      decision = { sinDescuento: garantia.sinDescuento };
    } else if (garantia.modo === 'DESCONTAR') {
      if (!garantia.origen?.id) { setError('Elige la orden original de la que se descuenta.'); return; }
      const m = parseMontoAjuste(garantia.monto);
      if (m.error) { setError(m.error); return; }
      decision = { descuento: m.valor, origen: garantia.origen, tope: topeOrigen || 0 };
    } else {
      setError('Elige si se descuenta de la orden original o no.');
      return;
    }
    const ok = await onAccion(item, 'GARANTIA', { garantia: decision });
    if (ok === true) cerrar(); else if (typeof ok === 'string') setError(ok);
  };
  const aprobar = async () => {
    const r = await onAccion(item, 'APROBAR', {});
    if (typeof r === 'string') setError(r);
    setConfirmando(false);
  };

  const topeOrigen = garantia.origen?.id ? precioOrigen(garantia.origen.id) : null;
  // Lo que frena la aprobación: lo de siempre (`bloqueo`) y, además, que el técnico no haya registrado el pago del cliente (ver motivoSinPago) o que falten los detalles de la orden (ver motivoSinDetalles).
  // Cada motivo se dice una sola vez: el del pago y el de las fotos, arriba junto a la orden; `bloqueo`, debajo de los botones.
  const bloqueo = estado === 'APROBADA' ? '' : motivoNoAprobable(item);
  const sinPago = estado === 'APROBADA' ? '' : motivoSinPago(item);
  const sinDetalles = estado === 'APROBADA' ? '' : motivoSinDetalles(item);
  const sinCaja = estado === 'APROBADA' || sinPago ? '' : motivoSinCaja(item);
  const sinAlmacen = estado === 'APROBADA' ? '' : motivoSinAlmacen(item);
  const problema = bloqueo || sinPago || sinCaja || sinAlmacen || sinDetalles;
  // Lo que anotó Caja, si el pago llevaba efectivo y la recepción sigue valiendo.
  const recibo = item.caja && recepcionVigente(item.caja, item.orden.pagoCliente) ? item.caja : null;
  // Lo que le falta a la orden (y, si la hay, la diferencia que anotó Caja) va en un solo aviso: con uno se ve su nombre; con varios, cuántos son y el detalle los enumera.
  const avisos = [
    sinPago && { titulo: 'Falta el pago', falta: true, texto: <>Lo registra el técnico{item.orden.tecnico ? ` (${legible(item.orden.tecnico)})` : ''}; si no puede, regístralo tú. No se puede aprobar hasta que esté registrado.</> },
    sinCaja && { titulo: 'Falta recibir en Caja', falta: true, texto: <>Caja debe recibir {textoEfectivo(efectivoDe(item.orden.pagoCliente))} en efectivo. No se puede aprobar hasta entonces.</> },
    sinAlmacen && { titulo: 'Falta recibir en Almacén', falta: true, texto: `Almacén debe recibir el equipo${tipoPorRecibir(item.orden) ? ` ${tipoPorRecibir(item.orden)}` : ''} que el técnico le quitó al cliente. No se puede aprobar hasta entonces.` },
    sinDetalles && !sinPago && { titulo: 'Faltan las fotos', falta: true, texto: <>Las sube el técnico{item.orden.tecnico ? ` (${legible(item.orden.tecnico)})` : ''}. Si no las va a subir, {sinCaja ? 'podrás aprobarla sin ellas, con un motivo, cuando Caja reciba el efectivo.' : sinAlmacen ? 'podrás aprobarla sin ellas, con un motivo, cuando Almacén reciba el equipo.' : 'apruébala sin ellas con un motivo.'}</> },
    recibo?.diferencia && { titulo: 'Monto distinto en Caja', falta: false, texto: <>Recibió {textoEfectivo(recibidoDelRecibo(recibo))} de {textoEfectivo(esperadoDelRecibo(recibo))} en efectivo ({recibo.por}). Motivo: {recibo.motivo}</> },
    item.almacen?.diferencia && { titulo: 'Diferencia en Almacén', falta: false, texto: <>{item.almacen.motivo} ({item.almacen.por})</> },
  ].filter(Boolean);
  const tituloAvisos = avisos.length === 1 ? avisos[0].titulo : avisos.every((a) => a.falta) ? `Faltan ${avisos.length} cosas` : `${avisos.length} avisos`;
  const esGarantiaDeOtro = Boolean(item.garantiaDe);
  const nombreConcepto = (id) => CONCEPTOS_PAGO.find((c) => c.id === id)?.nombre || '';
  const conceptos = [{ value: '', label: item.conceptoOriginal ? `Sin cambio (${nombreConcepto(item.conceptoOriginal)})` : 'Elige el concepto' }, ...CONCEPTOS_PAGO.map((c) => ({ value: c.id, label: c.nombre }))];
  const nombresTecnicos = [{ value: '', label: `Sin cambio (${legible(item.tecnicoOriginal || '')})` }, ...tecnicos.map((t) => ({ value: t, label: legible(t) }))];

  // La garantía de otro técnico sin resolver es una decisión que bloquea la orden: va a la vista. El resto de las acciones, en el menú.
  const garantiaPendiente = esGarantiaDeOtro && !item.garantiaResuelta && (estado === 'PENDIENTE' || estado === 'APROBADA');
  const itemsMenu = [
    ...((estado === 'PENDIENTE' || estado === 'APROBADA') ? [{ label: 'Retener', icon: PauseCircle, onClick: () => abrir('RETENER'), disabled: ocupado }] : []),
    ...(estado !== 'EXCLUIDA' ? [{ label: 'Excluir', icon: XCircle, onClick: () => abrir('EXCLUIR'), disabled: ocupado }] : []),
    ...((estado === 'PENDIENTE' || estado === 'APROBADA') && !garantiaPendiente ? [{ label: esGarantiaDeOtro ? 'Garantía' : 'Descuento por garantía', icon: ShieldAlert, onClick: () => abrir('GARANTIA'), disabled: ocupado }] : []),
    ...(estado !== 'EXCLUIDA' && estado !== 'RETENIDA' ? [{ label: 'Corregir', icon: Pencil, onClick: () => abrir('CORREGIR'), disabled: ocupado }] : []),
    ...((estado !== 'PENDIENTE' || item.revision) ? [{ label: 'Volver a pendiente', icon: RotateCcw, onClick: () => setDeshaciendo(true), disabled: ocupado }] : []),
  ];

  return (
    <li className="py-4 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-sm text-foreground break-words">
            {/* El código no se agranda a 44 px en celular (partía el nombre en otra línea): lo que crece es el área que responde al dedo. */}
            <button type="button" data-sin-minimo onClick={() => onVerOrden(item)} aria-label={`Ver el detalle de la orden ${item.orden.codigo || 'sin código'}`} className="relative max-lg:after:absolute max-lg:after:-inset-3 font-bold underline decoration-2 underline-offset-2 hover:text-red-600 dark:hover:text-red-400">{item.orden.codigo || 'S/C'}</button>
            {item.orden.nombre ? ` · ${item.orden.nombre}` : ''}
            <InsigniaJM orden={item.orden} className="ml-2" />
            {item.escalada && <span title={textoEscaladaRevision(item)} className={`${CHIP} ml-2 align-middle bg-orange-700 text-white`}>Infraestructura</span>}
          </p>
          <p className={TEXTO_SUAVE}>{diaLegible(item.dia).slice(0, 5)} · {item.concepto ? nombreConcepto(item.concepto) : <span className="font-bold text-amber-700 dark:text-amber-300">Sin concepto: corrígela</span>}</p>
          {esGarantiaDeOtro && item.descuento <= 0 && !item.garantiaSinDescuento && <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Garantía de otro técnico: de la orden {item.garantiaDe.codigo || 's/c'} ({item.garantiaDe.tecnico}). Decide si se le descuenta algo antes de aprobarla.</p>}
          {esGarantiaDeOtro && item.garantiaSinDescuento && <p className="text-xs font-bold text-sky-800 dark:text-sky-300">Garantía de {item.garantiaDe.codigo || 's/c'} ({item.garantiaDe.tecnico}) sin descuento: {item.garantiaSinDescuento}</p>}
          {item.descuento > 0 && item.descuentoDe && <p className="text-xs font-bold text-sky-800 dark:text-sky-300">Descuento de {dolares(item.descuento)} de la orden {item.descuentoDe.codigo || 's/c'} ({item.descuentoDe.tecnico}) por esta garantía: se le suma a {legible(item.tecnico)}.</p>}
          {item.corregida && <p className="text-xs font-bold text-sky-800 dark:text-sky-300">Corregida: {[item.revision?.tecnicoCorregido && `técnico ${item.revision.tecnicoCorregido} (era ${item.tecnicoOriginal})`, item.revision?.conceptoCorregido && `concepto ${nombreConcepto(item.revision.conceptoCorregido)}${item.conceptoOriginal ? ` (era ${nombreConcepto(item.conceptoOriginal)})` : ''}`].filter(Boolean).join(' · ')}</p>}
          {item.cambioDespues && <p className="text-xs font-bold text-amber-800 dark:text-amber-300">La orden cambió después de revisarse: hay que revisarla otra vez.</p>}
          {avisos.length > 0 && (
            <Aviso nivel="atencion" compact plegable titulo={tituloAvisos}>
              {avisos.length === 1 ? <p className="mt-1 text-foreground leading-relaxed">{avisos[0].texto}</p> : (
                <ul className="mt-2 divide-y divide-amber-300 dark:divide-amber-900/60 border-t border-amber-300 dark:border-amber-900/60">
                  {avisos.map((a) => (
                    <li key={a.titulo} className="py-2 last:pb-0.5">
                      <p className="font-black">{a.titulo}</p>
                      <p className="mt-0.5 text-foreground leading-relaxed">{a.texto}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Aviso>
          )}
          <PagoDelCliente orden={item.orden} className="mt-0.5" />
          {recibo && !recibo.diferencia && <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Caja recibió {textoEfectivo(recibidoDelRecibo(recibo))} en efectivo ({recibo.por})</p>}
          {item.almacen && clienteNoDevolvio(item.almacen) && <p className="text-xs font-bold text-sky-800 dark:text-sky-300 break-words">El cliente no devolvió el equipo{item.almacen.tipoEquipo ? ` ${item.almacen.tipoEquipo}` : ''}: {razonNoDevolvio(item.almacen)}</p>}
          {item.almacen && !item.almacen.diferencia && !clienteNoDevolvio(item.almacen) && <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Almacén recibió el equipo{item.almacen.tipoEquipo ? ` ${item.almacen.tipoEquipo}` : ''} ({item.almacen.por})</p>}
          <VerFotosOrden orden={item.orden} className="mt-0.5" />
          {item.revision?.motivo && <p className={TEXTO_SUAVE}>Motivo: {item.revision.motivo} · {item.revision.por}</p>}
          {estado === 'APROBADA' && item.revision && <p className={TEXTO_SUAVE}>Aprobada por {item.revision.por}</p>}
          {estado === 'APROBADA' && item.revision?.sinDetalles && !tieneDetalles(item.orden) && <p className="text-xs font-bold text-sky-800 dark:text-sky-300">Aprobada sin los detalles de la orden (fotos): {item.revision.sinDetalles}</p>}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className={`${CHIP} ${(sinCaja || sinAlmacen) && estado === 'PENDIENTE' ? 'bg-orange-700 text-white' : CHIP_ESTADO[estado]}`}>{sinCaja && estado === 'PENDIENTE' ? 'Pendiente de caja' : sinAlmacen && estado === 'PENDIENTE' ? 'Pendiente de almacén' : ETIQUETA_REVISION[estado]}</span>
          <span className="text-right">
            <span className="block text-sm font-bold tabular-nums text-foreground">{dolares(precio)}</span>
            {tasa > 0 && <span className="block text-xs font-bold tabular-nums text-muted-foreground">{bolivares(aBs(precio, tasa))}</span>}
          </span>
        </div>
      </div>

      {/* A la vista, siempre en este orden: Aprobar (aunque esté apagado), lo que destraba la orden y el menú "⋯" con el resto. */}
      {!soloLectura && <div className="flex flex-wrap items-center gap-2">
        {(estado === 'PENDIENTE' || estado === 'RETENIDA' || estado === 'EXCLUIDA') && (
          <Boton variante="exito" icono={CheckCircle2} onClick={() => setConfirmando(true)} disabled={ocupado || Boolean(problema)} title={problema || undefined}>Aprobar</Boton>
        )}
        {sinPago && onRegistrarPago && <Boton variante="ambarFuerte" onClick={() => onRegistrarPago(item)} disabled={ocupado}>Registrar el pago</Boton>}
        {sinDetalles && !sinPago && !sinCaja && !sinAlmacen && !motivoNoAprobable(item) && (estado === 'PENDIENTE' || estado === 'RETENIDA' || estado === 'EXCLUIDA') && (
          <Boton variante="ambarFuerte" icono={CheckCircle2} onClick={() => abrir('SIN_DETALLES')} disabled={ocupado}>Aprobar sin detalles</Boton>
        )}
        {garantiaPendiente && (
          <Boton variante="ambarFuerte" icono={ShieldAlert} onClick={() => abrir('GARANTIA')} disabled={ocupado}>Resolver garantía</Boton>
        )}
        {itemsMenu.length > 0 && <RowMenu grande tamano="normal" label={`Más acciones de la orden ${item.orden.codigo || 'sin código'}`} items={itemsMenu} />}
      </div>}
      {/* Si mientras tanto la orden deja de poder aprobarse, la confirmación se quita sola. */}
      {confirmando && !problema && (
        <ConfirmModal color="blue" icon={CheckCircle2} title="¿Aprobar esta orden?" dato={dolares(precio)} datoDetalle={`${item.orden.codigo || 'S/C'} · ${legible(item.tecnico || '')}`} description="Pasa a Finanzas para el pago al técnico." confirmLabel="Sí, aprobar" processingLabel="Aprobando..." cancelLabel="Volver" onCancel={() => setConfirmando(false)} onConfirm={aprobar} />
      )}
      {deshaciendo && (
        <ConfirmModal color="yellow" icon={RotateCcw} title="¿Volver a pendiente?" dato={item.orden.codigo || 'S/C'} datoDetalle={item.orden.nombre} description="Se borra lo decidido sobre esta orden: la revisión, sus correcciones y, si los tiene, el descuento y el bono de garantía." confirmLabel="Sí, volver a pendiente" processingLabel="Guardando..." cancelLabel="Volver" onCancel={() => setDeshaciendo(false)} onConfirm={async () => { await onDeshacer(item); setDeshaciendo(false); }} />
      )}
      {/* El aviso de la garantía sin resolver ya está arriba, con la orden original, y el del pago y el de las fotos también (junto a la orden): no se repiten. Aquí solo va lo que no se dijo arriba (sin concepto, sin técnico). */}
      {bloqueo && !(esGarantiaDeOtro && !item.garantiaResuelta) && <p className="text-xs text-amber-800 dark:text-amber-300">{bloqueo}</p>}
      {error && !abierto && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400">{error}</p>}

      <Colapsable>{(abierto === 'RETENER' || abierto === 'EXCLUIR' || abierto === 'SIN_DETALLES') && (
        <div className="mt-1 rounded-campo border border-input p-3 space-y-3">
          <Campo id={`motivo-${item.clave}`} etiqueta={abierto === 'RETENER' ? 'Por qué se retiene (no pasa a Finanzas por ahora)' : abierto === 'EXCLUIR' ? 'Por qué se excluye (no se paga)' : 'Por qué se aprueba sin los detalles de la orden (obligatorio)'} error={error}>
            <input id={`motivo-${item.clave}`} value={motivo} onChange={(e) => { setMotivo(stripEmojis(e.target.value)); setError(''); }} maxLength={MAX_MOTIVO_REVISION} autoComplete="off" className={CAMPO} />
          </Campo>
          <div className="flex flex-wrap gap-2">
            <Boton variante="principal" tamano="normal" type="button" onClick={() => confirmar(abierto)} disabled={ocupado}>{abierto === 'RETENER' ? 'Retener' : abierto === 'EXCLUIR' ? 'Excluir' : 'Aprobar sin detalles'}</Boton>
            <Boton variante="secundario" tamano="normal" type="button" onClick={cerrar}>Cancelar</Boton>
          </div>
        </div>
      )}</Colapsable>

      <Colapsable>{abierto === 'CORREGIR' && (
        <div className="mt-1 rounded-campo border border-input p-3 space-y-3">
          <p className={TEXTO_SUAVE}>La corrección vale para Finanzas aunque la orden esté en un cierre. Si la orden estaba aprobada, vuelve a pendiente para aprobarla ya corregida.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className={ETIQUETA}>Técnico al que se le paga</p>
              <div className="mt-1"><SelectMenu id={`tec-${item.clave}`} ariaLabel="Técnico al que se le paga" className={SELECTOR} value={correccion.tecnico} onChange={(v) => setCorreccion((c) => ({ ...c, tecnico: v }))} items={nombresTecnicos} /></div>
            </div>
            <div>
              <p className={ETIQUETA}>Concepto con que se paga</p>
              <div className="mt-1"><SelectMenu id={`con-${item.clave}`} ariaLabel="Concepto con que se paga" className={SELECTOR} value={correccion.concepto} onChange={(v) => setCorreccion((c) => ({ ...c, concepto: v }))} items={conceptos} /></div>
            </div>
          </div>
          {error && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Boton variante="principal" tamano="normal" type="button" onClick={() => confirmar('CORREGIR')} disabled={ocupado}>Guardar corrección</Boton>
            <Boton variante="secundario" tamano="normal" type="button" onClick={cerrar}>Cancelar</Boton>
          </div>
        </div>
      )}</Colapsable>

      <Colapsable>{abierto === 'GARANTIA' && (
        <div className="mt-1 rounded-campo border border-input p-3 space-y-3">
          <p className={TEXTO_SUAVE}>
            {esGarantiaDeOtro
              ? `La oficina marcó esta orden como garantía de la ${item.garantiaDe.codigo || 'orden'} (técnico ${item.garantiaDe.tecnico}). Decide si se le descuenta algo a ese técnico: el monto que escribas se le paga a ${item.tecnico} y la garantía no se paga como orden.`
              : `Si esta orden es una garantía de otro técnico y la oficina olvidó marcarla, elige aquí la orden original: el monto se le descuenta a su técnico y se le paga a ${item.tecnico}, y esta orden no se paga como orden.`}
            {item.estadoRevision === 'APROBADA' ? ' Como ya estaba aprobada, vuelve a pendiente para aprobarla con la nueva decisión.' : ''}
          </p>
          <div role="radiogroup" aria-label="Decisión de la garantía" className="flex flex-wrap gap-2">
            {[['DESCONTAR', 'Descontar de la orden original'], ['SIN', 'Sin descuento']].map(([id, texto]) => (
              <Chip activo={garantia.modo === id} key={id} type="button" role="radio" aria-checked={garantia.modo === id} onClick={() => { setGarantia((g) => ({ ...g, modo: id })); setError(''); }}>{texto}</Chip>
            ))}
          </div>
          {garantia.modo === 'DESCONTAR' && (
            <div className="space-y-3">
              <div>
                <p className={ETIQUETA}>Orden original de la que se descuenta</p>
                <BuscadorOrden
                  className="mt-1"
                  id={`origen-${item.clave}`}
                  etiqueta="Orden original de la que se descuenta"
                  valor={garantia.origen?.id ? garantia.origen : null}
                  onElegir={(o) => { setGarantia((g) => ({ ...g, origen: o ? { ...datosGarantia(o), tecnico: tecnicoDe(o) } : null })); setError(''); }}
                  buscar={(texto) => buscarOrdenesGarantia(ordenesBusqueda.map((o) => ({ ...o, tecnico: tecnicoDe(o) })), texto, { idExcluido: item.clave, tecnico: item.tecnico, cedula: item.orden.cedula })}
                  detalle={(o) => o.tipoTrabajo || ''}
                  ayuda="Escribe el código, el cliente, la cédula o el técnico. Salen primero las órdenes del mismo cliente."
                />
                {/* La original puede ser más antigua que el periodo elegido: aquí se pueden seguir cargando cierres aunque el periodo ya esté completo. */}
                <AvisoCargarAnteriores variante="busqueda" hayMas={cierres?.hayMas} cargando={cierres?.cargando} onCargar={cierres?.onCargar} />
                {garantia.origen?.id && <p className={`${TEXTO_SUAVE} mt-1`}>{topeOrigen > 0 ? `Esa orden cobra ${dolares(topeOrigen)}: el descuento no puede pasar de ahí.` : 'No se pudo calcular lo que cobra esa orden: revisa bien el monto.'} Si ya se le pagó, el monto se descuenta de su próximo pago.</p>}
              </div>
              <Campo id={`monto-${item.clave}`} etiqueta="Monto a descontar (en dólares)" className="max-w-xs">
                <div className="relative">
                  <input id={`monto-${item.clave}`} value={garantia.monto} onChange={(e) => { setGarantia((g) => ({ ...g, monto: montoCalculadora(e.target.value) })); setError(''); }} inputMode="numeric" autoComplete="off" placeholder="0,00" className={`${CAMPO} pr-9 text-right tabular-nums`} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-base font-bold text-muted-foreground pointer-events-none" aria-hidden="true">$</span>
                </div>
              </Campo>
            </div>
          )}
          {garantia.modo === 'SIN' && (
            <Campo id={`sin-${item.clave}`} etiqueta="Por qué no se descuenta nada">
              <input id={`sin-${item.clave}`} value={garantia.sinDescuento} onChange={(e) => { setGarantia((g) => ({ ...g, sinDescuento: stripEmojis(e.target.value) })); setError(''); }} maxLength={MAX_MOTIVO_REVISION} autoComplete="off" className={`${CAMPO} mt-1`} />
            </Campo>
          )}
          {error && <p role="alert" className="text-sm font-bold text-red-700 dark:text-red-400">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Boton variante="principal" tamano="normal" type="button" onClick={guardarGarantia} disabled={ocupado}>Guardar decisión</Boton>
            <Boton variante="secundario" tamano="normal" type="button" onClick={cerrar}>Cancelar</Boton>
          </div>
        </div>
      )}</Colapsable>
    </li>
  );
}
