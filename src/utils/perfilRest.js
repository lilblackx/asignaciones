// El perfil de `users` como lo devuelve la API REST de Firestore ({ fields: { role: { stringValue } } }), en el formato plano que entiende el catálogo de
// permisos (utils/permisos). Lo usan los Workers. Solo lo que decide permisos: la lista `permisos` guardada no se lee, se calcula del rol y las casillas.
const TEXTOS = ['role', 'username'];
const CASILLAS_Y_ESTADO = ['disabled', 'puedeCerrar', 'verTodasInstalaciones', 'puedeCrearVentas', 'puedeVerHistorial', 'puedeAgregarPagos'];

export function perfilDeRest(documento) {
  const campos = documento?.fields;
  if (!campos) return null;
  return Object.fromEntries([
    ...TEXTOS.map((c) => [c, campos[c]?.stringValue || null]),
    ...CASILLAS_Y_ESTADO.map((c) => [c, campos[c]?.booleanValue === true]),
  ]);
}
