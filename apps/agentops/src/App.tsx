import { useState, useMemo, type ReactNode } from "react";
import {
  Activity,
  Bot,
  Check,
  CheckCircle2,
  Clock3,
  ClipboardList,
  Gauge,
  Leaf,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import {
  evaluateTaskPolicy,
  SimulatedTaskAdapter,
  WorkflowEngine,
  type AuditEvent,
  type TaskPolicy,
  type WorkflowRequest,
  type WorkflowSnapshot,
} from "@agentflow/core";

// ─── Agent profiles ───────────────────────────────────────────────────────────

type AgentProfile = {
  id: string;
  name: string;
  role: string;
  initials: string;
  color: string;
  defaultCapabilities: string[];
  description: string;
};

const AGENT_PROFILES: AgentProfile[] = [
  {
    id: "research",
    name: "Research Agent",
    role: "Knowledge Retrieval",
    initials: "RA",
    color: "#7c6cff",
    defaultCapabilities: ["research", "summarize"],
    description: "Gathers public information and produces structured summaries.",
  },
  {
    id: "operations",
    name: "Operations Agent",
    role: "Process Automation",
    initials: "OA",
    color: "#42c6c5",
    defaultCapabilities: ["organize", "draft_report"],
    description: "Organises workflows and prepares structured reports for review.",
  },
  {
    id: "assistant",
    name: "Assistant Agent",
    role: "General Purpose",
    initials: "AA",
    color: "#e7c27e",
    defaultCapabilities: ["research", "summarize", "organize"],
    description: "Handles a broad range of low-risk delegated tasks.",
  },
];

// ─── Persistence ──────────────────────────────────────────────────────────────

const STORAGE_KEY = "agentflow-agentops-v1";
const POLICY_KEY  = "agentflow-agentops-policy-v1";

const DEFAULT_POLICY: TaskPolicy = {
  allowedCapabilities:          ["research", "summarize", "draft_report", "organize"],
  approvalRequiredCapabilities: ["draft_report", "organize"],
  blockedCapabilities:          ["send_external_message", "delete_data", "move_funds"],
};

const ALL_CAPABILITIES = [
  "research",
  "summarize",
  "draft_report",
  "organize",
  "send_external_message",
  "delete_data",
  "move_funds",
];

function loadPolicy(): TaskPolicy {
  try {
    const raw = localStorage.getItem(POLICY_KEY);
    if (raw) return JSON.parse(raw) as TaskPolicy;
  } catch { /* ignore */ }
  return { ...DEFAULT_POLICY };
}

function savePolicy(p: TaskPolicy) {
  localStorage.setItem(POLICY_KEY, JSON.stringify(p));
}

const engine = new WorkflowEngine("Isaac · Owner");
const _saved = localStorage.getItem(STORAGE_KEY);
if (_saved) {
  try { engine.restore(JSON.parse(_saved) as WorkflowSnapshot); }
  catch { localStorage.removeItem(STORAGE_KEY); }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(engine.getSnapshot()));
}

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = "overview" | "tasks" | "agents" | "permissions" | "audit";

type FormErrors = {
  title?: string;
  description?: string;
};

function validateForm(title: string, description: string): FormErrors {
  const errors: FormErrors = {};
  if (!title.trim())       errors.title       = "Task title is required.";
  if (!description.trim()) errors.description = "Task description is required.";
  return errors;
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [rev, setRev]     = useState(0);
  const [tab, setTab]     = useState<Tab>("overview");
  const [policy, setPolicy] = useState<TaskPolicy>(loadPolicy);
  const [result, setResult] = useState<WorkflowRequest | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // Form
  const [title,       setTitle]      = useState("Prepare ecosystem research brief");
  const [description, setDescription] = useState("Collect public information and prepare a structured summary for review.");
  const [agent,       setAgent]      = useState("Research Agent");
  const [capability,  setCapability] = useState("draft_report");
  const [risk,        setRisk]       = useState<"low" | "medium" | "high">("medium");

  const snapshot = engine.getSnapshot();
  const pending   = snapshot.requests.filter(r => r.status === "pending_approval");
  const completed = snapshot.requests.filter(r => r.status === "executed");
  const denied    = snapshot.requests.filter(r => r.status === "denied" || r.status === "rejected");

  // Live decision preview as the user changes capability/risk.
  const liveDecision = useMemo(() => {
    if (!title.trim() || !description.trim()) return null;
    return evaluateTaskPolicy(
      { kind: "task", title, description, agent, capability, risk },
      policy
    );
  }, [title, description, agent, capability, risk, policy, rev]);

  const formErrors = submitted ? validateForm(title, description) : {};

  const update = () => { persist(); setRev(v => v + 1); };

  const handleSubmit = () => {
    setSubmitted(true);
    if (Object.keys(validateForm(title, description)).length > 0) return;
    engine.createRequest(
      { kind: "task", title, description, agent, capability, risk },
      policy,
      agent
    );
    setSubmitted(false);
    setResult(null);
    update();
  };

  const approve = (id: string) => { engine.approve(id); update(); };
  const reject  = (id: string) => { engine.reject(id);  update(); };

  const execute = async (id: string) => {
    const r = await engine.execute(id, new SimulatedTaskAdapter());
    setResult(r);
    update();
  };

  const capabilityStatus = (cap: string): "allowed" | "approval_required" | "blocked" => {
    if (policy.blockedCapabilities.includes(cap))          return "blocked";
    if (policy.approvalRequiredCapabilities.includes(cap)) return "approval_required";
    return "allowed";
  };

  const toggleCapabilityClass = (cap: string, cls: "allowed" | "approval_required" | "blocked") => {
    const p: TaskPolicy = {
      allowedCapabilities:          policy.allowedCapabilities.filter(c => c !== cap),
      approvalRequiredCapabilities: policy.approvalRequiredCapabilities.filter(c => c !== cap),
      blockedCapabilities:          policy.blockedCapabilities.filter(c => c !== cap),
    };
    if (cls === "allowed")            p.allowedCapabilities.push(cap);
    if (cls === "approval_required") { p.allowedCapabilities.push(cap); p.approvalRequiredCapabilities.push(cap); }
    if (cls === "blocked")            p.blockedCapabilities.push(cap);
    setPolicy(p);
    savePolicy(p);
    setRev(v => v + 1);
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
          <div><b>agentflow</b><small>AGENTOPS</small></div>
        </div>
        <div className="workspace">
          <span className="avatar">IO</span>
          <div><b>Isaac's workspace</b><small>Personal environment</small></div>
          <span className="chevron">⌄</span>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <NavItem icon={<Gauge size={17}/>}       label="Overview"     active={tab === "overview"}     onClick={() => setTab("overview")} />
        <NavItem icon={<ClipboardList size={17}/>} label="Tasks"      active={tab === "tasks"}        onClick={() => setTab("tasks")} badge={pending.length || undefined} />
        <NavItem icon={<Users size={17}/>}       label="Agents"       active={tab === "agents"}       onClick={() => setTab("agents")} />
        <NavItem icon={<ShieldCheck size={17}/>} label="Permissions"  active={tab === "permissions"}  onClick={() => setTab("permissions")} />
        <NavItem icon={<Activity size={17}/>}    label="Audit"        active={tab === "audit"}        onClick={() => setTab("audit")} />
        <div className="sidebar-bottom">
          <div className="secure">
            <ShieldCheck size={16}/>
            <span><b>Permission engine active</b><small>Demo rules enforced</small></span>
          </div>
          <button className="text-button" onClick={reset}>Reset demo data</button>
        </div>
      </aside>

      {/* ── Main ────────────────────────────────────────────────────────── */}
      <main className="main">
        <header className="topbar">
          <div><span className="crumb">Applications /</span> <b>AgentOps</b></div>
          <div className="top-actions">
            <span className="demo-pill"><i/> SIMULATION MODE — no real actions</span>
            <span className="avatar">IO</span>
          </div>
        </header>

        <section className="content">

          {/* ── OVERVIEW ──────────────────────────────────────────────── */}
          {tab === "overview" && <>

            <div className="page-heading">
              <div>
                <div className="eyebrow">AGENT OPERATIONS</div>
                <h1>Task delegation</h1>
                <p>Delegate work to agents within your configured permissions, with human review where it matters.</p>
              </div>
            </div>

            {/* Execution result panel */}
            {result && result.payload.kind === "task" && (
              <div className="result-panel">
                <div className="result-head">
                  <CheckCircle2 size={22} className="result-icon"/>
                  <div>
                    <b>Simulated task complete</b>
                    <small>No external action was performed. This is a demo execution.</small>
                  </div>
                  <button className="icon-close" onClick={() => setResult(null)}><X size={16}/></button>
                </div>
                <div className="result-body">
                  <div className="result-row"><span>Task</span><strong>{result.payload.title}</strong></div>
                  <div className="result-row"><span>Agent</span><strong>{result.payload.agent}</strong></div>
                  <div className="result-row"><span>Capability</span><strong>{result.payload.capability.replaceAll("_", " ")}</strong></div>
                  <div className="result-row"><span>Status</span><Status status={result.status}/></div>
                  <div className="result-row"><span>Result</span><span className="muted">{result.executionResult}</span></div>
                </div>
              </div>
            )}

            <div className="metrics">
              <Metric icon={<Bot/>}        label="Demo agents"         value="3"                     trend="Research · Ops · Assistant"/>
              <Metric icon={<Clock3/>}     label="Awaiting approval"   value={String(pending.length)} trend="Human review required"/>
              <Metric icon={<Check/>}      label="Completed tasks"     value={String(completed.length)} trend="Simulated execution"/>
              <Metric icon={<XCircle/>}    label="Blocked / rejected"  value={String(denied.length)}  trend="Cannot execute"/>
            </div>

            <div className="two-col">
              {/* ── Delegation form ── */}
              <section className="panel">
                <div className="panel-head">
                  <div><h2>Delegate a task</h2><p>Submit a task for policy evaluation.</p></div>
                  <span className="icon-box"><Plus size={18}/></span>
                </div>

                <div className="form-grid">
                  <label className="full">
                    Task title
                    <input
                      value={title}
                      onChange={e => setTitle(e.target.value)}
                      aria-invalid={!!formErrors.title}
                    />
                    {formErrors.title && <span className="field-error">{formErrors.title}</span>}
                  </label>
                  <label className="full">
                    Task description
                    <textarea
                      value={description}
                      onChange={e => setDescription(e.target.value)}
                      aria-invalid={!!formErrors.description}
                    />
                    {formErrors.description && <span className="field-error">{formErrors.description}</span>}
                  </label>
                  <label>
                    Assigned agent
                    <select value={agent} onChange={e => setAgent(e.target.value)}>
                      {AGENT_PROFILES.map(a => <option key={a.id}>{a.name}</option>)}
                    </select>
                  </label>
                  <label>
                    Requested capability
                    <select value={capability} onChange={e => setCapability(e.target.value)}>
                      <option value="research">research</option>
                      <option value="summarize">summarize</option>
                      <option value="draft_report">draft_report</option>
                      <option value="organize">organize</option>
                      <option value="send_external_message">send_external_message ⛔</option>
                      <option value="delete_data">delete_data ⛔</option>
                      <option value="move_funds">move_funds ⛔</option>
                    </select>
                  </label>
                  <label className="full">
                    Risk level
                    <select value={risk} onChange={e => setRisk(e.target.value as "low"|"medium"|"high")}>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High — always requires approval</option>
                    </select>
                  </label>
                </div>

                {/* Live decision preview */}
                {liveDecision ? (
                  <DecisionBadge outcome={liveDecision.outcome} reason={liveDecision.reason}/>
                ) : (
                  <div className="policy-preview">
                    <ShieldCheck size={17}/>
                    <div>
                      <b>Active permissions</b>
                      <small>Fill in the form above to see the live policy decision.</small>
                    </div>
                  </div>
                )}

                <button className="primary-button wide" onClick={handleSubmit}>
                  Delegate task <Zap size={16}/>
                </button>
              </section>

              {/* ── Approval queue ── */}
              <section className="panel">
                <div className="panel-head">
                  <div><h2>Human approval queue</h2><p>Review sensitive delegated work before it runs.</p></div>
                  {pending.length > 0 && <span className="count-pill">{pending.length} pending</span>}
                </div>
                {pending.length === 0
                  ? <Empty title="Queue is empty" body="High-risk or approval-required tasks appear here."/>
                  : pending.map(r => r.payload.kind === "task" && (
                    <div className="request-card" key={r.id}>
                      <div className="request-top">
                        <div className="request-icon"><ClipboardList size={18}/></div>
                        <span className="status pending_approval">Needs review</span>
                      </div>
                      <h3>{r.payload.title}</h3>
                      <p>{r.payload.agent} · <code style={{fontSize:9,background:"var(--evergreen-bg)",padding:"2px 6px",borderRadius:3,color:"var(--evergreen)"}}>{r.payload.capability}</code></p>
                      <small>{r.payload.description}</small>
                      <div className="reason"><ShieldAlert size={12}/> {r.decisionReason}</div>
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

            {/* ── Monitor table ── */}
            <section className="panel table-panel">
              <div className="panel-head">
                <div><h2>Execution monitor</h2><p>Every delegated task, from submission to outcome.</p></div>
                <span className="live-label"><i/> LIVE</span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>TASK</th><th>AGENT</th><th>CAPABILITY</th><th>RISK</th><th>STATUS</th><th>POLICY DECISION</th><th>ACTION</th></tr>
                  </thead>
                  <tbody>
                    {snapshot.requests.length === 0 && (
                      <tr><td colSpan={7}>
                        <Empty title="No tasks yet" body="Delegate a task above to begin."/>
                      </td></tr>
                    )}
                    {snapshot.requests.map(r => r.payload.kind === "task" && (
                      <tr key={r.id}>
                        <td><b>{r.payload.title}</b><small>{r.payload.description}</small></td>
                        <td>{r.payload.agent}</td>
                        <td><code style={{fontSize:9,background:"var(--evergreen-bg)",padding:"2px 6px",borderRadius:3,color:"var(--evergreen)"}}>{r.payload.capability}</code></td>
                        <td><RiskPill risk={r.payload.risk}/></td>
                        <td><Status status={r.status}/></td>
                        <td><span className="muted" style={{maxWidth:180}}>{r.decisionReason}</span></td>
                        <td>
                          {r.status === "approved" && (
                            <button className="mini-button" onClick={() => execute(r.id)}>
                              <Zap size={11}/> Run demo
                            </button>
                          )}
                          {r.status === "executed" && (
                            <span style={{color:"#6ed9b5",fontSize:10}}>✓ Simulated</span>
                          )}
                          {(r.status === "denied" || r.status === "rejected" || r.status === "failed") && (
                            <span style={{color:"#f09caa",fontSize:10,display:"flex",alignItems:"center",gap:4}}>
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

          {/* ── TASKS ─────────────────────────────────────────────────── */}
          {tab === "tasks" && <>
            <div className="page-heading">
              <div>
                <div className="eyebrow">TASK MANAGEMENT</div>
                <h1>Task inbox</h1>
                <p>Review pending approvals and monitor every delegated task from submission to outcome.</p>
              </div>
            </div>

            {/* Execution result panel */}
            {result && result.payload.kind === "task" && (
              <div className="result-panel">
                <div className="result-head">
                  <CheckCircle2 size={22} className="result-icon"/>
                  <div>
                    <b>Simulated task complete</b>
                    <small>No external action was performed. This is a demo execution.</small>
                  </div>
                  <button className="icon-close" onClick={() => setResult(null)}><X size={16}/></button>
                </div>
                <div className="result-body">
                  <div className="result-row"><span>Task</span><strong>{result.payload.title}</strong></div>
                  <div className="result-row"><span>Agent</span><strong>{result.payload.agent}</strong></div>
                  <div className="result-row"><span>Capability</span><strong>{result.payload.capability.replaceAll("_", " ")}</strong></div>
                  <div className="result-row"><span>Status</span><Status status={result.status}/></div>
                  <div className="result-row"><span>Result</span><span className="muted">{result.executionResult}</span></div>
                </div>
              </div>
            )}

            {/* Approval queue — full width on Tasks tab */}
            <section className="panel" style={{marginBottom:14}}>
              <div className="panel-head">
                <div><h2>Human approval queue</h2><p>Review sensitive delegated work before it runs.</p></div>
                {pending.length > 0 && <span className="count-pill">{pending.length} pending</span>}
              </div>
              {pending.length === 0
                ? <Empty title="Queue is empty" body="High-risk or approval-required tasks appear here."/>
                : pending.map(r => r.payload.kind === "task" && (
                  <div className="request-card" key={r.id}>
                    <div className="request-top">
                      <div className="request-icon"><ClipboardList size={18}/></div>
                      <span className="status pending_approval">Needs review</span>
                    </div>
                    <h3>{r.payload.title}</h3>
                    <p>{r.payload.agent} · <code style={{fontSize:9,background:"var(--evergreen-bg)",padding:"2px 6px",borderRadius:3,color:"var(--evergreen)"}}>{r.payload.capability}</code></p>
                    <small>{r.payload.description}</small>
                    <div className="reason"><ShieldAlert size={12}/> {r.decisionReason}</div>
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

            {/* Monitor table */}
            <section className="panel table-panel">
              <div className="panel-head">
                <div><h2>All tasks</h2><p>Every delegated task, from submission to outcome.</p></div>
                <span className="live-label"><i/> LIVE</span>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>TASK</th><th>AGENT</th><th>CAPABILITY</th><th>RISK</th><th>STATUS</th><th>POLICY DECISION</th><th>ACTION</th></tr>
                  </thead>
                  <tbody>
                    {snapshot.requests.length === 0 && (
                      <tr><td colSpan={7}>
                        <Empty title="No tasks yet" body="Go to Overview and delegate a task to begin."/>
                      </td></tr>
                    )}
                    {snapshot.requests.map(r => r.payload.kind === "task" && (
                      <tr key={r.id}>
                        <td><b>{r.payload.title}</b><small>{r.payload.description}</small></td>
                        <td>{r.payload.agent}</td>
                        <td><code style={{fontSize:9,background:"var(--evergreen-bg)",padding:"2px 6px",borderRadius:3,color:"var(--evergreen)"}}>{r.payload.capability}</code></td>
                        <td><RiskPill risk={r.payload.risk}/></td>
                        <td><Status status={r.status}/></td>
                        <td><span className="muted" style={{maxWidth:180}}>{r.decisionReason}</span></td>
                        <td>
                          {r.status === "approved" && (
                            <button className="mini-button" onClick={() => execute(r.id)}>
                              <Zap size={11}/> Run demo
                            </button>
                          )}
                          {r.status === "executed" && (
                            <span style={{color:"var(--s-exec-text)",fontSize:10}}>✓ Simulated</span>
                          )}
                          {(r.status === "denied" || r.status === "rejected" || r.status === "failed") && (
                            <span style={{color:"var(--s-denied-text)",fontSize:10,display:"flex",alignItems:"center",gap:4}}>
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

          {/* ── AGENTS ────────────────────────────────────────────────── */}
          {tab === "agents" && <>
            <div className="page-heading">
              <div>
                <div className="eyebrow">AGENT ROSTER</div>
                <h1>Configured agents</h1>
                <p>Demo agents available for task delegation. Capabilities are governed by the shared permission policy.</p>
              </div>
            </div>
            <div className="agent-grid">
              {AGENT_PROFILES.map(a => {
                const agentTasks = snapshot.requests.filter(r => r.payload.kind === "task" && r.payload.agent === a.name);
                const agentDone  = agentTasks.filter(r => r.status === "executed").length;
                return (
                  <div className="agent-card" key={a.id}>
                    <div className="agent-avatar" style={{background: a.color + "22", color: a.color}}>
                      {a.initials}
                    </div>
                    <div className="agent-info">
                      <b>{a.name}</b>
                      <span>{a.role}</span>
                      <small>{a.description}</small>
                    </div>
                    <div className="agent-caps">
                      {a.defaultCapabilities.map(cap => {
                        const st = capabilityStatus(cap);
                        return (
                          <span key={cap} className={`cap-pill cap-${st}`}>
                            {cap.replaceAll("_", " ")}
                          </span>
                        );
                      })}
                    </div>
                    <div className="agent-stats">
                      <span>{agentTasks.length} tasks delegated</span>
                      <span>{agentDone} completed</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>}

          {/* ── PERMISSIONS ───────────────────────────────────────────── */}
          {tab === "permissions" && (
            <section className="panel" style={{maxWidth:680}}>
              <div className="panel-head">
                <div><h2>Capability permissions</h2><p>Controls what agents may request. Changes apply to future delegations.</p></div>
                <ShieldCheck size={20}/>
              </div>

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>CAPABILITY</th>
                      <th>ALLOWED</th>
                      <th>REQUIRES APPROVAL</th>
                      <th>BLOCKED</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ALL_CAPABILITIES.map(cap => {
                      const st = capabilityStatus(cap);
                      return (
                        <tr key={cap}>
                          <td>
                            <b style={{color: st === "blocked" ? "var(--s-denied-text)" : st === "approval_required" ? "var(--s-pending-text)" : "var(--s-exec-text)"}}>
                              {cap.replaceAll("_", " ")}
                            </b>
                            <small>{capLabel(cap)}</small>
                          </td>
                          <td style={{textAlign:"center"}}>
                            <input type="radio" name={cap} checked={st === "allowed"}
                              onChange={() => toggleCapabilityClass(cap, "allowed")}
                              aria-label={`Allow ${cap}`}/>
                          </td>
                          <td style={{textAlign:"center"}}>
                            <input type="radio" name={cap} checked={st === "approval_required"}
                              onChange={() => toggleCapabilityClass(cap, "approval_required")}
                              aria-label={`Require approval for ${cap}`}/>
                          </td>
                          <td style={{textAlign:"center"}}>
                            <input type="radio" name={cap} checked={st === "blocked"}
                              onChange={() => toggleCapabilityClass(cap, "blocked")}
                              aria-label={`Block ${cap}`}/>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="perm-legend">
                <span className="cap-pill cap-allowed">allowed — executes automatically</span>
                <span className="cap-pill cap-approval_required">requires approval — human reviews first</span>
                <span className="cap-pill cap-blocked">blocked — denied at policy evaluation</span>
              </div>

              <div className="notice" style={{marginTop:16}}>
                <ShieldCheck size={17}/>
                <span>Demo permission rules only. No production enforcement is implied.</span>
              </div>
            </section>
          )}

          {/* ── AUDIT ─────────────────────────────────────────────────── */}
          {tab === "audit" && (
            <section className="panel audit-panel">
              <div className="panel-head">
                <div><h2>Audit trail</h2><p>Every workflow transition, in order. Generated by the shared AgentFlow core.</p></div>
                <Activity size={17}/>
              </div>
              {snapshot.events.length === 0
                ? <div className="muted">Events appear here as you delegate and review tasks.</div>
                : <AuditTimeline events={snapshot.events}/>
              }
            </section>
          )}

          <footer>
            AGENTFLOW CORE <span>·</span> HUMAN-GOVERNED AGENT WORKFLOWS <span>·</span> SIMULATION ONLY — NO EXTERNAL ACTIONS
          </footer>
        </section>
      </main>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function capLabel(cap: string): string {
  const labels: Record<string, string> = {
    research:               "Read public data sources",
    summarize:              "Produce structured summaries",
    draft_report:           "Create documents for review",
    organize:               "Sort and structure information",
    send_external_message:  "⚠ Contacts outside the system",
    delete_data:            "⚠ Permanently removes records",
    move_funds:             "⚠ Financial transaction capability",
  };
  return labels[cap] ?? cap;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function NavItem({ icon, label, active, onClick, badge }: {
  icon: ReactNode; label: string; active: boolean; onClick?: () => void; badge?: number;
}) {
  return (
    <a className={`nav-item${active ? " active" : ""}`} onClick={onClick}
       style={{cursor: onClick ? "pointer" : "default"}}>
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
      <div className="empty-icon"><ClipboardList size={19}/></div>
      <b>{title}</b><span>{body}</span>
    </div>
  );
}

function Status({ status }: { status: string }) {
  return <span className={`status ${status}`}>{status.replaceAll("_", " ")}</span>;
}

function RiskPill({ risk }: { risk: "low" | "medium" | "high" }) {
  const cls = risk === "high" ? "risk-high" : risk === "medium" ? "risk-medium" : "risk-low";
  return <span className={`risk-pill ${cls}`}>{risk}</span>;
}

function DecisionBadge({ outcome, reason }: {
  outcome: "allow" | "approval_required" | "deny"; reason: string;
}) {
  const cls   = outcome === "allow" ? "decision-allow" : outcome === "approval_required" ? "decision-review" : "decision-deny";
  const icon  = outcome === "allow" ? <CheckCircle2 size={14}/> : outcome === "approval_required" ? <Clock3 size={14}/> : <XCircle size={14}/>;
  const label = outcome === "allow" ? "Will be auto-approved"
    : outcome === "approval_required" ? "Will go to approval queue"
    : "Will be denied";
  return (
    <div className={`decision-badge ${cls}`}>
      {icon}
      <div><b>{label}</b><small>{reason}</small></div>
    </div>
  );
}

function AuditTimeline({ events }: { events: AuditEvent[] }) {
  return (
    <div className="audit-timeline">
      {[...events].reverse().map(e => (
        <div className="audit-row" key={e.id}>
          <span className={`audit-dot audit-dot--${e.type}`}/>
          <div className="audit-body">
            <span className="audit-summary">{e.summary}</span>
            <span className="audit-meta">
              {e.actor} · {new Date(e.timestamp).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"})} · <code>{e.type}</code>
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
