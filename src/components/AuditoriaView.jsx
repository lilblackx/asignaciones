import { useState } from 'react';
import { ChevronDown, RefreshCw, ScrollText } from 'lucide-react';
import Modal, { CENTRADO_AMPLIO, CENTRADO_ESTRECHO, PANEL_COMPLETO, PANEL_PAGINA } from './Modal';
import EncabezadoModulo from './EncabezadoModulo';
import Aviso from './Aviso';
import Boton from './Boton';
import Campo from './Campo';
import CampoFecha from './CampoFecha';
import Cargando from './Cargando';
import EstadoVacio from './EstadoVacio';
import PieVersion from './PieVersion';
import SelectMenu from './SelectMenu';
import { CAMPO_FECHA, ETIQUETA_CAMPO, TARJETA, TEXTO_SUAVE } from './estilos';
import { useAuditoria } from '../hooks/useAuditoria';
import { GRUPOS_AUDITORIA, fechaCaracas, nombreCampo, valorVisible } from '../utils/auditoria';

const nombreGrupo = (id) => GRUPOS_AUDITORIA.find((g) => g.id === id)?.nombre || id;

function Linea({ l }) {
  const [abierta, setAbierta] = useState(false);
  const hayDetalle = l.cambios?.length > 0;
  return (
    <li className={`${TARJETA} overflow-hidden`}>
      <button type="button" disabled={!hayDetalle} aria-expanded={hayDetalle ? abierta : undefined} onClick={() => setAbierta((v) => !v)} className="w-full text-left p-3 flex items-start gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-foreground break-words">{l.titulo}: {l.objeto}</span>
          <span className={`block ${TEXTO_SUAVE} break-words`}>{l.nombre} · {fechaCaracas(l.en)} · {nombreGrupo(l.grupo)}</span>
        </span>
        {hayDetalle && <ChevronDown className={`w-4 h-4 mt-0.5 shrink-0 text-muted-foreground transition-transform ${abierta ? 'rotate-180' : ''}`} aria-hidden="true" />}
      </button>
      {abierta && (
        <dl className="border-t border-border px-3 py-2 space-y-2">
          {l.cambios.map((c) => (
            <div key={c.campo}>
              <dt className={ETIQUETA_CAMPO}>{nombreCampo(c.campo)}</dt>
              <dd className="text-xs text-foreground break-all">
                <span className="text-muted-foreground">Antes:</span> {valorVisible(c.antes, c.campo)}<br />
                <span className="text-muted-foreground">Después:</span> {valorVisible(c.despues, c.campo)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

// Auditoría (solo ADMIN): quién cambió qué en los datos sensibles y qué había antes.
export default function AuditoriaView({ enPagina = false, onClose }) {
  const [usuario, setUsuario] = useState('');
  const [grupo, setGrupo] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const { lineas, personas, cargando, error, hayMas, cargarMas, actualizar } = useAuditoria({ activo: true, usuario, grupo, desde, hasta });

  return (
    <Modal enPagina={enPagina} onClose={onClose} zIndexClass="z-50" completa>
      <div className={enPagina ? PANEL_PAGINA : `bg-card rounded-card shadow-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto border border-border ${PANEL_COMPLETO}`}>
        <EncabezadoModulo Icono={ScrollText} titulo="Auditoría" onClose={onClose} enPagina={enPagina} />
        <div className={`p-4 sm:p-6 space-y-4 ${enPagina ? CENTRADO_AMPLIO : CENTRADO_ESTRECHO}`}>
          <p className={`${TEXTO_SUAVE} max-w-3xl`}>Quién cambió pagos, cobros, órdenes, usuarios y configuración, y qué había antes. Se registra desde que se activó el módulo y no se puede editar.</p>

          <div className="grid grid-cols-2 gap-2 lg:grid-cols-[repeat(4,minmax(0,1fr))_auto] lg:items-end">
            <Campo id="auditoria-persona" etiqueta="Persona" className="col-span-2 sm:col-span-1">
              <SelectMenu id="auditoria-persona" ariaLabel="Persona" value={usuario} onChange={setUsuario}
                items={[{ value: '', label: 'Todas' }, ...personas.map((p) => ({ value: p, label: p }))]} />
            </Campo>
            <Campo id="auditoria-grupo" etiqueta="Tipo" className="col-span-2 sm:col-span-1">
              <SelectMenu id="auditoria-grupo" ariaLabel="Tipo" value={grupo} onChange={setGrupo}
                items={[{ value: '', label: 'Todos' }, ...GRUPOS_AUDITORIA.map((g) => ({ value: g.id, label: g.nombre }))]} />
            </Campo>
            <Campo id="auditoria-desde" etiqueta="Desde">
              <CampoFecha id="auditoria-desde" ariaLabel="Desde" vacio="Siempre" valor={desde} onChange={setDesde} max={hasta || undefined} clase={CAMPO_FECHA} permitirBorrar flotante />
            </Campo>
            <Campo id="auditoria-hasta" etiqueta="Hasta">
              <CampoFecha id="auditoria-hasta" ariaLabel="Hasta" vacio="Hoy" valor={hasta} onChange={setHasta} min={desde || undefined} clase={CAMPO_FECHA} permitirBorrar flotante derecha />
            </Campo>
            <Boton icono={RefreshCw} girando={cargando} onClick={actualizar} className="col-span-2 lg:col-span-1">Actualizar</Boton>
          </div>

          {error && <Aviso nivel="error" compact>No se pudo leer la auditoría. Revisa tu conexión y toca Actualizar.</Aviso>}
          {!cargando && !error && lineas.length === 0 && <EstadoVacio compacto icono={ScrollText} titulo="No hay cambios registrados con estos filtros" />}
          <ul className="space-y-2">{lineas.map((l) => <Linea key={l.id} l={l} />)}</ul>
          {cargando && <Cargando variante="linea" />}
          {hayMas && !cargando && <Boton onClick={cargarMas} className="w-full">Cargar más</Boton>}
        </div>
        {enPagina && <PieVersion className="mt-auto shrink-0" />}
      </div>
    </Modal>
  );
}
