import { BarChart } from 'lucide-react';
import ReportDetailsView from './reports/ReportDetailsView';
import ArchivedSearchResults from './reports/ArchivedSearchResults';
import ContenidoConPie from '../ContenidoConPie';
import ReportsHistoryView from './reports/ReportsHistoryView';
import Modal, { CENTRADO_AMPLIO, PANEL_COMPLETO, PANEL_PAGINA } from '../Modal';
import EncabezadoModulo from '../EncabezadoModulo';
import Buscador from '../Buscador';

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
                  <Buscador id="report-search" valor={reportSearchTerm} onCambiar={setReportSearchTerm} etiqueta="Buscar una orden en los cierres" placeholder="Buscar una orden: código, nombre o cédula" />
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
