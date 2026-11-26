import { useState } from 'react';
import { CheckCircle2, ChevronDown, Copy } from 'lucide-react';
import Modal from '../Modal';
import Boton from '../Boton';
import BotonCerrar from '../BotonCerrar';
import { nombreCorto } from '../../utils/nombreTecnico';

// Lo que se ve al crear una orden: que quedó creada (código, cliente y técnico) y el mensaje para el cliente, listo para copiar. El mensaje se ve recortado; "Ver todo el mensaje" lo abre.
//   orden: la que se acaba de crear (puede no venir). onCopy copia el mensaje y avisa con el toast.
export default function WhatsAppMessageModal({ mensaje, orden = null, onCopy, onClose }) {
  const [completo, setCompleto] = useState(false);
  const datos = [orden?.nombre || '', orden?.tecnico ? `asignada a ${nombreCorto(orden.tecnico)}` : orden ? 'sin técnico todavía' : ''].filter(Boolean).join(' · ');
  return (
    <Modal onClose={onClose} zIndexClass="z-50">
      <div className="relative bg-card rounded-card shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto border border-border">
        <div className="absolute right-3 top-3"><BotonCerrar onClick={onClose} /></div>
        <div className="px-6 pt-8 pb-4 text-center">
          <span className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400 inline-flex items-center justify-center"><CheckCircle2 className="w-8 h-8" aria-hidden="true" /></span>
          <h2 className="mt-3 text-xl font-black text-foreground">Orden creada</h2>
          {orden && <p className="mt-1 text-sm text-muted-foreground break-words"><span className="font-black text-foreground">{orden.codigo || 'S/C'}</span>{datos && ` · ${datos}`}</p>}
        </div>
        <div className="px-5">
          <p className="text-xs font-bold text-muted-foreground mb-1.5">Mensaje para el cliente</p>
          <div id="mensaje-cliente" className={`relative rounded-campo bg-sunken border border-border p-3 text-sm text-foreground whitespace-pre-wrap break-words leading-relaxed ${completo ? '' : 'max-h-40 overflow-hidden'}`}>
            {mensaje}
            {!completo && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-transparent to-sunken" />}
          </div>
          <button type="button" onClick={() => setCompleto((v) => !v)} aria-expanded={completo} aria-controls="mensaje-cliente" className="min-h-11 text-xs font-bold text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
            {completo ? 'Ver menos' : 'Ver todo el mensaje'}<ChevronDown className={`w-3.5 h-3.5 transition-transform ${completo ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        </div>
        <div className="px-5 pt-1 pb-5 grid gap-2.5">
          <Boton variante="principal" tamano="grande" icono={Copy} className="w-full max-lg:h-12" onClick={onCopy}>Copiar mensaje</Boton>
          <Boton variante="secundario" tamano="grande" className="w-full max-lg:h-12" onClick={onClose}>Listo</Boton>
        </div>
      </div>
    </Modal>
  );
}
