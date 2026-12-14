import { lazy, Suspense, useState } from 'react';
import { ROLES } from './constants';
import { useAuth } from './hooks/useAuth';
import { useControlRemoto } from './hooks/useControlRemoto';
import { useEstacion } from './hooks/useEstacion';
import { useSaludo } from './hooks/useSaludo';
import { useSombraPermisos } from './hooks/useSombraPermisos';
import SaludoDeEntrada from './components/SaludoDeEntrada';
import { useTema } from './hooks/useTema';
import App from './App.jsx';
import { PuedeVerComprobantes } from './utils/contextoComprobantes';
import { SoloLectura } from './utils/contextoSoloLectura';

// Cada rol de solo lectura tiene su propia pantalla, que se descarga solo si ese rol inicia sesión. Con esos roles la
// app de oficina y técnicos ni se monta (no consulta datos que las reglas les niegan) y su código no cambia.
const AlmacenApp = lazy(() => import('./components/AlmacenApp'));
const PromotoraApp = lazy(() => import('./components/PromotoraApp'));
const FinanzasApp = lazy(() => import('./components/FinanzasApp'));
const InfraestructuraApp = lazy(() => import('./components/InfraestructuraApp'));
const AdministracionApp = lazy(() => import('./components/AdministracionApp'));
const CajaApp = lazy(() => import('./components/CajaApp'));

const PANTALLAS = { [ROLES.ALMACEN]: AlmacenApp, [ROLES.PROMOTORA]: PromotoraApp, [ROLES.FINANZAS]: FinanzasApp, [ROLES.INFRAESTRUCTURA]: InfraestructuraApp, [ROLES.ADMINISTRACION]: AdministracionApp, [ROLES.CAJA]: CajaApp };

// Los módulos que el ADMINISTRADOR abre desde el menú lateral de la oficina: se ven dentro del marco, a la derecha del menú (la oficina sigue montada, oculta, con su estado). Almacén no
// está aquí: App lo pinta con el módulo de Materiales que ya tiene cargado.
const MODULOS_ADMIN = { FINANZAS: FinanzasApp, PROMOTORA: PromotoraApp, INFRAESTRUCTURA: InfraestructuraApp, ADMINISTRACION: AdministracionApp, CAJA: CajaApp };

// Los comprobantes de pago los ven el ADMIN, Administración, Finanzas y el técnico de la orden (ver storage.rules).
const ROLES_QUE_VEN_COMPROBANTES = [ROLES.ADMIN, ROLES.ADMIN_LECTURA, ROLES.ADMINISTRACION, ROLES.FINANZAS, ROLES.TECNICO];

export default function Root() {
  const auth = useAuth();
  // Aquí y no dentro de cada pantalla: así llega a todos los roles.
  useControlRemoto(auth.firebaseUser);
  useEstacion(auth);
  useSombraPermisos(auth);
  // El saludo según la hora, una vez por entrada (ver hooks/useSaludo); también aquí para que llegue a todos los roles.
  const saludo = useSaludo(auth);
  const [oscuro] = useTema(auth.currentUser);
  const [modulo, setModulo] = useState(null);
  const Pantalla = PANTALLAS[auth.role];
  const verComprobantes = ROLES_QUE_VEN_COMPROBANTES.includes(auth.role);
  if (Pantalla) {
    return (
      <PuedeVerComprobantes.Provider value={verComprobantes}>
        <Suspense fallback={<div className="min-h-dvh bg-zinc-950" />}>
          <Pantalla auth={auth} />
        </Suspense>
        <SaludoDeEntrada saludo={saludo} oscuro={oscuro} />
      </PuedeVerComprobantes.Provider>
    );
  }
  const soloLectura = auth.role === ROLES.ADMIN_LECTURA;
  const esAdmin = auth.role === ROLES.ADMIN || soloLectura;
  // El administrador ve Ventas como la ve "ver todas": las instalaciones de todas las promotoras y las averías LOS, solo lectura (sin "Nueva venta").
  const authDe = (id) => (id === 'PROMOTORA' ? { ...auth, verTodasInstalaciones: true, puedeCrearVentas: false, promotoraClaves: [], promotoraNombres: [] } : auth);
  const renderModulo = (id, { onAbrirMenu }) => {
    const Modulo = MODULOS_ADMIN[id];
    return Modulo ? (
      <Suspense fallback={<div className="min-h-dvh bg-zinc-950" />}>
        <Modulo auth={authDe(id)} onAbrirMenu={onAbrirMenu} />
      </Suspense>
    ) : null;
  };
  return (
    <PuedeVerComprobantes.Provider value={verComprobantes}>
      <SoloLectura.Provider value={soloLectura}>
        <App auth={auth} moduloActivo={esAdmin ? modulo : null} onAbrirModulo={setModulo} renderModulo={renderModulo} />
        <SaludoDeEntrada saludo={saludo} oscuro={oscuro} />
      </SoloLectura.Provider>
    </PuedeVerComprobantes.Provider>
  );
}
