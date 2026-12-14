import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, History, Info, PackageCheck, SearchX, UserRound } from 'lucide-react';
import Aviso from '../Aviso';
import Boton from '../Boton';
import Chip from '../Chip';
import Cargando from '../Cargando';
import EstadoVacio from '../EstadoVacio';
import SelectMenu from '../SelectMenu';
import AvisoCargarAnteriores from '../AvisoCargarAnteriores';
import { FilaDeslizable } from '../BarraFiltros';
import ResumenCifras from '../finanzas/ResumenCifras';
import ConfirmModal from '../modals/ConfirmModal';
import RecibirEquipoModal from '../modals/RecibirEquipoModal';
import { CHEVRON_BARRA, CHIP, SELECTOR_BARRA } from '../estilos';
import { faltanCierres, useCargarHastaCubrir } from '../../hooks/useCargarHastaCubrir';
import { useRecibosAlmacen } from '../../hooks/useRecibosAlmacen';
import { useAhora } from '../../hooks/useAhora';
import { anularReciboEquipo, recibirEquipo } from '../../lib/almacen';
import { DIAS_DE_ALMACEN, RESULTADO_DIFERENCIA, RESULTADO_NO_DEVOLVIO, SIN_SERIAL, SIN_TIPO_DE_EQUIPO, clienteNoDevolvio, serialPorRecibir, esDeReconexion, tipoPorRecibir, coincideConBusqueda, filasDeAlmacen, historialDeAlmacen, queSeEntrega, seccionesDeAlmacen, ventanaDeAlmacen } from '../../utils/almacen';
import { PERIODOS_DE_HISTORIAL, antiguedadDeCaja as antiguedad, desdeDelHistorial, horaDeCaja as hora, tituloDelDia } from '../../utils/caja';
import { todasLasOrdenes } from '../../utils/gestionTecnicos';
import { fechaISO } from '../../utils/calendario';
import { diaDe } from '../../utils/totalesMes';
import { legible } from '../../utils/nombreTecnico';
import { useSoloLectura } from '../../utils/contextoSoloLectura';
import Buscador from '../Buscador';
import Insignia from '../Insignia';

const textoOrdenes = (n) => `${n} ${n === 1 ? 'orden' : 'órdenes'}`;
const CABECERA = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-4 py-3';
const columnas = (conBoton) => `grid grid-cols-[minmax(0,1fr)] ${conBoton ? 'sm:grid-cols-[minmax(0,1fr)_9rem]' : ''} items-center gap-x-3 gap-y-2 px-4 py-3`;

// El tipo del equipo que se espera (MR, SM, MRTV o MTV): lo primero que Almacén mira.
function TipoEquipo({ tipo }) {
  return <span className={`${CHIP} align-middle ${tipo ? 'bg-foreground text-background' : 'border border-input text-muted-foreground'}`}>{tipo ? `Equipo ${tipo}` : SIN_TIPO_DE_EQUIPO}</span>;
}

// El tipo y, si el equipo es de una reconexión, la marca.
function EtiquetasEquipo({ tipo, orden }) {
  return (
    <p className="flex flex-wrap items-center gap-1.5 py-0.5">
      <TipoEquipo tipo={tipo} />
      {orden && esDeReconexion(orden) && <Insignia tono="azul" fuerte>Reconexión</Insignia>}
    </p>
  );
}

// El serial del equipo que el cliente tenía al agendar la orden (de SmartOLT, tal cual): lo que Almacén compara con el equipo que le entregan.
function SerialEsperado({ orden }) {
  const serial = serialPorRecibir(orden);
  return (
    <p className="text-xs break-words">
      <span className="text-muted-foreground">Serial a recibir: </span>
      {serial ? <span className="font-mono font-black text-foreground">{serial}</span> : <span className="font-bold text-muted-foreground">{SIN_SERIAL}</span>}
    </p>
  );
}

// Lo que anotó Almacén cuando no recibió el equipo tal cual: la diferencia (en ámbar) o que el cliente no lo devolvió (en azul: no es culpa del técnico).
function Diferencia({ recibo }) {
  if (clienteNoDevolvio(recibo)) {
    return (
      <p className="flex items-start gap-1.5 text-xs font-bold text-sky-800 dark:text-sky-300 break-words">
        <Info className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" /><span>El cliente no lo devolvió: {recibo.motivo}</span>
      </p>
    );
  }
  if (!recibo.diferencia) return null;
  return (
    <p className="flex items-start gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 break-words">
      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" /><span>Con diferencia: {recibo.motivo}</span>
    </p>
  );
}

// Los equipos que los técnicos tienen que entregar (ver utils/almacen). `vista`: 'EQUIPOS' (lo que falta y lo de hoy) o 'HISTORIAL'. `tickets` y `reports`: las órdenes ya leídas por la pantalla;
// los cierres anteriores se piden hasta cubrir la ventana. `esAdmin`: puede anular una recepción.
export default function EquiposAlmacen({ vista, firebaseUser, usuario, esAdmin = false, tickets, reports, hasMoreReports, isLoadingReports, onLoadMore, setToastMsg }) {
  const soloLectura = useSoloLectura();
  const hoy = fechaISO(useAhora());
  const desde = ventanaDeAlmacen(hoy);
  useCargarHastaCubrir({ activo: true, reportes: reports, hayMas: hasMoreReports, cargando: isLoadingReports, onCargarMas: onLoadMore, desdeDia: desde });
  const { mapa: recibos, cargado, error } = useRecibosAlmacen(firebaseUser, Date.parse(`${desde}T00:00:00-04:00`));

  const [filtro, setFiltro] = useState('PENDIENTE');
  const [tecnico, setTecnico] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [periodo, setPeriodo] = useState('7_DIAS');
  const [marca, setMarca] = useState('');
  const [abierta, setAbierta] = useState(null);
  const [anulando, setAnulando] = useState(null);

  const ordenes = useMemo(() => todasLasOrdenes(tickets, reports), [tickets, reports]);
  const todas = useMemo(() => filasDeAlmacen(ordenes, recibos), [ordenes, recibos]);
  const tecnicos = useMemo(() => [...new Set([...todas.map((f) => f.orden.tecnico), ...Object.values(recibos).map((r) => r.tecnico)].filter(Boolean))].sort(), [todas, recibos]);
  const delTecnico = todas.filter((f) => (!tecnico || f.tecnico === tecnico) && coincideConBusqueda([f.orden.codigo, f.orden.nombre, f.tecnico, f.orden.cedula, serialPorRecibir(f.orden), tipoPorRecibir(f.orden)], busqueda));
  const pendientes = delTecnico.filter((f) => f.estado === 'PENDIENTE');
  const recibidas = delTecnico.filter((f) => f.estado === 'RECIBIDO');
  const recibidasHoy = recibidas.filter((f) => diaDe(Number(f.recibo.en) || 0) === hoy && !clienteNoDevolvio(f.recibo));
  const conDiferencia = recibidas.filter((f) => f.recibo.diferencia);
  const noDevueltos = recibidas.filter((f) => clienteNoDevolvio(f.recibo));
  const visibles = filtro === 'PENDIENTE' ? pendientes : filtro === 'RECIBIDO' ? [...recibidasHoy].reverse() : filtro === RESULTADO_NO_DEVOLVIO ? [...noDevueltos].reverse() : [...conDiferencia].reverse();
  const secciones = seccionesDeAlmacen(visibles, { porAtraso: filtro === 'PENDIENTE' });
  const historial = historialDeAlmacen(recibos, ordenes, { desde: desdeDelHistorial(periodo, hoy), hasta: hoy, tecnico, busqueda, marca });
  const quedanPorCargar = faltanCierres(reports, hasMoreReports, desde);

  const recibir = async (escrito) => {
    try {
      const r = await recibirEquipo(abierta.orden, escrito, { por: usuario });
      if (r?.ok) setToastMsg?.({ type: 'success', text: r.recibo.diferencia ? 'Aprobada con diferencia: la orden pasa a Revisión marcada.' : clienteNoDevolvio(r.recibo) ? 'Registrado: el cliente no devolvió el equipo. La orden sigue a Revisión.' : 'Equipo recibido: la orden ya sigue a Revisión.' });
      return r;
    } catch (e) {
      console.error('No se pudo anotar el equipo recibido:', e);
      return { error: 'No se pudo guardar. Revisa tu conexión e intenta de nuevo.' };
    }
  };
  const anular = async () => {
    try {
      await anularReciboEquipo(anulando.id);
      setToastMsg?.({ type: 'success', text: 'Recepción anulada: vuelve a estar por recibir.' });
    } catch (e) {
      console.error('No se pudo anular la recepción del equipo:', e);
      setToastMsg?.({ type: 'error', text: 'No se pudo anular. Revisa tu conexión e intenta de nuevo.' });
    }
    setAnulando(null);
  };
  const botonAnular = (id, codigo) => <Boton variante="discreto" tamano="normal" className="justify-self-end sm:w-full" onClick={() => setAnulando({ id, codigo })} aria-label={`Anular la recepción de la orden ${codigo}`}>Anular</Boton>;
  const filtrando = Boolean(tecnico || busqueda.trim() || (vista === 'HISTORIAL' && marca));

  if (!cargado) return <Cargando variante="lista" texto="Cargando equipos por recibir..." />;

  return (
    <div className="space-y-3">
      {error && <Aviso nivel="error" titulo="No se pudieron leer las recepciones">Todo aparece como pendiente. Revisa tu conexión y recarga la página.</Aviso>}

      {vista === 'EQUIPOS' ? (
        <ResumenCifras variante="tarjetas" elegida={filtro} onElegir={setFiltro} items={[
          { clave: 'PENDIENTE', etiqueta: 'Por recibir', valor: pendientes.length, detalle: pendientes.length === 1 ? 'equipo' : 'equipos' },
          { clave: 'RECIBIDO', etiqueta: 'Recibidos hoy', valor: recibidasHoy.length, detalle: textoOrdenes(recibidasHoy.length) },
          { clave: RESULTADO_DIFERENCIA, etiqueta: 'Con diferencia', valor: conDiferencia.length, detalle: `${textoOrdenes(conDiferencia.length)} en ${DIAS_DE_ALMACEN} días` },
          { clave: RESULTADO_NO_DEVOLVIO, etiqueta: 'Cliente no devolvió', valor: noDevueltos.length, detalle: `${textoOrdenes(noDevueltos.length)} en ${DIAS_DE_ALMACEN} días` },
        ]} />
      ) : (
        <>
          <FilaDeslizable ariaLabel="Periodo del historial">
            {PERIODOS_DE_HISTORIAL.map(([valor, etiqueta]) => <Chip activo={periodo === valor} tamano="compacto" key={valor} onClick={() => setPeriodo(valor)}>{etiqueta}</Chip>)}
            <Chip activo={marca === RESULTADO_DIFERENCIA} tamano="compacto" onClick={() => setMarca((v) => (v === RESULTADO_DIFERENCIA ? '' : RESULTADO_DIFERENCIA))}>Solo con diferencia</Chip>
            <Chip activo={marca === RESULTADO_NO_DEVOLVIO} tamano="compacto" onClick={() => setMarca((v) => (v === RESULTADO_NO_DEVOLVIO ? '' : RESULTADO_NO_DEVOLVIO))}>Cliente no devolvió</Chip>
          </FilaDeslizable>
          <ResumenCifras items={[
            { etiqueta: historial.filas.length - historial.noDevueltos === 1 ? 'Equipo recibido' : 'Equipos recibidos', valor: historial.filas.length - historial.noDevueltos },
            { etiqueta: 'Con diferencia', valor: historial.diferencias },
            { etiqueta: 'Cliente no devolvió', valor: historial.noDevueltos },
          ]} />
        </>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_16rem] gap-2">
        <Buscador valor={busqueda} onCambiar={setBusqueda} etiqueta="Buscar por código, cliente, cédula, serial a recibir o técnico" placeholder="Código, cliente o equipo" autoComplete="off" className="min-w-0" />
        <SelectMenu ariaLabel="Técnico" icon={UserRound} className={SELECTOR_BARRA} chevronClassName={CHEVRON_BARRA} value={tecnico} onChange={setTecnico} items={[{ value: '', label: 'Todos los técnicos' }, ...tecnicos.map((t) => ({ value: t, label: legible(t) }))]} />
      </div>

      {vista === 'HISTORIAL' ? (
        historial.dias.length === 0 ? (
          <EstadoVacio icono={filtrando ? SearchX : History} titulo={filtrando ? 'Ninguna recepción coincide' : 'No se recibió ningún equipo en este periodo'}>{filtrando ? 'Prueba quitar algún filtro o elegir un periodo más largo.' : `El historial llega hasta los últimos ${DIAS_DE_ALMACEN} días.`}</EstadoVacio>
        ) : historial.dias.map((d) => (
          <section key={d.dia} aria-label={tituloDelDia(d.dia, hoy)} className="rounded-card bg-card shadow-card overflow-hidden">
            <div className={CABECERA}>
              <h2 className="text-base font-black text-foreground">{tituloDelDia(d.dia, hoy)}</h2>
              <p className="ml-auto text-xs font-bold text-muted-foreground">{d.filas.length} {d.filas.length === 1 ? 'equipo' : 'equipos'}</p>
            </div>
            <ul className="divide-y divide-border">
              {d.filas.map((f) => (
                <li key={f.id} className={columnas(esAdmin)}>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm text-foreground break-words"><span className="font-black">{f.codigo}</span>{f.nombre ? <span className="font-bold"> · {f.nombre}</span> : null}</p>
                    <EtiquetasEquipo tipo={f.tipoEquipo} orden={f.orden} />
                    {f.orden && <SerialEsperado orden={f.orden} />}
                    <p className="text-xs text-muted-foreground">{[hora(f.recibo.en), f.orden ? queSeEntrega(f.orden) : '', `de ${legible(f.tecnico)}`, `recibió ${f.recibo.por}`].filter(Boolean).join(' · ')}</p>
                    <Diferencia recibo={f.recibo} />
                  </div>
                  {esAdmin && botonAnular(f.id, f.codigo)}
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : secciones.length === 0 ? (
        filtrando
          ? <EstadoVacio icono={SearchX} titulo="Ninguna orden coincide">Prueba quitar algún filtro o cambiar lo que buscas.</EstadoVacio>
          : <EstadoVacio icono={PackageCheck} titulo={filtro === 'PENDIENTE' ? 'No hay equipos por recibir' : filtro === 'RECIBIDO' ? 'Hoy no se ha recibido ningún equipo' : filtro === RESULTADO_NO_DEVOLVIO ? 'Ningún cliente se quedó con el equipo' : 'No hay recepciones con diferencia'}>{filtro === 'RECIBIDO' ? 'Lo de días anteriores está en Recibidos.' : 'Aquí aparecen los cambios y retiros de equipo cuando la oficina finaliza la orden.'}</EstadoVacio>
      ) : (
        <div className={`grid gap-3 items-start ${secciones.length > 1 ? 'xl:grid-cols-2' : ''}`}>
          {secciones.map(([nombre, lista]) => (
            <section key={nombre} aria-label={legible(nombre)} className="rounded-card bg-card shadow-card overflow-hidden">
              <div className={CABECERA}>
                <h2 className="min-w-0 text-base font-black text-foreground break-words">{legible(nombre)}</h2>
                <p className="ml-auto text-right">
                  <span className="block text-xs font-bold text-muted-foreground">{filtro === 'PENDIENTE' ? 'Debe entregar' : filtro === RESULTADO_NO_DEVOLVIO ? 'Sin devolver' : 'Entregó'}</span>
                  <span className="block text-xl font-black tabular-nums text-foreground">{lista.length} {lista.length === 1 ? 'equipo' : 'equipos'}</span>
                </p>
              </div>
              <ul className="divide-y divide-border">
                {lista.map((f) => {
                  const { orden, recibo } = f;
                  const { cuando, dias } = antiguedad(f.desde, hoy);
                  const pendiente = f.estado === 'PENDIENTE';
                  const conBoton = pendiente ? !soloLectura : esAdmin;
                  return (
                    <li key={f.id} className={columnas(conBoton)}>
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm text-foreground break-words"><span className="font-black">{orden.codigo || 'S/C'}</span> <span className="font-bold">· {orden.nombre}</span></p>
                        <EtiquetasEquipo tipo={tipoPorRecibir(orden)} orden={orden} />
                        <SerialEsperado orden={orden} />
                        <p className="text-xs text-muted-foreground">{queSeEntrega(orden)} · finalizada {cuando}</p>
                        {pendiente && dias > 0 && <p><Insignia tono="ambar" fuerte>{dias === 1 ? 'Desde ayer' : `Hace ${dias} días`}</Insignia></p>}
                        {!pendiente && (clienteNoDevolvio(recibo) ? (
                          <>
                            <p className="flex items-start gap-1.5 text-xs font-bold text-sky-800 dark:text-sky-300">
                              <Info className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" /><span>El cliente no lo devolvió · registró {recibo.por} · {antiguedad(recibo.en, hoy).cuando}</span>
                            </p>
                            <p className="text-xs text-card-foreground break-words">Por qué: {recibo.motivo}</p>
                          </>
                        ) : (
                          <p className={`flex items-start gap-1.5 text-xs font-bold ${recibo.diferencia ? 'text-amber-800 dark:text-amber-300' : 'text-emerald-800 dark:text-emerald-300'}`}>
                            {recibo.diferencia ? <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" /> : <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-px" aria-hidden="true" />}
                            <span>Recibió {recibo.por} · {antiguedad(recibo.en, hoy).cuando}</span>
                          </p>
                        ))}
                        {!pendiente && recibo.diferencia && <p className="text-xs text-card-foreground break-words">Qué pasó: {recibo.motivo}</p>}
                      </div>
                      {pendiente && !soloLectura && <Boton variante="secundario" tamano="normal" className="justify-self-end w-32 sm:w-full" onClick={() => setAbierta(f)} aria-label={`Recibir el equipo de la orden ${orden.codigo || 'sin código'}`}>Recibir</Boton>}
                      {!pendiente && esAdmin && botonAnular(f.id, orden.codigo || 'S/C')}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <AvisoCargarAnteriores variante="lista" hayMas={quedanPorCargar} cargando={isLoadingReports} onCargar={onLoadMore} />

      {abierta && <RecibirEquipoModal key={abierta.id} fila={abierta} onRecibir={recibir} onClose={() => setAbierta(null)} />}
      {anulando && (
        <ConfirmModal
          color="blue"
          title="¿Anular esta recepción?"
          dato={anulando.codigo}
          description={`La orden ${anulando.codigo} vuelve a estar por recibir en Almacén. Si ya estaba aprobada en Revisión, sigue aprobada: revísala allí.`}
          confirmLabel="Sí, anular"
          processingLabel="Anulando..."
          onCancel={() => setAnulando(null)}
          onConfirm={anular}
        />
      )}
    </div>
  );
}
