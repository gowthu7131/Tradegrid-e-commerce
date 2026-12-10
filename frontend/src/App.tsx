import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthModal } from "./components/auth/AuthModal";
import { CartDrawer } from "./components/cart/CartDrawer";
import { ToastStack } from "./components/common/ToastStack";
import { Navbar } from "./components/layout/Navbar";
import { SpotlightModal } from "./components/search/SpotlightModal";
import { AdminVendorsPage } from "./pages/AdminVendorsPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { OrdersPage } from "./pages/OrdersPage";
import { ProductDetailPage } from "./pages/ProductDetailPage";
import { StorefrontPage } from "./pages/StorefrontPage";
import { VendorDashboardPage } from "./pages/VendorDashboardPage";

export function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-canvas text-ink">
        <Navbar />
        <SpotlightModal />
        <CartDrawer />
        <AuthModal />
        <ToastStack />

        <Routes>
          <Route path="/" element={<StorefrontPage />} />
          <Route path="/products/:slug" element={<ProductDetailPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/vendor/dashboard" element={<VendorDashboardPage />} />
          <Route path="/vendor" element={<Navigate to="/vendor/dashboard" replace />} />
          <Route path="/admin/vendors" element={<AdminVendorsPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
