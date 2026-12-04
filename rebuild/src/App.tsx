import { useState, type ReactNode } from "react";
import {
  ArrowRight,
  Bell,
  Building2,
  Check,
  ChevronDown,
  CircleHelp,
  Compass,
  Home,
  LayoutDashboard,
  MessageCircle,
  Search,
  ShieldCheck,
  Users,
  UserRound,
  Zap,
} from "lucide-react";
import "./App.css";

type Page = "Overview" | "Connections" | "Messages" | "Profile";
type Role = "Realtor" | "Loan officer" | "Admin";
const nav: { label: Page; icon: typeof Home }[] = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Connections", icon: Users },
  { label: "Messages", icon: MessageCircle },
  { label: "Profile", icon: UserRound },
];
const roleDescriptions: Record<Role, string> = {
  Realtor: "Your relationships, conversations, and opportunities in one place.",
  "Loan officer": "Your network and opportunities, organized around your work.",
  Admin: "A clearer view of the people and activity across Render.",
};
function Brand() {
  return (
    <img className="brand" src="/render-logo.png" alt="Render Properties" />
  );
}
function IconTile({
  children,
  tone = "blue",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`icon-tile ${tone}`}>{children}</span>;
}
function App() {
  const [page, setPage] = useState<Page>("Overview");
  const [role, setRole] = useState<Role>("Realtor");
  const [query, setQuery] = useState("");
  const [messageTab, setMessageTab] = useState<"Inbox" | "Archived">("Inbox");
  const showPage = (next: Page) => {
    setPage(next);
    window.scrollTo({ top: 0 });
  };
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar" aria-label="Workspace navigation">
        <div className="sidebar-brand">
          <Brand />
          <span>WORKSPACE</span>
        </div>
        <div className="workspace-label">YOUR WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {nav.map(({ label, icon: Icon }) => (
            <button
              key={label}
              onClick={() => showPage(label)}
              className={page === label ? "nav-item active" : "nav-item"}
              aria-current={page === label ? "page" : undefined}
            >
              <Icon size={19} strokeWidth={1.8} />
              {label}
              {page === label && <span className="active-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="sidebar-note-icon">
              <Zap size={17} />
            </span>
            <strong>Better together.</strong>
            <p>Great relationships move business forward.</p>
          </div>
          <div className="sidebar-account">
            <span className="avatar">RP</span>
            <span>
              <strong>Render workspace</strong>
              <small>Product preview</small>
            </span>
            <ChevronDown size={15} />
          </div>
        </div>
      </aside>
      <div className="content-shell">
        <header className="topbar">
          <div className="mobile-brand">
            <Brand />
          </div>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <span className="crumb-sep">/</span>
            <strong>{page}</strong>
          </div>
          <div className="top-actions">
            <span className="preview-pill">
              <span /> Preview
            </span>
            <label className="role-select">
              <span className="sr-only">Preview workspace role</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
              >
                <option>Realtor</option>
                <option>Loan officer</option>
                <option>Admin</option>
              </select>
              <ChevronDown size={14} />
            </label>
            <span className="top-avatar" aria-hidden="true">
              R
            </span>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="main">
          <div className="preview-banner">
            <ShieldCheck size={17} />
            <span>
              <strong>Design preview.</strong> Explore the workspace with sample
              content. No customer data or live services are connected.
            </span>
          </div>
          {page === "Overview" ? (
            <>
              <div className="greeting">
                <div>
                  <div className="eyebrow">
                    <span className="eyebrow-dot" /> YOUR {role.toUpperCase()}{" "}
                    WORKSPACE
                  </div>
                  <h1>
                    Good to see you<span className="period">.</span>
                  </h1>
                  <p>{roleDescriptions[role]}</p>
                </div>
                <div className="date-chip">
                  <span className="date-icon">
                    <Compass size={17} />
                  </span>{" "}
                  A little more connected
                </div>
              </div>
              <section className="hero-card">
                <div className="hero-copy">
                  <span className="hero-kicker">
                    <span /> WELCOME TO RENDER
                  </span>
                  <h2>
                    Good business starts
                    <br />
                    with good people<span>.</span>
                  </h2>
                  <p>
                    A space to build your network, keep conversations moving,
                    and make more of every opportunity.
                  </p>
                  <button
                    className="hero-button"
                    onClick={() => showPage("Connections")}
                  >
                    Explore connections <ArrowRight size={17} />
                  </button>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <span className="orbit orbit-one" />
                  <span className="orbit orbit-two" />
                  <span className="orbit orbit-three" />
                  <span className="art-center">
                    <Building2 size={34} strokeWidth={1.4} />
                  </span>
                  <span className="art-node node-one">
                    <Users size={19} />
                  </span>
                  <span className="art-node node-two">
                    <Home size={19} />
                  </span>
                  <span className="art-node node-three">
                    <MessageCircle size={19} />
                  </span>
                </div>
              </section>
              <div className="section-heading">
                <div>
                  <span className="section-kicker">A PLACE TO START</span>
                  <h2>Your workspace at a glance</h2>
                  <p>Everything you need, right where you expect it.</p>
                </div>
              </div>
              <div className="overview-grid">
                <button
                  className="feature-card"
                  onClick={() => showPage("Connections")}
                >
                  <div className="card-top">
                    <IconTile>
                      <Users size={19} />
                    </IconTile>
                    <ArrowRight className="card-arrow" size={18} />
                  </div>
                  <h3>Connections</h3>
                  <p>
                    Find the people you want to work with and manage your
                    network.
                  </p>
                  <span className="card-link">
                    Explore your network <ArrowRight size={15} />
                  </span>
                </button>
                <button
                  className="feature-card"
                  onClick={() => showPage("Messages")}
                >
                  <div className="card-top">
                    <IconTile tone="peach">
                      <MessageCircle size={19} />
                    </IconTile>
                    <ArrowRight className="card-arrow" size={18} />
                  </div>
                  <h3>Messages</h3>
                  <p>
                    Keep your conversations and relationships moving forward.
                  </p>
                  <span className="card-link">
                    Open messages <ArrowRight size={15} />
                  </span>
                </button>
                <button
                  className="feature-card"
                  onClick={() => showPage("Profile")}
                >
                  <div className="card-top">
                    <IconTile tone="green">
                      <UserRound size={19} />
                    </IconTile>
                    <ArrowRight className="card-arrow" size={18} />
                  </div>
                  <h3>Your profile</h3>
                  <p>
                    Show your experience and help the right people find you.
                  </p>
                  <span className="card-link">
                    View your profile <ArrowRight size={15} />
                  </span>
                </button>
              </div>
              <div className="bottom-grid">
                <section className="panel activity-panel">
                  <div className="panel-title">
                    <div>
                      <span className="section-kicker">YOUR ACTIVITY</span>
                      <h2>All caught up</h2>
                    </div>
                    <span className="soft-badge">A fresh start</span>
                  </div>
                  <div className="empty-inline">
                    <IconTile tone="light">
                      <Check size={20} />
                    </IconTile>
                    <div>
                      <strong>Room for what’s next</strong>
                      <p>
                        Your latest activity will appear here when your
                        workspace is connected.
                      </p>
                    </div>
                  </div>
                </section>
                <section className="panel help-panel">
                  <div className="help-icon">
                    <CircleHelp size={21} />
                  </div>
                  <div>
                    <h3>Built around your work</h3>
                    <p>We’re shaping Render to make every connection easier.</p>
                    <span>
                      More to come <ArrowRight size={14} />
                    </span>
                  </div>
                </section>
              </div>
            </>
          ) : (
            <section className="inner-page">
              <div className="eyebrow">
                <span className="eyebrow-dot" /> {role.toUpperCase()} WORKSPACE
              </div>
              <h1>
                {page}
                <span className="period">.</span>
              </h1>
              <p className="page-description">
                {page === "Connections"
                  ? "Find and build relationships with professionals in your network."
                  : page === "Messages"
                    ? "Your conversations, all in one place."
                    : "Make it easier for the right people to find and connect with you."}
              </p>
              {page === "Connections" && (
                <div className="panel directory">
                  <div className="panel-title">
                    <div>
                      <span className="section-kicker">YOUR NETWORK</span>
                      <h2>Find your people</h2>
                    </div>
                    <IconTile>
                      <Users size={20} />
                    </IconTile>
                  </div>
                  <label className="search-box">
                    <Search size={18} />
                    <span className="sr-only">Search sample directory</span>
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search by name, location, or specialty"
                    />
                  </label>
                  <div className="empty-state">
                    <div className="empty-icon">
                      <Users size={25} />
                    </div>
                    <h3>
                      {query ? "No sample results" : "Your network starts here"}
                    </h3>
                    <p>
                      {query
                        ? "Try another search term. The directory is not connected yet."
                        : "Your connections and opportunities to meet professionals will appear here."}
                    </p>
                    <span className="status-label">
                      Directory connection coming later
                    </span>
                  </div>
                </div>
              )}
              {page === "Messages" && (
                <div className="panel messages-panel">
                  <div
                    className="tabs"
                    role="tablist"
                    aria-label="Message folders"
                  >
                    {(["Inbox", "Archived"] as const).map((tab) => (
                      <button
                        key={tab}
                        role="tab"
                        aria-selected={messageTab === tab}
                        onClick={() => setMessageTab(tab)}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                  <div className="empty-state">
                    <div className="empty-icon peach-bg">
                      <MessageCircle size={25} />
                    </div>
                    <h3>
                      {messageTab === "Inbox"
                        ? "Your conversations live here"
                        : "No archived conversations"}
                    </h3>
                    <p>
                      {messageTab === "Inbox"
                        ? "When you connect with someone, you’ll be able to keep the conversation going here."
                        : "Conversations you archive will be easy to find here."}
                    </p>
                    <span className="status-label">
                      Messaging is not connected yet
                    </span>
                  </div>
                </div>
              )}
              {page === "Profile" && (
                <div className="panel profile-panel">
                  <div className="profile-header">
                    <div className="profile-placeholder">
                      <UserRound size={31} />
                    </div>
                    <div>
                      <span className="section-kicker">
                        YOUR PRESENCE ON RENDER
                      </span>
                      <h2>A profile that works for you</h2>
                      <p>
                        Introduce yourself to the people you want to work with.
                      </p>
                    </div>
                  </div>
                  <div className="profile-details">
                    <div>
                      <span>Professional details</span>
                      <strong>Experience, specialties, and service area</strong>
                    </div>
                    <div>
                      <span>Contact information</span>
                      <strong>Help your connections reach you</strong>
                    </div>
                    <div>
                      <span>Profile photo</span>
                      <strong>Put a face to your name</strong>
                    </div>
                  </div>
                  <p className="profile-note">
                    <Bell size={16} /> Profile editing will be available once
                    accounts are connected.
                  </p>
                </div>
              )}
            </section>
          )}
          <footer className="footer">
            <span>© Render Properties</span>
            <span>Better connections. Better business.</span>
          </footer>
        </main>
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {nav.map(({ label, icon: Icon }) => (
            <button
              key={label}
              onClick={() => showPage(label)}
              aria-current={page === label ? "page" : undefined}
              className={page === label ? "selected" : ""}
            >
              <Icon size={20} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
export default App;
