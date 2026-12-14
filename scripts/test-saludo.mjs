// Prueba el saludo al entrar (src/utils/saludo.js): qué saludo toca a cada hora de Caracas (con los límites), que la hora sea la de Caracas y no la del equipo, y cómo sale el nombre.
// No necesita emulador ni navegador. Uso: `npm run test:saludo`.
import { momentoDelDia, primerNombre, saludoDeEntrada } from '../src/utils/saludo.js';

let failures = 0;
function check(name, actual, esperado) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(esperado);
  if (a === e) console.log(`PASS  ${name}`);
  else { failures++; console.log(`FAIL  ${name}\n      esperado ${e}\n      llegó    ${a}`); }
}

// Caracas es UTC-4 todo el año: la 1:00 p. m. de Caracas son las 17:00 UTC.
const caracas = (hora, minuto = 0) => Date.parse(`2026-12-02T${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}:00-04:00`);

check('de madrugada es buenas noches (0:00 y 4:59)', [momentoDelDia(caracas(0)), momentoDelDia(caracas(4, 59))], ['noche', 'noche']);
check('desde las 5:00 hasta las 11:59 es buenos días', [momentoDelDia(caracas(5)), momentoDelDia(caracas(8, 30)), momentoDelDia(caracas(11, 59))], ['dia', 'dia', 'dia']);
check('desde las 12:00 hasta las 18:59 es buenas tardes', [momentoDelDia(caracas(12)), momentoDelDia(caracas(15)), momentoDelDia(caracas(18, 59))], ['tarde', 'tarde', 'tarde']);
check('desde las 19:00 es buenas noches (19:00 y 23:59)', [momentoDelDia(caracas(19)), momentoDelDia(caracas(23, 59))], ['noche', 'noche']);

// La misma hora de Caracas da el mismo saludo sin importar en qué zona esté el equipo: el instante es el mismo.
check('el instante de las 9:00 de Caracas (13:00 UTC) es de día', momentoDelDia(Date.parse('2026-12-02T13:00:00Z')), 'dia');
check('las 23:30 UTC son las 19:30 de Caracas: noche, no tarde', momentoDelDia(Date.parse('2026-12-02T23:30:00Z')), 'noche');
check('las 03:00 UTC son las 23:00 de Caracas del día anterior: noche', momentoDelDia(Date.parse('2026-12-03T03:00:00Z')), 'noche');
check('las 09:00 UTC son las 5:00 de Caracas: ya es de día', momentoDelDia(Date.parse('2026-12-02T09:00:00Z')), 'dia');

check('el nombre sale con la primera letra en mayúscula', [primerNombre('Luis F'), primerNombre('JOSE'), primerNombre('Alexis Añez'), primerNombre('reinel')], ['Luis', 'Jose', 'Alexis', 'Reinel']);
check('con espacios de más sigue saliendo bien', primerNombre('   maría   josé '), 'María');
check('sin nombre usa el usuario, y sin ninguno de los dos queda vacío', [primerNombre('', 'abraham'), primerNombre(null, null), primerNombre(undefined)], ['Abraham', '', '']);
check('una letra inicial con tilde o eñe se respeta', primerNombre('ÁNGEL'), 'Ángel');

check('el aviso trae el saludo, el nombre y el tipo del ícono', [saludoDeEntrada('Luis F', 'lfernandez', caracas(9)), saludoDeEntrada('Abraham', 'abraham', caracas(14)), saludoDeEntrada('Eva', 'eva', caracas(21))], [
  { type: 'saludo-dia', text: 'Buenos días, Luis', duration: 5000 },
  { type: 'saludo-tarde', text: 'Buenas tardes, Abraham', duration: 5000 },
  { type: 'saludo-noche', text: 'Buenas noches, Eva', duration: 5000 },
]);
check('si no hay nombre, solo el saludo', saludoDeEntrada('', '', caracas(9)).text, 'Buenos días');

if (failures) { console.log(`\n${failures} prueba(s) fallaron`); process.exit(1); }
console.log('\nTodas las pruebas pasaron');
process.exit(0);
