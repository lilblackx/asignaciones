import { useState } from 'react';
import { ChevronDown, UserPlus } from 'lucide-react';
import Menu, { ItemMenu } from './Menu';
import Boton from './Boton';
import { legible } from '../utils/nombreTecnico';

// Asignar técnico desde la fila de una orden sin técnico, sin abrir Editar. Abre la lista de técnicos: primero el del turno sugerido (solo
// instalaciones), luego los activos y al final los inactivos, marcados. Guarda igual que Editar (ver handleAsignarTecnico en App).
// `grande`: el botón y las opciones de 44 px (la tarjeta del celular); sin ella, el tamaño de la tabla.
export default function AsignarTecnico({ ticket, technicians = [], sugerido = null, onAsignar, grande = false }) {
  const [guardando, setGuardando] = useState(false);
  const codigo = ticket.codigo || ticket.id;
  const activos = technicians.filter((t) => t.activo !== false);
  const turno = sugerido ? activos.find((t) => t.name === sugerido) : null;
  const lista = [
    ...(turno ? [{ t: turno, detalle: 'Turno sugerido' }] : []),
    ...activos.filter((t) => t !== turno).map((t) => ({ t })),
    ...technicians.filter((t) => t.activo === false).map((t) => ({ t, detalle: 'Inactivo' })),
  ];
  const elegir = async (nombre) => {
    setGuardando(true);
    try { await onAsignar(ticket, nombre); } finally { setGuardando(false); }
  };
  return (
    <Menu
      etiqueta={`Técnicos para la orden ${codigo}`}
      alinear={grande ? 'izquierda' : 'derecha'}
      ancho={grande ? 260 : 220}
      alto={Math.min(lista.length, 7) * (grande ? 48 : 40) + 16}
      hojaEnMovil={grande}
      className={grande ? 'p-1.5' : 'py-1'}
      boton={({ ref, abierto, alternar }) => (
        <Boton
          ref={ref}
          variante="secundario"
          tamano={grande ? 'normal' : 'compacto'}
          icono={UserPlus}
          onClick={alternar}
          disabled={guardando || lista.length === 0}
          aria-haspopup="menu"
          aria-expanded={abierto}
          aria-label={`Asignar técnico a la orden ${codigo}`}
          title={lista.length === 0 ? 'No hay técnicos registrados' : undefined}
          className="border-dashed"
        >
          {guardando ? 'Asignando...' : 'Asignar'} <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
        </Boton>
      )}
    >
      {lista.map(({ t, detalle }) => (
        <ItemMenu key={t.id || t.name} grande={grande} detalle={detalle} onClick={() => elegir(t.name)}>{legible(t.name)}</ItemMenu>
      ))}
    </Menu>
  );
}
