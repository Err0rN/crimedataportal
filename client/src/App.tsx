import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  ChevronDown,
  Database,
  FileInput,
  FileOutput,
  FolderKanban,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import catalog from './lib/catalog.json';
import { api, errorMessage, slug } from './lib/api';
import Dashboard from './pages/Dashboard';
import RecordsPage from './pages/RecordsPage';
import CaseDetailPage from './pages/CaseDetailPage';
import NewCaseWizard from './pages/NewCaseWizard';
import ReportsPage from './pages/ReportsPage';
import ImportPage from './pages/ImportPage';
import ExportPage from './pages/ExportPage';
import MasterPage from './pages/MasterPage';
import AuditPage from './pages/AuditPage';
import UsersPage from './pages/UsersPage';
import GlobalSearchModal from './components/GlobalSearchModal';

type User = { _id: string; username: string; role: string; jurisdiction?: Record<string, any> };

const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/cases', label: 'Cases & FIRs', icon: FolderKanban },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/imports', label: 'Import workbook', icon: FileInput },
  { to: '/exports', label: 'Export records', icon: FileOutput },
];
const supporting = [
  { to: '/masters', label: 'Master data', icon: Database },
  { to: '/users', label: 'Users & roles', icon: Users },
  { to: '/audit', label: 'Audit trail', icon: ShieldCheck },
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [pwModal, setPwModal] = useState(false);
  const loc = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!localStorage.getItem('casebook-token')) {
      setLoading(false);
      return;
    }
    api
      .get('/auth/me')
      .then((r) => setUser(r.data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [loc.pathname]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // SRS 16.2: 15-minute idle session timeout
  useEffect(() => {
    if (!user) return;
    let timer = window.setTimeout(() => {
      void logout();
    }, 15 * 60 * 1000);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void logout();
      }, 15 * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'click', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [user]);

  async function logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore
    }
    localStorage.removeItem('casebook-token');
    setUser(null);
    navigate('/login');
  }

  if (loading) {
    return (
      <div className="boot">
        <div className="boot-mark">C</div>
        <span>Opening Casebook</span>
      </div>
    );
  }
  if (!user)
    return (
      <Login
        onLogin={(u) => {
          setUser(u);
          if (loc.pathname === '/login') navigate('/');
        }}
      />
    );

  const roleNames: Record<string, string> = {
    SUPER_ADMIN: 'Super Admin',
    STATE_OFFICER: 'State Officer',
    RANGE_DIG: 'Range / DIG',
    DISTRICT_SP: 'District SP',
    SDPO: 'SDPO',
    SHO: 'SHO',
    IO: 'Investigating Officer',
    DATA_ENTRY: 'Data Entry',
    AUDITOR: 'Auditor',
  };

  const sidebar = (
    <>
      <div className="brand">
        <div className="brand-symbol">
          <ShieldCheck size={19} />
        </div>
        <div>
          <strong>Casebook</strong>
          <small>CRIME DATA PORTAL</small>
        </div>
        <button
          className="icon-btn mobile-close"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        >
          <X size={18} />
        </button>
      </div>
      <div className="sidebar-label">WORKSPACE</div>
      <nav>
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <item.icon size={17} />
            <span>{item.label}</span>
            {item.to === '/cases' && <ChevronDown size={14} className="nav-chevron" />}
          </NavLink>
        ))}
        <div className="nav-label">RECORD MODULES</div>
        {catalog.map((m: any) => (
          <NavLink
            key={m.id}
            to={`/module/${slug(m.title)}`}
            className={({ isActive }) => `nav-link subnav ${isActive ? 'active' : ''}`}
          >
            <span className="nav-dot" />
            <span>{m.title}</span>
          </NavLink>
        ))}
        <div className="nav-label">ADMINISTRATION</div>
        {supporting.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <item.icon size={17} />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="demo-chip">
          <span className="live-dot" />
          <div>
            <b>Local demo</b>
            <small>Synthetic records only</small>
          </div>
        </div>
        <button className="profile-row" onClick={logout} title="Sign out">
          <div className="avatar">{user.username.slice(-1).toUpperCase()}</div>
          <div className="profile-copy">
            <b>{user.username}</b>
            <small>{roleNames[user.role] || user.role}</small>
          </div>
          <LogOut size={16} />
        </button>
      </div>
    </>
  );

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>{sidebar}</aside>
      {mobileOpen && (
        <button
          aria-label="Close navigation overlay"
          className="nav-overlay"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <main className="main-area">
        <header className="topbar">
          <button
            className="icon-btn menu-toggle"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <b>/</b>
            <strong>{pageName(loc.pathname)}</strong>
          </div>
          <div className="topbar-right">
            <button
              className="global-search-trigger"
              onClick={() => setGlobalSearchOpen(true)}
            >
              <Search size={14} />
              <span>Global search…</span>
              <kbd>⌘ K</kbd>
            </button>
            <span className="environment">
              <span className="live-dot" /> DEMO ENVIRONMENT
            </span>
            <button
              className="icon-btn"
              title="Change password"
              onClick={() => setPwModal(true)}
            >
              <KeyRound size={16} />
            </button>
            <button className="top-avatar" title={`${user.username} (${user.role})`}>
              {user.username.slice(-1).toUpperCase()}
            </button>
          </div>
        </header>
        <div className="page-wrap">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route
              path="/cases"
              element={
                <RecordsPage
                  module="fir-case-registration"
                  title="Cases & FIRs"
                  currentUser={user}
                  onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
                />
              }
            />
            <Route path="/cases/new" element={<NewCaseWizard />} />
            <Route path="/cases/:id" element={<CaseDetailPage currentUser={user} />} />
            <Route path="/module/:module" element={<ModuleRoute currentUser={user} onOpenGlobalSearch={() => setGlobalSearchOpen(true)} />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/imports" element={<ImportPage currentUser={user} />} />
            <Route path="/exports" element={<ExportPage currentUser={user} />} />
            <Route path="/masters" element={<MasterPage />} />
            <Route path="/users" element={<UsersPage currentUser={user} />} />
            <Route path="/audit" element={<AuditPage currentUser={user} />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </div>
      </main>
      <GlobalSearchModal open={globalSearchOpen} onClose={() => setGlobalSearchOpen(false)} />
      {pwModal && <ChangePasswordModal onClose={() => setPwModal(false)} />}
    </div>
  );

  function ModuleRoute({
    currentUser,
    onOpenGlobalSearch,
  }: {
    currentUser: User;
    onOpenGlobalSearch: () => void;
  }) {
    const { pathname } = useLocation();
    const key = pathname.split('/').pop() || '';
    const item = (catalog as any[]).find((x) => slug(x.title) === key);
    return item ? (
      <RecordsPage
        module={key}
        title={item.title}
        currentUser={currentUser}
        onOpenGlobalSearch={onOpenGlobalSearch}
      />
    ) : (
      <Dashboard />
    );
  }
}

function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [username, setUsername] = useState('demo.admin');
  const [password, setPassword] = useState('DemoAccess2026!');
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('246810');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: any) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (!challenge) {
        const r = await api.post('/auth/login', { username, password });
        if (r.data.mfaRequired) {
          setChallenge(r.data.challenge);
          return;
        }
        localStorage.setItem('casebook-token', r.data.accessToken);
        onLogin(r.data.user);
      } else {
        const r = await api.post('/auth/mfa', { challenge, code });
        localStorage.setItem('casebook-token', r.data.accessToken);
        onLogin(r.data.user);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-visual">
        <div className="login-brand">
          <span className="brand-symbol">
            <ShieldCheck size={19} />
          </span>
          <b>Casebook</b>
          <span>LOCAL DEMO</span>
        </div>
        <div className="visual-content">
          <span className="eyebrow">STANDALONE CRIMINAL DATA PORTAL</span>
          <h1>
            Clear records.
            <br />
            <em>Connected context.</em>
          </h1>
          <p>
            A secure workspace for case records, station registers, Excel import/export, and
            operational reporting.
          </p>
          <div className="visual-stats">
            <span>
              <b>11</b>
              <small>Record modules</small>
            </span>
            <i />
            <span>
              <b>09</b>
              <small>Demo roles</small>
            </span>
            <i />
            <span>
              <b>100%</b>
              <small>Synthetic data</small>
            </span>
          </div>
        </div>
        <div className="visual-footer">
          <span>CASEBOOK • TRAINING ENVIRONMENT</span>
          <span>v3.0</span>
        </div>
      </div>
      <div className="login-form-side">
        <form className="login-card" onSubmit={submit}>
          <div className="login-mobile-icon">
            <ShieldCheck />
          </div>
          <div className="eyebrow">WELCOME BACK</div>
          <h2>{challenge ? 'Verify demo access' : 'Sign in to Casebook'}</h2>
          <p>
            {challenge
              ? 'Enter the six-digit demo verification code.'
              : 'Use a seeded account to explore the local prototype.'}
          </p>
          {!challenge ? (
            <>
              <label className="field">
                <span>Username</span>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                />
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </label>
            </>
          ) : (
            <label className="field">
              <span>Demo verification code</span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
              />
            </label>
          )}
          {error && <div className="error-box">{error}</div>}
          <button className="button primary login-button" disabled={busy}>
            {busy ? 'Signing in…' : challenge ? 'Verify and continue' : 'Continue'}
            <span>→</span>
          </button>
          <div className="login-demo">
            <div className="demo-title">
              <Activity size={15} /> DEMO ACCESS
            </div>
            <p>
              Username <code>demo.admin</code> · Password <code>DemoAccess2026!</code>
              <br />
              MFA code <code>246810</code> (Super Admin and State Officer)
            </p>
          </div>
          <div className="login-privacy">
            <ShieldCheck size={14} /> No external police databases connected
          </div>
        </form>
      </div>
    </div>
  );
}

function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: any) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setOk(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="small-modal" onSubmit={submit}>
        <div className="modal-header">
          <div>
            <div className="eyebrow">SECURITY · SRS 16.2</div>
            <h2>Change password</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {ok ? (
          <div className="notice success-notice">Password updated successfully.</div>
        ) : (
          <div className="form-grid">
            <label className="field">
              <span>Current password</span>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </label>
            <label className="field">
              <span>New password</span>
              <input
                type="password"
                required
                minLength={12}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <small>12+ chars with uppercase, lowercase, number, and symbol</small>
            </label>
          </div>
        )}
        {error && <div className="modal-error">{error}</div>}
        <div className="modal-footer">
          <div />
          <button type="button" className="button secondary" onClick={onClose}>
            {ok ? 'Close' : 'Cancel'}
          </button>
          {!ok && (
            <button className="button primary" disabled={busy}>
              {busy ? 'Updating…' : 'Update password'}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function pageName(path: string) {
  if (path === '/') return 'Overview';
  if (path === '/cases/new') return 'Register Case Wizard';
  if (path.startsWith('/cases/')) return 'Case Dossier';
  if (path === '/cases') return 'Cases & FIRs';
  if (path === '/reports') return 'Standard Reports';
  if (path === '/imports') return 'Import workbook';
  if (path === '/exports') return 'Export records';
  if (path === '/masters') return 'Master data';
  if (path === '/users') return 'Users & roles';
  if (path === '/audit') return 'Audit trail';
  const m = (catalog as any[]).find((x) => `/module/${slug(x.title)}` === path);
  return m?.title || 'Workspace';
}
