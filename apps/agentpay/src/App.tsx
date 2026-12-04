import { useState, useMemo, type ReactNode } from "react";
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock3,
  CreditCard,
  Gauge,
  Leaf,
  Plus,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import {
  evaluatePaymentPolicy,
  SimulatedPaymentAdapter,
  WorkflowEngine,
  type AuditEvent,
  type PaymentPolicy,
  type WorkflowRequest,
  type WorkflowSnapshot,
} from "@agentflow/core";

// ─── Persistence ──────────────────────────────────────────────────────────────

const STORAGE_KEY = "agentflow-agentpay-v1";
const POLICY_KEY  = "agentflow-agentpay-policy-v1";

const DEFAULT_POLICY: PaymentPolicy = {
  perTransactionCap:   500,
  dailyCap:           1000,
  spentToday:          180,
  allowlist: ["studio@example.test", "cloud@example.test", "design@example.test"],
  requireApprovalAbove: 100,
};

function loadPolicy(): PaymentPolicy {
  try {
    const raw = localStorage.getItem(POLICY_KEY);
    if (raw) return JSON.parse(raw) as PaymentPolicy;
  } catch { /* ignore */ }
  return { ...DEFAULT_POLICY };
}

function savePolicy(p: PaymentPolicy) {
  localStorage.setItem(POLICY_KEY, JSON.stringify(p));
}

// Seed the engine once at module load.
const engine = new WorkflowEngine("Isaac · Owner");
const _saved = localStorage.getItem(STORAGE_KEY);
if (_saved) {
  try { engine.restore(JSON.parse(_saved) as WorkflowSnapshot); }
  catch { localStorage.removeItem(STORAGE_KEY); }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(engine.getSnapshot()));
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(n);

/** Sum of amounts that are still in-flight or executed (counts against daily cap). */
function reservedToday(snapshot: WorkflowSnapshot): number {
  return snapshot.requests.reduce((sum, r) => {
    if (r.payload.kind !== "payment") return sum;
    if (!["pending_approval", "approved", "executed"].includes(r.status)) return sum;
    return sum + r.payload.amount;
  }, 0);
}

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = "overview" | "policy" | "audit";

type FormErrors = {
  recipient?: string;
  amount?: string;
  purpose?: string;
};

// ─── Validation (pure, no core dependency) ───────────────────────────────────

function validateForm(recipient: string, amount: string, purpose: string): FormErrors {
  const errors: FormErrors = {};
  if (!recipient.trim()) errors.recipient = "Recipient is required.";
  else if (!recipient.includes("@")) errors.recipient = "Enter a valid email address.";
  const n = Number(amount);
  if (!amount.trim() || Number.isNaN(n)) errors.amount = "Enter a numeric amount.";
  else if (n <= 0) errors.amount = "Amount must be greater than zero.";
  if (!purpose.trim()) errors.purpose = "Describe the purpose of this payment.";
  return errors;
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [rev, setRev]     = useState(0);
  const [tab, setTab]     = useState<Tab>("overview");
  const [policy, setPolicyState] = useState<PaymentPolicy>(loadPolicy);
  const [receipt, setReceipt]    = useState<WorkflowRequest | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Form
  const [recipient, setRecipient] = useState("studio@example.test");
  const [amount,    setAmount]    = useState("240");
  const [purpose,   setPurpose]   = useState("Monthly design services");

  // Policy edit (uncommitted until saved)
  const [editCap,          setEditCap]          = useState(String(policy.perTransactionCap));
  const [editDaily,        setEditDaily]        = useState(String(policy.dailyCap));
  const [editApprovalAbove, setEditApprovalAbove] = useState(String(policy.requireApprovalAbove));
  const [editAllowlist,    setEditAllowlist]    = useState(policy.allowlist.join(", "));

  const snapshot = engine.getSnapshot();
  const pending   = snapshot.requests.filter(r => r.status === "pending_approval");
  const completed = snapshot.requests.filter(r => r.status === "executed");
  const totalExec = completed.reduce(
    (s, r) => s + (r.payload.kind === "payment" ? r.payload.amount : 0), 0
  );

  // Live policy decision preview while the user is filling the form.
  const liveDecision = useMemo(() => {
    const n = Number(amount);
    if (!recipient.trim() || !amount.trim() || n <= 0) return null;
    const livePolicy: PaymentPolicy = {
      ...policy,
      spentToday: policy.spentToday + reservedToday(engine.getSnapshot()),
    };
    return evaluatePaymentPolicy(
      { kind: "payment", recipient, amount: n, currency: "USD", purpose },
      livePolicy
    );
  }, [recipient, amount, purpose, policy, rev]); // rev forces recompute after mutations

  const formErrors = submitted ? validateForm(recipient, amount, purpose) : {};
  const hasErrors  = Object.keys(validateForm(recipient, amount, purpose)).length > 0;

  const update = () => { persist(); setRev(v => v + 1); };

  const handleSubmit = () => {
    setSubmitted(true);
    if (hasErrors) return;
    const livePolicy: PaymentPolicy = {
      ...policy,
      spentToday: policy.spentToday + reservedToday(engine.getSnapshot()),
    };
    engine.createRequest(
      { kind: "payment", recipient, amount: Number(amount), currency: "USD", purpose },
      livePolicy,
      "Agent · Procurement"
    );
    setSubmitted(false);
    setRecipient("studio@example.test");
    setAmount("240");
    setPurpose("Monthly design services");
    update();
  };

  const approve = (id: string) => { engine.approve(id); update(); };
  const reject  = (id: string) => { engine.reject(id);  update(); };

  const execute = async (id: string) => {
    const result = await engine.execute(id, new SimulatedPaymentAdapter());
    const updated: PaymentPolicy = {
      ...policy,
      spentToday: policy.spentToday + reservedToday(engine.getSnapshot()),
    };
    setPolicyState(updated);
    savePolicy(updated);
    setReceipt(result);
    update();
  };

  const updatePolicy = () => {
    const updated: PaymentPolicy = {
      perTransactionCap:    Number(editCap)          || policy.perTransactionCap,
      dailyCap:             Number(editDaily)         || policy.dailyCap,
      spentToday:           policy.spentToday,
      requireApprovalAbove: Number(editApprovalAbove) || policy.requireApprovalAbove,
      allowlist: editAllowlist.split(",").map(s => s.trim()).filter(Boolean),
    };
    setPolicyState(updated);
    savePolicy(updated);
    setTab("overview");
  };

  const reset = () => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(POLICY_KEY);
    location.reload();
  };

  return (
    <div className="app-shell">
      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Leaf size={16}/></div>
          <div><b>agentflow</b><small>AGENTPAY</small></div>
        </div>
        <div className="workspace">
          <span className="avatar">IO</span>
          <div><b>Isaac's workspace</b><small>Personal environment</small></div>
          <span className="chevron">⌄</span>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <NavItem icon={<Gauge size={17}/>}      label="Overview"         active={tab === "overview"}  onClick={() => setTab("overview")} />
        <NavItem icon={<CreditCard size={17}/>} label="Payments"         active={false}               badge={pending.length || undefined} />
        <NavItem icon={<ShieldCheck size={17}/>} label="Policy"          active={tab === "policy"}    onClick={() => setTab("policy")} />
        <NavItem icon={<Activity size={17}/>}   label="Audit"            active={tab === "audit"}     onClick={() => setTab("audit")} />
        <div className="sidebar-bottom">
          <div className="secure">
            <ShieldCheck size={16}/>
            <span><b>Policy engine active</b><small>Demo rules enforced</small></span>
          </div>
          <button className="text-button" onClick={reset}>Reset demo data</button>
        </div>
      </aside>

      {/* ── Main ────────────────────────────────────────────────────────── */}
      <main className="main">
        <header className="topbar">
          <div><span className="crumb">Applications /</span> <b>AgentPay</b></div>
          <div className="top-actions">
            <span className="demo-pill"><i/> SIMULATION MODE — no real payments</span>
            <span className="avatar">IO</span>
          </div>
        </header>

        <section className="content">

          {/* ── OVERVIEW ──────────────────────────────────────────────── */}
          {tab === "overview" && <>

            <div className="page-heading">
              <div>
                <div className="eyebrow">PAYMENT GOVERNANCE</div>
                <h1>Payment requests</h1>
                <p>Every agent payment is evaluated against your policy before anything moves.</p>
              </div>
            </div>

            {/* Receipt overlay */}
            {receipt && receipt.payload.kind === "payment" && (
              <div className="receipt-panel">
                <div className="receipt-head">
                  <CheckCircle2 size={22} className="receipt-icon"/>
                  <div>
                    <b>Simulated payment complete</b>
                    <small>No funds were transferred. This is a demo execution.</small>
                  </div>
                  <button className="icon-close" onClick={() => setReceipt(null)}><X size={16}/></button>
                </div>
                <div className="receipt-body">
                  <div className="receipt-row"><span>Amount</span><strong>{money(receipt.payload.amount)}</strong></div>
                  <div className="receipt-row"><span>Recipient</span><strong>{receipt.payload.recipient}</strong></div>
                  <div className="receipt-row"><span>Purpose</span><strong>{receipt.payload.purpose}</strong></div>
                  <div className="receipt-row"><span>Status</span><Status status={receipt.status}/></div>
                  <div className="receipt-row"><span>Result</span><span className="muted">{receipt.executionResult}</span></div>
                </div>
              </div>
            )}

            <div className="metrics">
              <Metric icon={<Wallet/>}      label="Executed (simulated)"  value={String(completed.length)}  trend="No funds transferred"/>
              <Metric icon={<Clock3/>}      label="Awaiting approval"     value={String(pending.length)}     trend="Human review required"/>
              <Metric icon={<ArrowUpRight/>} label="Simulated volume"     value={money(totalExec)}           trend="Demo only"/>
              <Metric icon={<ShieldCheck/>} label="Daily cap remaining"   value={money(Math.max(0, policy.dailyCap - policy.spentToday - reservedToday(snapshot)))} trend={`${money(policy.dailyCap)} limit`}/>
            </div>

            <div className="two-col">
              {/* ── Request form ── */}
              <section className="panel">
                <div className="panel-head">
                  <div><h2>New payment request</h2><p>Submit a payment for policy evaluation.</p></div>
                  <span className="icon-box"><Plus size={18}/></span>
                </div>

                <div className="form-grid">
                  <label>
                    Recipient email
                    <input
                      value={recipient}
                      onChange={e => setRecipient(e.target.value)}
                      placeholder="vendor@example.test"
                      aria-invalid={!!formErrors.recipient}
                    />
                    {formErrors.recipient && <span className="field-error">{formErrors.recipient}</span>}
                  </label>
                  <label>
                    Amount (USD)
                    <input
                      type="number" min="0.01" step="0.01"
                      value={amount}
                      onChange={e => setAmount(e.target.value)}
                      aria-invalid={!!formErrors.amount}
                    />
                    {formErrors.amount && <span className="field-error">{formErrors.amount}</span>}
                  </label>
                  <label className="full">
                    Payment purpose
                    <input
                      value={purpose}
                      onChange={e => setPurpose(e.target.value)}
                      placeholder="What is this payment for?"
                      aria-invalid={!!formErrors.purpose}
                    />
                    {formErrors.purpose && <span className="field-error">{formErrors.purpose}</span>}
                  </label>
                </div>

                {/* Live policy decision badge */}
                {liveDecision ? (
                  <DecisionBadge outcome={liveDecision.outcome} reason={liveDecision.reason}/>
                ) : (
                  <div className="policy-preview">
                    <ShieldCheck size={17}/>
                    <div>
                      <b>Active policy</b>
                      <small>
                        Up to {money(policy.perTransactionCap)} per payment · {money(policy.dailyCap)} daily cap ·
                        Approval above {money(policy.requireApprovalAbove)} · Allowlisted recipients only
                      </small>
                    </div>
                  </div>
                )}

                <button className="primary-button wide" onClick={handleSubmit}>
                  Submit payment request <ArrowUpRight size={16}/>
                </button>
              </section>

              {/* ── Approval queue ── */}
              <section className="panel">
                <div className="panel-head">
                  <div><h2>Approval queue</h2><p>Requests that need your decision before execution.</p></div>
                  {pending.length > 0 && <span className="count-pill">{pending.length} pending</span>}
                </div>
                {pending.length === 0
                  ? <Empty title="Queue is empty" body="Requests above your approval threshold will appear here."/>
                  : pending.map(r => r.payload.kind === "payment" && (
                    <div className="request-card" key={r.id}>
                      <div className="request-top">
                        <div className="request-icon"><CreditCard size={18}/></div>
                        <span className="status pending_approval">Needs review</span>
                      </div>
                      <h3>{money(r.payload.amount)}</h3>
                      <p>{r.payload.recipient}</p>
                      <small>{r.payload.purpose}</small>
                      <div className="reason">
                        <ShieldAlert size={12}/> {r.decisionReason}
                      </div>
                      <div className="button-row">
                        <button className="approve-button" onClick={() => approve(r.id)}>
                          <Check size={15}/> Approve
                        </button>
                        <button className="reject-button" onClick={() => reject(r.id)}>
                          <X size={15}/> Reject
                        </button>
                      </div>
                    </div>
                  ))
                }
              </section>
            </div>

            {/* ── Activity table ── */}
            <section className="panel table-panel">
              <div className="panel-head">
                <div><h2>Payment activity</h2><p>All requests, from creation to outcome.</p></div>
                <span className="live-label"><i/> LIVE</span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>PAYMENT</th><th>RECIPIENT</th><th>STATUS</th><th>POLICY DECISION</th><th>CREATED</th><th>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.requests.length === 0 && (
                      <tr><td colSpan={6}>
                        <Empty title="No requests yet" body="Submit your first request above to begin."/>
                      </td></tr>
                    )}
                    {snapshot.requests.map(r => r.payload.kind === "payment" && (
                      <tr key={r.id}>
                        <td><b>{money(r.payload.amount)}</b><small>{r.payload.purpose}</small></td>
                        <td>{r.payload.recipient}</td>
                        <td><Status status={r.status}/></td>
                        <td><span className="muted" style={{maxWidth:200}}>{r.decisionReason}</span></td>
                        <td>{new Date(r.createdAt).toLocaleString()}</td>
                        <td>
                          {r.status === "approved" && (
                            <button className="mini-button" onClick={() => execute(r.id)}>
                              <Receipt size={12}/> Execute demo
                            </button>
                          )}
                          {r.status === "executed" && (
                            <span style={{color:"#6ed9b5",fontSize:10}}>✓ Simulated</span>
                          )}
                          {(r.status === "denied" || r.status === "rejected" || r.status === "failed") && (
                            <span style={{color:"#f09caa",fontSize:10}}>
                              <XCircle size={11}/> {r.status}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>}

          {/* ── POLICY ────────────────────────────────────────────────── */}
          {tab === "policy" && (
            <section className="panel" style={{maxWidth:580}}>
              <div className="panel-head">
                <div><h2>Payment policy</h2><p>These rules govern every future payment request.</p></div>
                <ShieldCheck size={20}/>
              </div>

              {/* Live summary of current policy */}
              <div className="policy-summary">
                <PolicyRow label="Per-transaction cap"  value={money(policy.perTransactionCap)}/>
                <PolicyRow label="Daily cap"            value={money(policy.dailyCap)}/>
                <PolicyRow label="Approval above"       value={money(policy.requireApprovalAbove)}/>
                <PolicyRow label="Allowlisted"          value={policy.allowlist.length === 0 ? "Anyone (no allowlist)" : policy.allowlist.join(", ")}/>
                <PolicyRow label="Spent today (baseline)" value={money(policy.spentToday)}/>
              </div>

              <div className="form-grid" style={{marginTop:20}}>
                <label>
                  Per-transaction cap (USD)
                  <input type="number" min="0" value={editCap} onChange={e => setEditCap(e.target.value)}/>
                </label>
                <label>
                  Daily cap (USD)
                  <input type="number" min="0" value={editDaily} onChange={e => setEditDaily(e.target.value)}/>
                </label>
                <label>
                  Require approval above (USD)
                  <input type="number" min="0" value={editApprovalAbove} onChange={e => setEditApprovalAbove(e.target.value)}/>
                </label>
                <label className="full">
                  Allowlisted recipients (comma-separated; leave blank to allow anyone)
                  <input
                    value={editAllowlist}
                    onChange={e => setEditAllowlist(e.target.value)}
                    placeholder="vendor@example.test, partner@example.test"
                  />
                </label>
              </div>

              <div className="button-row" style={{marginTop:18}}>
                <button className="primary-button" onClick={updatePolicy}>
                  <Check size={15}/> Save policy
                </button>
                <button className="outline-button" onClick={() => setTab("overview")}>
                  Cancel
                </button>
              </div>
              <div className="notice" style={{marginTop:16}}>
                <ShieldCheck size={17}/>
                <span>Demo rules only — no production enforcement is implied.</span>
              </div>
            </section>
          )}

          {/* ── AUDIT ─────────────────────────────────────────────────── */}
          {tab === "audit" && (
            <section className="panel audit-panel">
              <div className="panel-head">
                <div><h2>Audit trail</h2><p>Every workflow transition, in chronological order.</p></div>
                <Activity size={17}/>
              </div>
              {snapshot.events.length === 0
                ? <div className="muted">Events appear here as you submit and review payments.</div>
                : <AuditTimeline events={snapshot.events}/>
              }
            </section>
          )}

          <footer>
            AGENTFLOW CORE <span>·</span> HUMAN-GOVERNED AGENT WORKFLOWS <span>·</span> SIMULATION ONLY — NO REAL PAYMENTS
          </footer>
        </section>
      </main>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function NavItem({
  icon, label, active, onClick, badge,
}: { icon: ReactNode; label: string; active: boolean; onClick?: () => void; badge?: number }) {
  return (
    <a className={`nav-item${active ? " active" : ""}`} onClick={onClick} style={{cursor: onClick ? "pointer" : "default"}}>
      {icon} {label}
      {badge !== undefined && <span className="nav-count">{badge}</span>}
    </a>
  );
}

function Metric({ icon, label, value, trend }: { icon: ReactNode; label: string; value: string; trend: string }) {
  return (
    <div className="metric">
      <div className="metric-top"><span>{label}</span><span className="metric-icon">{icon}</span></div>
      <strong>{value}</strong>
      <small>{trend}</small>
    </div>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="empty">
      <div className="empty-icon"><ArrowDownLeft size={19}/></div>
      <b>{title}</b><span>{body}</span>
    </div>
  );
}

function Status({ status }: { status: string }) {
  return <span className={`status ${status}`}>{status.replaceAll("_", " ")}</span>;
}

function DecisionBadge({ outcome, reason }: { outcome: "allow" | "approval_required" | "deny"; reason: string }) {
  const cls = outcome === "allow" ? "decision-allow"
    : outcome === "approval_required" ? "decision-review"
    : "decision-deny";
  const icon = outcome === "allow" ? <CheckCircle2 size={14}/>
    : outcome === "approval_required" ? <Clock3 size={14}/>
    : <XCircle size={14}/>;
  const label = outcome === "allow" ? "Will be auto-approved"
    : outcome === "approval_required" ? "Will go to approval queue"
    : "Will be denied";
  return (
    <div className={`decision-badge ${cls}`}>
      {icon}
      <div>
        <b>{label}</b>
        <small>{reason}</small>
      </div>
    </div>
  );
}

function PolicyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="policy-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function AuditTimeline({ events }: { events: AuditEvent[] }) {
  // Show newest first; group by requestId for readability.
  const reversed = [...events].reverse();
  return (
    <div className="audit-timeline">
      {reversed.map(e => (
        <div className="audit-row" key={e.id}>
          <span className={`audit-dot audit-dot--${e.type}`}/>
          <div className="audit-body">
            <span className="audit-summary">{e.summary}</span>
            <span className="audit-meta">{e.actor} · {new Date(e.timestamp).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"})} · <code>{e.type}</code></span>
          </div>
        </div>
      ))}
    </div>
  );
}
