// Los estilos comunes de toda la app: los de Finanzas y de Revisión de órdenes, que son los mismos del resto (tarjetas blancas con borde y sombra sobre el fondo gris, letra de 14 px, controles de 36 px con
// borde fino, títulos en mayúsculas pequeñas). Quien necesite la letra más grande usa el selector "Tamaño de letra" de Finanzas, que agranda todo junto (todo está en rem).
export const TARJETA = 'bg-card rounded-card border border-transparent shadow-sm shadow-card';
export const ETIQUETA = 'text-etiqueta font-bold text-muted-foreground';
// La etiqueta de un campo de formulario va en minúscula normal; las mayúsculas con espaciado son solo para encabezados de tabla (ETIQUETA).
export const ETIQUETA_CAMPO = 'text-xs font-bold text-muted-foreground';
export const TEXTO_SUAVE = 'text-xs text-muted-foreground';
// El título de una tarjeta o sección: minúscula normal, como pide DESIGN.md (las mayúsculas son para encabezados de tabla, estados y la marca).
export const TITULO_SECCION = 'text-base font-black text-foreground';


// --- Campos: cajas de texto, áreas de texto, selectores y calendarios. SALEN TODOS DE AQUÍ (scripts/test-campos-radio.mjs falla si un campo trae sus clases a mano).
// Un solo radio (rounded-xl), borde, fondo y foco rojo. Dos alturas fijas: 'compacto' y 'normal' de 36 px (la letra del compacto es más chica) y 'grande' de 44 px, cómoda para el dedo (formularios y
// pantallas del técnico). `estado`: 'normal', 'error' (borde rojo), 'ok' (borde verde) o 'lectura' (gris, no editable). Las medidas de un campo concreto (ancho, alineación, tipo de letra) se le suman en su sitio; el aspecto, no.
const CAMPO_BASE = 'w-full border rounded-campo placeholder:text-muted-foreground focus:ring-0 outline-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed';
const FONDO_CAMPO = 'bg-card dark:bg-background text-foreground';
const BORDE_CAMPO = {
  normal: `${FONDO_CAMPO} border-input hover:border-muted-foreground focus:border-red-600`,
  error: `${FONDO_CAMPO} border-red-500 focus:border-red-500`,
  ok: `${FONDO_CAMPO} border-emerald-500 focus:border-emerald-500`,
  lectura: 'bg-muted text-muted-foreground border-border cursor-default', // dato que se ve pero no se edita (la fecha de la orden)
};
const MEDIDA_CAMPO = { compacto: 'h-9 px-3 text-xs', normal: 'h-9 px-3 text-sm', grande: 'h-11 px-3 text-sm' };
export const claseCampo = (tamano = 'normal', estado = 'normal') => `${CAMPO_BASE} ${MEDIDA_CAMPO[tamano]} ${BORDE_CAMPO[estado]}`;
// Selector (el botón de SelectMenu): letra en negrita y sitio a la derecha para la flecha.
export const claseSelector = (tamano = 'normal', estado = 'normal') => `${CAMPO_BASE} ${MEDIDA_CAMPO[tamano].replace('px-3', 'pl-3 pr-9')} font-bold ${BORDE_CAMPO[estado]}`;
// Área de texto: sin altura fija (crece con `rows`).
export const claseArea = (tamano = 'normal', estado = 'normal') => `${CAMPO_BASE} px-3 ${tamano === 'compacto' ? 'py-1.5 text-xs' : 'py-2.5 text-sm'} ${BORDE_CAMPO[estado]}`;
// Botón que abre un calendario (CampoFecha).
export const claseFecha = (tamano = 'normal', estado = 'normal') => `${CAMPO_BASE} flex items-center justify-between gap-2 ${MEDIDA_CAMPO[tamano]} ${tamano === 'compacto' ? '' : 'font-bold'} ${BORDE_CAMPO[estado]}`;

export const CAMPO = claseCampo('normal');
export const CAMPO_FORMULARIO = claseCampo('grande');
export const CAMPO_ORDEN = claseCampo('compacto');
export const AREA_TEXTO = claseArea('normal');
export const SELECTOR = claseSelector('normal');
export const SELECTOR_ORDEN = claseSelector('compacto');
export const SELECTOR_ORDEN_NORMAL = SELECTOR_ORDEN.replace(' font-bold', '');
export const SELECTOR_TECNICO_ORDEN = SELECTOR_ORDEN_NORMAL;
export const SELECTOR_TIPO_DOC_ORDEN = `${SELECTOR_ORDEN_NORMAL.replace('w-full', 'w-14 shrink-0').replace('pl-3 pr-9', 'pl-1 pr-5')} text-center`;
export const CAMPO_FECHA = claseFecha('normal');
export const CAMPO_FECHA_ORDEN = claseFecha('compacto');
// La pantalla de acceso: el campo más grande de la app (48 px, borde grueso, letra de 16 px).
export const CAMPO_LOGIN = 'w-full h-12 max-lg:h-14 px-3 bg-card dark:bg-background border-2 border-input text-foreground text-base rounded-campo focus:border-ring focus-visible:ring-4 focus-visible:ring-ring/30 outline-none';

export const BOTON = 'inline-flex items-center justify-center gap-2 h-9 px-3 rounded-boton border border-input bg-card text-sm font-bold text-foreground hover:bg-secondary transition-colors disabled:opacity-50';
export const BOTON_PRINCIPAL = 'inline-flex items-center justify-center gap-2 h-9 px-4 rounded-boton shadow-boton bg-primary hover:bg-primary-hover text-sm font-bold text-primary-foreground transition-colors disabled:opacity-50';
// Los botones de acción de un técnico (Pagar, Adelanto): un poco más grandes que el resto.
export const BOTON_GRANDE = 'inline-flex items-center justify-center gap-2 h-10 px-4 rounded-boton text-sm font-bold transition-colors disabled:opacity-50';
// El botón con borde (Cancelar, Volver) al lado de uno grande: la misma altura que BOTON_GRANDE.
export const BOTON_CON_BORDE_GRANDE = BOTON.replace('h-9 px-3', 'h-10 px-4');
// Un botón pequeño dentro de una fila (Anular, Aprobar, Retener...).
export const BOTON_FILA = 'inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-boton border border-input bg-card text-xs font-bold text-foreground hover:bg-secondary transition-colors disabled:opacity-50';

// --- Insignias (etiquetas de estado y de marca): una forma y un tamaño, un color por significado. Las pinta <Insignia> (components/Insignia.jsx); aquí vive la tabla de colores.
// Cada tono tiene su versión suave (fondo claro, texto oscuro; en oscuro, fondo tenue y texto claro) y su versión fuerte (relleno sólido), con el contraste medido (4.5:1 o más).
const TONOS_INSIGNIA = {
  neutro: { suave: 'bg-secondary text-foreground', fuerte: 'bg-zinc-700 text-white' },
  ambar: { suave: 'bg-amber-100 text-amber-900 dark:bg-amber-900/30 dark:text-amber-300', fuerte: 'bg-amber-400 text-black' },
  verde: { suave: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300', fuerte: 'bg-emerald-700 text-white' },
  rojo: { suave: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300', fuerte: 'bg-red-600 text-white' },
  naranja: { suave: 'bg-orange-100 text-orange-900 dark:bg-orange-900/30 dark:text-orange-300', fuerte: 'bg-orange-500 text-black' },
  azul: { suave: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300', fuerte: 'bg-blue-700 text-white' },
  cielo: { suave: 'bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300', fuerte: 'bg-sky-700 text-white' },
  violeta: { suave: 'bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-300', fuerte: 'bg-violet-700 text-white' },
  teal: { suave: 'bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-300', fuerte: 'bg-teal-700 text-white' },
};
const colores = (tono, fuerte) => (TONOS_INSIGNIA[tono] || TONOS_INSIGNIA.neutro)[fuerte ? 'fuerte' : 'suave'];
// Solo los colores (fondo y texto) de un tono, para los mapas de estado que arman su propia clase: colorInsignia('ambar', true).
export const colorInsignia = colores;
export const claseInsignia = (tono = 'neutro', fuerte = false) => `inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-etiqueta font-black ${colores(tono, fuerte)}`;
// CHIP + ESTADO[x].clase: lo mismo para las etiquetas de estado de Finanzas, que se arman a mano con `${CHIP} ${ESTADO.POR_PAGAR.clase}`.
export const CHIP = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-etiqueta font-black';
export const ESTADO = {
  POR_PAGAR: { texto: 'Por pagar', clase: colores('ambar', true) },
  PAGADO: { texto: 'Al día', clase: colores('verde', true) },
  ANULADO: { texto: 'Anulado', clase: colores('rojo', true) },
  CON_ADELANTO: { texto: 'Por descontar', clase: colores('cielo', true) },
  PROGRAMADO: { texto: 'Con descuentos programados', clase: colores('violeta', false) }, // el mismo violeta que la marca "JM" (InsigniaJM)
};

// --- Barra de búsqueda y sus botones (Filtros, Exportar): una familia más grande (44 px, borde grueso, esquinas redondeadas) que va siempre junta.
// El resto de los controles usan la medida normal de arriba (36 px, borde fino).
export const BUSCADOR = 'w-full bg-card border-2 border-input pl-9 pr-10 h-11 max-lg:h-12 rounded-boton text-sm text-ellipsis text-foreground placeholder:text-muted-foreground focus:ring-0 focus:border-ring outline-none transition-colors';
export const BOTON_BARRA = 'shrink-0 inline-flex items-center justify-center gap-1.5 h-11 max-lg:h-12 px-3 rounded-boton border-2 text-sm font-bold transition-colors bg-card disabled:opacity-50 disabled:cursor-not-allowed';
export const BOTON_BARRA_NORMAL = 'border-input text-foreground hover:border-muted-foreground';
export const BOTON_BARRA_ACTIVO = 'border-primary text-primary dark:text-ring';
// Un selector (SelectMenu) al lado del buscador: la misma altura, borde, fondo y esquinas, para que se vean como una sola barra. Con `icon`, el texto le deja sitio. Va con la flecha CHEVRON_BARRA.
export const SELECTOR_BARRA = 'w-full bg-card border-2 border-input hover:border-muted-foreground focus:border-ring aria-expanded:border-red-600 pl-3 pr-10 h-11 max-lg:h-12 rounded-boton text-sm font-bold text-foreground outline-none transition-colors';
export const CHEVRON_BARRA = 'w-4 h-4 right-3.5';


// --- Botones: variante (el color) y tamaño (la medida) se combinan; ver Boton.jsx.
const BASE_BOTON = 'inline-flex items-center justify-center font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const VARIANTES_BOTON = {
  principal: 'bg-primary hover:bg-primary-hover text-white shadow-boton disabled:shadow-none disabled:opacity-100 disabled:bg-zinc-300 dark:disabled:bg-zinc-800 disabled:text-zinc-500 disabled:hover:bg-zinc-300 dark:disabled:hover:bg-zinc-800',
  secundario: 'border border-input bg-card text-foreground hover:bg-secondary',
  peligro: 'border border-red-600 bg-card text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30',
  discreto: 'text-card-foreground hover:bg-accent',
  // Confirmar algo que ya se hizo (recibí el efectivo, guardar el pago) y escalar a otra área (infraestructura): rellenos sólidos con la misma sombra que el principal.
  exito: 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-boton disabled:shadow-none',
  atencion: 'bg-orange-500 hover:bg-orange-400 text-black shadow-boton disabled:shadow-none',
};
const TAMANOS_BOTON = {
  compacto: 'gap-1.5 h-8 px-2.5 rounded-boton text-xs',
  normal: 'gap-2 h-9 px-3 rounded-boton text-sm',
  grande: 'gap-2 h-10 px-4 rounded-campo text-sm',
};
export const claseBoton = (variante = 'secundario', tamano = 'normal') => `${BASE_BOTON} ${VARIANTES_BOTON[variante]} ${TAMANOS_BOTON[tamano]}`;

// --- Chips de filtro (los botones que se marcan en rojo al elegirlos): periodo, estado, rol... Ver Chip.jsx.
const BASE_CHIP = 'inline-flex items-center justify-center gap-1 h-9 rounded-boton border font-bold whitespace-nowrap transition-colors';
const TAMANOS_CHIP = { normal: 'px-3 text-sm', compacto: 'px-3 text-xs', angosto: 'px-1 sm:px-4 text-xs sm:text-sm' };
export const claseChip = (activo, tamano = 'normal') => `${BASE_CHIP} ${TAMANOS_CHIP[tamano]} ${activo ? 'bg-primary border-primary text-primary-foreground' : 'bg-card border-input text-foreground hover:border-muted-foreground'}`;

// --- Etiqueta de los formularios de órdenes (Crear orden, Editar orden, Nueva venta).
export const ETIQUETA_ORDEN = 'text-etiqueta font-bold text-muted-foreground ml-1';

// --- Botones del encabezado de cada módulo (Actualizar, Exportar, tema, cerrar sesión, menú, Volver): el mismo estilo que la campana del panel principal
// (tarjeta clara con sombra suave, sin borde, en cápsula). `BOTON_ENCABEZADO_ICONO` es el redondo con solo un ícono.
export const BOTON_ENCABEZADO = 'inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-boton border border-transparent bg-card hover:bg-secondary text-foreground text-xs font-bold shadow-card transition-colors whitespace-nowrap disabled:opacity-60';
export const BOTON_ENCABEZADO_ICONO = 'inline-flex items-center justify-center shrink-0 p-2 max-lg:min-w-11 max-lg:min-h-11 lg:h-9 lg:w-9 lg:p-0 rounded-boton border border-transparent bg-card hover:bg-secondary text-foreground shadow-card transition-colors';

// --- Tarjetas de sección de las ventanas de datos (detalle de la orden, valores del cliente, formas de pago): fondo suave sin borde, título en tinta y el ícono en el rojo de marca.
export const TARJETA_SECCION = 'bg-sunken rounded-campo p-4';
export const TITULO_TARJETA = 'flex items-center gap-2 text-sm font-black text-foreground';
export const ICONO_TARJETA = 'w-4 h-4 shrink-0 text-red-700 dark:text-red-400';
