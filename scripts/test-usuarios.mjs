// Prueba el módulo Usuarios: "Realizar cierres" no sobrevive a un cambio de rol (en la app y en el alta del Worker), cambiar de rol y deshabilitar se confirman diciendo qué pasa, y las casillas
// explican todo lo que abren según las reglas. Dibuja de verdad la ventana de confirmación (en el servidor, sin navegador). No necesita el emulador. Uso: `npm run test:usuarios`.
import { readFileSync } from 'node:fs';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}
const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), 'utf8');
const textoPlano = (html) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,:])/g, '$1').trim();

const hook = leer('../src/hooks/useUsers.js');
const worker = leer('../cf-worker/src/index.js');
const modal = leer('../src/components/modals/UsersModal.jsx');
const reglas = leer('../firestore.rules');

check('al crear una cuenta, "Realizar cierres" solo se guarda si es Usuario (app y Worker)', [
  /puedeCerrar: role === 'USUARIO' && !!puedeCerrar,/.test(hook), /puedeCerrar: \{ booleanValue: role === 'USUARIO' && puedeCerrar === true \}/.test(worker),
], [true, true]);
const cambioDeRol = hook.slice(hook.indexOf('const setUserRole'), hook.indexOf('const setUserPuedeCrearVentas'));
check('cambiar de rol quita "Realizar cierres" siempre, sin condiciones', /\n {8}puedeCerrar: false,\r?\n/.test(cambioDeRol), true);
check('un rol que pide datos (Técnico, Ventas) no aplica nada al elegirlo; los demás esperan la confirmación', [
  /setPorConfirmar\(\{ usuario: u, rol: role \}\)/.test(modal), /await setUserRole\(u\.id, role, null\)/.test(modal), /if \(!u\.disabled\) \{ setPorConfirmar\(\{ usuario: u \}\); return; \}/.test(modal),
], [true, false, true]);

// Las ayudas dicen lo que las reglas permiten de verdad: si las reglas cambian, esta prueba avisa para revisar el texto.
check('las reglas siguen dando a quien cierra el borrado de órdenes y a "ver todas" la edición de planes', [
  /allow delete: if canCerrar\(appId\);/.test(reglas), /function perfilLlevaPlanes\(perfil\) \{\s*return sesionConPerfil\(perfil\) && \(perfil\.role == 'ADMIN' \|\| \(perfil\.role == 'PROMOTORA' && perfilVeTodas\(perfil\)\)\);/.test(reglas),
], [true, true]);
check('las casillas avisan del borrado de órdenes y de los planes', [/const AYUDA_CIERRE = '[^']*borrar órdenes/.test(modal), /const AYUDA_VER_TODAS = '[^']*crear, cambiar y borrar planes/.test(modal)], [true, true]);
check('cada explicación se usa en el menú de permisos y en el formulario', [(modal.match(/AYUDA_CIERRE\b/g) || []).length >= 3, (modal.match(/AYUDA_VER_TODAS\b/g) || []).length >= 4], [true, true]);

const servidor = await createServer({ appType: 'custom', server: { middlewareMode: true, hmr: false }, logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const { ConfirmacionUsuario } = await servidor.ssrLoadModule('/src/components/modals/UsersModal.jsx');
  const noop = () => {};
  const ver = (props) => textoPlano(renderToString(createElement(ConfirmacionUsuario, { procesando: false, onCancel: noop, onConfirm: noop, ...props })));
  const jose = { id: 'j', username: 'jose', nombre: 'Jose Pérez', role: 'TECNICO' };

  const aAdmin = ver({ usuario: jose, rol: 'ADMIN' });
  check('dar Admin dice a quién, de qué rol a cuál y que es acceso total', ['¿Cambiar el rol?', 'Jose Pérez (@jose)', 'Pasa de Técnico a Admin.', 'Acceso total', 'usuarios, pagos y configuración', 'Cambiar rol'].filter((t) => !aAdmin.includes(t)), []);
  check('sin permiso de cierres que perder, no lo menciona', aAdmin.includes('Realizar cierres'), false);

  const conCierre = ver({ usuario: { ...jose, role: 'USUARIO', puedeCerrar: true }, rol: 'ALMACEN' });
  check('un Usuario con cierres que cambia de rol se entera de que se le quita', conCierre.includes('Se le quita «Realizar cierres».'), true);

  const aUsuario = ver({ usuario: { ...jose, role: 'ADMIN', puedeCerrar: true }, rol: 'USUARIO' });
  check('al pasar a Usuario avisa que la casilla se marca aparte', aUsuario.includes('Entra sin «Realizar cierres»'), true);

  const baja = ver({ usuario: jose });
  check('deshabilitar pregunta y dice el efecto', ['¿Deshabilitar la cuenta?', 'Jose Pérez (@jose)', 'No podrá usar la app', 'Deshabilitar', 'Volver'].filter((t) => !baja.includes(t)), []);
} finally {
  await servidor.close();
}

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
process.exit(0);
