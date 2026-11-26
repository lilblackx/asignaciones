import { useEffect, useState } from 'react';
import { Download, EllipsisVertical, Share, Smartphone, SquarePlus } from 'lucide-react';
import PieVersion from './PieVersion';
import Boton from './Boton';
import { logosDeTemporada } from '../utils/temporada';

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
const isMobileUA = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

// Al probar la app en local (`npm run dev`, también desde un celular por la red) no se exige instalarla: el servidor de desarrollo no puede instalarse como app ni registra las notificaciones. En producción (la
// versión compilada) import.meta.env.DEV es siempre false, así que la barrera sigue igual. Para probar la barrera en local: VITE_EXIGIR_INSTALACION=true en .env.development.local.
const SIN_INSTALAR_EN_LOCAL = Boolean(import.meta.env?.DEV) && import.meta.env?.VITE_EXIGIR_INSTALACION !== 'true';

// Los pushes solo llegan con el teléfono bloqueado / la app cerrada si está
// instalada (Service Worker persistente). En iPhone es obligatorio para que
// el push funcione del todo; en Android/desktop es mejora, pero acá se exige
// igual en mobile para no depender de que cada quien lo haga por su cuenta.
export default function InstallGate({ children }) {
  const [standalone, setStandalone] = useState(isStandalone());
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installing, setInstalling] = useState(false);
  // Lo que se le dice a quien toca "Ya la instalé, continuar" y todavía no está abierta como app instalada.
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    if (SIN_INSTALAR_EN_LOCAL || !isMobileUA() || standalone) return;

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    const onInstalled = () => setStandalone(true);
    const mq = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = (e) => setStandalone(e.matches);

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    mq.addEventListener('change', onDisplayModeChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      mq.removeEventListener('change', onDisplayModeChange);
    };
  }, [standalone]);

  if (SIN_INSTALAR_EN_LOCAL || !isMobileUA() || standalone) return children;

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setInstalling(false);
    if (outcome === 'accepted') setStandalone(true);
    setDeferredPrompt(null);
  };

  const logos = logosDeTemporada();
  // Los pasos para instalarla a mano: en iPhone, desde Safari; en Android sin el botón de instalar, desde el menú del navegador.
  const pasos = isIos()
    ? { donde: 'En iPhone (Safari)', lista: [[Share, <>Toca <strong>Compartir</strong></>], [SquarePlus, <>Elige <strong>"Agregar a inicio"</strong></>], [Smartphone, 'Abre la app desde el ícono nuevo, no desde Safari']] }
    : { donde: 'Desde el navegador', lista: [[EllipsisVertical, 'Abre el menú del navegador'], [SquarePlus, <>Elige <strong>"Instalar app"</strong> o <strong>"Agregar a pantalla de inicio"</strong></>], [Smartphone, 'Abre la app desde el ícono nuevo']] };

  return (
    <div className="min-h-dvh bg-fondo flex flex-col font-sans">
      <div className="bg-black px-6 pt-10 pb-8 text-center rounded-b-[32px]">
        <img src={logos.login512} width={logos.login512Ancho} height={logos.login512Alto} alt="Network Speed" className="mx-auto w-44 h-auto" />
        <h1 className="mt-3 text-lg font-black text-white">Instala la app para continuar</h1>
        <p className="mt-1 text-sm text-zinc-300 max-w-sm mx-auto">Así te llegan las órdenes nuevas aunque el teléfono esté bloqueado.</p>
      </div>
      <div className="flex-1 w-full max-w-md mx-auto p-5 space-y-4">
        {!isIos() && deferredPrompt ? (
          <Boton variante="principal" tamano="grande" icono={Download} className="w-full h-12" onClick={handleInstallClick} disabled={installing}>
            {installing ? 'Instalando...' : 'Instalar app'}
          </Boton>
        ) : (
          <div className="bg-card rounded-card shadow-card p-5">
            <p className="text-xs font-bold text-muted-foreground mb-3">{pasos.donde}</p>
            <ol className="space-y-3">
              {pasos.lista.map(([Icono, texto], i) => (
                <li key={i} className="flex items-center gap-3">
                  <span className="shrink-0 w-8 h-8 rounded-full bg-secondary text-foreground text-sm font-black inline-flex items-center justify-center">{i + 1}</span>
                  <p className="flex-1 min-w-0 text-sm text-foreground">{texto}</p>
                  <Icono className="shrink-0 w-5 h-5 text-red-700 dark:text-red-400" aria-hidden="true" />
                </li>
              ))}
            </ol>
          </div>
        )}

        <Boton
          variante="secundario"
          tamano="grande"
          className="w-full h-12"
          onClick={() => {
            const instalada = isStandalone();
            setStandalone(instalada);
            // Instalada o no, solo cuenta si esta ventana se abrió desde el ícono de la pantalla de inicio; si no, se explica qué hacer.
            setAviso(instalada ? '' : 'Todavía estás en el navegador, no en la app instalada. Cierra esta pestaña y abre la app desde su ícono en la pantalla de inicio. Si no hay ícono, instálala desde el menú del navegador.');
          }}
        >
          Ya la instalé, continuar
        </Boton>
        {aviso && <p role="alert" className="text-sm font-bold text-amber-800 dark:text-amber-300 leading-snug text-center">{aviso}</p>}
      </div>
      <PieVersion />
    </div>
  );
}
