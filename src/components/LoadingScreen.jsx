import { AlertTriangle } from 'lucide-react';
import Cargando from './Cargando';
import PieVersion from './PieVersion';
import Boton from './Boton';

export default function LoadingScreen({ isDarkMode, connectionError }) {
  return (
    <div className={`min-h-dvh ${isDarkMode ? 'dark' : ''}`}>
      <div className="min-h-dvh bg-fondo flex flex-col transition-colors duration-200">
        {connectionError ? (
          <div className="flex-1 flex flex-col items-center justify-center p-4 text-center">
            <AlertTriangle className="w-12 h-12 text-red-600 mb-4" />
            <h2 className="text-card-foreground font-bold mb-1">No se pudo conectar</h2>
            <p className="text-muted-foreground text-sm mb-4 max-w-xs">Revisa tu conexión a internet e intenta de nuevo.</p>
            <Boton variante="principal" tamano="grande" type="button" onClick={() => window.location.reload()}>Reintentar</Boton>
          </div>
        ) : (
          <Cargando variante="pantalla" texto="Conectando a la nube..." />
        )}
        <PieVersion />
      </div>
    </div>
  );
}
