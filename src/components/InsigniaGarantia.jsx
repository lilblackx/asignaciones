import { ShieldAlert } from 'lucide-react';
import Insignia from './Insignia';

// La marca "Garantía de IO123" de una orden que se hace de nuevo porque otro técnico falló (solo la ve la oficina).
export default function InsigniaGarantia({ ticket }) {
  if (!ticket?.garantiaDe?.id) return null;
  const { codigo, tecnico } = ticket.garantiaDe;
  return (
    <Insignia tono="ambar" icono={ShieldAlert} title={`Garantía de la orden ${codigo || 's/c'}, de ${tecnico}`}>
      Garantía de {codigo || 's/c'}
    </Insignia>
  );
}
