import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
} from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { I18nProvider } from "@/contexts/I18nContext";
import { NotificationsProvider } from "@/contexts/NotificationsContext";
import { SplashScreen } from "@/components/common/SplashScreen";
import { LoginPage } from "@/pages/auth/LoginPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";

const LeaderLayout = lazy(() =>
  import("@/pages/leader/LeaderLayout").then((m) => ({
    default: m.LeaderLayout,
  })),
);
const LeaderDashboardPage = lazy(() =>
  import("@/pages/leader/LeaderDashboardPage").then((m) => ({
    default: m.LeaderDashboardPage,
  })),
);
const LeaderMeetingsPage = lazy(() =>
  import("@/pages/leader/LeaderMeetingsPage").then((m) => ({
    default: m.LeaderMeetingsPage,
  })),
);
const LeaderReportsPage = lazy(() =>
  import("@/pages/leader/LeaderReportsPage").then((m) => ({
    default: m.LeaderReportsPage,
  })),
);
const LeaderGroupPage = lazy(() =>
  import("@/pages/leader/LeaderGroupPage").then((m) => ({
    default: m.LeaderGroupPage,
  })),
);
const LeaderNotificationsPage = lazy(() =>
  import("@/pages/leader/LeaderNotificationsPage").then((m) => ({
    default: m.LeaderNotificationsPage,
  })),
);
const LeaderProfilePage = lazy(() =>
  import("@/pages/leader/LeaderProfilePage").then((m) => ({
    default: m.LeaderProfilePage,
  })),
);

const MemberLayout = lazy(() =>
  import("@/pages/member/MemberLayout").then((m) => ({
    default: m.MemberLayout,
  })),
);
const MemberDashboardPage = lazy(() =>
  import("@/pages/member/MemberDashboardPage").then((m) => ({
    default: m.MemberDashboardPage,
  })),
);
const MemberScanPage = lazy(() =>
  import("@/pages/member/MemberScanPage").then((m) => ({
    default: m.MemberScanPage,
  })),
);
const MemberHistoryPage = lazy(() =>
  import("@/pages/member/MemberHistoryPage").then((m) => ({
    default: m.MemberHistoryPage,
  })),
);
const MemberNotificationsPage = lazy(() =>
  import("@/pages/member/MemberNotificationsPage").then((m) => ({
    default: m.MemberNotificationsPage,
  })),
);
const MemberProfilePage = lazy(() =>
  import("@/pages/member/MemberProfilePage").then((m) => ({
    default: m.MemberProfilePage,
  })),
);

function RouteFallback() {
  return (
    <div className="py-20 flex justify-center">
      <span className="w-8 h-8 border-2 border-slate-300 border-t-[#0077BE] rounded-full animate-spin" />
    </div>
  );
}

function ProtectedRoute() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/" replace />;
  return <Outlet />;
}

function LeaderRoute() {
  const { selectedRole, profile, isLoading } = useAuth();
  if (isLoading) return null;
  const isLeaderRole =
    selectedRole === "LEADER" ||
    profile?.role === "LEADER" ||
    profile?.role === "ADMIN" ||
    profile?.role === "SUPER_ADMIN";
  if (!isLeaderRole) return <Navigate to="/member/dashboard" replace />;
  return <Outlet />;
}

function AppRoutes() {
  const { isLoading } = useAuth();

  return (
    <>
      <SplashScreen ready={!isLoading} />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<LeaderRoute />}>
              <Route path="/leader" element={<LeaderLayout />}>
                <Route
                  index
                  element={<Navigate to="/leader/dashboard" replace />}
                />
                <Route path="dashboard" element={<LeaderDashboardPage />} />
                <Route path="meetings" element={<LeaderMeetingsPage />} />
                <Route path="reports" element={<LeaderReportsPage />} />
                <Route path="group" element={<LeaderGroupPage />} />
                <Route
                  path="notifications"
                  element={<LeaderNotificationsPage />}
                />
                <Route path="profile" element={<LeaderProfilePage />} />
              </Route>
            </Route>

            <Route path="/member" element={<MemberLayout />}>
              <Route
                index
                element={<Navigate to="/member/dashboard" replace />}
              />
              <Route path="dashboard" element={<MemberDashboardPage />} />
              <Route path="scan" element={<MemberScanPage />} />
              <Route path="history" element={<MemberHistoryPage />} />
              <Route
                path="notifications"
                element={<MemberNotificationsPage />}
              />
              <Route path="profile" element={<MemberProfilePage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  );
}

export function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <NotificationsProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </NotificationsProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
export default App;
