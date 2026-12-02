import { Search } from 'lucide-react';
import BotonLimpiarBusqueda from './BotonLimpiarBusqueda';
import { BUSCADOR, claseCampo } from './estilos';

// El campo de búsqueda de toda la app: la lupa a la izquierda, el campo y, con texto, el botón de borrar a la derecha. Es el único: ninguna pantalla lo arma a mano.
// `valor` / `onCambiar(texto)`: el texto escrito; borrar llama a `onCambiar('')`. `etiqueta`: lo que lee el lector de pantalla (qué se busca). `placeholder`: la pista dentro del campo.
// `variante`: 'barra' (la de las listas: alta, con borde grueso, junto a Filtros y Exportar) o 'campo' (la de un formulario, de la altura de los demás campos: elegir una orden). `className`: medidas del
// contenedor en su fila (flex-1 min-w-0, basis...). El resto de las props (id, title, autoComplete, type) pasan al campo.
export default function Buscador({ valor, onCambiar, etiqueta, placeholder, variante = 'barra', className = '', ...resto }) {
  const claseCampoBusqueda = variante === 'campo' ? claseCampo('normal').replace('px-3', 'pl-9 pr-10') : BUSCADOR;
  return (
    <div className={`relative ${className}`}>
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input type="search" aria-label={etiqueta} placeholder={placeholder} value={valor} onChange={(e) => onCambiar(e.target.value)} className={claseCampoBusqueda} {...resto} />
      <BotonLimpiarBusqueda valor={valor} onLimpiar={() => onCambiar('')} />
    </div>
  );
}
