import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { CheckCircle2, Clock, Link2, Plus, Trash2 } from 'lucide-react';
import Colapsable from './Colapsable';
import { useMostrarAlAparecer } from '../hooks/useMostrarAlAparecer';
import SelectMenu from './SelectMenu';
import Spinner from './Spinner';
import CampoFecha from './CampoFecha';
import CampoHora from './CampoHora';
import CampoBanco from './finanzas/CampoBanco';
import ConfirmarPagoModal from './modals/ConfirmarPagoModal';
import { AREA_TEXTO, CAMPO_FECHA, CAMPO_FORMULARIO, ETIQUETA_CAMPO } from './estilos';
import { SELECTOR } from './finanzas/estilos';
import { MAX_REFERENCIA, MAX_TITULAR } from '../utils/datosPago';
import { stripEmojis } from '../utils/sanitizeInput';
import { montoCalculadora, montoDelCampo, montoParaCampo } from '../utils/montoCalculadora';
import { TIPO_PAGO } from '../utils/pagoEnOrden';
import Aviso from './Aviso';
import Segmentado from './Segmentado';
import ComprobanteCampo from './ComprobanteCampo';
import { comprimirFoto } from '../lib/fotosOrden';
import { noEsImagen } from '../utils/detallesOrden';
import { exigeComprobante } from '../utils/comprobante';
import {
  MAX_PAGOS_MIXTOS, MAX_PAGOS_MIXTOS_ANTES, MONEDA_BS, MONEDA_USD, MONEDAS_CLIENTE, aplicaBancoCliente, clavesDePago, cuentasParaForma, exigeReferencia, exigeTitularCliente, fechaHoraDeMarca, formasDeCliente, notaPagoCompartido, parsePagoCliente,
} from '../utils/pagoCliente';
import { formatoMontoBs, parseMontoBs, textoMonto } from '../utils/cobro';
import Campo from './Campo';
import Boton from './Boton';

// La hora cabe en una sola fila desde 320 px: selectores con menos relleno.
const SELECTOR_HORA = SELECTOR.replace('pl-3 pr-9', 'pl-2.5 pr-7');

const MensajeError = ({ texto }) => <Colapsable>{texto && <p role="alert" className="text-xs text-red-700 dark:text-red-400 font-bold mt-1">{texto}</p>}</Colapsable>;

// 5696 -> "5.696,00"; 5696.5 -> "5.696,50" (el monto se escribe como en una calculadora, ver montoCalculadora).
const montoComoTexto = montoParaCampo;

let contadorDePartes = 0;
// Identifica a cada parte aunque se quite otra: la imagen se reduce en segundo plano y debe volver a la suya.
const nuevaClave = () => { contadorDePartes += 1; return contadorDePartes; };

function parteDesdeInicial(inicial, fallbackMoneda, fallbackMonto) {
  if (inicial) {
    return {
      clave: nuevaClave(),
      comprobante: inicial.comprobante || '',
      foto: null,
      moneda: inicial.moneda || fallbackMoneda,
      forma: inicial.forma || '',
      monto: montoComoTexto(inicial.monto),
      banco: inicial.banco || '',
      titular: inicial.titular || '',
      cuentaEmpresa: inicial.cuentaEmpresa || '',
      referencia: inicial.referencia || '',
      ...fechaHoraDeMarca(inicial.pagadoEn || Date.now()),
    };
  }
  return {
    clave: nuevaClave(),
    comprobante: '',
    foto: null,
    moneda: fallbackMoneda,
    forma: '',
    monto: fallbackMonto,
    banco: '',
    titular: '',
    cuentaEmpresa: '',
    referencia: '',
    ...fechaHoraDeMarca(Date.now()),
  };
}

// El formulario del pago que hace el cliente. Lo usan el técnico (al finalizarse la orden con cobro, o dentro del Pre-finalizar de una instalación) y el ADMIN (para corregir un pago). Valida todo con
// utils/pagoCliente. Soporta pagos simples (1 forma) o pagos mixtos (2 a 4 formas, por ejemplo dólares + bolívares, o dos formas en la misma moneda). Antes de guardar, el técnico ve un resumen de lo que va a registrar y lo confirma (ver ConfirmarPagoModal): así no carga datos de pago erróneos.
//   ticket: { codigo, nombre } de la orden (para el resumen de la confirmación).
//   cobro: { monto, moneda } lo que la oficina cobró (el formulario lo trae escrito) o null (instalaciones).
//   cuentasEmpresa: las formas de pago de la empresa ya normalizadas (para elegir en qué cuenta llegó el pago).
//   valoresIniciales: un pago ya registrado ({ moneda, forma, monto, ... }) o una lista de pagos ([...]) para corregirlo.
//   onGuardar(valor, nota): guarda; devuelve undefined/{ ok } si se guardó, { error, campo } si el servidor rechazó algo, o { repetida: { ticketId, codigo } } si alguna referencia ya está en otra orden.
//   comprobantes: 'obligatorio' (el técnico) u 'opcional' (la oficina) muestran el campo del comprobante en cada parte que no es en efectivo (ver utils/comprobante); onGuardar recibe entonces, como tercer dato,
//   las imágenes elegidas en el orden de las partes. Sin esta opción no se pide.
//   onPagaDespues({ nota, compartidoCon? }): solo el técnico ("el cliente paga después" y "pagó junto con otra orden"); devuelve { ok } o { error }. Sin esta función no aparecen esos botones.
//   otrasOrdenes: [{ id, codigo, nombre }] otras órdenes del mismo cliente, para "pagó junto con otra orden".
//   permitirPagarDespues: false en las instalaciones (el cliente siempre paga de una vez): no hay "el cliente paga después"; "pagó junto con otra orden" sigue saliendo si la referencia ya está en otra orden.
//   notaObligatoria: la nota siempre se exige (el ADMIN al corregir). `guardarTexto`: el texto del botón principal.
//   confirmar: pide confirmar antes de guardar (el técnico; el ADMIN que corrige no).
//   incrustado: el formulario va dentro de otro con su propio botón y su propia confirmación (el Pre-finalizar de una instalación): no lleva botones y, con `ref`, se pide la decisión con `await ref.current.obtener()`, que
//   devuelve { tipo: 'pago', valor, nota } (ya pagó) o { tipo: 'despues', nota, compartidoCon? } o null si falta algo (marca el error). `verificarReferencia(clave) -> { ticketId, codigo } | null` dice si la referencia ya está en otra orden.
export default function FormularioPagoCliente({
  ticket = null, cobro = null, cuentasEmpresa = [], valoresIniciales = null, ocupado = false, onGuardar = null, onPagaDespues = null, otrasOrdenes = [],
  guardarTexto = 'Registrar pago', idPrefijo = 'pc', notaObligatoria = false, permitirPagarDespues = true, notaEtiqueta = 'Nota', incrustado = false, verificarReferencia = null, confirmar = true, ref = null,
  comprobantes = null, corrige = false,
}) {
  // Al corregir un pago de antes con 4 partes se guarda con sus 4 (las reglas lo aceptan al actualizar). Un pago nuevo llega hasta MAX_PAGOS_MIXTOS: si los datos
  // anotados traen más, se muestran todos y al guardar se pide juntarlos (no se pierde ninguno sin avisar).
  const [maxPartes] = useState(() => (corrige && Array.isArray(valoresIniciales) ? Math.min(Math.max(valoresIniciales.length, MAX_PAGOS_MIXTOS), MAX_PAGOS_MIXTOS_ANTES) : MAX_PAGOS_MIXTOS));
  const [partes, setPartes] = useState(() => {
    const lista = Array.isArray(valoresIniciales) ? valoresIniciales : valoresIniciales ? [valoresIniciales] : [];
    if (lista.length > 0) return lista.slice(0, MAX_PAGOS_MIXTOS_ANTES).map((x) => parteDesdeInicial(x, cobro?.moneda || MONEDA_BS, ''));
    return [parteDesdeInicial(null, cobro?.moneda || MONEDA_BS, montoComoTexto(cobro?.monto))];
  });
  const [nota, setNota] = useState('');
  const [hoy] = useState(() => fechaHoraDeMarca(Date.now()).fecha);
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  // "El cliente paga después" abre un campo nuevo (la nota) más abajo: cuando termina de desplegarse, la pantalla baja suave hasta mostrarlo completo con su botón y el cursor queda dentro de la nota.
  const mostrarPagaDespues = useMostrarAlAparecer({ enfocar: `${idPrefijo}-nota-pendiente` });
  const [repetida, setRepetida] = useState(null);
  const [pagaDespues, setPagaDespues] = useState(false);
  const [notaPendiente, setNotaPendiente] = useState('');
  // Elegir "paga después": la nota se pinta ya y recibe el cursor dentro del mismo toque. En el celular, un foco que llega después (al terminar la animación) no abre el teclado.
  const elegirPagaDespues = (abre) => {
    flushSync(() => { setPagaDespues(abre); setError(null); });
    if (abre) document.getElementById(`${idPrefijo}-nota-pendiente`)?.focus({ preventScroll: true });
  };
  const [otraElegida, setOtraElegida] = useState('');
  // Solo incrustado: la otra orden con la que se dijo que pagó junto (se envía al confirmar el Pre-finalizar).
  const [compartidoCon, setCompartidoCon] = useState(null);
  // Lo que el técnico está por registrar, a la espera de su confirmación: { decision (lo que se le muestra), ejecutar (lo que guarda) }.
  const [porConfirmar, setPorConfirmar] = useState(null);

  const esMixto = partes.length > 1;
  const limpiarAvisos = () => { setError(null); setRepetida(null); setCompartidoCon(null); };
  const cambiarParte = (indice, campo, valor) => {
    setPartes((prev) => prev.map((p, i) => (i === indice ? { ...p, [campo]: valor } : p)));
    limpiarAvisos();
  };
  const cambiarMonedaParte = (indice, moneda) => {
    setPartes((prev) => prev.map((p, i) => (i === indice ? { ...p, moneda, forma: formasDeCliente(moneda).includes(p.forma) ? p.forma : '', cuentaEmpresa: '' } : p)));
    limpiarAvisos();
  };
  const elegirFormaParte = (indice, forma) => {
    setPartes((prev) => prev.map((p, i) => (i === indice ? {
      ...p,
      forma,
      banco: aplicaBancoCliente(forma) ? p.banco : '',
      titular: exigeTitularCliente(forma) ? p.titular : '',
      cuentaEmpresa: '',
    } : p)));
    limpiarAvisos();
  };
  const agregarParte = () => {
    if (partes.length >= MAX_PAGOS_MIXTOS) return;
    const ultimaMoneda = partes[partes.length - 1]?.moneda || MONEDA_BS;
    const monedaNueva = partes.length === 1 ? (ultimaMoneda === MONEDA_USD ? MONEDA_BS : MONEDA_USD) : ultimaMoneda;
    setPartes((prev) => [...prev, parteDesdeInicial(null, monedaNueva, '')]);
    limpiarAvisos();
  };
  const quitarParte = (indice) => {
    if (partes.length <= 1) return;
    setPartes((prev) => prev.filter((_, i) => i !== indice));
    limpiarAvisos();
  };

  const textoError = (campo, indice = null) => {
    if (!error || error.campo !== campo) return '';
    if (indice !== null && error.indice !== undefined && error.indice !== indice) return '';
    return error.texto;
  };

  // Avisos en vivo (no bloquean): moneda distinta (o pago mixto en varias monedas) y monto distinto en la misma moneda.
  const monedasEnUso = useMemo(() => [...new Set(partes.map((p) => p.moneda))], [partes]);
  const monedaDistinta = Boolean(cobro) && (monedasEnUso.length > 1 || monedasEnUso[0] !== cobro.moneda);
  const totalesEnVivo = useMemo(() => {
    let usd = 0;
    let bs = 0;
    for (const p of partes) {
      const m = parseMontoBs(montoDelCampo(p.monto));
      if (!m.error && m.valor > 0) {
        if (p.moneda === MONEDA_USD) usd = Math.round((usd + m.valor) * 100) / 100;
        else if (p.moneda === MONEDA_BS) bs = Math.round((bs + m.valor) * 100) / 100;
      }
    }
    return { usd, bs };
  }, [partes]);
  const totalMonedaCobro = cobro?.moneda === MONEDA_USD ? totalesEnVivo.usd : totalesEnVivo.bs;
  const hayMontoEnVivo = partes.every((p) => String(p.monto).trim() !== '');
  const diferencia = Boolean(cobro) && !monedaDistinta && hayMontoEnVivo && Math.abs(totalMonedaCobro - cobro.monto) > 0.005;

  const validar = () => parsePagoCliente({ pagos: partes.map((p) => ({ ...p, tieneFoto: p.foto?.estado === 'lista' })), nota }, { cuentasEmpresa, cobro, pideComprobante: comprobantes === 'obligatorio', maxPartes });

  // Las miniaturas locales se liberan al cambiarlas y al cerrar el formulario.
  const urlsVivas = useRef(new Set());
  const montado = useRef(true);
  useEffect(() => {
    const urls = urlsVivas.current;
    montado.current = true;
    return () => { montado.current = false; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, []);
  const ponerFoto = (clave, foto) => setPartes((prev) => prev.map((p) => (p.clave === clave && (foto === null || foto.estado === 'preparando' || p.foto?.pedido === foto.pedido) ? { ...p, foto } : p)));
  const elegirComprobante = async (clave, archivo) => {
    const pedido = nuevaClave();
    limpiarAvisos();
    ponerFoto(clave, { estado: 'preparando', pedido });
    try {
      if (noEsImagen(archivo)) throw new Error('No se pudo usar: solo se pueden subir imágenes.');
      const blob = await comprimirFoto(archivo);
      if (!montado.current) return;
      const url = URL.createObjectURL(blob);
      urlsVivas.current.add(url);
      ponerFoto(clave, { estado: 'lista', pedido, blob, url });
    } catch (e) {
      console.error('No se pudo preparar el comprobante:', e);
      ponerFoto(clave, { estado: 'error', pedido, mensaje: e?.message?.startsWith('No se pudo') ? e.message : 'No se pudo leer esta imagen. Elige otra.' });
    }
  };
  const fotosElegidas = () => partes.map((p) => (comprobantes && exigeComprobante(p.forma) && p.foto?.estado === 'lista' ? p.foto.blob : null));
  const preparandoFoto = partes.some((p) => p.foto?.estado === 'preparando');
  const mostrarRepetida = (r) => { setRepetida(r); setOtraElegida(String(r.ticketId)); };

  // Guarda el pago ya validado. Devuelve true si quedó guardado.
  const guardarPago = async (valor, nota) => {
    setGuardando(true);
    try {
      const respuesta = await onGuardar(valor, nota, fotosElegidas());
      if (respuesta?.repetida) { mostrarRepetida(respuesta.repetida); return false; }
      if (respuesta?.error) { setError({ texto: respuesta.error, campo: respuesta.campo }); return false; }
      return true;
    } finally {
      setGuardando(false);
    }
  };
  // Guarda "paga después" o "pagó junto con otra orden". Devuelve true si quedó guardado.
  const guardarPendiente = async (datos, campoError) => {
    setGuardando(true);
    try {
      const respuesta = await onPagaDespues(datos);
      if (respuesta?.error) { setError({ texto: respuesta.error, campo: campoError }); return false; }
      return true;
    } finally {
      setGuardando(false);
    }
  };
  // Antes de guardar, el técnico confirma lo que va a registrar; el ADMIN que corrige (confirmar = false) guarda directo.
  const pedirConfirmacion = (decision, ejecutar) => {
    if (!confirmar) return ejecutar();
    setPorConfirmar({ decision, ejecutar });
    return true;
  };
  const aceptarConfirmacion = async () => {
    const { ejecutar } = porConfirmar;
    try {
      await ejecutar();
    } finally {
      setPorConfirmar(null);
    }
  };

  const guardar = async () => {
    if (preparandoFoto) { setError({ texto: 'Espera a que termine de prepararse el comprobante.', campo: 'comprobante' }); return false; }
    const r = validar();
    if (r.error) { setError({ texto: r.error, campo: r.campo, indice: r.indice }); return false; }
    if (notaObligatoria && !nota.trim()) { setError({ texto: 'Escribe la nota.', campo: 'nota' }); return false; }
    const { valor } = r;
    const pagos = Array.isArray(valor.pagos) && valor.pagos.length > 1 ? valor.pagos : null;
    return pedirConfirmacion(
      { tipo: TIPO_PAGO.PAGO, pago: valor.pago, ...(pagos ? { pagos } : {}), nota: valor.nota, compartidoCon: null, monedaDistinta: valor.monedaDistinta, diferencia: valor.diferencia },
      () => guardarPago(valor, nota),
    );
  };

  const notaPendienteLimpia = notaPendiente.trim();
  const confirmarPagaDespues = async () => {
    if (!notaPendienteLimpia) { setError({ texto: 'Escribe la nota: por ejemplo, cuándo va a pagar el cliente.', campo: 'notaPendiente' }); return; }
    pedirConfirmacion(
      { tipo: TIPO_PAGO.DESPUES, pago: null, nota: notaPendienteLimpia, compartidoCon: null, monedaDistinta: false, diferencia: false },
      () => guardarPendiente({ nota: notaPendienteLimpia }, 'notaPendiente'),
    );
  };

  // "Pagó junto con otra orden": la que tiene esa referencia está preseleccionada.
  const candidatas = useMemo(() => {
    const lista = [];
    if (repetida) lista.push({ id: String(repetida.ticketId), codigo: repetida.codigo, etiqueta: `${repetida.codigo || 'Otra orden'} · tiene esa referencia` });
    for (const o of otrasOrdenes) if (!lista.some((c) => c.id === String(o.id))) lista.push({ id: String(o.id), codigo: o.codigo, etiqueta: `${o.codigo || 'S/C'}${o.nombre ? ` · ${o.nombre}` : ''}` });
    return lista;
  }, [repetida, otrasOrdenes]);
  const primeraRef = partes.find((p) => p.referencia?.trim())?.referencia || '';
  const confirmarCompartido = async () => {
    const otra = candidatas.find((c) => c.id === otraElegida);
    if (!otra) { setError({ texto: 'Elige la otra orden.', campo: 'otraOrden' }); return; }
    const elegida = { id: otra.id, codigo: otra.codigo };
    // Dentro del Pre-finalizar no se guarda ahora: queda elegida y se envía con el resto al confirmar.
    if (incrustado) { setCompartidoCon(elegida); setRepetida(null); setError(null); return; }
    const notaComp = notaPagoCompartido(otra, primeraRef);
    pedirConfirmacion(
      { tipo: TIPO_PAGO.JUNTO, pago: null, nota: notaComp, compartidoCon: elegida, monedaDistinta: false, diferencia: false },
      () => guardarPendiente({ nota: notaComp, compartidoCon: elegida }, 'otraOrden'),
    );
  };

  // Incrustado: el contenedor pide la decisión al confirmar. Devuelve null si falta algo.
  useImperativeHandle(ref, () => ({
    obtener: async () => {
      if (pagaDespues && permitirPagarDespues) {
        if (!notaPendienteLimpia) { setError({ texto: 'Escribe la nota: por ejemplo, cuándo va a pagar el cliente.', campo: 'notaPendiente' }); return null; }
        return { tipo: 'despues', nota: notaPendienteLimpia };
      }
      if (compartidoCon) return { tipo: 'despues', nota: notaPagoCompartido(compartidoCon, primeraRef), compartidoCon };
      const r = validar();
      if (r.error) { setError({ texto: r.error, campo: r.campo, indice: r.indice }); return null; }
      if (verificarReferencia) {
        for (const clave of clavesDePago(r.valor)) {
          const ajena = await verificarReferencia(clave);
          if (ajena) { mostrarRepetida(ajena); return null; }
        }
      }
      return { tipo: 'pago', valor: r.valor, nota };
    },
  }));

  const bloqueado = ocupado || guardando;
  const id = (campo) => `${idPrefijo}-${campo}`;
  const resumenMixtoTexto = [
    totalesEnVivo.usd > 0 && textoMonto(formatoMontoBs(totalesEnVivo.usd), MONEDA_USD),
    totalesEnVivo.bs > 0 && textoMonto(formatoMontoBs(totalesEnVivo.bs), MONEDA_BS),
  ].filter(Boolean).join(' + ');

  const areaPaga = (
    <Campo id={id('nota-pendiente')} etiqueta="¿Cuándo o cómo va a pagar?" requisito="obligatorio" className="rounded-lg border border-border p-3">
      <textarea id={id('nota-pendiente')} value={notaPendiente} onChange={(e) => { setNotaPendiente(stripEmojis(e.target.value)); setError(null); }} maxLength={300} rows={2} placeholder="Ej. Paga el viernes por pago móvil" className={AREA_TEXTO} />
      <MensajeError texto={textoError('notaPendiente')} />
      <p className="text-xs text-muted-foreground">Queda anotado en la orden y en el cobro, y ya no tienes que hacer nada más con este pago.</p>
    </Campo>
  );

  return (
    <div className="space-y-4">
      {incrustado && permitirPagarDespues && (
        <div role="group" aria-label="¿El cliente ya pagó?" className="flex gap-2">
          {[[false, 'El cliente ya pagó'], [true, 'Paga después']].map(([valor, etiqueta]) => (
            <button key={String(valor)} type="button" aria-pressed={pagaDespues === valor} onClick={() => { limpiarAvisos(); elegirPagaDespues(valor); }}
              className={`flex-1 h-11 rounded-lg text-sm font-bold border transition-colors ${pagaDespues === valor ? 'bg-red-600 border-red-600 text-white' : 'bg-card dark:bg-background border-input text-foreground hover:border-muted-foreground'}`}
            >{etiqueta}</button>
          ))}
        </div>
      )}

      {incrustado && pagaDespues && permitirPagarDespues ? areaPaga : (
        <>
          <div className="space-y-4">
            {partes.map((parte, indice) => {
              const cuentas = cuentasParaForma(cuentasEmpresa, parte.forma);
              const sufijo = indice === 0 ? '' : `-${indice + 1}`;
              const idP = (campo) => `${idPrefijo}-${campo}${sufijo}`;
              const contenidoParte = (
                <div className="space-y-4">
                  {esMixto && (
                    <div className="flex items-center justify-between gap-2 pb-1 border-b border-border">
                      <span className="text-xs font-black text-foreground">Pago {indice + 1}</span>
                      <button
                        type="button"
                        onClick={() => quitarParte(indice)}
                        disabled={bloqueado}
                        aria-label={`Quitar pago ${indice + 1}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-boton text-xs font-bold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" /> Quitar
                      </button>
                    </div>
                  )}

                  <div>
                    <p className={ETIQUETA_CAMPO}>Moneda del pago</p>
                    <Segmentado llena grande className="mt-1" ariaLabel={`Moneda del pago ${esMixto ? indice + 1 : ''}`.trim()} opciones={MONEDAS_CLIENTE.map((m) => ({ id: m.id, etiqueta: esMixto || incrustado ? m.nombre.replace(/\s*\(.*\)$/, '') : m.nombre }))} valor={parte.moneda} onCambiar={(m) => cambiarMonedaParte(indice, m)} />
                    <MensajeError texto={textoError('moneda', indice)} />
                    {!esMixto && <Colapsable>{monedaDistinta && <p className="text-xs text-amber-800 dark:text-amber-300 font-bold mt-1">El cobro es en {cobro.moneda === MONEDA_USD ? 'dólares' : 'bolívares'} y el cliente pagó en otra moneda: se guarda tal cual y quedará marcado.</p>}</Colapsable>}
                  </div>

                  <Campo id={idP('forma')} etiqueta="Forma de pago">
                    <div className="mt-1">
                      <SelectMenu id={idP('forma')} ariaLabel="Forma de pago" className={SELECTOR} value={parte.forma} onChange={(v) => elegirFormaParte(indice, v)} items={[{ value: '', label: 'Elige la forma de pago' }, ...formasDeCliente(parte.moneda).map((f) => ({ value: f, label: f }))]} />
                    </div>
                    <MensajeError texto={textoError('forma', indice)} />
                  </Campo>

                  <Colapsable>{parte.forma && cuentas.length > 0 && (
                    <Campo id={idP('cuenta')} etiqueta="Cuenta de la empresa donde llegó el pago">
                      <div className="mt-1">
                        <SelectMenu id={idP('cuenta')} ariaLabel="Cuenta de la empresa donde llegó el pago" className={SELECTOR} value={parte.cuentaEmpresa} onChange={(v) => cambiarParte(indice, 'cuentaEmpresa', v)} items={[{ value: '', label: 'Elige la cuenta' }, ...cuentas.map((c) => ({ value: c, label: c }))]} />
                      </div>
                      <MensajeError texto={textoError('cuentaEmpresa', indice)} />
                    </Campo>
                  )}</Colapsable>

                  <Colapsable>{parte.forma && aplicaBancoCliente(parte.forma) && (
                    <CampoBanco key={`${indice}-${parte.forma === 'Zelle' ? 'eeuu' : 'venezuela'}`} id={idP('banco')} forma={parte.forma} value={parte.banco} onChange={(v) => cambiarParte(indice, 'banco', v)} opcional={!['Pago móvil', 'Transferencia'].includes(parte.forma)} error={textoError('banco', indice)} />
                  )}</Colapsable>

                  <Colapsable>{exigeTitularCliente(parte.forma) && (
                    <Campo id={idP('titular')} etiqueta="Titular de la cuenta Zelle">
                      <input id={idP('titular')} value={parte.titular} onChange={(e) => cambiarParte(indice, 'titular', stripEmojis(e.target.value))} maxLength={MAX_TITULAR} autoComplete="off" placeholder="Nombre de quien hizo el Zelle" aria-invalid={Boolean(textoError('titular', indice))} className={`${CAMPO_FORMULARIO} mt-1`} />
                      <MensajeError texto={textoError('titular', indice)} />
                    </Campo>
                  )}</Colapsable>

                  <Colapsable>{parte.forma && exigeReferencia(parte.forma) && (
                    <Campo id={idP('referencia')} etiqueta="Referencia">
                      <input id={idP('referencia')} value={parte.referencia} onChange={(e) => cambiarParte(indice, 'referencia', stripEmojis(e.target.value))} maxLength={MAX_REFERENCIA} autoComplete="off" inputMode="text" aria-invalid={Boolean(textoError('referencia', indice))} className={`${CAMPO_FORMULARIO} mt-1`} />
                      <MensajeError texto={textoError('referencia', indice)} />
                    </Campo>
                  )}</Colapsable>

                  <Campo id={idP('monto')} etiqueta={<>Monto pagado ({parte.moneda === MONEDA_USD ? '$' : 'Bs'})</>}>
                    <input id={idP('monto')} value={parte.monto} onFocus={(e) => e.target.select()} onChange={(e) => cambiarParte(indice, 'monto', montoCalculadora(e.target.value))} inputMode="numeric" autoComplete="off" placeholder="0,00" aria-invalid={Boolean(textoError('monto', indice))} aria-describedby={indice === 0 ? id('monto-ayuda') : undefined} className={`${CAMPO_FORMULARIO} mt-1 text-right text-lg font-black tabular-nums`} />
                    {indice === 0 && (
                      <p id={id('monto-ayuda')} className="text-xs text-muted-foreground mt-1">Escribe solo los números, sin puntos ni comas: se llenan de derecha a izquierda y los dos últimos son los decimales. Ejemplo: 569600 se ve 5.696,00.</p>
                    )}
                    <MensajeError texto={textoError('monto', indice)} />
                    {!esMixto && <Colapsable>{diferencia && <p className="text-xs text-amber-800 dark:text-amber-300 font-bold mt-1">El monto es distinto al cobro: escribe en la nota por qué.</p>}</Colapsable>}
                  </Campo>

                  <Colapsable>{comprobantes && exigeComprobante(parte.forma) && (
                    <div>
                      <ComprobanteCampo
                        id={idP('comprobante')}
                        ticketId={ticket?.ticketId || ticket?.id}
                        foto={parte.foto}
                        guardado={parte.comprobante}
                        obligatorio={comprobantes === 'obligatorio'}
                        bloqueado={bloqueado}
                        onElegir={(archivo) => elegirComprobante(parte.clave, archivo)}
                        onQuitar={() => ponerFoto(parte.clave, null)}
                      />
                      <MensajeError texto={textoError('comprobante', indice)} />
                    </div>
                  )}</Colapsable>

                  <div className="grid grid-cols-1 gap-3">
                    <Campo id={idP('fecha')} etiqueta="Fecha" className="min-w-0">
                      <div className="mt-1"><CampoFecha id={idP('fecha')} ariaLabel="Fecha del pago" valor={parte.fecha} max={hoy} onChange={(v) => cambiarParte(indice, 'fecha', v)} grande clase={CAMPO_FECHA} /></div>
                    </Campo>
                    <Campo id={idP('hora')} etiqueta="Hora" className="min-w-0">
                      <div className="mt-1"><CampoHora id={idP('hora')} ariaLabel="Hora del pago" valor={parte.hora} onChange={(v) => cambiarParte(indice, 'hora', v)} claseSelector={SELECTOR_HORA} /></div>
                    </Campo>
                  </div>
                  <MensajeError texto={textoError('fecha', indice)} />
                </div>
              );

              return esMixto ? (
                <div key={indice} className="rounded-campo border border-border bg-secondary/30 px-2 py-3">
                  {contenidoParte}
                </div>
              ) : (
                <div key={indice}>{contenidoParte}</div>
              );
            })}
          </div>

          {partes.length < MAX_PAGOS_MIXTOS && (
            <Boton variante="secundario" tamano="normal" className="w-full h-11" type="button" onClick={agregarParte} disabled={bloqueado}>
              <Plus className="w-4 h-4" aria-hidden="true" /> Agregar otra forma de pago (pago mixto)
            </Boton>
          )}

          {esMixto && (
            <div className="rounded-campo border border-border bg-muted/50 px-3 py-2.5 space-y-1">
              <p className={ETIQUETA_CAMPO}>Resumen del pago mixto ({partes.length} formas)</p>
              <p className="text-base font-black text-foreground tabular-nums">{resumenMixtoTexto || '0,00'}</p>
              {monedaDistinta && <p className="text-xs text-amber-800 dark:text-amber-300 font-bold">Pago mixto en distinta moneda que el cobro ({cobro.moneda === MONEDA_USD ? 'dólares' : 'bolívares'}): se guarda tal cual y quedará marcado.</p>}
              {diferencia && <p className="text-xs text-amber-800 dark:text-amber-300 font-bold">La suma ({textoMonto(formatoMontoBs(totalMonedaCobro), cobro.moneda)}) es distinta al cobro: escribe en la nota por qué.</p>}
            </div>
          )}

          <Campo id={id('nota')} etiqueta={<>{notaEtiqueta} {!diferencia && !notaObligatoria && <span className="font-normal">(opcional)</span>}</>}>
            <textarea id={id('nota')} value={nota} onChange={(e) => { setNota(stripEmojis(e.target.value)); limpiarAvisos(); }} maxLength={300} rows={2} placeholder={notaObligatoria ? undefined : 'Ej. El cliente me pagó en efectivo'} className={`${AREA_TEXTO} mt-1`} />
            <MensajeError texto={textoError('nota')} />
          </Campo>
        </>
      )}

      {repetida && (
        <Aviso nivel="error" role="alert" titulo={<>Esa referencia ya está registrada en la orden {repetida.codigo || 'de otra orden'}. No se puede usar de nuevo.</>}>
          <p>Si te equivocaste al escribirla, corrígela. Si el cliente pagó varias órdenes con un solo pago, usa "Pagó junto con otra orden".</p>
          {(onPagaDespues || incrustado) && candidatas.length > 0 && (
            <div className="space-y-2 pt-1">
              <SelectMenu id={id('otra')} ariaLabel="Otra orden" className={SELECTOR} value={otraElegida} onChange={(v) => { setOtraElegida(v); setError(null); }} items={[{ value: '', label: 'Elige la otra orden' }, ...candidatas.map((c) => ({ value: c.id, label: c.etiqueta }))]} />
              <MensajeError texto={textoError('otraOrden')} />
              <Boton variante="secundario" tamano="normal" className="w-full" type="button" onClick={confirmarCompartido} disabled={bloqueado}>
                {guardando ? <Spinner /> : <Link2 className="w-4 h-4" aria-hidden="true" />} Pagó junto con otra orden
              </Boton>
            </div>
          )}
        </Aviso>
      )}

      {compartidoCon && (
        <Aviso nivel="exito" titulo={<>Pagó junto con la orden {compartidoCon.codigo || 'elegida'}.</>}>Al confirmar, queda anotado en la orden. Si te equivocaste, cambia cualquier dato del pago para volver a elegir.</Aviso>
      )}

      {!incrustado && (
        <div className="space-y-2 pt-1">
          <Boton variante="exito" tamano="grande" type="button" onClick={guardar} disabled={bloqueado} className="w-full h-12 font-black">
            {guardando ? <Spinner /> : <CheckCircle2 className="w-5 h-5" aria-hidden="true" />} {guardarTexto}
          </Boton>

          {onPagaDespues && permitirPagarDespues && (
            <>
              <Boton variante="secundario" tamano="normal" className="w-full h-11" type="button" onClick={() => elegirPagaDespues(!pagaDespues)} aria-expanded={pagaDespues} disabled={bloqueado}>
                <Clock className="w-4 h-4" aria-hidden="true" /> El cliente paga después
              </Boton>
              <Colapsable>{pagaDespues && (
                <div ref={mostrarPagaDespues} className="space-y-2">
                  {areaPaga}
                  <Boton variante="secundario" tamano="normal" className="w-full h-11" type="button" onClick={confirmarPagaDespues} disabled={bloqueado}>
                    {guardando ? <Spinner /> : null} Confirmar: el cliente paga después
                  </Boton>
                </div>
              )}</Colapsable>
            </>
          )}
        </div>
      )}

      {porConfirmar && (
        <ConfirmarPagoModal ticket={ticket} decision={porConfirmar.decision} cobro={cobro} comprobantes={porConfirmar.decision.tipo === TIPO_PAGO.PAGO ? fotosElegidas().map((b, i) => (b ? partes[i].foto.url : '')) : []} isSubmitting={guardando} onCancel={() => setPorConfirmar(null)} onConfirm={aceptarConfirmacion} />
      )}
    </div>
  );
}
