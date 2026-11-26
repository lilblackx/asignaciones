import { useMemo, useState } from 'react';
import { Search, SearchX } from 'lucide-react';
import Segmentado from '../Segmentado';
import { legible } from '../../utils/nombreTecnico';
import BotonLimpiarBusqueda from '../BotonLimpiarBusqueda';
import Boton from '../Boton';
import SelectMenu from '../SelectMenu';
import PagoRegistradoModal from '../modals/PagoRegistradoModal';
import { BUSCADOR } from '../estilos';
import { SELECTOR, TARJETA, TEXTO_SUAVE, TITULO_SECCION } from './estilos';
import { etiquetaRango } from '../../utils/periodoReporte';
import { formatoMontoBs, textoMonto } from '../../utils/cobro';
import EstadoVacio from '../EstadoVacio';
import Cargando from '../Cargando';
import {
  CLASE_PAGO_FINANZAS, ETIQUETA_PAGO_FINANZAS, FILTROS_TIPO_PAGO, cifrasPagosClientes, filtrarPagosClientes, pagosClientesDelPeriodo, partesDePago, resumenPorForma, textoPago, tipoPagoFinanzas,
} from '../../utils/pagoCliente';

const fechaHora = (ms) => (ms ? new Date(Number(ms)).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' }) : '-');
const monto = (m, moneda) => textoMonto(formatoMontoBs(Number(m) || 0), moneda);

// El historial de pagos de Finanzas: lo que los clientes pagaron por las instalaciones y los cambios de equipo cuando el técnico registraba el pago, con todos sus datos (forma, banco, titular,
// referencia, cuenta de la empresa, monto). Solo lectura. Desde que los cobros pasaron a Administración ya no se registran pagos nuevos. El período y el técnico son los de la barra de arriba de Finanzas.
//   pagos: los leídos del período (usePagosFinanzas); solo salen los que traen datos del pago (los "paga después" pendientes pasaron a los cobros).
export default function HistorialPagosClientes({ pagos, rango, tecnico, cargado, error }) {
  const [tipo, setTipo] = useState('');
  const [forma, setForma] = useState('');
  const [moneda, setMoneda] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [abierto, setAbierto] = useState(null);

  const delPeriodo = useMemo(() => pagosClientesDelPeriodo(pagos.filter((p) => partesDePago(p).length > 0), rango, { tecnico }), [pagos, rango, tecnico]);
  const visibles = useMemo(() => filtrarPagosClientes(delPeriodo, { tipo, forma, moneda, busqueda }), [delPeriodo, tipo, forma, moneda, busqueda]);
  const formas = useMemo(() => [...new Set(delPeriodo.flatMap((p) => partesDePago(p).map((x) => x.forma)).filter(Boolean))].sort(), [delPeriodo]);
  const porForma = useMemo(() => resumenPorForma(visibles), [visibles]);
  const pagoAbierto = abierto ? delPeriodo.find((p) => p.id === abierto) || null : null;

  if (error && !cargado) return <p role="alert" className="text-base text-red-700 dark:text-red-400 text-center py-10">No se pudieron leer los pagos de los clientes. Recarga la página e intenta de nuevo.</p>;
  if (!cargado) return <Cargando texto="Cargando los pagos..." />;

  const estadoChip = () => <span className={`inline-block whitespace-nowrap text-etiqueta leading-tight font-black px-2 py-0.5 rounded ${CLASE_PAGO_FINANZAS}`}>{ETIQUETA_PAGO_FINANZAS}</span>;
  const detalle = (p) => {
    const partes = partesDePago(p);
    if (partes.length > 1) return partes.map((x, i) => <span key={i} className="block">{i + 1}. {textoPago(x)}</span>);
    return partes.length === 1 ? textoPago(p) : p.compartidoCon ? `Pagó junto con ${p.compartidoCon.codigo}` : p.cobro ? `Debe ${monto(p.cobro.monto, p.cobro.moneda)}` : 'Sin pago';
  };
  const datosExtra = (p) => partesDePago(p).flatMap((x, i, partes) => [x.titular && `Titular: ${x.titular}`, x.cuentaEmpresa && `Llegó a: ${x.cuentaEmpresa}`].filter(Boolean).map((t) => (partes.length > 1 ? `Pago ${i + 1} · ${t}` : t)));

  return (
    <div className="space-y-5">
      {/* Dos por fila en el celular: la cifra de bolívares no cabe en cuatro columnas. */}
      <section aria-label="Resumen" className="grid grid-cols-2 lg:grid-cols-3 gap-2">
        {cifrasPagosClientes(visibles).map(({ etiqueta, valor, detalle }) => (
          <div key={etiqueta} className={`${TARJETA} p-3 min-w-0`}>
            <p className="text-xl sm:text-2xl font-black tabular-nums leading-none break-words text-foreground">{valor}</p>
            <p className="mt-1 text-xs font-bold text-foreground">{etiqueta}</p>
            {detalle && <p className="text-xs text-muted-foreground break-words">{detalle}</p>}
          </div>
        ))}
      </section>

      <h2 className={TITULO_SECCION}>Pagos registrados · {etiquetaRango(rango)}</h2>
      <p className={TEXTO_SUAVE}>Lo que el cliente pagó por cada instalación y cada cambio de equipo, tal como lo registró el técnico.</p>

      {porForma.length > 0 && (
        <ul aria-label="Por forma de pago" className={`${TARJETA} px-4 divide-y divide-border`}>
          {porForma.map((f) => (
            <li key={f.forma} className="py-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="font-bold text-sm">{f.forma} <span className="font-normal text-muted-foreground">· {f.cantidad} {f.cantidad === 1 ? 'pago' : 'pagos'}</span></span>
              <span className="text-sm font-bold tabular-nums">{[f.USD > 0 && monto(f.USD, 'USD'), f.BS > 0 && monto(f.BS, 'BS')].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="relative basis-full lg:basis-auto lg:flex-1 lg:min-w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input type="search" aria-label="Buscar por código, cliente, cédula, técnico o referencia" placeholder="Código, cliente, cédula o referencia" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className={BUSCADOR} />
          <BotonLimpiarBusqueda valor={busqueda} onLimpiar={() => setBusqueda('')} />
        </div>
        <Segmentado compacto ajustar ariaLabel="Tipo de orden" opciones={FILTROS_TIPO_PAGO.map(({ valor, etiqueta }) => ({ id: valor, etiqueta }))} valor={tipo} onCambiar={setTipo} />
        <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex">
          <SelectMenu ariaLabel="Forma de pago" className={SELECTOR} value={forma} onChange={setForma} items={[{ value: '', label: 'Todas las formas' }, ...formas.map((f) => ({ value: f, label: f }))]} />
          <SelectMenu ariaLabel="Moneda" className={SELECTOR} value={moneda} onChange={setMoneda} items={[{ value: '', label: 'Bs y $' }, { value: 'BS', label: 'Bolívares (Bs)' }, { value: 'USD', label: 'Dólares ($)' }]} />
        </div>
      </div>

      <p className={TEXTO_SUAVE} aria-live="polite">{visibles.length} {visibles.length === 1 ? 'pago' : 'pagos'}</p>

      {visibles.length === 0 ? (
        delPeriodo.length
          ? <EstadoVacio icono={SearchX} titulo="Ningún pago coincide">Prueba quitar algún filtro o cambiar lo que buscas.</EstadoVacio>
          : <EstadoVacio titulo="Ningún pago registrado en este periodo">Aquí van los de instalaciones y cambios de equipo. Amplía el rango de fechas para ver anteriores.</EstadoVacio>
      ) : (
        <>
          {/* Celular y tablet: una tarjeta por pago. */}
          <ul className="lg:hidden flex flex-col gap-2">
            {visibles.map((p) => (
              <li key={p.id} className={`${TARJETA} p-3 space-y-2`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-black text-sm">{p.codigo || 'S/C'} <span className="font-bold">· {p.nombre}</span></p>
                    <p className="text-xs text-muted-foreground">{tipoPagoFinanzas(p)} · {legible(p.tecnico)} · {fechaHora(p.pago?.pagadoEn || p.creadoEn)}</p>
                  </div>
                  {estadoChip()}
                </div>
                <p className="text-sm font-bold break-words">{detalle(p)}</p>
                {datosExtra(p).map((l) => <p key={l} className="text-xs text-card-foreground break-words">{l}</p>)}
                {p.nota && <p className="text-xs text-card-foreground break-words">Nota del técnico: {p.nota}</p>}
                <Boton variante="secundario" tamano="grande" className="w-full" onClick={() => setAbierto(p.id)}>Ver todos los datos</Boton>
              </li>
            ))}
          </ul>

          {/* Escritorio: tabla. */}
          <div className={`${TARJETA} hidden lg:block overflow-x-auto`}>
            <table className="w-full text-sm text-left">
              <thead className="bg-secondary text-etiqueta text-muted-foreground">
                <tr>{['Pagado el', 'Código', 'Cliente', 'Técnico', 'Tipo', 'Pago', 'Titular y cuenta', 'Estado', ''].map((c, i) => <th key={`${c}${i}`} scope="col" className="px-3 py-2.5 font-bold">{c}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibles.map((p) => (
                  <tr key={p.id} className="align-top hover:bg-secondary">
                    <td className="px-3 py-2.5 min-w-[6.5rem]">{fechaHora(p.pago?.pagadoEn || p.creadoEn)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap font-bold">{p.codigo || 'S/C'}</td>
                    <td className="px-3 py-2.5 min-w-[8rem]">{p.nombre}</td>
                    <td className="px-3 py-2.5 min-w-[7rem]">{legible(p.tecnico)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{tipoPagoFinanzas(p)}</td>
                    <td className="px-3 py-2.5 min-w-[12rem] font-bold break-words">{detalle(p)}</td>
                    <td className="px-3 py-2.5 min-w-[10rem] text-xs text-card-foreground break-words">{datosExtra(p).map((l) => <span key={l} className="block">{l}</span>)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{estadoChip()}</td>
                    <td className="px-3 py-2.5"><Boton variante="secundario" tamano="compacto" onClick={() => setAbierto(p.id)}>Ver</Boton></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {pagoAbierto && <PagoRegistradoModal key={pagoAbierto.id} pago={pagoAbierto} onClose={() => setAbierto(null)} />}
    </div>
  );
}
