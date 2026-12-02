import { Radio } from 'lucide-react';
import BotonCopiar, { BotonCopiarDato } from '../BotonCopiar';
import { useCopiado } from '../../hooks/useCopiado';
import { calidadValor, textoDbm, textoValorConCalidad, textoValoresCliente } from '../../utils/valoresCliente';
import Dato from '../Dato';
import Seccion from '../Seccion';

function Fila({ id, etiqueta, valor, copiado, onCopiar }) {
  const calidad = calidadValor(valor);
  return (
    <Dato
      fila
      mono
      etiqueta={etiqueta}
      accion={(
        <BotonCopiarDato
          copiado={copiado === id}
          onClick={() => onCopiar(id, textoValorConCalidad(valor), `${etiqueta} copiado.`)}
          etiqueta={`Copiar ${etiqueta}`}
          titulo={`Copiar ${etiqueta}`}
        />
      )}
    >
      {textoDbm(valor)}
      {calidad && <span className={`ml-2 font-sans text-xs ${calidad.clase}`}>{calidad.texto}</span>}
    </Dato>
  );
}

// Valores de señal del cliente que guardó la oficina al aprobar la orden, con el mismo aspecto que las tarjetas de
// formas de pago: cada valor con su calidad (Bueno / Regular / Crítico) y su botón de copiar, y "Copiar todo".
// `onCopy(texto, mensaje)` hace la copia (devuelve si pudo) y avisa con el toast.
export default function ValoresClienteTarjeta({ valores, onCopy }) {
  const { copiado, copiar } = useCopiado(onCopy);
  return (
    <Seccion
      variante="tarjeta"
      icono={Radio}
      titulo="Valores del cliente"
      acciones={(
        <BotonCopiar
          copiado={copiado === 'todo'}
          onClick={() => copiar('todo', textoValoresCliente(valores), 'Valores del cliente copiados.')}
          etiqueta="Copiar todos los valores del cliente"
          className="shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-campo text-etiqueta font-bold"
          tono="bg-zinc-800 text-white hover:bg-zinc-700"
          iconoClase="w-3 h-3"
        >
          Copiar todo
        </BotonCopiar>
      )}
    >
      <Fila id="olt" etiqueta="OLT Rx · Potencia (1310 nm)" valor={valores.olt1310Dbm} copiado={copiado} onCopiar={copiar} />
      <Fila id="onu" etiqueta="ONU Rx · Señal (1490 nm)" valor={valores.onu1490Dbm} copiado={copiado} onCopiar={copiar} />
      <p className="mt-2 text-etiqueta text-muted-foreground">Medidos por la oficina al revisar la orden.</p>
    </Seccion>
  );
}
