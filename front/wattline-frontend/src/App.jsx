import { Route, Routes } from "react-router-dom";
import Header from "./components/Header";
import Toasts from "./components/Toasts";
import CartDrawer from "./components/CartDrawer";
import Shop from "./pages/Shop";
import Pipeline from "./pages/Pipeline";
import Dashboard from "./pages/Dashboard";

export default function App() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Shop />} />
        <Route path="/pipeline" element={<Pipeline />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="*" element={<Shop />} />
      </Routes>
      <CartDrawer />
      <Toasts />
    </>
  );
}
