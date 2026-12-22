import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Login from "./pages/Login/Login";
import Register from "./pages/Register/Register";
import RegisterBarbero from "./pages/ResgisterBarbero/RegisterBarbero";
import RecuperarPassword from "./pages/RecuperarContraseña/RecuperarContraseña";
import BarberoPanel from "./pages/BarberoPanel/BarberoPanel";
import ClientePanel from "./pages/ClientePanel/ClientePanel";
import Pin from "./pages/Pin/Pin";
import Qr from "./pages/Qr/Qr";
import ConfiguracionBarberia from "./pages/ConfiguracionBarberia/ConfiguracionBarberia";
import ConfiguracionCliente from "./pages/ConfiguracionCliente/ConfiguracionCliente";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/register-barbero" element={<RegisterBarbero />} />
        <Route path="/recuperar-password" element={<RecuperarPassword />} />

        <Route path="/panel-control" element={<BarberoPanel />} />
        <Route path="/pin" element={<Pin />} />
        <Route path="/qr" element={<Qr />} />
        <Route path="/configuracion" element={<ConfiguracionBarberia />} />

        <Route path="/cliente-panel" element={<ClientePanel />} />
        <Route path="/configuracion-user" element={<ConfiguracionCliente />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}