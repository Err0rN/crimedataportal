import { useEffect, useRef, useState } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ChevronDown,
  Database,
  Eye,
  EyeOff,
  FileInput,
  FileOutput,
  FolderKanban,
  KeyRound,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import catalog from './lib/catalog.json';
import { api, errorMessage, refreshSessionToken, setAccessToken, slug } from './lib/api';
import { I18nProvider, useI18n } from './lib/i18n';
import { ErrorBoundary } from './components/ErrorBoundary';
import Dashboard from './pages/Dashboard';
import RecordsPage from './pages/RecordsPage';
import CaseDetailPage from './pages/CaseDetailPage';
import NewCaseWizard from './pages/NewCaseWizard';
import ReportsPage from './pages/ReportsPage';
import ImportPage from './pages/ImportPage';
import ExportPage from './pages/ExportPage';
import HRMSPage from './pages/HRMSPage';
import CourtPage from './pages/CourtPage';
import CitizenPage from './pages/CitizenPage';
import MissingUdbPage from './pages/MissingUdbPage';
import GrievanceRegistersPage from './pages/GrievanceRegistersPage';
import StoreEscortPage from './pages/StoreEscortPage';
import AccidentTrainingWelfarePage from './pages/AccidentTrainingWelfarePage';
import { DnhPoliceLogo } from './components/DnhPoliceLogo';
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
  { to: '/hrms', label: 'HRMS & Duty', icon: Users },
  { to: '/court', label: 'Court Cases', icon: ShieldCheck },
  { to: '/citizen', label: 'Citizen Services', icon: FolderKanban },
  { to: '/missing-udb', label: 'Missing & UDB', icon: Search },
  { to: '/grievances-registers', label: 'Registers & Grievances', icon: Database },
  { to: '/store-escort', label: 'Store & Escort', icon: ShieldAlert },
  { to: '/accident-training-welfare', label: 'Accident, Training & Welfare', icon: BarChart3 },
];
const supporting = [
  { to: '/masters', label: 'Master data', icon: Database },
  { to: '/users', label: 'Users & roles', icon: Users },
  { to: '/audit', label: 'Audit trail', icon: ShieldCheck },
];

export default function App() {
  return (
    <ErrorBoundary>
      <I18nProvider>
        <AppShell />
      </I18nProvider>
    </ErrorBoundary>
  );
}

function AppShell() {
  const { lang, toggleLang, t } = useI18n();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [pwModal, setPwModal] = useState(false);
  const [mfaModal, setMfaModal] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!userMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [userMenuOpen]);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [settingsModal, setSettingsModal] = useState(false);
  const [themePref, setThemePref] = useState(() => localStorage.getItem('cdmp_theme') || 'light');
  const [pageSizePref, setPageSizePref] = useState(() => localStorage.getItem('cdmp_page_size') || '25');
  const [dateFormatPref, setDateFormatPref] = useState(() => localStorage.getItem('cdmp_date_format') || 'DD/MM/YYYY');
  const loc = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    refreshSessionToken()
      .then(() => api.get('/auth/me'))
      .then((r) => setUser(r.data.user))
      .catch(() => {
        setAccessToken(null);
        setUser(null);
      })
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
    setAccessToken(null);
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
      <div className="sidebar-label">{t('WORKSPACE')}</div>
      <nav>
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <item.icon size={17} />
            <span>{t(item.label)}</span>
            {item.to === '/cases' && <ChevronDown size={14} className="nav-chevron" />}
          </NavLink>
        ))}
        <div className="nav-label">{t('RECORD MODULES')}</div>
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
        <div className="nav-label">{t('ADMINISTRATION')}</div>
        {supporting.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          >
            <item.icon size={17} />
            <span>{t(item.label)}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <button className="profile-row" onClick={() => setLogoutConfirm(true)} title="Sign out">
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
              <span>{t('Global search…')}</span>
              <kbd>⌘ K</kbd>
            </button>
            <button
              className="button secondary small"
              onClick={toggleLang}
              title="Switch English / हिन्दी"
            >
              <Languages size={14} /> {lang === 'en' ? 'हिं' : 'EN'}
            </button>
            <span className="environment">
              <span className="live-dot" /> STANDALONE PORTAL
            </span>
            <button
              className="icon-btn"
              title="Authenticator MFA Setup"
              onClick={() => setMfaModal(true)}
            >
              <Smartphone size={16} />
            </button>
            <button
              className="icon-btn"
              title="Change password"
              onClick={() => setPwModal(true)}
            >
              <KeyRound size={16} />
            </button>
            <div ref={userMenuRef} style={{ position: 'relative' }}>
              <button
                className="top-avatar"
                title={`${user.username} (${user.role})`}
                onClick={() => setUserMenuOpen((v) => !v)}
              >
                {user.username.slice(-1).toUpperCase()}
              </button>
              {userMenuOpen && (
                <div
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 10px)',
                    width: 248,
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: 12,
                    boxShadow: '0 16px 40px rgba(15, 23, 42, 0.14)',
                    zIndex: 80,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      padding: '14px 16px',
                      borderBottom: '1px solid #f1f5f9',
                      background: '#f8fafc',
                    }}
                  >
                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        background: '#0f172a',
                        color: '#fff',
                        display: 'grid',
                        placeItems: 'center',
                        fontWeight: 700,
                        fontSize: 13,
                        flexShrink: 0,
                      }}
                    >
                      {user.username.slice(-1).toUpperCase()}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {user.username}
                      </div>
                      <div style={{ fontSize: 11, color: '#64748b' }}>
                        {roleNames[user.role] || user.role}
                      </div>
                    </div>
                  </div>
                  <div style={{ padding: '6px' }}>
                    {[
                      {
                        icon: <Sliders size={15} />,
                        label: 'Settings',
                        onClick: () => {
                          setUserMenuOpen(false);
                          setSettingsModal(true);
                        },
                      },
                      {
                        icon: <Smartphone size={15} />,
                        label: 'Authenticator MFA',
                        onClick: () => {
                          setUserMenuOpen(false);
                          setMfaModal(true);
                        },
                      },
                      {
                        icon: <KeyRound size={15} />,
                        label: 'Change Password',
                        onClick: () => {
                          setUserMenuOpen(false);
                          setPwModal(true);
                        },
                      },
                      {
                        icon: <Languages size={15} />,
                        label: lang === 'en' ? 'Language: English' : 'भाषा: हिन्दी',
                        onClick: () => {
                          toggleLang();
                        },
                      },
                    ].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={item.onClick}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '9px 10px',
                          border: 'none',
                          background: 'transparent',
                          borderRadius: 8,
                          fontSize: 13,
                          fontWeight: 500,
                          color: '#1e293b',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = '#f1f5f9')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                      >
                        <span style={{ color: '#64748b', display: 'flex' }}>{item.icon}</span>
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                  <div style={{ borderTop: '1px solid #f1f5f9', padding: '6px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setLogoutConfirm(true);
                      }}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '9px 10px',
                        border: 'none',
                        background: 'transparent',
                        borderRadius: 8,
                        fontSize: 13,
                        fontWeight: 600,
                        color: '#dc2626',
                        cursor: 'pointer',
                        textAlign: 'left',
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.background = '#fef2f2')}
                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                    >
                      <LogOut size={15} />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}            </div>
          </div>
        </header>
        <div className="page-wrap">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/hrms" element={<HRMSPage currentUser={user} />} />
            <Route path="/court" element={<CourtPage currentUser={user} />} />
            <Route path="/citizen" element={<CitizenPage currentUser={user} />} />
            <Route path="/missing-udb" element={<MissingUdbPage currentUser={user} />} />
            <Route path="/grievances-registers" element={<GrievanceRegistersPage currentUser={user} />} />
            <Route path="/store-escort" element={<StoreEscortPage currentUser={user} />} />
            <Route path="/accident-training-welfare" element={<AccidentTrainingWelfarePage currentUser={user} />} />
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
      {mfaModal && <MfaSetupModal user={user} onUpdated={setUser} onClose={() => setMfaModal(false)} />}
      {settingsModal && (
        <div className="modal-backdrop" style={{ background: '#ffffff', padding: 0, zIndex: 100 }}>
          <div className="modal-card" style={{ width: '100vw', maxWidth: '100vw', height: '100vh', maxHeight: '100vh', borderRadius: 0, overflowY: 'auto', padding: '40px 24px', background: '#ffffff', boxShadow: 'none' }}>
            <div style={{ maxWidth: 600, margin: '0 auto' }}>
            <div className="modal-header">
              <div>
                <div className="eyebrow">USER PREFERENCES</div>
                <h3>Settings</h3>
              </div>
              <button type="button" className="icon-btn" onClick={() => setSettingsModal(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="form-grid" style={{ gridTemplateColumns: '1fr', gap: 12, marginTop: 12 }}>
              <label className="field">
                <span>Theme</span>
                <select
                  value={themePref}
                  onChange={(e) => {
                    const val = e.target.value;
                    setThemePref(val);
                    localStorage.setItem('cdmp_theme', val);
                    document.documentElement.setAttribute('data-theme', val);
                  }}
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">System Default</option>
                </select>
              </label>
              <label className="field">
                <span>Language</span>
                <select
                  value={lang}
                  onChange={(e) => {
                    if (e.target.value !== lang) toggleLang();
                  }}
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                </select>
              </label>
              <label className="field">
                <span>Default Items Per Page</span>
                <select
                  value={pageSizePref}
                  onChange={(e) => {
                    setPageSizePref(e.target.value);
                    localStorage.setItem('cdmp_page_size', e.target.value);
                  }}
                >
                  <option value="15">15 rows</option>
                  <option value="25">25 rows</option>
                  <option value="50">50 rows</option>
                  <option value="100">100 rows</option>
                </select>
              </label>
              <label className="field">
                <span>Date Format</span>
                <select
                  value={dateFormatPref}
                  onChange={(e) => {
                    setDateFormatPref(e.target.value);
                    localStorage.setItem('cdmp_date_format', e.target.value);
                  }}
                >
                  <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                </select>
              </label>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => {
                    setSettingsModal(false);
                    setMfaModal(true);
                  }}
                >
                  <Smartphone size={14} /> Authenticator MFA
                </button>
                <button
                  type="button"
                  className="button secondary small"
                  onClick={() => {
                    setSettingsModal(false);
                    setPwModal(true);
                  }}
                >
                  <KeyRound size={14} /> Change Password
                </button>
              </div>
            </div>
            <div className="modal-actions" style={{ marginTop: 18 }}>
              <button type="button" className="button primary" onClick={() => setSettingsModal(false)}>
                Done
              </button>
            </div>
            </div>
          </div>
        </div>
      )}
      {logoutConfirm && (
        <div className="modal-backdrop" style={{ zIndex: 120, background: 'rgba(15, 23, 42, 0.55)' }}>
          <div className="modal-card" style={{ background: '#ffffff', padding: 24, borderRadius: 14, maxWidth: 420, width: '92vw', boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)' }}>
            <div style={{ textAlign: 'center', padding: '12px 8px 4px' }}>
              <div style={{ width: 48, height: 48, borderRadius: '50%', background: '#fef2f2', color: '#dc2626', display: 'grid', placeItems: 'center', margin: '0 auto 14px' }}>
                <LogOut size={22} />
              </div>
              <h3 style={{ margin: '0 0 8px', fontSize: 18, fontWeight: 700, color: '#0f172a' }}>Sign out of Casebook?</h3>
              <p style={{ margin: '0 0 22px', fontSize: 13.5, color: '#64748b', lineHeight: 1.5 }}>
                You are currently signed in as <b>{user.username}</b>. You will need to sign in again to access the portal.
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button type="button" className="button secondary" style={{ minWidth: 110 }} onClick={() => setLogoutConfirm(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="button danger"
                  style={{ minWidth: 110 }}
                  onClick={() => {
                    setLogoutConfirm(false);
                    void logout();
                  }}
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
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
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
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
        setAccessToken(r.data.accessToken);
        onLogin(r.data.user);
      } else {
        const r = await api.post('/auth/mfa', { challenge, code });
        setAccessToken(r.data.accessToken);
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
          <span>STANDALONE CDMP</span>
        </div>
        <div className="visual-content">
          <span className="eyebrow">STANDALONE CRIMINAL DATA MAINTENANCE PORTAL</span>
          <h1>
            Clear records.
            <br />
            <em>Connected context.</em>
          </h1>
          <p>
            Role-based criminal record maintenance, Excel bulk import/export, jurisdictional
            dashboards, and immutable hash-chained audit logging.
          </p>
          <div className="visual-stats">
            <span>
              <b>11</b>
              <small>Record modules</small>
            </span>
            <i />
            <span>
              <b>09</b>
              <small>RBAC roles</small>
            </span>
            <i />
            <span>
              <b>AES-256</b>
              <small>PII encryption</small>
            </span>
          </div>
        </div>
        <div className="visual-footer">
          <span>CASEBOOK</span>
          <span>SRS v3.0</span>
        </div>
      </div>
      <div className="login-form-side">
        <form className="login-card" onSubmit={submit}>
          <div className="login-mobile-icon">
            <ShieldCheck />
          </div>
          <div className="eyebrow">AUTHORIZED ACCESS</div>
          <h2>{challenge ? 'Two-Factor Verification' : 'Sign in to Casebook'}</h2>
          <p>
            {challenge
              ? 'Enter the 6-digit TOTP code from your authenticator app.'
              : 'Enter your assigned officer credentials to continue.'}
          </p>
          {!challenge ? (
            <>
              <label className="field">
                <span>Username</span>
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  placeholder="Enter username"
                />
              </label>
              <label className="field">
                <span>Password</span>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    placeholder="Enter password"
                    style={{ width: '100%', paddingRight: 40 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    style={{
                      position: 'absolute',
                      right: 10,
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      color: '#64748b',
                      display: 'flex',
                      padding: 4,
                    }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>
            </>
          ) : (
            <label className="field">
              <span>6-digit Authenticator Code</span>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
              />
            </label>
          )}
          {error && <div className="error-box">{error}</div>}
          <button className="button primary login-button" disabled={busy}>
            {busy ? 'Signing in…' : challenge ? 'Verify and continue' : 'Continue'}
            <span>→</span>
          </button>
          <div className="login-privacy">
            <ShieldCheck size={14} /> Standalone portal · No external police databases connected
          </div>
        </form>
      </div>
    </div>
  );
}

function MfaSetupModal({
  user,
  onUpdated,
  onClose,
}: {
  user: User;
  onUpdated: (u: User) => void;
  onClose: () => void;
}) {
  const [secret, setSecret] = useState('');
  const [uri, setUri] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function initSetup() {
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/auth/mfa/setup');
      setSecret(r.data.secret);
      setUri(r.data.otpauthUri);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirm(e: any) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/auth/mfa/confirm', { code });
      setOk(true);
      onUpdated(r.data.user);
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
      <div className="small-modal">
        <div className="modal-header">
          <div>
            <div className="eyebrow">TOTP AUTHENTICATOR · RFC 6238</div>
            <h2>Two-Factor Authentication</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {ok ? (
          <div className="notice success-notice">
            TOTP Authenticator enabled for {user.username}.
          </div>
        ) : !secret ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p className="muted" style={{ margin: 0 }}>
              Generate a Base32 TOTP secret to enroll Google Authenticator, Authy, or any RFC 6238
              authenticator app.
            </p>
            <button className="button primary" onClick={initSetup} disabled={busy}>
              <ShieldAlert size={15} /> {busy ? 'Generating…' : 'Generate Authenticator Secret'}
            </button>
          </div>
        ) : (
          <form onSubmit={confirm} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="detail-item">
              <small>Base32 Secret Key (Manual Entry)</small>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>{secret}</span>
            </div>
            <div className="detail-item">
              <small>otpauth:// URI</small>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{uri}</span>
            </div>
            <label className="field">
              <span>Enter 6-digit code to confirm</span>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
              />
            </label>
            <button className="button primary" disabled={busy}>
              {busy ? 'Verifying…' : 'Verify & Enable MFA'}
            </button>
          </form>
        )}
        {error && <div className="modal-error">{error}</div>}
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
