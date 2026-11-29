import { BarChart, Search, X } from 'lucide-react';
import ReportDetailsView from './reports/ReportDetailsView';
import ArchivedSearchResults from './reports/ArchivedSearchResults';
import ContenidoConPie from '../ContenidoConPie';
import ReportsHistoryView from './reports/ReportsHistoryView';
import Modal, { CENTRADO_AMPLIO, PANEL_COMPLETO, PANEL_PAGINA } from '../Modal';
import EncabezadoModulo from '../EncabezadoModulo';
import { BUSCADOR } from '../estilos';

export default function ReportsModal({
  reports,
  hasMoreReports,
  isLoadingReports,
  onLoadMoreReports,
  selectedReportForDetails,
  setSelectedReportForDetails,
  reportSearchTerm,
  setReportSearchTerm,
  archivedSearchResults,
  getTecnicoColor,
  onRequestCierre,
  isAdmin,
  usuario,
  resumenHoy,
  onClose, enPagina = false }) {
  const closeModal = () => {
    setSelectedReportForDetails(null);
    setReportSearchTerm('');
    onClose();
  };

  return (
    <Modal enPagina={enPagina} onClose={closeModal} onVolver={selectedReportForDetails ? () => setSelectedReportForDetails(null) : undefined} zIndexClass="z-[60]" completa>
      <div className={enPagina ? PANEL_PAGINA : `bg-card rounded-card shadow-2xl w-full max-w-4xl max-h-[90dvh] overflow-hidden border border-border flex flex-col ${PANEL_COMPLETO}`}>
        {selectedReportForDetails ? (
          <ReportDetailsView
            enPagina={enPagina}
            report={selectedReportForDetails}
            getTecnicoColor={getTecnicoColor}
            onBack={() => setSelectedReportForDetails(null)}
            onClose={closeModal}
          />
        ) : (
          <>
            <EncabezadoModulo Icono={BarChart} titulo="Cierre diario" onClose={closeModal} enPagina={enPagina} />

            <div className={`p-6 overflow-y-auto flex-1 bg-fondo ${CENTRADO_AMPLIO}`}>
              <ContenidoConPie activo={enPagina}>
              <ReportsHistoryView
                reports={reports}
                hasMoreReports={hasMoreReports}
                isLoadingReports={isLoadingReports}
                onLoadMoreReports={onLoadMoreReports}
                onRequestCierre={onRequestCierre}
                onViewReport={setSelectedReportForDetails}
                isAdmin={isAdmin}
                usuario={usuario}
                resumenHoy={resumenHoy}
                buscador={(
                  // Busca entre las órdenes ya archivadas (en los cierres), no en la lista de hoy.
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" aria-hidden="true" />
                    <label htmlFor="report-search" className="sr-only">Buscar una orden en los cierres</label>
                    <input id="report-search" type="text" placeholder="Buscar una orden: código, nombre o cédula" className={BUSCADOR} value={reportSearchTerm} onChange={(e) => setReportSearchTerm(e.target.value)} />
                    {reportSearchTerm && (
                      <button type="button" onClick={() => setReportSearchTerm('')} aria-label="Limpiar búsqueda" className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 inline-flex items-center justify-center text-muted-foreground hover:text-foreground"><X className="w-5 h-5" aria-hidden="true" /></button>
                    )}
                  </div>
                )}
                resultadosBusqueda={reportSearchTerm.trim() !== '' ? (
                  <ArchivedSearchResults
                    archivedSearchResults={archivedSearchResults}
                    hasMoreReports={hasMoreReports}
                    isLoadingReports={isLoadingReports}
                    onLoadMoreReports={onLoadMoreReports}
                  />
                ) : null}
              />
              </ContenidoConPie>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
