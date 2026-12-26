import { useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { api } from "./api";
import { Logo } from "./Logo";

export function TenantPortal() {
  const { session, logout } = useAuth();
  const token = session!.token;
  const [tickets, setTickets] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [accessHistory, setAccessHistory] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  function refresh() {
    Promise.all([api.myTickets(token), api.myInvoices(token), api.myAccessHistory(token)])
      .then(([t, inv, access]) => {
        setTickets(t);
        setInvoices(inv);
        setAccessHistory(access);
      })
      .catch((err) => setError(err.message));
  }

  useEffect(refresh, [token]);

  async function reportIssue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const buildingId = String(form.get("buildingId"));
    const title = String(form.get("title"));
    const description = String(form.get("description"));
    await api.createTicket(token, { buildingId, title, description });
    e.currentTarget.reset();
    refresh();
  }

  return (
    <div className="page">
      <header>
        <div className="brand">
          <Logo />
          <span>VOLTCOIL BMS</span>
        </div>
        <div>
          {session!.user.name} <button onClick={logout}>Log out</button>
        </div>
      </header>
      <h1>Welcome, {session!.user.name.split(" ")[0]}</h1>
      <p className="text-dim" style={{ marginTop: "-0.75rem", marginBottom: "1.25rem" }}>Tenant portal</p>
      {error && <p className="error">{error}</p>}

      <section>
        <h2>Report a maintenance issue</h2>
        <form onSubmit={reportIssue} className="inline-form">
          <input name="buildingId" placeholder="Building ID" required />
          <input name="title" placeholder="Title" required />
          <input name="description" placeholder="Description" required />
          <button type="submit">Submit</button>
        </form>
      </section>

      <section>
        <h2>My tickets</h2>
        <ul>
          {tickets.map((t) => (
            <li key={t.id}>
              {t.title} — {t.status}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>My invoices</h2>
        <ul>
          {invoices.map((i) => (
            <li key={i.id}>
              ${(i.amountCents / 100).toFixed(2)} — {i.status} (due {new Date(i.dueDate).toLocaleDateString()})
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>My access history</h2>
        <ul>
          {accessHistory.map((e) => (
            <li key={e.id}>
              {e.doorOrGate} — {e.result} ({new Date(e.occurredAt).toLocaleString()})
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
