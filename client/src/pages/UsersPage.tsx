import { useEffect, useState } from 'react';
import { Edit3, KeyRound, Plus, Save, ShieldCheck, X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';

const roles = [
  ['SUPER_ADMIN', 'Super Admin'],
  ['STATE_OFFICER', 'State Officer'],
  ['RANGE_DIG', 'Range / DIG'],
  ['DISTRICT_SP', 'District SP'],
  ['SDPO', 'SDPO'],
  ['SHO', 'SHO'],
  ['IO', 'Investigating Officer'],
  ['DATA_ENTRY', 'Data Entry'],
  ['AUDITOR', 'Auditor'],
];

export default function UsersPage({ currentUser }: { currentUser: any }) {
  const [items, setItems] = useState<any[]>([]);
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState<any>({
    role: 'SHO',
    username: '',
    password: '',
    ps: 'PS-001',
    district: 'DIST-01',
    assignedCases: 'DEMO-CASE-001',
    isActive: true,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const admin = currentUser.role === 'SUPER_ADMIN';

  async function load() {
    try {
      const r = await api.get('/auth/users');
      setItems(r.data.items);
    } catch (e) {
      if (admin) setError(errorMessage(e));
    }
  }

  useEffect(() => {
    if (admin) void load();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm({
      role: 'SHO',
      username: '',
      password: '',
      ps: 'PS-001',
      district: 'DIST-01',
      assignedCases: 'DEMO-CASE-001',
      isActive: true,
    });
    setError('');
    setShow(true);
  }

  function openEdit(u: any) {
    setEditing(u);
    setForm({
      role: u.role,
      username: u.username,
      password: '',
      ps: u.jurisdiction?.ps || 'PS-001',
      district: u.jurisdiction?.district || 'DIST-01',
      assignedCases: (u.jurisdiction?.assignedCases || []).join(', '),
      isActive: u.isActive !== false,
    });
    setError('');
    setShow(true);
  }

  async function save(e: any) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const jurisdiction: any = {
        state: 'DEMO-01',
        range: 'RANGE-01',
      };
      if (['DISTRICT_SP', 'SDPO', 'SHO', 'IO', 'DATA_ENTRY'].includes(form.role)) {
        jurisdiction.district = form.district || 'DIST-01';
      }
      if (['SDPO', 'SHO', 'IO', 'DATA_ENTRY'].includes(form.role)) {
        jurisdiction.subdivision = 'SUB-01';
      }
      if (['SHO', 'IO', 'DATA_ENTRY'].includes(form.role)) {
        jurisdiction.ps = form.ps;
      }
      if (form.role === 'IO') {
        jurisdiction.assignedCases = String(form.assignedCases || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }

      if (editing) {
        const payload: any = {
          role: form.role,
          jurisdiction,
          mfaEnabled: ['SUPER_ADMIN', 'STATE_OFFICER'].includes(form.role),
          isActive: form.isActive,
        };
        if (form.password) payload.password = form.password;
        await api.put(`/auth/users/${editing._id}`, payload);
      } else {
        await api.post('/auth/users', {
          ...form,
          jurisdiction,
          mfaEnabled: ['SUPER_ADMIN', 'STATE_OFFICER'].includes(form.role),
        });
      }
      setShow(false);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <div className="eyebrow">ACCESS CONTROL · 09 ROLE TYPES</div>
          <h1>Users & roles</h1>
          <p>Manage demo accounts, role permissions, and jurisdiction assignments.</p>
        </div>
        {admin && (
          <button className="button primary" onClick={openCreate}>
            <Plus size={16} /> Add user
          </button>
        )}
      </div>

      {admin ? (
        <>
          <div className="notice">
            <KeyRound size={16} /> Passwords require 12+ characters. Super Admin and State Officer
            accounts require the demo MFA challenge.
          </div>
          {error && !show && <div className="notice error-notice">{error}</div>}
          <div className="table-card">
            <table>
              <thead>
                <tr>
                  <th>USER</th>
                  <th>ROLE</th>
                  <th>JURISDICTION</th>
                  <th>MFA</th>
                  <th>STATUS</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((u) => (
                  <tr key={u._id}>
                    <td>
                      <div className="user-cell">
                        <div className="avatar">{u.username.slice(-1).toUpperCase()}</div>
                        <div>
                          <b>{u.username}</b>
                          <small>
                            Last login{' '}
                            {u.lastLogin ? new Date(u.lastLogin).toLocaleString() : 'Not yet'}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="role-tag">
                        {roles.find((x) => x[0] === u.role)?.[1] || u.role}
                      </span>
                    </td>
                    <td>
                      {Object.values(u.jurisdiction || {})
                        .filter(Boolean)
                        .filter((v) => typeof v === 'string')
                        .join(' / ') || 'Statewide'}
                    </td>
                    <td>
                      {u.mfaEnabled ? (
                        <span className="mfa-on">
                          <ShieldCheck size={14} /> Enabled
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      <span
                        className={`status-pill ${u.isActive !== false ? 'active-status' : ''}`}
                      >
                        {u.isActive !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="icon-btn" title="Edit user" onClick={() => openEdit(u)}>
                        <Edit3 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="table-footer">
              <span>{items.length} demo accounts</span>
              <span>See README.md for seeded demo credentials</span>
            </div>
          </div>
        </>
      ) : (
        <div className="panel permission-panel">
          <div className="eyebrow">YOUR ACCESS</div>
          <h3>{currentUser.username}</h3>
          <p>
            You are signed in as{' '}
            <b>{roles.find((x) => x[0] === currentUser.role)?.[1] || currentUser.role}</b>. User
            administration is reserved for Super Admin.
          </p>
          <div className="role-list">
            {roles.map(([key, name]) => (
              <span className={key === currentUser.role ? 'current' : ''} key={key}>
                {key === currentUser.role && <ShieldCheck size={13} />} {name}
              </span>
            ))}
          </div>
        </div>
      )}

      {show && (
        <form className="panel" style={{ marginTop: 18 }} onSubmit={save}>
          <div className="panel-heading">
            <div>
              <div className="eyebrow">ACCESS CONTROL</div>
              <h3>{editing ? `Edit ${editing.username}` : 'Create demo user'}</h3>
            </div>
            <button type="button" className="icon-btn" onClick={() => setShow(false)}>
              <X size={18} />
            </button>
          </div>
          <div className="form-grid">
              {!editing && (
                <label className="field">
                  <span>
                    Username <i>*</i>
                  </span>
                  <input
                    required
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                  />
                </label>
              )}
              <label className="field">
                <span>
                  {editing ? 'New Password (leave blank to keep)' : 'Password'}
                  {!editing && <i>*</i>}
                </span>
                <input
                  required={!editing}
                  minLength={12}
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                <small>At least 12 characters</small>
              </label>
              <label className="field">
                <span>
                  Role <i>*</i>
                </span>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  {roles.map(([k, n]) => (
                    <option key={k} value={k}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              {['DISTRICT_SP', 'SDPO', 'SHO', 'IO', 'DATA_ENTRY'].includes(form.role) && (
                <label className="field">
                  <span>District</span>
                  <select
                    value={form.district}
                    onChange={(e) => setForm({ ...form, district: e.target.value })}
                  >
                    <option value="DIST-01">DIST-01 (North District)</option>
                    <option value="DIST-02">DIST-02 (South District)</option>
                  </select>
                </label>
              )}
              {['SHO', 'IO', 'DATA_ENTRY'].includes(form.role) && (
                <label className="field">
                  <span>Police station</span>
                  <select value={form.ps} onChange={(e) => setForm({ ...form, ps: e.target.value })}>
                    <option value="PS-001">PS-001 (Riverbend)</option>
                    <option value="PS-002">PS-002 (Old Town)</option>
                    <option value="PS-003">PS-003 (Harbor)</option>
                  </select>
                </label>
              )}
              {form.role === 'IO' && (
                <label className="field">
                  <span>Assigned Case IDs (comma separated)</span>
                  <input
                    value={form.assignedCases}
                    onChange={(e) => setForm({ ...form, assignedCases: e.target.value })}
                  />
                </label>
              )}
              {editing && (
                <label className="boolean-field">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  <span>Account active</span>
                </label>
              )}
          </div>
          {error && <div className="modal-error" style={{ margin: '14px 0 0' }}>{error}</div>}
          <div className="mapping-actions">
            <div />
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="button secondary" onClick={() => setShow(false)}>
                Cancel
              </button>
              <button className="button primary" disabled={busy}>
                <Save size={15} /> {busy ? 'Saving…' : editing ? 'Save user' : 'Create user'}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
