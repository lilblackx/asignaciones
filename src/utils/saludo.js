// El saludo al entrar a la app según la hora del día. La hora es la de Caracas (Venezuela no cambia de horario en verano), no la del equipo: un teléfono con la hora mal puesta no debe decir "buenas noches" al mediodía.

const ZONA_HORARIA = 'America/Caracas';

// Buenos días de las 5:00 a las 11:59, buenas tardes de las 12:00 a las 18:59, buenas noches el resto.
export function momentoDelDia(ahoraMs = Date.now()) {
  const hora = Number(new Intl.DateTimeFormat('en-GB', { timeZone: ZONA_HORARIA, hour: '2-digit', hourCycle: 'h23' }).format(new Date(ahoraMs)));
  if (hora >= 5 && hora < 12) return 'dia';
  if (hora >= 12 && hora < 19) return 'tarde';
  return 'noche';
}

export const SALUDOS = { dia: 'Buenos días', tarde: 'Buenas tardes', noche: 'Buenas noches' };

// El primer nombre de quien entró: "Luis F" → "Luis", "JOSE" → "Jose", "Alexis Añez" → "Alexis". Sin nombre usa el usuario.
export function primerNombre(nombre, usuario = '') {
  const palabra = String(nombre || usuario || '').trim().split(/\s+/)[0] || '';
  return palabra ? palabra.charAt(0).toLocaleUpperCase('es') + palabra.slice(1).toLocaleLowerCase('es') : '';
}

// El saludo que se muestra al entrar: { type, text, duration } para SaludoDeEntrada (el tipo trae el ícono: sol, atardecer o luna).
export function saludoDeEntrada(nombre, usuario, ahoraMs = Date.now()) {
  const momento = momentoDelDia(ahoraMs);
  const quien = primerNombre(nombre, usuario);
  return { type: `saludo-${momento}`, text: quien ? `${SALUDOS[momento]}, ${quien}` : SALUDOS[momento], duration: 5000 };
}
