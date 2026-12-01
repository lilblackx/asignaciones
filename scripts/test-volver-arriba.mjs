// Prueba cuándo y dónde sale el botón "Volver arriba" (utils/volverArriba) y que esté montado una sola vez para toda la app. No necesita el emulador.
// Uso: `npm run test:volverarriba`.
import fs from 'node:fs';
import { posicionDelBoton, seBajoBastante } from '../src/utils/volverArriba.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

check('sale después de bajar casi una pantalla, no antes', [seBajoBastante({ scrollTop: 640, clientHeight: 800 }, 800), seBajoBastante({ scrollTop: 700, clientHeight: 800 }, 800), seBajoBastante({ scrollTop: 0, clientHeight: 800 }, 800)], [false, true, false]);
check('una zona chica (un desplegable) no lleva botón, por más que se baje', seBajoBastante({ scrollTop: 5000, clientHeight: 224 }, 800), false);
check('va en la esquina de abajo a la derecha de lo que se desplaza', posicionDelBoton({ right: 1000, bottom: 600 }, { ancho: 1400, alto: 900 }), { left: 940, top: 540 });
check('nunca se sale de la pantalla', [posicionDelBoton({ right: 2000, bottom: 2000 }, { ancho: 390, alto: 844 }), posicionDelBoton({ right: 20, bottom: 20 }, { ancho: 390, alto: 844 })], [{ left: 330, top: 784 }, { left: 16, top: 16 }]);

const usos = (ruta) => (fs.readFileSync(ruta, 'utf8').match(/<BotonVolverArriba\b/g) || []).length;
check('está montado una sola vez, en la raíz de la app', usos('src/main.jsx'), 1);

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
