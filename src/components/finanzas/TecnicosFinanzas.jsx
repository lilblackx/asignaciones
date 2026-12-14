import { useSoloLectura } from '../../utils/contextoSoloLectura';
import { useRef, useState } from 'react';
import { ChevronDown, HandCoins, MinusCircle, Plus, PlusCircle } from 'lucide-react';
import ResumenCifras from './ResumenCifras';
import AvisoHistorial from '../modals/reports/AvisoHistorial';
import ConfirmModal from '../modals/ConfirmModal';
import Colapsable from '../Colapsable';
import SelectMenu from '../SelectMenu';
import Boton from '../Boton';
import Menu, { ItemMenu } from '../Menu';
import ListaTecnicos from './ListaTecnicos';
import DetalleTecnico from './DetalleTecnico';
import PanelPago from './PanelPago';
import AvisoFueraDelPeriodo from './AvisoFueraDelPeriodo';
import PanelAdelanto from './PanelAdelanto';
import PanelDescuento from './PanelDescuento';
import PanelAdicional from './PanelAdicional';
import DetalleOrdenFinanzas from './DetalleOrdenFinanzas';
import { SELECTOR, TARJETA, TEXTO_SUAVE, TITULO_SECCION } from './estilos';
import { SIN_TECNICO, adelantosDelPeriodo, cifrasPagos, dolares, grupoDePago, pagosDelPeriodo, sumaPagado, textoOrdenes } from '../../utils/finanzas';
import { textoDelAviso } from '../../utils/avisoOrdenPagada';
import { fechaHoraLegible } from '../../utils/formatoFecha';
import { saldoAdelanto } from '../../utils/adelantos';
import { textoAdicional } from '../../utils/adicionales';
import { diaLegible, etiquetaRango } from '../../utils/periodoReporte';
import { useEsPantallaGrande } from '../../hooks/useEsPantallaGrande';
import Aviso, { AvisosAgrupados } from '../Aviso';
import EstadoVacio from '../EstadoVacio';
import Campo from '../Campo';
import { legible } from '../../utils/nombreTecnico';

// La pantalla de pago a técnicos: arriba las cifras y los avisos, y debajo la lista de técnicos a la izquierda y todo lo del técnico elegido a la derecha (en el celular, la lista y,
// al elegir uno, su pantalla con un botón para volver). "Pagar", "Adelanto" y "Descuento" abren su formulario en esa misma pantalla, no en una ventana.
// `adelantos` y `descuentos`: los adelantos y los descuentos con motivo; `onPagar(fila, { datosPago, notificar, enviarCorreo, nota })`, `onAdelanto(tecnico, entrada, { notificar })`, `onDescuento(tecnico, entrada, { notificar })`,
// `onAnularAdelanto(adelanto)` y `onAnularDescuento(descuento)` devuelven true si se guardó.
export default function TecnicosFinanzas({ filas, items, esperandoRevision = 0, fueraDelPeriodo = [], onVerPorPagar, avisosOrdenPagada = [], onResolverAviso, onLeerOrdenesDelPago, onAnularOrdenDelPago, sinTipo = [], onTipoMudanza, tarifas, pagos, adelantos = [], descuentos = [], adicionales = [], itemsAdicionales = [], ajustes = [], ajustesTodos = ajustes, garantiasPendientes = new Set(), pagadasPorTecnico, rango, etiquetaPeriodo, tasa, etiquetaTasa = '', ocupado, historial, onPagar, onAnular, onAdelanto, onAnularAdelanto, onDescuento, onAnularDescuento, onAdicional, onAnularAdicional, tecnicosTodos = [] }) {
  const soloLectura = useSoloLectura();
  const grande = useEsPantallaGrande();
  const [elegido, setElegido] = useState(null);
  const [modo, setModo] = useState('detalle');
  const [detalleOrden, setDetalleOrden] = useState(null);
  const [anulando, setAnulando] = useState(null);
  const [anulandoAdelanto, setAnulandoAdelanto] = useState(null);
  const [anulandoDescuento, setAnulandoDescuento] = useState(null);
  const [anulandoAdicional, setAnulandoAdicional] = useState(null);
  const [verSinTecnico, setVerSinTecnico] = useState(false);
  const [verSinTipo, setVerSinTipo] = useState(false);
  // "Descuento" y "Adelanto" generales: a cualquier técnico, tenga o no órdenes por pagar (no dependen de que exista su tarjeta).
  const [general, setGeneral] = useState(null); // null | 'descuento' | 'adelanto' | 'adicional'
  const [tecnicoGeneral, setTecnicoGeneral] = useState('');
  const cerrarGeneral = () => { setGeneral(null); setTecnicoGeneral(''); };
  const abrirGeneral = (tipo) => { setGeneral(tipo); setTecnicoGeneral(''); };
  const zonaDetalle = useRef(null);

  const tecnicos = filas.filter((f) => f.tecnico !== SIN_TECNICO);
  // En PC siempre hay un técnico elegido (el primero); en el celular, hasta que se elige uno se ve la lista.
  const actual = tecnicos.find((f) => f.tecnico === elegido) || (grande ? tecnicos[0] : null) || null;
  const ordenesSinTecnico = items.filter((i) => i.tecnico === SIN_TECNICO);
  const registrados = pagosDelPeriodo(pagos, rango);
  // Los adelantos del periodo y, aunque sean de antes, los que todavía tienen algo por descontar.
  const adelantosVisibles = [...new Map([...adelantosDelPeriodo(adelantos, rango), ...adelantos.filter((a) => saldoAdelanto(a) > 0)].map((a) => [a.id, a])).values()].sort((a, b) => (Number(b.pagadoEn) || 0) - (Number(a.pagadoEn) || 0));

  // En el celular, al elegir un técnico se salta directo a su pantalla (arriba hay filtros y cifras que no hacen falta para pagarle).
  const elegir = (tecnico) => {
    setElegido(tecnico);
    setModo('detalle');
    if (!grande) setTimeout(() => zonaDetalle.current?.scrollIntoView({ block: 'start' }), 50);
  };
  const volverALaLista = () => { setElegido(null); setModo('detalle'); };
  // En el celular, dentro de la pantalla de un técnico no se repiten las cifras ni los avisos de arriba.
  const enDetalleMovil = !grande && Boolean(actual);

  const confirmarAnular = async () => { await onAnular(anulando); setAnulando(null); };
  const confirmarAnularAdelanto = async () => { await onAnularAdelanto(anulandoAdelanto); setAnulandoAdelanto(null); };
  const confirmarAnularDescuento = async () => { await onAnularDescuento(anulandoDescuento); setAnulandoDescuento(null); };
  const confirmarAnularAdicional = async () => { await onAnularAdicional(anulandoAdicional); setAnulandoAdicional(null); };
  // Lo que tiene un técnico por pagar en pagos adicionales (para avisarlo en el formulario).
  const adicionalDe = (tecnico) => filas.find((f) => f.tecnico === tecnico)?.adicionales ?? 0;

  return (
    <div className="space-y-5">
      {!enDetalleMovil && <ResumenCifras variante="destacada" items={cifrasPagos(tecnicos, sumaPagado(Object.values(pagadasPorTecnico)), tasa)} />}

      {/* Fuera del grupo de avisos (que empieza cerrado): es plata que se queda sin pagar si nadie la ve. */}
      {!enDetalleMovil && <AvisoFueraDelPeriodo ordenes={fueraDelPeriodo} onVerPorPagar={onVerPorPagar} />}

      {!enDetalleMovil && (
        <AvisosAgrupados total={[avisosOrdenPagada, ordenesSinTecnico, sinTipo].filter((a) => a.length > 0).length + (esperandoRevision > 0 ? 1 : 0)}>
        {avisosOrdenPagada.length > 0 && (
          <Aviso nivel="atencion" role="status" titulo={<>{avisosOrdenPagada.length === 1 ? 'Una orden que ya se pagó cambió' : `${avisosOrdenPagada.length} órdenes que ya se pagaron cambiaron`}. Revisa si hay que ajustar lo que se le pagó al técnico.</>}>
            <ul className="space-y-2">
              {avisosOrdenPagada.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/60 dark:bg-black/20 px-3 py-2">
                  <span className="min-w-0 flex-1 basis-60">{textoDelAviso(a)} <span className="opacity-75">Cambió el {fechaHoraLegible(a.en)} ({a.por}).</span></span>
                  {!soloLectura && <Boton variante="secundario" tamano="compacto" type="button" onClick={() => onResolverAviso?.(a)}>Ya lo revisé</Boton>}
                </li>
              ))}
            </ul>
          </Aviso>
        )}

        {esperandoRevision > 0 && (
          <Aviso nivel="atencion" titulo={<>{esperandoRevision === 1 ? '1 orden espera' : `${esperandoRevision} órdenes esperan`} la revisión de un administrador y todavía no se {esperandoRevision === 1 ? 'puede' : 'pueden'} pagar. Aquí solo aparece lo que ya aprobó.</>} />
        )}

        {ordenesSinTecnico.length > 0 && (
          <Aviso nivel="atencion" titulo={<>{textoOrdenes(ordenesSinTecnico.length)} finalizada{ordenesSinTecnico.length === 1 ? '' : 's'} sin técnico en su ficha: no hay a quién pagarla{ordenesSinTecnico.length === 1 ? '' : 's'}. La oficina debe asignarle el técnico a la orden.{' '}
                <button type="button" aria-expanded={verSinTecnico} onClick={() => setVerSinTecnico((v) => !v)} className="font-bold underline">{verSinTecnico ? 'Ocultar' : 'Ver cuál'}</button></>}>
            <Colapsable>{verSinTecnico && (
              <ul className="divide-y divide-amber-300 dark:divide-amber-900/60">
                {ordenesSinTecnico.map((item) => (
                  <li key={item.clave} className="py-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0"><button type="button" onClick={() => setDetalleOrden(item)} aria-label={`Ver el detalle de la orden ${item.orden.codigo || 'sin código'}`} className="font-bold underline">{item.orden.codigo || 'S/C'}</button> · {item.orden.nombre}</span>
                    <span>{diaLegible(item.dia).slice(0, 5)} · {grupoDePago(item.concepto)}</span>
                  </li>
                ))}
              </ul>
            )}</Colapsable>
          </Aviso>
        )}

        {sinTipo.length > 0 && (
          <Aviso nivel="atencion" titulo={<>{sinTipo.length === 1 ? '1 mudanza finalizada no tiene' : `${sinTipo.length} mudanzas finalizadas no tienen`} tipo (interna o externa) y no se paga{sinTipo.length === 1 ? '' : 'n'} hasta que se lo pongas, porque cada tipo tiene su precio. Elígelo aquí mismo: las órdenes de un cierre ya no se pueden editar.{' '}
                <button type="button" aria-expanded={verSinTipo} onClick={() => setVerSinTipo((v) => !v)} className="font-bold underline">{verSinTipo ? 'Ocultar' : 'Ver cuáles'}</button></>}>
            <Colapsable>{verSinTipo && (
              <ul className="divide-y divide-amber-300 dark:divide-amber-900/60">
                {sinTipo.map((item) => (
                  <li key={item.clave} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <span className="min-w-0 basis-full sm:basis-auto"><span className="font-bold">{item.orden.codigo || 'S/C'}</span> · {item.orden.nombre} · {diaLegible(item.dia).slice(0, 5)} · {item.tecnico === SIN_TECNICO ? 'sin técnico' : item.tecnico}</span>
                    <span className={soloLectura ? 'hidden' : 'inline-flex gap-2'}>
                      {['INTERNA', 'EXTERNA'].map((tipo) => (
                        <Boton variante="secundario" tamano="compacto" key={tipo} type="button" disabled={ocupado} onClick={() => onTipoMudanza(item.clave, tipo)} aria-label={`Mudanza ${tipo.toLowerCase()}: ${item.orden.codigo || 'sin código'}`}>{tipo === 'INTERNA' ? 'Interna' : 'Externa'}</Boton>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            )}</Colapsable>
          </Aviso>
        )}
        </AvisosAgrupados>
      )}

      {!enDetalleMovil && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={TITULO_SECCION}>Técnicos · {etiquetaPeriodo || etiquetaRango(rango)}</h2>
          {!soloLectura && !general && (
            <Menu
              etiqueta="Nuevo movimiento a un técnico"
              ancho={200}
              alto={140}
              className="p-1.5"
              boton={({ ref, abierto, alternar }) => (
                <Boton ref={ref} variante="principal" icono={Plus} onClick={alternar} disabled={ocupado} aria-haspopup="menu" aria-expanded={abierto}>
                  Nuevo <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                </Boton>
              )}
            >
              <ItemMenu icono={MinusCircle} grande onClick={() => abrirGeneral('descuento')}>Descuento</ItemMenu>
              <ItemMenu icono={HandCoins} grande onClick={() => abrirGeneral('adelanto')}>Adelanto</ItemMenu>
              <ItemMenu icono={PlusCircle} grande onClick={() => abrirGeneral('adicional')}>Pago adicional</ItemMenu>
            </Menu>
          )}
        </div>
      )}

      {general ? (
        <div className={`${TARJETA} p-4 sm:p-5 space-y-4 max-w-3xl`}>
          <div className="space-y-1">
            <h3 className={TITULO_SECCION}>{general === 'descuento' ? 'Nuevo descuento' : general === 'adicional' ? 'Nuevo pago adicional' : 'Nuevo adelanto'}</h3>
            <p className={TEXTO_SUAVE}>{general === 'adicional' ? 'Elige a quién. No hace falta que tenga órdenes por pagar: se suma a su próximo pago.' : 'Elige a quién. No hace falta que tenga órdenes por pagar: queda por descontar de su próximo pago.'}</p>
          </div>
          <Campo id="general-tecnico" etiqueta="Técnico">
            <div className="mt-1">
              <SelectMenu id="general-tecnico" ariaLabel={general === 'descuento' ? 'Técnico del descuento' : general === 'adicional' ? 'Técnico del pago adicional' : 'Técnico del adelanto'} className={SELECTOR} value={tecnicoGeneral} onChange={setTecnicoGeneral} items={[{ value: '', label: 'Elige el técnico' }, ...tecnicosTodos.map((t) => ({ value: t, label: legible(t) }))]} />
            </div>
          </Campo>
          {!tecnicoGeneral ? (
            <Boton variante="secundario" tamano="normal" onClick={cerrarGeneral}>Cancelar</Boton>
          ) : general === 'descuento' ? (
            <PanelDescuento key={`d-${tecnicoGeneral}`} tecnico={tecnicoGeneral} neto={filas.find((f) => f.tecnico === tecnicoGeneral)?.neto ?? filas.find((f) => f.tecnico === tecnicoGeneral)?.total ?? 0} porDescontar={filas.find((f) => f.tecnico === tecnicoGeneral)?.descuentosLibres ?? 0} tasa={tasa} ocupado={ocupado} onGuardar={(entrada, opciones) => onDescuento(tecnicoGeneral, entrada, opciones)} onVolver={cerrarGeneral} volverTexto="Cancelar" />
          ) : general === 'adicional' ? (
            <PanelAdicional key={`p-${tecnicoGeneral}`} tecnico={tecnicoGeneral} items={itemsAdicionales} porPagar={adicionalDe(tecnicoGeneral)} tasa={tasa} ocupado={ocupado} onGuardar={(entrada, opciones) => onAdicional(tecnicoGeneral, entrada, opciones)} onVolver={cerrarGeneral} volverTexto="Cancelar" />
          ) : (
            <PanelAdelanto key={`a-${tecnicoGeneral}`} tecnico={tecnicoGeneral} porDescontar={filas.find((f) => f.tecnico === tecnicoGeneral)?.adelantos ?? 0} tasa={tasa} ocupado={ocupado} onGuardar={(entrada, opciones) => onAdelanto(tecnicoGeneral, entrada, opciones)} onVolver={cerrarGeneral} volverTexto="Cancelar" />
          )}
        </div>
      ) : tecnicos.length === 0 && historial.hasMoreReports ? (
        <EstadoVacio titulo="Faltan cierres de estas fechas">Hasta que se carguen no se sabe si hay órdenes pagables. Si no se cargan solos, usa el botón de abajo.</EstadoVacio>
      ) : tecnicos.length === 0 ? (
        <EstadoVacio titulo="Ninguna orden pagable en este periodo">Aquí solo aparecen las que Revisión de órdenes ya aprobó: amplía el rango de fechas o aprueba las pendientes en Revisión de órdenes.</EstadoVacio>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(20rem,26rem)_1fr] items-start">
          <div className={actual ? 'hidden lg:block lg:sticky lg:top-20' : ''}>
            <ListaTecnicos filas={tecnicos} elegido={actual?.tecnico} tasa={tasa} onElegir={elegir} />
          </div>
          {actual && (
            <div ref={zonaDetalle} className={`min-w-0 scroll-mt-4 ${TARJETA} p-4 sm:p-5`} key={`${actual.tecnico}-${modo}`}>
              {modo === 'pagar' ? (
                <PanelPago fila={actual} fueraDelPeriodo={fueraDelPeriodo.filter((r) => r.tecnico.toUpperCase() === String(actual.tecnico).toUpperCase())} onVerPorPagar={onVerPorPagar} rango={rango} etiqueta={etiquetaPeriodo} tasa={tasa} etiquetaTasa={etiquetaTasa} ocupado={ocupado} onConfirmar={(opciones) => onPagar(actual, opciones)} onVolver={() => setModo('detalle')} />
              ) : modo === 'adelanto' ? (
                <PanelAdelanto tecnico={actual.tecnico} porDescontar={actual.adelantos} tasa={tasa} ocupado={ocupado} onGuardar={(entrada, opciones) => onAdelanto(actual.tecnico, entrada, opciones)} onVolver={() => setModo('detalle')} />
              ) : modo === 'descuento' ? (
                <PanelDescuento tecnico={actual.tecnico} neto={actual.neto ?? actual.total} porDescontar={actual.descuentosLibres} tasa={tasa} ocupado={ocupado} onGuardar={(entrada, opciones) => onDescuento(actual.tecnico, entrada, opciones)} onVolver={() => setModo('detalle')} />
              ) : modo === 'adicional' ? (
                <PanelAdicional tecnico={actual.tecnico} items={itemsAdicionales} porPagar={actual.adicionales ?? 0} tasa={tasa} ocupado={ocupado} onGuardar={(entrada, opciones) => onAdicional(actual.tecnico, entrada, opciones)} onVolver={() => setModo('detalle')} />
              ) : (
                <DetalleTecnico
                  fila={actual}
                  tarifas={tarifas}
                  tasa={tasa}
                  rango={rango}
                  etiqueta={etiquetaPeriodo}
                  pagos={registrados.filter((p) => p.tecnico === actual.tecnico)}
                  adelantos={adelantosVisibles.filter((a) => a.tecnico === actual.tecnico)}
                  descuentos={descuentos.filter((d) => d.tecnico === actual.tecnico)}
                  ajustes={ajustes.filter((a) => a.tecnico === actual.tecnico && saldoAdelanto(a) > 0)}
                  adicionales={adicionales.filter((a) => a.tecnico === actual.tecnico && saldoAdelanto(a) > 0)}
                  garantiasPendientes={garantiasPendientes}
                  pagado={pagadasPorTecnico[actual.tecnico]}
                  ocupado={ocupado}
                  onPagar={() => setModo('pagar')}
                  onAdelanto={() => setModo('adelanto')}
                  onDescuento={() => setModo('descuento')}
                  onAdicional={() => setModo('adicional')}
                  onVerOrden={setDetalleOrden}
                  onAnularPago={setAnulando}
                  onLeerOrdenesDelPago={onLeerOrdenesDelPago}
                  onAnularOrdenDelPago={onAnularOrdenDelPago}
                  onAnularAdelanto={setAnulandoAdelanto}
                  onAnularDescuento={setAnulandoDescuento}
                  onAnularAdicional={setAnulandoAdicional}
                  onVolver={volverALaLista}
                />
              )}
            </div>
          )}
        </div>
      )}

      {detalleOrden && <DetalleOrdenFinanzas item={detalleOrden} tarifas={tarifas} tasa={tasa} ajustes={ajustesTodos} onClose={() => setDetalleOrden(null)} />}
      {anulandoAdelanto && (
        <ConfirmModal
          color="red"
          title="¿Anular este adelanto?"
          dato={dolares(anulandoAdelanto.monto)}
          datoDetalle={legible(anulandoAdelanto.tecnico)}
          description={`El adelanto de ${dolares(anulandoAdelanto.monto)} a ${anulandoAdelanto.tecnico} queda anulado y ya no se descuenta de sus pagos.`}
          confirmLabel="Sí, anular"
          processingLabel="Anulando..."
          onCancel={() => setAnulandoAdelanto(null)}
          onConfirm={confirmarAnularAdelanto}
        />
      )}
      {anulandoDescuento && (
        <ConfirmModal
          color="red"
          title="¿Anular este descuento?"
          dato={dolares(anulandoDescuento.monto)}
          datoDetalle={legible(anulandoDescuento.tecnico)}
          description={`El descuento de ${dolares(anulandoDescuento.monto)} a ${anulandoDescuento.tecnico} queda anulado y ya no se resta de sus pagos.`}
          confirmLabel="Sí, anular"
          processingLabel="Anulando..."
          onCancel={() => setAnulandoDescuento(null)}
          onConfirm={confirmarAnularDescuento}
        />
      )}
      {anulandoAdicional && (
        <ConfirmModal
          color="red"
          title="¿Anular este pago adicional?"
          dato={dolares(anulandoAdicional.monto)}
          datoDetalle={legible(anulandoAdicional.tecnico)}
          description={`El pago adicional de ${dolares(anulandoAdicional.monto)} (${textoAdicional(anulandoAdicional)}) a ${anulandoAdicional.tecnico} queda anulado y ya no se suma a sus pagos.`}
          confirmLabel="Sí, anular"
          processingLabel="Anulando..."
          onCancel={() => setAnulandoAdicional(null)}
          onConfirm={confirmarAnularAdicional}
        />
      )}
      {anulando && (
        <ConfirmModal
          color="red"
          title="¿Anular este pago?"
          dato={dolares(anulando.neto ?? anulando.total)}
          datoDetalle={legible(anulando.tecnico)}
          description={`El pago de ${dolares(anulando.neto ?? anulando.total)} a ${anulando.tecnico} queda anulado: sus ${textoOrdenes(anulando.cantidadOrdenes)} vuelven a estar por pagar${anulando.descuento > 0 ? ` y los ${dolares(anulando.descuento)} de adelantos y descuentos, por descontar` : ''}.`}
          confirmLabel="Sí, anular"
          processingLabel="Anulando..."
          onCancel={() => setAnulando(null)}
          onConfirm={confirmarAnular}
        />
      )}
      {!enDetalleMovil && <AvisoHistorial {...historial} />}
    </div>
  );
}
