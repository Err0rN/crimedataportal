import { useEffect, useState } from 'react';
import { BookOpen, MessageCircle, Plus, RefreshCw } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { RecordDetailPanel } from '../components/RecordDetailPanel';

const REGISTER_TYPES = [
  'GD',
  'DOR',
  'Station House Report',
  'Malkhana Register',
  'Stolen Property Register',
  'Arrest Register',
  'Bail Bond Register',
  'Process Register',
  'Absconder Register',
  'Missing Person Register',
  'UDB Register',
  'Firearm Register',
  'Vehicle Register',
  'Armory Register',
];

export default function GrievanceRegistersPage({ currentUser }: { currentUser: any }) {
  const [tab, setTab] = useState<'registers' | 'grievances'>('registers');
  const [registerType, setRegisterType] = useState('GD');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({});
  const [selected, setSelected] = useState<any>(null);

  const canManage = ['SUPER_ADMIN', 'STATE_OFFICER', 'RANGE_DIG', 'DISTRICT_SP', 'SDPO', 'SHO'].includes(
    currentUser?.role
  );

  async function load() {
    setLoading(true);
    setError('');
    try {
      const endpoint =
        tab === 'registers'
          ? `/registers/${encodeURIComponent(registerType)}`
          : '/grievance/track/all';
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
  }, [tab, registerType]);

  async function submitForm(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      if (tab === 'registers') {
        await api.post(`/registers/${encodeURIComponent(registerType)}/entry`, {
          entryDate: form.entryDate || new Date().toISOString().slice(0, 10),
          entryNumber: form.entryNumber,
          entryData: { summary: form.summary },
        });
      } else {
        await api.post('/grievance/submit', form);
      }
      setShowForm(false);
      setForm({});
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function resolveGrievance(id: string) {
    try {
      await api.put(`/grievance/${id}/resolve`, { resolution: 'Resolved by supervising officer' });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="page">
      <div className="panel-heading" style={{ marginBottom: 18 }}>
        <div>
          <div className="eyebrow">MODULES A5 & A6 · STATION REGISTERS & GRIEVANCES</div>
          <h2>Station Registers & Grievance Redressal</h2>
          <p>Daily station registers (GD, Malkhana, Arrest, etc.) and public grievance tickets.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="icon-btn" title="Refresh" onClick={load}>
            <RefreshCw size={16} />
          </button>
          <button className="button primary" onClick={() => setShowForm((v) => !v)}>
            <Plus size={15} /> {showForm ? 'Close Form' : 'New Entry'}
          </button>
        </div>
      </div>

      <div className="tabs-bar" style={{ marginBottom: 16 }}>
        <button className={`tab-btn ${tab === 'registers' ? 'active' : ''}`} onClick={() => setTab('registers')}>
          <BookOpen size={14} /> Station Registers
        </button>
        <button className={`tab-btn ${tab === 'grievances' ? 'active' : ''}`} onClick={() => setTab('grievances')}>
          <MessageCircle size={14} /> Grievances
        </button>
      </div>

      {tab === 'registers' && (
        <div className="toolbar" style={{ marginBottom: 14 }}>
          <label className="filter-select">
            <select value={registerType} onChange={(e) => setRegisterType(e.target.value)}>
              {REGISTER_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>
      )}

      {error && <div className="alert error" style={{ marginBottom: 14 }}>{error}</div>}

      {showForm && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={submitForm}>
          <div className="panel-heading">
            <h3>{tab === 'registers' ? `New ${registerType} Entry` : 'Submit Grievance'}</h3>
          </div>
          <div className="form-grid">
            {tab === 'registers' ? (
              <>
                <label className="field">
                  <span>Entry Number</span>
                  <input required value={form.entryNumber || ''} onChange={(e) => setForm({ ...form, entryNumber: e.target.value })} />
                </label>
                <label className="field">
                  <span>Entry Date</span>
                  <input type="date" required value={form.entryDate || new Date().toISOString().slice(0, 10)} onChange={(e) => setForm({ ...form, entryDate: e.target.value })} />
                </label>
                <label className="field" style={{ gridColumn: '1 / -1' }}>
                  <span>Summary / Details</span>
                  <textarea rows={3} required value={form.summary || ''} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
                </label>
              </>
            ) : (
              <>
                <label className="field">
                  <span>Complainant Name</span>
                  <input required value={form.complainantName || ''} onChange={(e) => setForm({ ...form, complainantName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Complainant Mobile</span>
                  <input required value={form.complainantMobile || ''} onChange={(e) => setForm({ ...form, complainantMobile: e.target.value })} />
                </label>
                <label className="field">
                  <span>Grievance Type</span>
                  <select required value={form.grievanceType || ''} onChange={(e) => setForm({ ...form, grievanceType: e.target.value })}>
                    <option value="">Select type</option>
                    {['Service Delay', 'Misbehavior', 'Corruption', 'Property Issue', 'Other'].map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </label>
                <label className="field" style={{ gridColumn: '1 / -1' }}>
                  <span>Description</span>
                  <textarea rows={3} required value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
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
                <th>ID / Ticket</th>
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
                    <td><code>{item.registerId || item.ticketNumber}</code></td>
                    <td>
                      {tab === 'registers'
                        ? `#${item.entryNumber} · ${item.entryData?.summary || JSON.stringify(item.entryData)}`
                        : `${item.grievanceType} · ${item.complainantName} · ${item.description}`}
                    </td>
                    <td>{item.entryDate || (item.createdAt ? String(item.createdAt).slice(0, 10) : '—')}</td>
                    <td><span className="pill">{item.status || 'Recorded'}</span></td>
                    <td>
                      {tab === 'grievances' && canManage && item.status !== 'Resolved' && (
                        <button className="button primary small" onClick={() => resolveGrievance(item._id)}>Resolve</button>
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
