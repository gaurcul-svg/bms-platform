import { useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { api } from "./api";
import { EquipmentControl } from "./EquipmentControl";
import { Logo } from "./Logo";

export function StaffDashboard() {
  const { session, logout } = useAuth();
  const token = session!.token;
  const [buildings, setBuildings] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [incidents, setIncidents] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.buildings(token), api.allTickets(token), api.incidents(token)])
      .then(([b, t, i]) => {
        setBuildings(b);
        setTickets(t);
        setIncidents(i);
      })
      .catch((err) => setError(err.message));
  }, [token]);

  async function resolveTicket(id: string) {
    await api.updateTicket(token, id, { status: "RESOLVED" });
    setTickets(await api.allTickets(token));
  }

  return (
    <div className="page">
      <header>
        <div className="brand">
          <Logo />
          <span>VOLTCOIL BMS</span>
        </div>
        <div>
          {session!.user.name} ({session!.user.role}) <button onClick={logout}>Log out</button>
        </div>
      </header>
      <h1>Welcome, {session!.user.name.split(" ")[0]}</h1>
      <p className="text-dim" style={{ marginTop: "-0.75rem", marginBottom: "1.25rem" }}>
        {session!.user.role === "ADMIN" ? "Administrator" : "Facility Manager"} console
      </p>
      {error && <p className="error">{error}</p>}

      <section>
        <h2>Buildings ({buildings.length})</h2>
        <ul>
          {buildings.map((b) => (
            <li key={b.id}>
              {b.name} — {b.address}
            </li>
          ))}
        </ul>
      </section>

      {buildings[0] && <EquipmentControl buildingId={buildings[0].id} />}

      <section>
        <h2>Maintenance tickets</h2>
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Status</th>
              <th>Priority</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {tickets.map((t) => (
              <tr key={t.id}>
                <td>{t.title}</td>
                <td>{t.status}</td>
                <td>{t.priority}</td>
                <td>
                  {t.status !== "RESOLVED" && t.status !== "CLOSED" && (
                    <button onClick={() => resolveTicket(t.id)}>Mark resolved</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>Security incidents</h2>
        <ul>
          {incidents.map((i) => (
            <li key={i.id}>
              [{i.severity}] {i.title} — {i.status}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
