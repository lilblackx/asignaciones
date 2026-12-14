import { AlertTriangle } from 'lucide-react';
import Modal from '../Modal';
import Spinner from '../Spinner';
import { NIVELES } from '../nivelesAviso';

// Los botones de toda confirmación: "Volver" primero en el DOM (es el que recibe el foco con Tab, así un Enter de más no confirma por error) y la acción
// principal en cápsula con el brillo de su color. En celular van apilados con la acción arriba (a un pulgar de distancia); en PC, en fila.
// `apiladas` (la ventana de confirmación): apilados en cualquier ancho, con "Volver" sin borde.
//   nivel: 'error' (rojo: borrar, cancelar), 'atencion' (ámbar: pre-finalizar, registrar), 'info' (azul) o 'exito' (verde).
export function AccionesConfirmacion({ nivel = 'atencion', cancelLabel = 'Volver', confirmLabel = 'Confirmar', procesando = false, procesandoLabel = 'Guardando...', onCancel, onConfirm, confirmDisabled = false, apiladas = false, className = '' }) {
  const n = NIVELES[nivel] || NIVELES.atencion;
  return (
    <div className={`flex flex-col-reverse ${apiladas ? 'gap-1.5' : 'gap-2.5 sm:flex-row sm:gap-3'} ${className}`}>
      <button
        type="button"
        onClick={onCancel}
        disabled={procesando}
        className={`min-h-12 px-4 rounded-boton hover:bg-secondary text-card-foreground text-sm font-bold transition-colors disabled:opacity-50 ${apiladas ? '' : 'sm:flex-1 border-2 border-input bg-card'}`}
      >
        {cancelLabel}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={procesando || confirmDisabled}
        className={`${apiladas ? 'min-h-13' : 'sm:flex-1 min-h-12'} px-4 rounded-boton inline-flex items-center justify-center gap-2 text-sm font-black transition-colors disabled:opacity-60 disabled:shadow-none ${n.boton}`}
      >
        {procesando && <Spinner />}{procesando ? procesandoLabel : confirmLabel}
      </button>
    </div>
  );
}

// Un dato corto (un monto, un código) se ve muy grande; un nombre largo, más pequeño para que no ocupe media pantalla.
const tamanoDato = (dato) => {
  const largo = typeof dato === 'string' ? dato.length : 20;
  return largo <= 10 ? 'text-4xl' : largo <= 30 ? 'text-2xl' : 'text-lg';
};

// La ventana de confirmación de la app: centrada, con el ícono arriba y **el dato que se confirma en grande** (monto, código, nombre); debajo, la consecuencia y los botones.
//   titulo: la pregunta. dato (o subtitulo): lo que se confirma, en grande; con él la pregunta se ve más pequeña. datoDetalle: la línea que lo acompaña.
//   children: la consecuencia y lo demás (los párrafos van centrados; los bloques, alineados a la izquierda).
//   El resto de props son las de AccionesConfirmacion. `ariaId`: id del título para el nombre accesible.
export default function DialogoConfirmacion({ nivel = 'atencion', icono: Icono = AlertTriangle, titulo, subtitulo, dato = subtitulo, datoDetalle, children, ariaId = 'confirmacion-titulo', zIndexClass = 'z-[70]', ancho = 'max-w-sm', ...acciones }) {
  const n = NIVELES[nivel] || NIVELES.atencion;
  return (
    <Modal onClose={acciones.onCancel} zIndexClass={zIndexClass}>
      <div role="alertdialog" aria-labelledby={ariaId} className={`bg-card rounded-card shadow-2xl w-full ${ancho} max-h-[92dvh] flex flex-col overflow-hidden border border-border`}>
        <div className="overflow-y-auto px-6 pt-6 pb-4 text-center">
          <div className={`mx-auto w-14 h-14 rounded-full flex items-center justify-center ${n.tile}`}>
            <Icono className="w-7 h-7" aria-hidden="true" />
          </div>
          <h2 id={ariaId} className={`mt-3.5 leading-snug ${dato ? 'text-base font-extrabold text-muted-foreground' : 'text-lg font-black text-foreground'}`}>{titulo}</h2>
          {dato && <p className={`mt-2 font-black leading-tight tabular-nums text-foreground break-words ${tamanoDato(dato)}`}>{dato}</p>}
          {datoDetalle && <p className="mt-1.5 text-sm font-bold text-foreground break-words">{datoDetalle}</p>}
          {children && <div className="mt-4 pt-3.5 border-t border-border text-sm text-muted-foreground space-y-3 [&>div]:text-left [&_strong]:text-foreground">{children}</div>}
        </div>
        <AccionesConfirmacion nivel={nivel} apiladas className="shrink-0 px-6 pb-4 pt-1" {...acciones} />
      </div>
    </Modal>
  );
}
