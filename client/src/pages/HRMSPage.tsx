import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, FileText, Plus, RefreshCw, Shield, Users, XCircle } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { RecordDetailPanel } from '../components/RecordDetailPanel';

type Tab = 'duty' | 'leave' | 'acr' | 'transfer' | 'promotion';

export default function HRMSPage({ currentUser }: { currentUser: any }) {
  const [tab, setTab] = useState<Tab>('duty');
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
        tab === 'duty'
          ? '/hrms/duty/roster'
          : tab === 'leave'
          ? canManage
            ? '/hrms/leave/pending'
            : '/hrms/leave/my-leaves'
          : tab === 'acr'
          ? canManage
            ? '/hrms/acr/pending-review'
            : '/hrms/acr/my-acrs'
          : tab === 'transfer'
          ? '/hrms/transfer/my-transfers'
          : '/hrms/promotion/all';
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
        tab === 'duty'
          ? '/hrms/duty/assign'
          : tab === 'leave'
          ? '/hrms/leave/apply'
          : tab === 'acr'
          ? '/hrms/acr/create'
          : tab === 'transfer'
          ? '/hrms/transfer/create'
          : '/hrms/promotion/create';
      await api.post(endpoint, form);
      setShowForm(false);
      setForm({});
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function action(url: string, body?: any) {
    try {
      await api.put(url, body || {});
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="page">
      <div className="panel-heading" style={{ marginBottom: 18 }}>
        <div>
          <div className="eyebrow">MODULE A1 · HUMAN RESOURCE MANAGEMENT</div>
          <h2>HRMS & Personnel Operations</h2>
          <p>Duty roster, leave management, ACRs, transfers/postings, and promotions.</p>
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
        {[
          { key: 'duty', label: 'Duty Roster', icon: <Calendar size={14} /> },
          { key: 'leave', label: 'Leave Management', icon: <FileText size={14} /> },
          { key: 'acr', label: 'ACR', icon: <Shield size={14} /> },
          { key: 'transfer', label: 'Transfer / Posting', icon: <Users size={14} /> },
          { key: 'promotion', label: 'Promotions', icon: <CheckCircle2 size={14} /> },
        ].map((t) => (
          <button
            key={t.key}
            className={`tab-btn ${tab === t.key ? 'active' : ''}`}
            onClick={() => setTab(t.key as Tab)}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="alert error" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      {showForm && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={submitForm}>
          <div className="panel-heading">
            <h3>New {tab.toUpperCase()} Entry</h3>
          </div>
          <div className="form-grid">
            {tab === 'duty' && (
              <>
                <label className="field">
                  <span>Date</span>
                  <input type="date" required value={form.date || ''} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                </label>
                <label className="field">
                  <span>Shift</span>
                  <select required value={form.shift || ''} onChange={(e) => setForm({ ...form, shift: e.target.value })}>
                    <option value="">Select shift</option>
                    <option value="Morning">Morning (6AM–2PM)</option>
                    <option value="Evening">Evening (2PM–10PM)</option>
                    <option value="Night">Night (10PM–6AM)</option>
                    <option value="General">General</option>
                  </select>
                </label>
                <label className="field">
                  <span>Personnel ID</span>
                  <input required value={form.personnelId || ''} onChange={(e) => setForm({ ...form, personnelId: e.target.value })} />
                </label>
                <label className="field">
                  <span>Personnel Name</span>
                  <input required value={form.personnelName || ''} onChange={(e) => setForm({ ...form, personnelName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Duty Type</span>
                  <select required value={form.dutyType || ''} onChange={(e) => setForm({ ...form, dutyType: e.target.value })}>
                    <option value="">Select duty type</option>
                    {['Patrol', 'Nakabandi', 'Sentry', 'Escort', 'Court Duty', 'VIP Duty', 'Station Duty', 'Other'].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Beat / Vehicle</span>
                  <input value={form.beatNumber || ''} onChange={(e) => setForm({ ...form, beatNumber: e.target.value })} placeholder="Beat # or Vehicle #" />
                </label>
              </>
            )}

            {tab === 'leave' && (
              <>
                <label className="field">
                  <span>Leave Type</span>
                  <select required value={form.leaveType || ''} onChange={(e) => setForm({ ...form, leaveType: e.target.value })}>
                    <option value="">Select type</option>
                    {['Casual', 'Earned', 'Medical', 'Maternity', 'Paternity', 'Special', 'LWP'].map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>From Date</span>
                  <input type="date" required value={form.fromDate || ''} onChange={(e) => setForm({ ...form, fromDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>To Date</span>
                  <input type="date" required value={form.toDate || ''} onChange={(e) => setForm({ ...form, toDate: e.target.value })} />
                </label>
                <label className="field" style={{ gridColumn: '1 / -1' }}>
                  <span>Reason</span>
                  <input required value={form.reason || ''} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
                </label>
              </>
            )}

            {tab === 'acr' && (
              <>
                <label className="field">
                  <span>Reporting Year</span>
                  <input type="number" required value={form.reportingYear || new Date().getFullYear()} onChange={(e) => setForm({ ...form, reportingYear: Number(e.target.value) })} />
                </label>
                <label className="field">
                  <span>Self Rating (1–10)</span>
                  <input type="number" min={1} max={10} required value={form.selfRating || ''} onChange={(e) => setForm({ ...form, selfRating: Number(e.target.value) })} />
                </label>
                <label className="field" style={{ gridColumn: '1 / -1' }}>
                  <span>Self Assessment</span>
                  <textarea rows={3} required value={form.selfAssessment || ''} onChange={(e) => setForm({ ...form, selfAssessment: e.target.value })} />
                </label>
              </>
            )}

            {tab === 'transfer' && (
              <>
                <label className="field">
                  <span>Personnel ID</span>
                  <input required value={form.personnelId || ''} onChange={(e) => setForm({ ...form, personnelId: e.target.value })} />
                </label>
                <label className="field">
                  <span>Personnel Name</span>
                  <input required value={form.personnelName || ''} onChange={(e) => setForm({ ...form, personnelName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Current PS</span>
                  <input required value={form.currentPsId || ''} onChange={(e) => setForm({ ...form, currentPsId: e.target.value })} />
                </label>
                <label className="field">
                  <span>New PS</span>
                  <input required value={form.newPsId || ''} onChange={(e) => setForm({ ...form, newPsId: e.target.value })} />
                </label>
                <label className="field">
                  <span>Transfer Type</span>
                  <select required value={form.transferType || ''} onChange={(e) => setForm({ ...form, transferType: e.target.value })}>
                    <option value="">Select type</option>
                    {['Administrative', 'Request', 'Promotion', 'Punishment'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Order Date</span>
                  <input type="date" required value={form.orderDate || ''} onChange={(e) => setForm({ ...form, orderDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Effective Date</span>
                  <input type="date" required value={form.effectiveDate || ''} onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })} />
                </label>
              </>
            )}

            {tab === 'promotion' && (
              <>
                <label className="field">
                  <span>Personnel ID</span>
                  <input required value={form.personnelId || ''} onChange={(e) => setForm({ ...form, personnelId: e.target.value })} />
                </label>
                <label className="field">
                  <span>From Rank</span>
                  <input required value={form.fromRank || ''} onChange={(e) => setForm({ ...form, fromRank: e.target.value })} />
                </label>
                <label className="field">
                  <span>To Rank</span>
                  <input required value={form.toRank || ''} onChange={(e) => setForm({ ...form, toRank: e.target.value })} />
                </label>
                <label className="field">
                  <span>Promotion Type</span>
                  <select required value={form.promotionType || ''} onChange={(e) => setForm({ ...form, promotionType: e.target.value })}>
                    <option value="">Select type</option>
                    {['Regular', 'Out-of-turn', 'Ad-hoc'].map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Order Number</span>
                  <input required value={form.orderNumber || ''} onChange={(e) => setForm({ ...form, orderNumber: e.target.value })} />
                </label>
                <label className="field">
                  <span>Order Date</span>
                  <input type="date" required value={form.orderDate || ''} onChange={(e) => setForm({ ...form, orderDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Effective Date</span>
                  <input type="date" required value={form.effectiveDate || ''} onChange={(e) => setForm({ ...form, effectiveDate: e.target.value })} />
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
                <th>Date / Year</th>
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
                    <td><code>{item.rosterId || item.leaveId || item.acrId || item.orderId || item.promotionId}</code></td>
                    <td>
                      {tab === 'duty' && `${item.personnelName} (${item.personnelId}) · ${item.dutyType} · ${item.shift}`}
                      {tab === 'leave' && `${item.personnelName} · ${item.leaveType} (${item.totalDays} days) · ${item.reason}`}
                      {tab === 'acr' && `${item.personnelName} · Self Rating: ${item.selfRating || '-'}/10`}
                      {tab === 'transfer' && `${item.personnelName} · ${item.currentPsId} → ${item.newPsId} (${item.transferType})`}
                      {tab === 'promotion' && `${item.personnelId} · ${item.fromRank} → ${item.toRank} (${item.promotionType})`}
                    </td>
                    <td>{item.date || item.fromDate || item.reportingYear || item.orderDate || '—'}</td>
                    <td><span className="pill">{item.status || 'Active'}</span></td>
                    <td>
                      {tab === 'leave' && item.status === 'Pending' && canManage && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="button primary small" onClick={() => action(`/hrms/leave/${item._id}/approve`)}>Approve</button>
                          <button className="button danger small" onClick={() => action(`/hrms/leave/${item._id}/reject`, { rejectionReason: 'Rejected by officer' })}>
                            <XCircle size={13} /> Reject
                          </button>
                        </div>
                      )}
                      {tab === 'transfer' && canManage && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          {item.status === 'Pending' && <button className="button primary small" onClick={() => action(`/hrms/transfer/${item._id}/approve`)}>Approve</button>}
                          {item.status === 'Approved' && <button className="button secondary small" onClick={() => action(`/hrms/transfer/${item._id}/relieve`)}>Relieve</button>}
                          {item.status === 'Relieved' && <button className="button primary small" onClick={() => action(`/hrms/transfer/${item._id}/join`)}>Join</button>}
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
