import { MAX_TELEFONOS, telefonoInternacional, unirTelefonos } from './telefono.js';
import { unirNapPuerto } from './napPuerto.js';
import { direccionCliente, nombrePersona } from './datosCliente.js';

export const soloDigitos = (texto) => String(texto || '').replace(/\D/g, '');

// Cédulas a partir de las cuales se consulta SmartOLT (y las que acepta el Worker).
export const MIN_DIGITOS_CEDULA = 7;

// SmartOLT guarda el nombre y, después, el documento con su etiqueta y códigos:
// "JUAN PEREZ C.I 12.345.678 (P150)", "... CI: 12.345.678 A1", "... C.l. 12.345.678"
// (con L minúscula, un error de tipeo común), "... E-12.345.678". El nombre es lo que
// va antes del documento, sin su etiqueta; lo que viene después (códigos de plan, etc.)
// no es parte del nombre. Si el documento va al principio ("V12345678 JUAN PEREZ"), el
// nombre es lo que le sigue.
const LETRAS = 'A-Za-zÁÉÍÓÚÑáéíóúñ';

// Etiqueta al final del texto: C.I, CI, C.I., C.l (L minúscula), C,I, Ci, .I, I, C.,
// CÉDULA, RIF, V-, E-... Debe ir como palabra aparte ("Gil" no pierde la "l").
const ETIQUETA_FINAL = new RegExp(
  String.raw`(?:^|[\s,.;:-])(?:C\s*[.,]?\s*[Il1|]|[.,]?\s*[Il1|]|C[EÉ]DULA|C[EÉ]D|RIF|DNI|C|[VEJGP])[\s.,:;#-]*$`,
  'i'
);

const recortar = (texto) => texto.replace(/^[\s\-_|:,.]+|[\s\-_|:,.]+$/g, '').replace(/\s{2,}/g, ' ');
const quitarEtiqueta = (texto) => recortar(recortar(texto).replace(ETIQUETA_FINAL, ''));
const tieneNombre = (texto) => new RegExp(String.raw`[${LETRAS}]{2}`).test(texto);

export function limpiarNombre(nombre, cedula) {
  const digitos = soloDigitos(cedula);
  const texto = String(nombre || '');
  let resultado = texto;
  if (digitos) {
    const separador = String.raw`[.\s-]?`;
    const documento = new RegExp(String.raw`(?<!\d)` + digitos.split('').join(separador) + String.raw`(?!\d)`);
    const m = documento.exec(texto);
    if (m) {
      const antes = quitarEtiqueta(texto.slice(0, m.index));
      resultado = tieneNombre(antes) ? antes : texto.slice(m.index + m[0].length);
    }
  }
  return quitarEtiqueta(recortar(resultado).replace(/(\s*\([^)]*\))+\s*$/, ''));
}

// El "contacto" de SmartOLT es texto libre ("Juan 0414-1234567 / 0424 7654321"):
// se sacan los números que sirven como teléfono, hasta el máximo de la orden.
export function extraerTelefonos(contacto) {
  const candidatos = String(contacto || '').match(/\+?\d[\d\s\-().]{6,}\d/g) || [];
  const validos = [];
  for (const c of candidatos) {
    const limpio = c.trim();
    if (telefonoInternacional(limpio) && !validos.some((v) => soloDigitos(v) === soloDigitos(limpio))) validos.push(limpio);
  }
  return validos.slice(0, MAX_TELEFONOS);
}

const CAMPOS = [
  ['nombre', 'nombre'],
  ['direccion', 'dirección'],
  ['telefono', 'teléfono'],
  ['nap', 'NAP y puerto'],
  ['ubicacion', 'ubicación'],
];

// La NAP de la orden lleva también el puerto cuando SmartOLT lo trae ("O10H37 - Puerto 5"): es el mismo formato que
// usan la plantilla y los formularios de NAP y puerto (ver utils/napPuerto). Sin NAP no se escribe un puerto suelto.
export function napDeOnu(onu) {
  const nap = String(onu.nap || '').trim().toUpperCase();
  const puerto = String(onu.puerto || '').trim();
  return nap && puerto ? unirNapPuerto(nap, puerto) : nap;
}

// Datos de la ONU -> campos de la orden nueva (solo los que tengan valor).
export function camposDeOnu(onu, cedula) {
  const tel = unirTelefonos(extraerTelefonos(onu.telefono));
  const campos = {
    nombre: nombrePersona(limpiarNombre(onu.nombre, cedula)),
    direccion: direccionCliente(onu.direccion),
    telefono: tel,
    nap: napDeOnu(onu),
    ubicacion: onu.latitud != null && onu.longitud != null ? `${onu.latitud}, ${onu.longitud}` : '',
    olt: String(onu.olt || '').trim(),
    // El serial del equipo que el cliente tiene ahora, tal como lo da SmartOLT: Almacén lo ve para saber qué equipo le tienen que entregar si se cambia o se retira.
    serialSmartOlt: String(onu.serial || '').trim(),
  };
  return Object.fromEntries(Object.entries(campos).filter(([, v]) => v));
}

// El serial del equipo de una cédula cuando no hay duda: una sola ONU. Con varias, '' (no se adivina cuál es: al crear la orden la oficina elige).
export const serialUnico = (onus) => (Array.isArray(onus) && onus.length === 1 ? String(onus[0]?.serial ?? '').trim() : '');

// ¿Esta orden guarda el serial del equipo del cliente? Todas menos la instalación (el cliente aún no tiene equipo) y la validación de NAP (no hay cliente).
export const guardaSerialSmartOlt = (tipoTrabajo) => {
  const t = String(tipoTrabajo || '').toUpperCase();
  return Boolean(t) && !t.includes('INSTAL') && t !== 'VALIDACION NAP';
};

// Qué campos se llenan: solo los que están vacíos en el formulario (nunca se pisa
// lo que ya escribió quien crea la orden). Devuelve { campos, etiquetas }.
export function camposParaRellenar(onu, cedula, formulario) {
  const disponibles = camposDeOnu(onu, cedula);
  const campos = Object.fromEntries(Object.entries(disponibles).filter(([nombre]) => !String(formulario?.[nombre] || '').trim()));
  const etiquetas = CAMPOS.filter(([nombre]) => nombre in campos).map(([, etiqueta]) => etiqueta);
  return { campos, etiquetas };
}
