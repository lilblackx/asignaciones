import { EllipsisVertical, MoreHorizontal } from 'lucide-react';
import Menu, { ItemMenu } from './Menu';
import BotonIcono from './BotonIcono';

// Menú de acciones secundarias de una fila (usa el Menu de la app: flota fuera de la tabla y no lo recorta su desborde).
// `grande`: el botón y las opciones miden 44 px (la tarjeta de la orden en celular); sin ella, el tamaño chico de la tabla. El botón es redondo, como los botones en cápsula que lo acompañan; `tamano` iguala su altura a la de ellos. Una opción con `disabled` se ve apagada y no hace nada (con `titulo` explica por qué).
export default function RowMenu({ label, items, grande = false, tamano = grande ? 'grande' : 'mini' }) {
  return (
    <Menu
      etiqueta={label}
      ancho={grande ? 224 : 144}
      alto={items.length * 40 + 16}
      className={grande ? 'p-1.5' : 'py-1'}
      boton={({ ref, abierto, alternar }) => (
        <BotonIcono
          ref={ref}
          icono={grande ? MoreHorizontal : EllipsisVertical}
          etiqueta={label}
          titulo="Más acciones"
          tono="relleno"
          tamano={tamano}
          redondo
          aria-haspopup="menu"
          aria-expanded={abierto}
          onClick={alternar}
        />
      )}
    >
      {items.map(({ label: texto, icon, onClick, danger, disabled = false, titulo }) => (
        <ItemMenu key={texto} icono={icon} peligro={danger} grande={grande} disabled={disabled} titulo={titulo} onClick={onClick}>{texto}</ItemMenu>
      ))}
    </Menu>
  );
}
