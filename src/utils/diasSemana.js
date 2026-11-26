// Los días de la semana como los usan el cierre automático y el horario laboral: de lunes a domingo, con 0 = domingo (como Date.getDay y el Worker).
export const DIAS_SEMANA = [
  { valor: 1, corto: 'Lun', largo: 'Lunes' },
  { valor: 2, corto: 'Mar', largo: 'Martes' },
  { valor: 3, corto: 'Mié', largo: 'Miércoles' },
  { valor: 4, corto: 'Jue', largo: 'Jueves' },
  { valor: 5, corto: 'Vie', largo: 'Viernes' },
  { valor: 6, corto: 'Sáb', largo: 'Sábado' },
  { valor: 0, corto: 'Dom', largo: 'Domingo' },
];

// Los elegidos, siempre en el orden de la semana (lunes a domingo).
export const enOrdenDeSemana = (dias) => DIAS_SEMANA.filter((d) => dias.includes(d.valor)).map((d) => d.valor);

// "todos los días", "lun a sáb", "lun a vie, dom": tres o más días seguidos (de lunes a domingo) van como un tramo.
export function resumenDias(dias) {
  if (dias.length === 7) return 'todos los días';
  const tramos = [];
  DIAS_SEMANA.forEach((d, i) => {
    if (!dias.includes(d.valor)) return;
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && ultimo.hasta === i - 1) ultimo.hasta = i;
    else tramos.push({ desde: i, hasta: i });
  });
  const corto = (i) => DIAS_SEMANA[i].corto.toLowerCase();
  return tramos.flatMap(({ desde, hasta }) => (hasta - desde >= 2 ? [`${corto(desde)} a ${corto(hasta)}`] : Array.from({ length: hasta - desde + 1 }, (_, k) => corto(desde + k)))).join(', ');
}
