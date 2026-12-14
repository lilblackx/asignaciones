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
// Un solo radio (rounded-xl), borde, fondo y foco oscuro (claro en modo oscuro): el rojo queda solo para el error. Dos alturas fijas: 'compacto' y 'normal' de 36 px (la letra del compacto es más chica) y 'grande' de 44 px, cómoda para el dedo (formularios y
// pantallas del técnico). `estado`: 'normal', 'error' (borde rojo), 'ok' (borde verde) o 'lectura' (gris, no editable). Las medidas de un campo concreto (ancho, alineación, tipo de letra) se le suman en su sitio; el aspecto, no.
const CAMPO_BASE = 'w-full border rounded-campo placeholder:text-muted-foreground outline-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed';
const FONDO_CAMPO = 'bg-card dark:bg-background text-foreground';
const BORDE_CAMPO = {
  normal: `${FONDO_CAMPO} border-input hover:border-muted-foreground focus:border-foreground focus:ring-1 focus:ring-foreground`,
  error: `${FONDO_CAMPO} border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500`,
  ok: `${FONDO_CAMPO} border-emerald-500 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500`,
  lectura: 'bg-muted text-muted-foreground border-border cursor-default', // dato que se ve pero no se edita (la fecha de la orden)
};
const MEDIDA_CAMPO = { compacto: 'h-9 px-3 text-xs', normal: 'h-9 px-3 text-sm', grande: 'h-11 px-3 text-sm' };
export const claseCampo = (tamano = 'normal', estado = 'normal') => `${CAMPO_BASE} ${MEDIDA_CAMPO[tamano]} ${BORDE_CAMPO[estado]}`;
// Un selector desplegado se ve como el campo activo.
export const SELECTOR_ABIERTO = 'aria-expanded:border-foreground aria-expanded:ring-1 aria-expanded:ring-foreground';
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
export const BUSCADOR = 'w-full bg-card border-2 border-input pl-9 pr-10 h-11 max-lg:h-12 rounded-boton text-sm text-ellipsis text-foreground placeholder:text-muted-foreground focus:ring-0 focus:border-foreground outline-none transition-colors';
export const BOTON_BARRA = 'shrink-0 inline-flex items-center justify-center gap-1.5 h-11 max-lg:h-12 px-3 rounded-boton border-2 text-sm font-bold transition-colors bg-card disabled:opacity-50 disabled:cursor-not-allowed';
export const BOTON_BARRA_NORMAL = 'border-input text-foreground hover:border-muted-foreground';
export const BOTON_BARRA_ACTIVO = 'border-primary text-primary dark:text-ring';
// Un selector (SelectMenu) al lado del buscador: la misma altura, borde, fondo y esquinas, para que se vean como una sola barra. Con `icon`, el texto le deja sitio. Va con la flecha CHEVRON_BARRA.
export const SELECTOR_BARRA = 'w-full bg-card border-2 border-input hover:border-muted-foreground focus:border-foreground aria-expanded:border-foreground pl-3 pr-10 h-11 max-lg:h-12 rounded-boton text-sm font-bold text-foreground outline-none transition-colors';
export const CHEVRON_BARRA = 'w-4 h-4 right-3.5';


// --- Botones: variante (el color) y tamaño (la medida) se combinan; ver Boton.jsx.
// Los colores por significado salen de la tabla de las insignias: `verde`, `ambar`... son el relleno suave y `verdeFuerte`, `ambarFuerte`... el relleno sólido.
// El brillo va del color del botón (`shadow-boton` es rojo: con un botón verde o azul se ve rosado). Los de solo icono no lo llevan.
const BRILLO = { verde: 'shadow-boton-verde', ambar: 'shadow-boton-ambar', naranja: 'shadow-boton-ambar', azul: 'shadow-boton-azul', cielo: 'shadow-boton-azul', rojo: 'shadow-boton' };
const coloresDeBoton = (conBrillo = true) => Object.fromEntries(['verde', 'ambar', 'azul', 'naranja', 'cielo', 'rojo'].flatMap((t) => [
  [t, `${TONOS_INSIGNIA[t].suave} hover:brightness-95 dark:hover:brightness-125`],
  [`${t}Fuerte`, `${TONOS_INSIGNIA[t].fuerte} ${conBrillo ? BRILLO[t] : ''} hover:brightness-110`],
]));
const BASE_BOTON = 'inline-flex items-center justify-center font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
// Un botón sólido apagado (principal y éxito) se ve gris, no como su color desteñido: se entiende que todavía no se puede.
const SOLIDO_APAGADO = 'disabled:shadow-none disabled:opacity-100 disabled:bg-zinc-300 dark:disabled:bg-zinc-800 disabled:text-zinc-500';
const VARIANTES_BOTON = {
  principal: `bg-primary hover:bg-primary-hover text-white shadow-boton ${SOLIDO_APAGADO} disabled:hover:bg-zinc-300 dark:disabled:hover:bg-zinc-800`,
  secundario: 'border border-input bg-card text-foreground hover:bg-secondary',
  peligro: 'border border-red-600 bg-card text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30',
  discreto: 'text-card-foreground hover:bg-accent',
  // Confirmar algo que ya se hizo (recibí el efectivo, guardar el pago) y escalar a otra área (infraestructura): rellenos sólidos con la sombra de su color.
  exito: `bg-emerald-700 hover:bg-emerald-800 text-white shadow-boton-verde ${SOLIDO_APAGADO} disabled:hover:bg-zinc-300 dark:disabled:hover:bg-zinc-800`,
  atencion: 'bg-orange-500 hover:bg-orange-400 text-black shadow-boton-ambar disabled:shadow-none',
  // Gris suave sin borde (copiar, acciones dentro de una tarjeta) y rojo de marca con borde fino (Hoy del calendario).
  suave: 'bg-secondary text-foreground hover:bg-accent',
  // Rellenos suaves por significado (los mismos colores de las insignias), para acciones dentro de una tarjeta: copiar plantilla, pre-finalizar, registrar pago.
  ...coloresDeBoton(),
  // El de "agregar otro" (foto, poste, forma de pago): borde punteado; el color del borde lo pone cada sitio (rojo de marca al pasar, ámbar si apremia).
  punteado: 'border-2 border-dashed border-input text-foreground hover:bg-secondary',
  marca: 'border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20',
};
const TAMANOS_BOTON = {
  compacto: 'gap-1.5 h-8 px-2.5 rounded-boton text-xs',
  normal: 'gap-2 h-9 px-3 rounded-boton text-sm',
  grande: 'gap-2 h-10 px-4 rounded-campo text-sm',
  // Los botones que reparten el ancho de una tarjeta (Finalizar, Editar, Plantilla): 44 px de alto en celular.
  bloque: 'gap-1.5 min-h-11 px-3 rounded-boton text-sm',
  // La pastilla de al lado de un dato (Llamar, Copiar, Chat): chica, a la medida del renglón.
  pastilla: 'gap-1 px-2.5 py-1 rounded-boton text-xs',
};
// Dos variantes traen su propia medida y no usan `tamano`: 'encabezado' (la cápsula de los encabezados de módulo) y 'enlace' (texto rojo subrayado al pasar, dentro de una frase).
const ENLACE = 'inline-flex items-center gap-1 font-bold text-red-700 dark:text-red-400 hover:underline disabled:text-muted-foreground dark:disabled:text-muted-foreground disabled:no-underline disabled:cursor-not-allowed';
export const claseBoton = (variante = 'secundario', tamano = 'normal') => {
  if (variante === 'encabezado') return BOTON_ENCABEZADO;
  if (variante === 'enlace') return ENLACE;
  return `${BASE_BOTON} ${VARIANTES_BOTON[variante]} ${TAMANOS_BOTON[tamano]}`;
};

// --- Botones de solo icono (cerrar, quitar, flechas, copiar, actualizar): un cuadrado con el icono al centro. Ver BotonIcono.jsx.
// `tono` es el color en reposo y al pasar el cursor; `tamano` la medida. En celular el área táctil llega a 44 px con un borde invisible.
const TONOS_ICONO = {
  suave: 'text-muted-foreground hover:text-foreground hover:bg-secondary',
  relleno: 'bg-secondary text-foreground hover:bg-accent',
  borde: 'border border-input bg-card text-foreground hover:bg-secondary',
  peligro: 'text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30',
  exito: 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30',
  encabezado: 'border border-transparent bg-card hover:bg-secondary text-foreground shadow-card',
  oscuro: 'text-zinc-300 hover:text-white hover:bg-zinc-800',
  principal: 'bg-primary hover:bg-primary-hover text-primary-foreground shadow-boton',
  sobreFoto: 'bg-black/70 text-white hover:bg-black/90',
  ...coloresDeBoton(false),
};
const TAMANOS_ICONO = {
  mini: 'w-6 h-6',
  encabezado: 'w-9 h-9 max-lg:w-11 max-lg:h-11',
  xl: 'w-12 h-12',
  compacto: 'w-8 h-8',
  normal: 'w-9 h-9',
  grande: 'w-11 h-11',
};
export const TAMANO_ICONO_GLIFO = { mini: 'w-3.5 h-3.5', compacto: 'w-3.5 h-3.5', normal: 'w-4 h-4', encabezado: 'w-4 h-4', grande: 'w-5 h-5', xl: 'w-5 h-5' };
// Los del encabezado (menú, tema, cerrar sesión y el "+" de Nueva orden) van en cápsula, como la campana: en celular, un círculo.
const esDeEncabezado = (tono) => tono === 'encabezado' || tono === 'principal';
export const claseBotonIcono = (tono = 'suave', tamano = 'normal', redondo = false, posicionado = false) => `${redondo ? 'rounded-full' : esDeEncabezado(tono) ? 'rounded-boton' : 'rounded-campo'} ${posicionado ? '' : 'relative '}shrink-0 inline-flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent max-lg:after:absolute max-lg:after:-inset-1.5 ${TONOS_ICONO[tono]} ${TAMANOS_ICONO[tamano]}`;

// --- Chips de filtro (los botones que se marcan en rojo al elegirlos): periodo, estado, rol... Ver Chip.jsx.
const BASE_CHIP = 'inline-flex items-center justify-center gap-1 h-9 rounded-boton border font-bold whitespace-nowrap transition-colors';
const TAMANOS_CHIP = { normal: 'px-3 text-sm', compacto: 'px-3 text-xs', angosto: 'px-1 sm:px-4 text-xs sm:text-sm' };
export const claseChip = (activo, tamano = 'normal') => `${BASE_CHIP} ${TAMANOS_CHIP[tamano]} ${activo ? 'bg-primary border-primary text-primary-foreground' : 'bg-card border-input text-foreground hover:border-muted-foreground'}`;

// --- Etiqueta de los formularios de órdenes (Crear orden, Editar orden, Nueva venta).
export const ETIQUETA_ORDEN = 'text-etiqueta font-bold text-muted-foreground ml-1';

// --- Botones del encabezado de cada módulo (Actualizar, Exportar, tema, cerrar sesión, menú, Volver): el mismo estilo que la campana del panel principal
// (tarjeta clara con sombra suave, sin borde, en cápsula). El de solo icono es <BotonIcono tono="encabezado" tamano="encabezado">.
export const BOTON_ENCABEZADO = 'inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-boton border border-transparent bg-card hover:bg-secondary text-foreground text-xs font-bold shadow-card transition-colors whitespace-nowrap disabled:opacity-60';

// --- Tarjetas de sección de las ventanas de datos (detalle de la orden, valores del cliente, formas de pago): fondo suave sin borde, título en tinta y el ícono en el rojo de marca.
export const TARJETA_SECCION = 'bg-sunken rounded-campo p-4';
export const TITULO_TARJETA = 'flex items-center gap-2 text-sm font-black text-foreground';
export const ICONO_TARJETA = 'w-4 h-4 shrink-0 text-red-700 dark:text-red-400';
