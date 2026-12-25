import { useAuth } from "./AuthContext";
import { LoginPage } from "./LoginPage";
import { StaffDashboard } from "./StaffDashboard";
import { TenantPortal } from "./TenantPortal";

export default function App() {
  const { session } = useAuth();

  if (!session) {
    return <LoginPage />;
  }

  return session.user.role === "TENANT" ? <TenantPortal /> : <StaffDashboard />;
}
