import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import MainPage from "./pages/MainPage";
import CourseDetailPage from "./pages/CourseDetailPage";
import CabinetPage from "./pages/CabinetPage";
import LegalPage from "./pages/LegalPage";
import ProtectedRoute from "./auth/ProtectedRoute";
import RouteTracker from "./analytics/RouteTracker";
import CookieConsent from "./analytics/CookieConsent";

export default function App() {
  return (
    <BrowserRouter>
      <RouteTracker />
      <CookieConsent />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot" element={<ForgotPasswordPage />} />
        <Route path="/" element={<MainPage />} />
        <Route path="/courses/:id" element={<CourseDetailPage />} />
        <Route path="/legal" element={<Navigate to="/legal/privacy" replace />} />
        <Route path="/legal/:section" element={<LegalPage />} />
        <Route
          path="/cabinet/*"
          element={
            <ProtectedRoute>
              <CabinetPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}