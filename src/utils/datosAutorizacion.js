// Lo que se necesita para autorizar una instalación en SmartOLT, listo para mostrar y copiar dato por dato
// o todo junto (ver components/modals/DatosParaAutorizar). Dos grupos:
//   - equipo: serial, VLAN, NAP, puerto, drop (el metraje), posteadura y puertos disponibles (lo que
//     el técnico llenó al instalar o al cambiar el equipo).
//   - cliente: nombre, cédula, teléfonos, dirección, ubicación, servicio y plan.
//   El plan es el elegido en la orden (planNombre); en las anteriores, el de la plantilla de la promotora (ver parseDatosClienteTemplate).
// Cada dato es { clave, etiqueta, valor, copia?, tipo? }: `valor` es lo que se ve, `copia` lo que se copia si
// es distinto (el drop se ve "120 m" y se copia "120"), `tipo` el aspecto especial ('cedula', 'ubicacion').
import { formatCedula } from './cedula.js';
import { esInstalacion, metrajeExistente, metrajeInstalacion } from './instalacion.js';
import { parseTelefonos } from './telefono.js';
import { esCambioEquipo, esConfigVlan, esReconexion } from './tipoVisita.js';
import { getUbicacionUrl } from './ubicacion.js';
import { parseDatosClienteTemplate } from './whatsapp.js';

const limpio = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

export function datosAutorizacion(ticket) {
  const t = ticket || {};
  const inst = t.instalacion || {};
  const equipo = [];
  const cliente = [];
  const agregar = (lista, clave, etiqueta, valor, extra = {}) => {
    const texto = limpio(valor);
    if (texto) lista.push({ clave, etiqueta, valor: texto, ...extra });
  };

  agregar(equipo, 'tipoEquipoRetirado', 'Tipo de equipo retirado', t.tipoEquipoRetirado);
  if (esCambioEquipo(t.tipoVisita)) agregar(equipo, 'tipoEquipoNuevo', 'Tipo de equipo nuevo', t.tipoEquipoNuevo);
  if (esCambioEquipo(t.tipoVisita)) agregar(equipo, 'serialEquipo', 'Serial del equipo nuevo', t.serialEquipo);
  if (esReconexion(t.tipoVisita) && !esCambioEquipo(t.tipoVisita)) agregar(equipo, 'serialEquipo', 'Serial del equipo', t.serialEquipo);
  if (esConfigVlan(t.tipoVisita)) agregar(equipo, 'vlan', 'VLAN configurada', t.vlanVisita);
  agregar(equipo, 'serial', 'Serial', inst.serial);
  agregar(equipo, 'vlan', 'VLAN', inst.vlan);
  if (limpio(inst.nap)) {
    agregar(equipo, 'nap', 'NAP', inst.nap);
    agregar(equipo, 'puerto', 'Puerto del cliente', inst.puerto);
  } else {
    // Visitas con NAP y puerto en un solo texto ("O02B12 - Puerto 3").
    agregar(equipo, 'nap', 'NAP / puerto', t.nap);
  }
  const metros = metrajeInstalacion(t);
  if (metros != null) agregar(equipo, 'drop', 'Drop', `${metros} m`, { copia: String(metros) });
  else if (metrajeExistente(t)) agregar(equipo, 'drop', 'Drop', 'Existente');
  agregar(equipo, 'posteadura', 'Posteadura', (inst.posteadura || []).join(', '));
  agregar(equipo, 'puertosDisponibles', 'Puertos disponibles', inst.puertosDisponibles);

  agregar(cliente, 'nombre', 'Nombre', t.nombre);
  agregar(cliente, 'cedula', 'Cédula', formatCedula(t.cedula, t.tipoDocumento), { tipo: 'cedula' });
  const telefonos = parseTelefonos(t.telefono);
  telefonos.forEach((tel, i) => agregar(cliente, `telefono${i}`, telefonos.length > 1 ? `Teléfono ${i + 1}` : 'Teléfono', tel));
  agregar(cliente, 'direccion', 'Dirección', t.direccion);
  const ubicacion = getUbicacionUrl(t.ubicacion);
  if (ubicacion) agregar(cliente, 'ubicacion', 'Ubicación', ubicacion, { tipo: 'ubicacion' });
  // En una instalación `falla` guarda el servicio contratado (MR, SM...); en lo demás, la falla. Sin falla, la orden
  // guarda el tipo de trabajo como falla: no se repite.
  if (t.falla && t.falla !== t.tipoTrabajo) agregar(cliente, 'servicio', esInstalacion(t.tipoTrabajo) ? 'Servicio' : 'Falla', t.falla);
  // Con plan elegido no se mira la plantilla: podría decir otro.
  agregar(cliente, 'plan', 'Plan', t.planNombre || parseDatosClienteTemplate(t.plantillaOriginal).plan);

  const linea = (d) => `${d.etiqueta}: ${d.valor}`;
  const texto = [
    `Orden ${t.codigo || 'S/C'}`,
    ...cliente.map(linea),
    ...(equipo.length > 0 ? ['', ...equipo.map(linea)] : []),
  ].join('\n');

  return { equipo, cliente, texto };
}

// ¿Hay algo que autorizar en SmartOLT? Sí cuando el equipo trae datos propios de la autorización (serial, VLAN, tipo de equipo nuevo, drop, posteadura, puertos disponibles); la NAP y el puerto solos no cuentan: casi toda orden
// los trae y no por eso se autoriza un equipo. Es lo que decide si la revisión de la oficina tiene el paso "Autorizar" (ver utils/pasosRevision).
export const requiereAutorizar = (ticket) => datosAutorizacion(ticket).equipo.some((d) => d.clave !== 'nap' && d.clave !== 'puerto');

// Lo que se copia de un dato: su `copia` o, si no la tiene, lo que se ve.
export const textoACopiar = (dato) => dato.copia ?? dato.valor;
