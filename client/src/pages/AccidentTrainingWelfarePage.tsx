import { useEffect, useState } from 'react';
import { CarFront, GraduationCap, HeartHandshake, Plus, RefreshCw } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { RecordDetailPanel } from '../components/RecordDetailPanel';

type Tab = 'accident' | 'training' | 'welfare';

export default function AccidentTrainingWelfarePage({ currentUser }: { currentUser: any }) {
  const [tab, setTab] = useState<Tab>('accident');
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
        tab === 'accident'
          ? '/accident/stats'
          : tab === 'training'
          ? '/training/upcoming'
          : '/welfare/my-requests';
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
      const endpoint =
        tab === 'accident'
          ? '/accident/create'
          : tab === 'training'
          ? '/training/create'
          : '/welfare/apply';
      await api.post(endpoint, form);
      setShowForm(false);
      setForm({});
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="page">
      <div className="panel-heading" style={{ marginBottom: 18 }}>
        <div>
          <div className="eyebrow">MODULES A10, A11 & A12 · ACCIDENT, TRAINING & WELFARE</div>
          <h2>Road Accidents, Training & Welfare</h2>
          <p>Road accident reporting, personnel training programs, and welfare requests.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="icon-btn" title="Refresh" onClick={load}><RefreshCw size={16} /></button>
          <button className="button primary" onClick={() => setShowForm((v) => !v)}>
            <Plus size={15} /> {showForm ? 'Close Form' : 'New Entry'}
          </button>
        </div>
      </div>

      <div className="tabs-bar" style={{ marginBottom: 16 }}>
        <button className={`tab-btn ${tab === 'accident' ? 'active' : ''}`} onClick={() => setTab('accident')}>
          <CarFront size={14} /> Road Accidents
        </button>
        <button className={`tab-btn ${tab === 'training' ? 'active' : ''}`} onClick={() => setTab('training')}>
          <GraduationCap size={14} /> Training
        </button>
        <button className={`tab-btn ${tab === 'welfare' ? 'active' : ''}`} onClick={() => setTab('welfare')}>
          <HeartHandshake size={14} /> Welfare
        </button>
      </div>

      {error && <div className="alert error" style={{ marginBottom: 14 }}>{error}</div>}

      {showForm && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={submitForm}>
          <div className="form-grid">
            {tab === 'accident' && (
              <>
                <label className="field">
                  <span>Accident Date</span>
                  <input type="date" required value={form.accidentDate || ''} onChange={(e) => setForm({ ...form, accidentDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Accident Place</span>
                  <input required value={form.accidentPlace || ''} onChange={(e) => setForm({ ...form, accidentPlace: e.target.value })} />
                </label>
                <label className="field">
                  <span>Road Type</span>
                  <select required value={form.roadType || ''} onChange={(e) => setForm({ ...form, roadType: e.target.value })}>
                    <option value="">Select</option>
                    {['NH', 'SH', 'MDR', 'Village Road', 'City Road'].map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Accident Type</span>
                  <select required value={form.accidentType || ''} onChange={(e) => setForm({ ...form, accidentType: e.target.value })}>
                    <option value="">Select</option>
                    {['Head-on', 'Rear-end', 'Side-impact', 'Skid', 'Overturn', 'Hit-and-run', 'Other'].map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {tab === 'training' && (
              <>
                <label className="field">
                  <span>Training Name</span>
                  <input required value={form.trainingName || ''} onChange={(e) => setForm({ ...form, trainingName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Training Type</span>
                  <select required value={form.trainingType || ''} onChange={(e) => setForm({ ...form, trainingType: e.target.value })}>
                    <option value="">Select</option>
                    {['Induction', 'Refresher', 'Specialized', 'Promotion Cadre'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Start Date</span>
                  <input type="date" required value={form.startDate || ''} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>End Date</span>
                  <input type="date" required value={form.endDate || ''} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Venue</span>
                  <input required value={form.venue || ''} onChange={(e) => setForm({ ...form, venue: e.target.value })} />
                </label>
              </>
            )}

            {tab === 'welfare' && (
              <>
                <label className="field">
                  <span>Welfare Type</span>
                  <select required value={form.welfareType || ''} onChange={(e) => setForm({ ...form, welfareType: e.target.value })}>
                    <option value="">Select</option>
                    {['Medical', 'Education', 'Housing', 'Loan', 'Other'].map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Amount (₹)</span>
                  <input type="number" min={0} required value={form.amount || ''} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
                </label>
                <label className="field" style={{ gridColumn: '1 / -1' }}>
                  <span>Purpose</span>
                  <input required value={form.purpose || ''} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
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
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>No records found.</td></tr>
              ) : (
                items.map((item) => (
                  <tr key={item._id} onClick={() => setSelected(item)} style={{ cursor: 'pointer' }}>
                    <td><code>{item.accidentId || item.trainingId || item.requestId}</code></td>
                    <td>
                      {tab === 'accident' && `${item.accidentType} · ${item.accidentPlace} (${item.roadType})`}
                      {tab === 'training' && `${item.trainingName} (${item.trainingType}) · ${item.venue}`}
                      {tab === 'welfare' && `${item.welfareType} · ₹${item.amount} · ${item.purpose}`}
                    </td>
                    <td>{item.accidentDate || item.startDate || (item.createdAt ? String(item.createdAt).slice(0, 10) : '—')}</td>
                    <td><span className="pill">{item.status || (canManage ? 'Recorded' : 'Active')}</span></td>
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
