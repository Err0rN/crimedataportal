import { useEffect, useState } from 'react';
import { Car, FileCheck2, MessageSquare, Plus, RefreshCw, UserCheck } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { RecordDetailPanel } from '../components/RecordDetailPanel';

type Tab = 'verification' | 'noc' | 'vehicle' | 'complaint';

export default function CitizenPage({ currentUser }: { currentUser: any }) {
  const [tab, setTab] = useState<Tab>('verification');
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({});
  const [selected, setSelected] = useState<any>(null);

  const canApprove = ['SUPER_ADMIN', 'STATE_OFFICER', 'RANGE_DIG', 'DISTRICT_SP', 'SDPO', 'SHO'].includes(
    currentUser?.role
  );

  async function load() {
    setLoading(true);
    setError('');
    try {
      const endpoint =
        tab === 'verification'
          ? '/citizen/verification/my-requests'
          : tab === 'noc'
          ? '/citizen/noc/my-requests'
          : tab === 'vehicle'
          ? '/citizen/vehicle-noc/all'
          : '/citizen/complaint/track/all';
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
        tab === 'verification'
          ? '/citizen/verification/apply'
          : tab === 'noc'
          ? '/citizen/noc/apply'
          : tab === 'vehicle'
          ? '/citizen/vehicle-noc/apply'
          : '/citizen/complaint/submit';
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
          <div className="eyebrow">MODULE A3 · CITIZEN SERVICES</div>
          <h2>Verification, NOC & Public Complaints</h2>
          <p>Tenant/servant/character verification, event NOCs, vehicle NOCs, and complaint tracking.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="icon-btn" title="Refresh" onClick={load}>
            <RefreshCw size={16} />
          </button>
          <button className="button primary" onClick={() => setShowForm((v) => !v)}>
            <Plus size={15} /> {showForm ? 'Close Form' : 'New Request'}
          </button>
        </div>
      </div>

      <div className="tabs-bar" style={{ marginBottom: 16 }}>
        <button className={`tab-btn ${tab === 'verification' ? 'active' : ''}`} onClick={() => setTab('verification')}>
          <UserCheck size={14} /> Verification
        </button>
        <button className={`tab-btn ${tab === 'noc' ? 'active' : ''}`} onClick={() => setTab('noc')}>
          <FileCheck2 size={14} /> Event / Procession NOC
        </button>
        <button className={`tab-btn ${tab === 'vehicle' ? 'active' : ''}`} onClick={() => setTab('vehicle')}>
          <Car size={14} /> Vehicle NOC
        </button>
        <button className={`tab-btn ${tab === 'complaint' ? 'active' : ''}`} onClick={() => setTab('complaint')}>
          <MessageSquare size={14} /> Complaints
        </button>
      </div>

      {error && <div className="alert error" style={{ marginBottom: 14 }}>{error}</div>}

      {showForm && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={submitForm}>
          <div className="panel-heading">
            <h3>New {tab === 'verification' ? 'Verification Request' : tab === 'noc' ? 'NOC Request' : tab === 'vehicle' ? 'Vehicle NOC' : 'Complaint'}</h3>
          </div>
          <div className="form-grid">
            {tab === 'verification' && (
              <>
                <label className="field">
                  <span>Verification Type</span>
                  <select required value={form.verificationType || ''} onChange={(e) => setForm({ ...form, verificationType: e.target.value })}>
                    <option value="">Select type</option>
                    {['Tenant', 'Servant', 'Character', 'Passport', 'Employment', 'Senior Citizen'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Applicant Name</span>
                  <input required value={form.applicantName || ''} onChange={(e) => setForm({ ...form, applicantName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Applicant Mobile (10-digit)</span>
                  <input required value={form.applicantMobile || ''} onChange={(e) => setForm({ ...form, applicantMobile: e.target.value })} />
                </label>
                <label className="field">
                  <span>Subject Name</span>
                  <input required value={form.subjectName || ''} onChange={(e) => setForm({ ...form, subjectName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Subject Aadhaar (12-digit)</span>
                  <input value={form.subjectAadhaar || ''} onChange={(e) => setForm({ ...form, subjectAadhaar: e.target.value })} />
                </label>
                <label className="field">
                  <span>Purpose</span>
                  <input value={form.purpose || ''} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
                </label>
              </>
            )}

            {tab === 'noc' && (
              <>
                <label className="field">
                  <span>NOC Type</span>
                  <select required value={form.nocType || ''} onChange={(e) => setForm({ ...form, nocType: e.target.value })}>
                    <option value="">Select type</option>
                    {['Procession', 'Event', 'Protest', 'Loudspeaker', 'Performance', 'Other'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Applicant Name</span>
                  <input required value={form.applicantName || ''} onChange={(e) => setForm({ ...form, applicantName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Applicant Mobile</span>
                  <input required value={form.applicantMobile || ''} onChange={(e) => setForm({ ...form, applicantMobile: e.target.value })} />
                </label>
                <label className="field">
                  <span>Event Date</span>
                  <input type="date" required value={form.eventDate || ''} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} />
                </label>
                <label className="field">
                  <span>Event Venue</span>
                  <input required value={form.eventVenue || ''} onChange={(e) => setForm({ ...form, eventVenue: e.target.value })} />
                </label>
              </>
            )}

            {tab === 'vehicle' && (
              <>
                <label className="field">
                  <span>Vehicle Number</span>
                  <input required value={form.vehicleNumber || ''} onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })} />
                </label>
                <label className="field">
                  <span>Vehicle Type</span>
                  <input required value={form.vehicleType || ''} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })} placeholder="Two-wheeler / Car / Truck" />
                </label>
                <label className="field">
                  <span>Owner Name</span>
                  <input required value={form.ownerName || ''} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Purpose</span>
                  <select required value={form.purpose || ''} onChange={(e) => setForm({ ...form, purpose: e.target.value })}>
                    <option value="">Select purpose</option>
                    {['Sale', 'Transfer', 'Inter-state movement'].map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {tab === 'complaint' && (
              <>
                <label className="field">
                  <span>Complainant Name</span>
                  <input required value={form.complainantName || ''} onChange={(e) => setForm({ ...form, complainantName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Complainant Mobile</span>
                  <input required value={form.complainantMobile || ''} onChange={(e) => setForm({ ...form, complainantMobile: e.target.value })} />
                </label>
                <label className="field" style={{ gridColumn: '1 / -1' }}>
                  <span>Complaint Details</span>
                  <textarea rows={3} required value={form.complaintText || ''} onChange={(e) => setForm({ ...form, complaintText: e.target.value })} />
                </label>
              </>
            )}
          </div>
          <div className="modal-actions" style={{ marginTop: 16 }}>
            <button type="button" className="button secondary" onClick={() => setShowForm(false)}>Cancel</button>
            <button type="submit" className="button primary">Submit</button>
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
                <th>Status</th>
                <th>Actions</th>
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
                    <td><code>{item.requestId || item.nocId || item.acknowledgementNumber}</code></td>
                    <td>
                      {tab === 'verification' && `${item.verificationType} · Subject: ${item.subjectName} · Applicant: ${item.applicantName}`}
                      {tab === 'noc' && `${item.nocType} · ${item.eventVenue} (${item.eventDate}) · ${item.applicantName}`}
                      {tab === 'vehicle' && `${item.vehicleNumber} (${item.vehicleType}) · Owner: ${item.ownerName} · ${item.purpose}`}
                      {tab === 'complaint' && `${item.complainantName} · ${item.complaintText}`}
                    </td>
                    <td><span className="pill">{item.status}</span></td>
                    <td>
                      {tab === 'verification' && canApprove && item.status !== 'Approved' && item.status !== 'Rejected' && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="button primary small" onClick={() => action(`/citizen/verification/${item._id}/approve`, { status: 'Approved' })}>Approve</button>
                          <button className="button danger small" onClick={() => action(`/citizen/verification/${item._id}/approve`, { status: 'Rejected' })}>Reject</button>
                        </div>
                      )}
                      {tab === 'noc' && canApprove && item.status === 'Submitted' && (
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="button primary small" onClick={() => action(`/citizen/noc/${item._id}/approve`, { status: 'Approved' })}>Approve</button>
                          <button className="button danger small" onClick={() => action(`/citizen/noc/${item._id}/approve`, { status: 'Rejected' })}>Reject</button>
                        </div>
                      )}
                      {tab === 'vehicle' && canApprove && item.status === 'Submitted' && (
                        <button className="button primary small" onClick={() => action(`/citizen/vehicle-noc/${item._id}/issue`)}>Issue NOC</button>
                      )}
                      {tab === 'complaint' && canApprove && item.status !== 'Converted to FIR' && (
                        <button className="button secondary small" onClick={() => action(`/citizen/complaint/${item._id}/convert-to-fir`)}>Convert to FIR</button>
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
