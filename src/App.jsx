import { Component, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import Login from "./pages/Login/Login";
import Register from "./pages/Register/Register";
import RegisterBarbero from "./pages/ResgisterBarbero/RegisterBarbero";
import RecuperarPassword from "./pages/RecuperarContraseña/RecuperarContraseña";

import BarberoPanel from "./pages/BarberoPanel/BarberoPanel";
import ClientesBarberia from "./pages/ClientesBarberia/ClientesBarberia";
import Pin from "./pages/Pin/Pin";
import Qr from "./pages/Qr/Qr";
import ConfiguracionBarberia from "./pages/ConfiguracionBarberia/ConfiguracionBarberia";

import ClientePanel from "./pages/ClientePanel/ClientePanel";
import ConfiguracionCliente from "./pages/ConfiguracionCliente/ConfiguracionCliente";

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100vh",
            background: "#000000",
            color: "#F8F6EF",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "12px",
            padding: "24px",
            textAlign: "center",
          }}
        >
          <h2 style={{ margin: 0, color: "#D4AF37" }}>Algo salió mal</h2>
          <p style={{ margin: 0, opacity: 0.8 }}>
            Recargá la vista para volver a Koin.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              background: "#D4AF37",
              color: "#121214",
              border: 0,
              borderRadius: "8px",
              padding: "10px 18px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Recargar
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

function RutaFallback() {
  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#000000",
        color: "#F8F6EF",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      Cargando...
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<RutaFallback />}>
          <Routes>
            {/* Auth */}
            <Route path="/" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/register-barbero" element={<RegisterBarbero />} />
            <Route path="/recuperar-password" element={<RecuperarPassword />} />

            {/* Panel Barbero */}
            <Route path="/panel-control" element={<BarberoPanel />} />
            <Route path="/clientes" element={<ClientesBarberia />} />
            <Route path="/pin" element={<Pin />} />
            <Route path="/qr" element={<Qr />} />
            <Route path="/configuracion" element={<ConfiguracionBarberia />} />

            {/* Panel Cliente */}
            <Route path="/cliente-panel" element={<ClientePanel />} />
            <Route path="/configuracion-user" element={<ConfiguracionCliente />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AppErrorBoundary>
  );
}