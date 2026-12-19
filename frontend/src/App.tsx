import { Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
import Layout from "./components/Layout";
import { Spinner } from "./components/ui";
import { useAuth } from "./lib/auth";
import Home from "./pages/Home";
import { LoginPage, RegisterPage } from "./pages/AuthPages";
import { ChannelDetailPage, ChannelsPage, LivesPage, VideosPage } from "./pages/Channels";
import UpgradePage from "./pages/Upgrade";
import ProfilePage from "./pages/Profile";
import SupportPage from "./pages/Support";
import AdminPage from "./pages/Admin";
import { CopyrightPage, DisclaimerPage, PrivacyPage, TermsPage } from "./pages/StaticPages";
import { EmptyState } from "./components/ui";
import { btnPrimary } from "./components/ui";
import { Link } from "react-router-dom";

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Đang kiểm tra phiên đăng nhập..." />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AdminOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Đang kiểm tra phiên đăng nhập..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "admin") {
    return (
      <div className="py-10">
        <EmptyState title="Trang này chỉ dành cho quản trị viên">
          Tài khoản của bạn không có quyền quản trị. Nếu cần hỗ trợ, hãy vào trang Hỗ trợ.
          <div className="mt-4">
            <Link to="/support" className={btnPrimary}>Đi tới trang Hỗ trợ</Link>
          </div>
        </EmptyState>
      </div>
    );
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="channels" element={<Protected><ChannelsPage /></Protected>} />
        <Route path="channels/:id" element={<Protected><ChannelDetailPage /></Protected>} />
        <Route path="videos" element={<Protected><VideosPage /></Protected>} />
        <Route path="lives" element={<Protected><LivesPage /></Protected>} />
        <Route path="upgrade" element={<UpgradePage />} />
        <Route path="profile" element={<Protected><ProfilePage /></Protected>} />
        <Route path="support" element={<Protected><SupportPage /></Protected>} />
        <Route path="admin" element={<AdminOnly><AdminPage /></AdminOnly>} />
        <Route path="terms" element={<TermsPage />} />
        <Route path="terms.html" element={<TermsPage />} />
        <Route path="privacy-policy" element={<PrivacyPage />} />
        <Route path="privacy-policy.html" element={<PrivacyPage />} />
        <Route path="disclaimer" element={<DisclaimerPage />} />
        <Route path="disclaimer.html" element={<DisclaimerPage />} />
        <Route path="copyright" element={<CopyrightPage />} />
        <Route path="*" element={
          <div className="py-16">
            <EmptyState title="Không tìm thấy trang này (404)">
              Đường dẫn bạn mở không tồn tại trong bản clone.
              <div className="mt-4">
                <Link to="/" className={btnPrimary}>Về trang chủ</Link>
              </div>
            </EmptyState>
          </div>
        } />
      </Route>
    </Routes>
  );
}
