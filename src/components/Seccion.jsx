import { ICONO_TARJETA, TARJETA_SECCION, TITULO_SECCION, TITULO_TARJETA, TEXTO_SUAVE } from './estilos';

// Una sección de una pantalla, en una sola forma para toda la app. `variante`:
//   'pagina' (por defecto): un título con una nota debajo y una raya arriba, para las secciones seguidas de una pantalla larga (el detalle de un técnico en Finanzas). `titulo`, `nota`.
//   'tarjeta': una tarjeta gris con un icono y el título arriba y, si hace falta, botones a la derecha (`acciones`): el detalle de una orden, los valores del cliente. `icono`, `titulo`, `acciones`.
//   'grupo': el encabezado de un grupo de campos dentro de un formulario en cuadrícula (Cliente, Trabajo, Venta...); va con una raya arriba salvo el primero (`primera`). El texto es `children` y las
//   columnas que ocupa van en `className`.
export default function Seccion({ variante = 'pagina', titulo, nota = null, icono: Icono = null, acciones = null, primera = false, className = '', children }) {
  if (variante === 'grupo') {
    return <h3 className={`text-sm font-black text-foreground ${primera ? '' : 'pt-3 mt-1 border-t border-border'} ${className}`}>{children}</h3>;
  }
  if (variante === 'tarjeta') {
    return (
      <section aria-label={titulo} className={`${TARJETA_SECCION} ${className}`}>
        <div className="flex items-center justify-between gap-2 mb-1">
          <h3 className={TITULO_TARJETA}>
            {Icono && <Icono className={ICONO_TARJETA} aria-hidden="true" />} {titulo}
          </h3>
          {acciones}
        </div>
        {children}
      </section>
    );
  }
  return (
    <section className={`pt-4 border-t border-input ${className}`}>
      <h3 className={TITULO_SECCION}>{titulo}</h3>
      {nota && <p className={`${TEXTO_SUAVE} mt-0.5`}>{nota}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}
