import { useEffect, useState } from 'react';
import { Calendar, Gavel, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { RecordDetailPanel } from '../components/RecordDetailPanel';

type Tab = 'process' | 'hearing' | 'sanction';

export default function CourtPage({ currentUser }: { currentUser: any }) {
  const [tab, setTab] = useState<Tab>('process');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({});
  const [selected, setSelected] = useState<any>(null);

  const canManage = ['SUPER_ADMIN', 'STATE_OFFICER', 'RANGE_DIG', 'DISTRICT_SP', 'SDPO', 'SHO', 'IO'].includes(
    currentUser?.role
  );

  async function load() {
    setLoading(true);
    setError('');
    try {
      const endpoint =
        tab === 'process'
          ? '/court/process/pending?all=true'
          : tab === 'hearing'
          ? '/court/hearing/upcoming'
          : '/court/sanction/by-case/all';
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
        tab === 'process'
          ? '/court/process/receive'
          : tab === 'hearing'
          ? '/court/hearing/create'
          : '/court/sanction/apply';
      await api.post(endpoint, form);
      setShowForm(false);
      setForm({});
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function updateProcessStatus(id: string, status: string) {
    try {
      await api.put(`/court/process/${id}/status`, {
        status,
        servedDate: status === 'Served' ? new Date().toISOString().slice(0, 10) : undefined,
      });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="page">
      <div className="panel-heading" style={{ marginBottom: 18 }}>
        <div>
          <div className="eyebrow">MODULE A2 · COURT CASE MANAGEMENT</div>
          <h2>Court Processes, Hearings & Sanctions</h2>
          <p>Summons/warrants tracking, upcoming court hearings, and prosecution sanctions.</p>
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
        <button className={`tab-btn ${tab === 'process' ? 'active' : ''}`} onClick={() => setTab('process')}>
          <Gavel size={14} /> Summons & Warrants
        </button>
        <button className={`tab-btn ${tab === 'hearing' ? 'active' : ''}`} onClick={() => setTab('hearing')}>
          <Calendar size={14} /> Court Hearings
        </button>
        <button className={`tab-btn ${tab === 'sanction' ? 'active' : ''}`} onClick={() => setTab('sanction')}>
          <ShieldCheck size={14} /> Prosecution Sanctions
        </button>
      </div>

      {error && <div className="alert error" style={{ marginBottom: 14 }}>{error}</div>}

      {showForm && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={submitForm}>
          <div className="panel-heading">
            <h3>New {tab === 'process' ? 'Summon / Warrant' : tab === 'hearing' ? 'Court Hearing' : 'Prosecution Sanction'}</h3>
          </div>
          <div className="form-grid">
            {tab === 'process' && (
              <>
                <label className="field">
                  <span>Process Type</span>
                  <select required value={form.processType || ''} onChange={(e) => setForm({ ...form, processType: e.target.value })}>
                    <option value="">Select type</option>
                    {['Summon', 'Warrant', 'Permanent Warrant', 'NBW', 'Search Warrant'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Case ID / FIR Ref</span>
                  <input value={form.caseId || ''} onChange={(e) => setForm({ ...form, caseId: e.target.value })} />
                </label>
                <label className="field">
                  <span>Issued By (Court)</span>
                  <input required value={form.issuedBy || ''} onChange={(e) => setForm({ ...form, issuedBy: e.target.value })} />
                </label>
                <label className="field">
                  <span>Issued Against</span>
                  <input required value={form.issuedAgainst || ''} onChange={(e) => setForm({ ...form, issuedAgainst: e.target.value })} />
                </label>
                <label className="field">
                  <span>Issue Date</span>
                  <input type="date" required value={form.issueDate || ''} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Received Date</span>
                  <input type="date" required value={form.receivedDate || ''} onChange={(e) => setForm({ ...form, receivedDate: e.target.value })} />
                </label>
              </>
            )}

            {tab === 'hearing' && (
              <>
                <label className="field">
                  <span>Case ID</span>
                  <input required value={form.caseId || ''} onChange={(e) => setForm({ ...form, caseId: e.target.value })} />
                </label>
                <label className="field">
                  <span>Court Name</span>
                  <input required value={form.courtName || ''} onChange={(e) => setForm({ ...form, courtName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Court Case Number</span>
                  <input required value={form.courtCaseNumber || ''} onChange={(e) => setForm({ ...form, courtCaseNumber: e.target.value })} />
                </label>
                <label className="field">
                  <span>Hearing Date</span>
                  <input type="date" required value={form.hearingDate || ''} onChange={(e) => setForm({ ...form, hearingDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Purpose</span>
                  <select required value={form.purpose || ''} onChange={(e) => setForm({ ...form, purpose: e.target.value })}>
                    <option value="">Select purpose</option>
                    {['Evidence', 'Arguments', 'Judgment', 'Bail', 'Charge', 'Other'].map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Next Hearing Date</span>
                  <input type="date" value={form.nextHearingDate || ''} onChange={(e) => setForm({ ...form, nextHearingDate: e.target.value })} />
                </label>
              </>
            )}

            {tab === 'sanction' && (
              <>
                <label className="field">
                  <span>Case ID</span>
                  <input required value={form.caseId || ''} onChange={(e) => setForm({ ...form, caseId: e.target.value })} />
                </label>
                <label className="field">
                  <span>Sanction Type</span>
                  <select required value={form.sanctionType || ''} onChange={(e) => setForm({ ...form, sanctionType: e.target.value })}>
                    <option value="">Select type</option>
                    {['Prosecution', 'Detention', 'Appeal'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Authority</span>
                  <input required value={form.authority || ''} onChange={(e) => setForm({ ...form, authority: e.target.value })} placeholder="District Magistrate / Sessions Court" />
                </label>
                <label className="field">
                  <span>Applied Date</span>
                  <input type="date" required value={form.appliedDate || ''} onChange={(e) => setForm({ ...form, appliedDate: e.target.value })} />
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
                    <td><code>{item.processId || item.hearingId || item.sanctionId}</code></td>
                    <td>
                      {tab === 'process' && `${item.processType} · Against: ${item.issuedAgainst} · Court: ${item.issuedBy}`}
                      {tab === 'hearing' && `${item.courtCaseNumber} · ${item.courtName} · ${item.purpose}`}
                      {tab === 'sanction' && `${item.sanctionType} · Authority: ${item.authority} · Case: ${item.caseId}`}
                    </td>
                    <td>{item.receivedDate || item.hearingDate || item.appliedDate || '—'}</td>
                    <td><span className="pill">{item.status || 'Scheduled'}</span></td>
                    <td>
                      {tab === 'process' && canManage && ['Received', 'Assigned', 'Pending'].includes(item.status) && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="button primary small" onClick={() => updateProcessStatus(item._id, 'Served')}>Mark Served</button>
                          <button className="button secondary small" onClick={() => updateProcessStatus(item._id, 'Unserved')}>Unserved</button>
                        </div>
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
