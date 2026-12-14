// Pantalla de Auditoría: quién la ve y cómo se muestra cada línea. Las líneas las escriben las funciones del servidor (functions/).
// Funciones puras: las usan la app y scripts/test-auditoria-vista.mjs.

// Solo el ADMIN (no la cuenta de solo lectura). Mantener igual que la regla de `auditoria` en firestore.rules.
export const veAuditoria = (rol) => rol === 'ADMIN';

// Mismos ids que los grupos de functions/src/colecciones.js, más 'ordenes'.
export const GRUPOS_AUDITORIA = [
  { id: 'pagos', nombre: 'Pagos a técnicos' },
  { id: 'tarifas', nombre: 'Tarifas y planes' },
  { id: 'caja', nombre: 'Cobros y Caja' },
  { id: 'ordenes', nombre: 'Órdenes' },
  { id: 'usuarios', nombre: 'Usuarios y técnicos' },
  { id: 'configuracion', nombre: 'Configuración' },
];

export const fechaCaracas = (ms) => new Intl.DateTimeFormat('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
  .format(new Date(ms)).replace(/\s+/g, ' ');

// `desde`/`hasta`: "AAAA-MM-DD" o ''. Venezuela no cambia de hora.
export const rangoDeFechas = (desde, hasta) => ({
  desdeMs: desde ? Date.parse(`${desde}T00:00:00-04:00`) : null,
  hastaMs: hasta ? Date.parse(`${hasta}T23:59:59.999-04:00`) : null,
});

const CAMPOS = {
  activo: 'Activo', anulado: 'Anulado', anuladoEn: 'Anulado el', anuladoPor: 'Anulado por', aplicado: 'Aplicado', cobroAcordado: 'Cobro acordado', cobroBs: 'Cobro',
  cobroMoneda: 'Moneda del cobro', cobroTipo: 'Tipo de cobro', correo: 'Correo', costo: 'Costo', costoMoneda: 'Moneda del costo', disabled: 'Deshabilitado', estado: 'Estado',
  monto: 'Monto', motivo: 'Motivo', nombre: 'Nombre', puedeAgregarPagos: 'Puede agregar pagos', puedeCerrar: 'Puede cerrar', puedeCrearVentas: 'Puede crear ventas',
  puedeVerHistorial: 'Puede ver historial', role: 'Rol', sesionCerradaEn: 'Sesión cerrada', tasa: 'Tasa', tecnico: 'Técnico', tecnicoAsociado: 'Técnico asociado', tipoTrabajo: 'Tipo de trabajo',
};

// En un reporte archivado el campo llega como "IN7 cobroBs": se traduce solo la última palabra.
export function nombreCampo(campo) {
  const corte = campo.lastIndexOf(' ');
  const clave = campo.slice(corte + 1);
  return Object.hasOwn(CAMPOS, clave) ? `${campo.slice(0, corte + 1)}${CAMPOS[clave]}` : campo;
}

const VALORES = { '': '(vacío)', true: 'Sí', false: 'No' };
// Un mapa guardado (p. ej. el cobro acordado) se muestra como "clave: valor"; `por` y `en` sobran porque la línea ya dice quién y cuándo.
function mapaLegible(texto) {
  try {
    return Object.entries(JSON.parse(texto))
      .filter(([k, v]) => k !== 'por' && k !== 'en' && v !== '' && v !== null)
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
      .join(' · ') || '(vacío)';
  } catch {
    return texto; // recortado a 300 caracteres: ya no es un mapa completo
  }
}

export function valorVisible(texto, campo) {
  // La hora en que el administrador cerró la sesión se guarda como número: se muestra como fecha.
  if (campo === 'sesionCerradaEn' && Number(texto) > 0) return fechaCaracas(Number(texto));
  if (Object.hasOwn(VALORES, texto)) return VALORES[texto];
  return texto.startsWith('{') ? mapaLegible(texto) : texto;
}
