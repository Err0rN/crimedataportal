import { useEffect, useState } from 'react';
import { AlertTriangle, Plus, RefreshCw, Search, UserX } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { RecordDetailPanel } from '../components/RecordDetailPanel';

type Tab = 'missing' | 'udb';

export default function MissingUdbPage({ currentUser }: { currentUser: any }) {
  const [tab, setTab] = useState<Tab>('missing');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({});
  const [selected, setSelected] = useState<any>(null);
  const [q, setQ] = useState('');

  const canManage = ['SUPER_ADMIN', 'STATE_OFFICER', 'RANGE_DIG', 'DISTRICT_SP', 'SDPO', 'SHO', 'IO'].includes(
    currentUser?.role
  );

  async function load() {
    setLoading(true);
    setError('');
    try {
      const endpoint =
        tab === 'missing'
          ? `/missing/search${q ? `?name=${encodeURIComponent(q)}` : ''}`
          : '/udb/search';
      const res = await api.get(endpoint);
      setItems(res.data?.data?.items || []);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setShowForm(false);
    setForm({});
    setSelected(null);
    void load();
  }, [tab]);

  async function submitForm(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await api.post(tab === 'missing' ? '/missing/create' : '/udb/create', form);
      setShowForm(false);
      setForm({});
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function markStatus(id: string, status: string) {
    try {
      if (tab === 'missing') {
        await api.put(`/missing/${id}/status`, { status });
      } else {
        await api.put(`/udb/${id}/identify`, { status });
      }
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="page">
      <div className="panel-heading" style={{ marginBottom: 18 }}>
        <div>
          <div className="eyebrow">MODULE A4 · MISSING PERSON & UDB</div>
          <h2>Missing Persons & Unidentified Dead Bodies</h2>
          <p>Searchable missing person registry and unidentified dead body tracking.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="icon-btn" title="Refresh" onClick={load}>
            <RefreshCw size={16} />
          </button>
          {canManage && (
            <button className="button primary" onClick={() => setShowForm((v) => !v)}>
              <Plus size={15} /> {showForm ? 'Close Form' : 'New Entry'}
            </button>
          )}
        </div>
      </div>

      <div className="tabs-bar" style={{ marginBottom: 16 }}>
        <button className={`tab-btn ${tab === 'missing' ? 'active' : ''}`} onClick={() => setTab('missing')}>
          <AlertTriangle size={14} /> Missing Persons
        </button>
        <button className={`tab-btn ${tab === 'udb' ? 'active' : ''}`} onClick={() => setTab('udb')}>
          <UserX size={14} /> Unidentified Dead Bodies
        </button>
      </div>

      {tab === 'missing' && (
        <div className="toolbar" style={{ marginBottom: 14 }}>
          <div className="search-box" style={{ maxWidth: 320 }}>
            <Search size={15} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name..." />
          </div>
          <button className="button secondary small" onClick={load}>Search</button>
        </div>
      )}

      {error && <div className="alert error" style={{ marginBottom: 14 }}>{error}</div>}

      {showForm && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={submitForm}>
          <div className="panel-heading">
            <h3>New {tab === 'missing' ? 'Missing Person' : 'Unidentified Dead Body'}</h3>
          </div>
          <div className="form-grid">
            {tab === 'missing' ? (
              <>
                <label className="field">
                  <span>Person Name</span>
                  <input required value={form.personName || ''} onChange={(e) => setForm({ ...form, personName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Age</span>
                  <input type="number" min={0} max={120} required value={form.age || ''} onChange={(e) => setForm({ ...form, age: Number(e.target.value) })} />
                </label>
                <label className="field">
                  <span>Sex</span>
                  <select required value={form.sex || ''} onChange={(e) => setForm({ ...form, sex: e.target.value })}>
                    <option value="">Select</option>
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                    <option value="O">Other</option>
                  </select>
                </label>
                <label className="field">
                  <span>Last Seen Date</span>
                  <input type="date" required value={form.lastSeenDate || ''} onChange={(e) => setForm({ ...form, lastSeenDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Last Seen Place</span>
                  <input required value={form.lastSeenPlace || ''} onChange={(e) => setForm({ ...form, lastSeenPlace: e.target.value })} />
                </label>
                <label className="field">
                  <span>Complainant Name</span>
                  <input required value={form.complainantName || ''} onChange={(e) => setForm({ ...form, complainantName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Complainant Mobile</span>
                  <input required value={form.complainantMobile || ''} onChange={(e) => setForm({ ...form, complainantMobile: e.target.value })} />
                </label>
              </>
            ) : (
              <>
                <label className="field">
                  <span>Found Date</span>
                  <input type="date" required value={form.foundDate || ''} onChange={(e) => setForm({ ...form, foundDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Found Place</span>
                  <input required value={form.foundPlace || ''} onChange={(e) => setForm({ ...form, foundPlace: e.target.value })} />
                </label>
                <label className="field">
                  <span>Approximate Age</span>
                  <input type="number" min={0} max={120} value={form.approximateAge || ''} onChange={(e) => setForm({ ...form, approximateAge: Number(e.target.value) })} />
                </label>
                <label className="field">
                  <span>Sex</span>
                  <select required value={form.sex || ''} onChange={(e) => setForm({ ...form, sex: e.target.value })}>
                    <option value="">Select</option>
                    <option value="M">Male</option>
                    <option value="F">Female</option>
                    <option value="O">Other</option>
                  </select>
                </label>
                <label className="field" style={{ gridColumn: '1 / -1' }}>
                  <span>Identification Marks / Clothes</span>
                  <input value={form.identificationMarks || ''} onChange={(e) => setForm({ ...form, identificationMarks: e.target.value })} />
                </label>
              </>
            )}
          </div>
          <div className="modal-actions" style={{ marginTop: 16 }}>
            <button type="button" className="button secondary" onClick={() => setShowForm(false)}>Cancel</button>
            <button type="submit" className="button primary">Save</button>
          </div>
        </form>
      )}

      <div className="panel">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Details</th>
                <th>Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>No records found.</td></tr>
              ) : (
                items.map((item) => (
                  <tr key={item._id} onClick={() => setSelected(item)} style={{ cursor: 'pointer' }}>
                    <td><code>{item.missingId || item.bodyId}</code></td>
                    <td>
                      {tab === 'missing'
                        ? `${item.personName} (${item.age}/${item.sex}) · Last seen: ${item.lastSeenPlace}`
                        : `${item.sex} (~${item.approximateAge || '?'} yrs) · Found at: ${item.foundPlace}`}
                    </td>
                    <td>{item.lastSeenDate || item.foundDate || '—'}</td>
                    <td><span className="pill">{item.status}</span></td>
                    <td>
                      {canManage && item.status === 'Missing' && (
                        <button className="button primary small" onClick={() => markStatus(item._id, 'Found')}>Mark Found</button>
                      )}
                      {canManage && item.status === 'Unidentified' && (
                        <button className="button primary small" onClick={() => markStatus(item._id, 'Identified')}>Mark Identified</button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      <RecordDetailPanel item={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
