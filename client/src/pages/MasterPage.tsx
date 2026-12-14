import { useEffect, useRef, useState } from 'react';
import { Database, Edit3, Plus, Save, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';

const types = [
  ['state', 'States'],
  ['range', 'Ranges'],
  ['district', 'Districts'],
  ['subdivision', 'Sub-divisions'],
  ['police-station', 'Police stations'],
  ['act', 'Acts'],
  ['section', 'Sections'],
  ['crime-head', 'Crime heads'],
  ['property-type', 'Property types'],
  ['court', 'Courts'],
  ['rank', 'Officer ranks'],
  ['religion', 'Religions'],
  ['occupation', 'Occupations'],
  ['offender-class', 'Offender classes'],
];

export default function MasterPage() {
  const [type, setType] = useState('police-station');
  const [items, setItems] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState<any>({});
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    api.get('/auth/me').then((r) => setIsAdmin(r.data.user.role === 'SUPER_ADMIN'));
  }, []);

  async function load() {
    try {
      const r = await api.get(`/masters/${type}`);
      setItems(r.data.items);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  useEffect(() => {
    void load();
  }, [type]);

  const formRef = useRef<HTMLFormElement | null>(null);

  function openModal(item?: any) {
    setEditing(item || null);
    setForm(item ? { ...item } : {});
    setError('');
    setModal(true);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  async function save(e: any) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (editing) {
        await api.put(`/masters/${type}/${editing._id}`, form);
      } else {
        await api.post(`/masters/${type}`, form);
      }
      setModal(false);
      setForm({});
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.delete(`/masters/${type}/${deleteTarget._id}`);
      setDeleteTarget(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const filtered = items.filter((i) =>
    `${i.code} ${i.name} ${i.parentCode || ''}`.toLowerCase().includes(q.toLowerCase())
  );
  const label = types.find((x) => x[0] === type)?.[1] || type;

  return (
    <section>
      <div className="page-heading">
        <div>
          <div className="eyebrow">REFERENCE DATA · SUPER ADMIN</div>
          <h1>Master data</h1>
          <p>Maintain jurisdictions, legal acts, sections, crime heads, and reporting references.</p>
        </div>
        {isAdmin && (
          <button className="button primary" onClick={() => openModal()}>
            <Plus size={16} /> Add value
          </button>
        )}
      </div>

      {!isAdmin && (
        <div className="notice">
          <ShieldAlert size={16} /> Master data changes are limited to Super Admin. You can review
          active reference values.
        </div>
      )}
      {error && !modal && (
        <div className="notice error-notice">
          {error}
          <button onClick={() => setError('')}>
            <X size={15} />
          </button>
        </div>
      )}

      <div className="admin-layout">
        <aside className="master-types">
          {types.map(([key, name]) => (
            <button
              key={key}
              onClick={() => setType(key)}
              className={key === type ? 'selected' : ''}
            >
              <Database size={15} />
              {name}
              <span>{key === type ? items.length : ''}</span>
            </button>
          ))}
        </aside>

        <div className="table-card master-card">
          <div className="table-toolbar">
            <div>
              <h3>{label}</h3>
              <p>Reference values with Act-Section and District-PS links</p>
            </div>
            <div className="searchbox compact">
              <Search size={15} />
              <input
                placeholder="Filter values"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>CODE</th>
                <th>NAME</th>
                <th>PARENT / LINK</th>
                <th>STATUS</th>
                {isAdmin && <th />}
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr
                  key={item._id}
                  onClick={() => isAdmin && openModal(item)}
                  style={{ cursor: isAdmin ? 'pointer' : 'default' }}
                >
                  <td>
                    <code className="code-tag">{item.code}</code>
                  </td>
                  <td>
                    <b>{item.name}</b>
                  </td>
                  <td>{item.parentCode || '—'}</td>
                  <td>
                    <span className="status-pill active-status">Active</span>
                  </td>
                  {isAdmin && (
                    <td onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                      <button
                        className="icon-btn"
                        title="Edit"
                        onClick={() => openModal(item)}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        className="icon-btn danger-icon"
                        title="Archive"
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={isAdmin ? 5 : 4} className="empty-row">
                    No values found in this group.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="table-footer">
            <span>{filtered.length} active values</span>
            <span>Changes are captured in the audit trail.</span>
          </div>
        </div>
      </div>

      {modal && (
        <form ref={formRef} className="panel" style={{ marginTop: 18 }} onSubmit={save}>
          <div className="panel-heading">
            <div>
              <div className="eyebrow">MASTER DATA</div>
              <h3>{editing ? 'Update' : 'Add'} {label}</h3>
            </div>
            <button type="button" className="icon-btn" onClick={() => setModal(false)}>
              <X size={18} />
            </button>
          </div>
          <div className="form-grid">
              <label className="field">
                <span>
                  Code <i>*</i>
                </span>
                <input
                  required
                  value={form.code || ''}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                />
              </label>
              <label className="field">
                <span>
                  Name <i>*</i>
                </span>
                <input
                  required
                  value={form.name || ''}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <label className="field">
                <span>Parent code (e.g. Act Code or District Code)</span>
                <input
                  value={form.parentCode || ''}
                  onChange={(e) => setForm({ ...form, parentCode: e.target.value })}
                />
              </label>
              {type === 'police-station' && (
                <label className="field">
                  <span>Address</span>
                  <input
                    value={form.details?.address || ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        details: { ...form.details, address: e.target.value },
                      })
                    }
                  />
                </label>
              )}
              {type === 'act' && (
                <>
                  <label className="field">
                    <span>Effective From (IPC / BNS versioning)</span>
                    <input
                      type="date"
                      value={form.details?.effectiveFrom || ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          details: { ...form.details, effectiveFrom: e.target.value },
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Effective To (optional)</span>
                    <input
                      type="date"
                      value={form.details?.effectiveTo || ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          details: { ...form.details, effectiveTo: e.target.value },
                        })
                      }
                    />
                  </label>
                </>
              )}
              {type === 'section' && (
                <label className="field">
                  <span>Punishment</span>
                  <input
                    value={form.details?.punishment || ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        details: { ...form.details, punishment: e.target.value },
                      })
                    }
                    placeholder="e.g., Imprisonment up to 3 years or fine"
                  />
                </label>
              )}
          </div>
          {error && <div className="modal-error" style={{ margin: '14px 0 0' }}>{error}</div>}
          <div className="mapping-actions">
            <div />
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="button secondary" onClick={() => setModal(false)}>
                Cancel
              </button>
              <button className="button primary" disabled={busy}>
                <Save size={15} />
                {busy ? 'Saving…' : 'Save value'}
              </button>
            </div>
          </div>
        </form>
      )}

      {deleteTarget && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div className="small-modal">
            <div className="modal-header">
              <div>
                <div className="eyebrow">CONFIRM ARCHIVE</div>
                <h2>Archive {deleteTarget.name}?</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setDeleteTarget(null)}>
                <X size={18} />
              </button>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              Master code <code>{deleteTarget.code}</code> will be marked inactive.
            </p>
            <div className="modal-footer">
              <div />
              <button
                type="button"
                className="button secondary"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button danger-ghost"
                disabled={busy}
                onClick={confirmRemove}
              >
                <Trash2 size={15} /> {busy ? 'Archiving…' : 'Confirm Archive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
