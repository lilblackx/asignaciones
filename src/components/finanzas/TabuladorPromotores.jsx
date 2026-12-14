import { useState } from 'react';
import Spinner from '../Spinner';
import Cargando from '../Cargando';
import Boton from '../Boton';
import Aviso from '../Aviso';
import { CAMPO, TARJETA, TEXTO_SUAVE, TITULO_SECCION } from './estilos';
import { stripEmojis } from '../../utils/sanitizeInput';
import { leerPrecioPromotor } from '../../utils/ventasPorPlan';

// "Pago a promotores" dentro del Tabulador: por cada plan, cuánto se le paga al promotor por una instalación y por una reconexión, en dólares.
// Vacío = sin precio (esas ventas se cuentan pero no suman). Es aparte de lo que se le paga a los técnicos.
// Un plan que ya no está en el tabulador de planes pero tiene precio guardado sigue en la lista, para no perderlo al guardar.
const enTexto = (valor) => (valor === undefined || valor === null ? '' : String(valor).replace('.', ','));
const TIPOS = [['instalacion', 'Instalación'], ['reconexion', 'Reconexión']];

function filasDe(planes, precios) {
  const items = precios?.items || [];
  const deCatalogo = planes.map((p) => {
    const item = items.find((i) => i.planId === p.id) || items.find((i) => String(i.nombre || '').trim().toLowerCase() === String(p.nombre).trim().toLowerCase());
    return { planId: p.id, nombre: p.nombre, viejo: false, instalacion: enTexto(item?.instalacion), reconexion: enTexto(item?.reconexion) };
  });
  const usados = new Set(deCatalogo.map((f) => f.planId));
  const nombres = new Set(deCatalogo.map((f) => f.nombre.trim().toLowerCase()));
  const viejos = items
    .filter((i) => !usados.has(i.planId) && !nombres.has(String(i.nombre || '').trim().toLowerCase()))
    .map((i) => ({ planId: i.planId, nombre: i.nombre, viejo: true, instalacion: enTexto(i.instalacion), reconexion: enTexto(i.reconexion) }));
  return [...deCatalogo, ...viejos];
}

function Formulario({ planes, precios, ocupado, onGuardar }) {
  const [inicial] = useState(() => filasDe(planes, precios));
  const [filas, setFilas] = useState(inicial);
  const [errores, setErrores] = useState({});
  const cambiado = filas.some((f, i) => f.instalacion !== inicial[i].instalacion || f.reconexion !== inicial[i].reconexion);

  const cambiar = (i, campo, valor) => {
    setFilas(filas.map((f, j) => (j === i ? { ...f, [campo]: stripEmojis(valor) } : f)));
    setErrores({ ...errores, [`${i}-${campo}`]: '' });
  };

  const guardar = () => {
    const nuevos = {};
    const leidas = filas.map((f, i) => {
      const fila = { planId: f.planId, nombre: f.nombre };
      for (const [campo] of TIPOS) {
        const r = leerPrecioPromotor(f[campo]);
        if (r.error) nuevos[`${i}-${campo}`] = r.error; else fila[campo] = r.valor;
      }
      return fila;
    });
    setErrores(nuevos);
    if (Object.keys(nuevos).length === 0) onGuardar(leidas);
  };

  return (
    <section aria-label="Pago a promotores" className="max-w-4xl space-y-4">
      <div>
        <h2 className={TITULO_SECCION}>Pago a promotores</h2>
        <p className={`${TEXTO_SUAVE} mt-1`}>Lo que se le paga al promotor por cada instalación y cada reconexión instalada de ese plan, en dólares. Vacío: ese plan no tiene precio y sus ventas no suman. Es aparte de lo que se le paga a los técnicos.</p>
      </div>

      {filas.length === 0 ? (
        <Aviso nivel="info" compact>Todavía no hay planes. Los planes los carga ventas o un administrador (botón Planes, en Instalaciones).</Aviso>
      ) : (
        <ul className={`${TARJETA} px-4 divide-y divide-border`}>
          <li aria-hidden="true" className="hidden sm:grid grid-cols-[1fr_10rem_10rem] gap-x-4 pt-2.5 pb-1 text-etiqueta font-bold text-muted-foreground">
            <span>Plan</span><span className="text-right">Instalación</span><span className="text-right">Reconexión</span>
          </li>
          {filas.map((f, i) => (
            <li key={f.planId || f.nombre} className="py-2.5 grid grid-cols-2 sm:grid-cols-[1fr_10rem_10rem] items-start gap-x-4 gap-y-1.5">
              <p className="col-span-2 sm:col-span-1 sm:self-center text-sm font-bold text-foreground break-words">
                {f.nombre}{f.viejo && <span className="font-normal text-muted-foreground"> (ya no está en los planes)</span>}
              </p>
              {TIPOS.map(([campo, etiqueta]) => (
                <div key={campo} className="min-w-0">
                  <label htmlFor={`promotor-${i}-${campo}`} className="sm:sr-only text-etiqueta font-bold text-muted-foreground">{etiqueta}</label>
                  <div className="relative">
                    <input
                      id={`promotor-${i}-${campo}`}
                      value={f[campo]}
                      onChange={(e) => cambiar(i, campo, e.target.value)}
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="Sin precio"
                      aria-label={`${etiqueta}, ${f.nombre}`}
                      aria-invalid={!!errores[`${i}-${campo}`]}
                      className={`${CAMPO} pr-9 text-sm font-bold text-right tabular-nums placeholder:font-normal`}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-base font-bold text-muted-foreground pointer-events-none">$</span>
                  </div>
                  {errores[`${i}-${campo}`] && <p role="alert" className="text-xs font-bold text-red-700 dark:text-red-400 mt-1">{errores[`${i}-${campo}`]}</p>}
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <Boton variante="principal" tamano="grande" className="min-w-[10rem]" type="button" onClick={guardar} disabled={ocupado || !cambiado}>
          {ocupado && <Spinner />}Guardar pago a promotores
        </Boton>
        <span className="text-sm font-bold text-muted-foreground">{cambiado ? 'Hay cambios sin guardar' : 'Precios al día'}</span>
      </div>
    </section>
  );
}

// `planes`: el tabulador de planes (usePlanes); `precios`: tarifasPago/promotores (usePreciosPromotores). El formulario se vuelve a armar cuando cambia lo guardado.
export default function TabuladorPromotores({ planes, planesCargados, precios, ocupado, onGuardar }) {
  if (!planesCargados || !precios) return <Cargando />;
  return <Formulario key={`${JSON.stringify(precios.items || [])}|${planes.map((p) => p.id).join(',')}`} planes={planes} precios={precios} ocupado={ocupado} onGuardar={onGuardar} />;
}
