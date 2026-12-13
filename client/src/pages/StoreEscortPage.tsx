import { useEffect, useState } from 'react';
import { Package, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { RecordDetailPanel } from '../components/RecordDetailPanel';

export default function StoreEscortPage({ currentUser }: { currentUser: any }) {
  const [tab, setTab] = useState<'store' | 'escort'>('store');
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
      const res = await api.get(tab === 'store' ? '/store/items' : '/escort/by-date');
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
      await api.post(tab === 'store' ? '/store/item' : '/escort/create', form);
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
          <div className="eyebrow">MODULES A8 & A9 · STORE & PRISONER ESCORT</div>
          <h2>Store Inventory & Prisoner Escort</h2>
          <p>Armory/IT/Transport/General store inventory and prisoner escort scheduling.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="icon-btn" title="Refresh" onClick={load}><RefreshCw size={16} /></button>
          {canManage && (
            <button className="button primary" onClick={() => setShowForm((v) => !v)}>
              <Plus size={15} /> {showForm ? 'Close Form' : 'New Entry'}
            </button>
          )}
        </div>
      </div>

      <div className="tabs-bar" style={{ marginBottom: 16 }}>
        <button className={`tab-btn ${tab === 'store' ? 'active' : ''}`} onClick={() => setTab('store')}>
          <Package size={14} /> Store Inventory
        </button>
        <button className={`tab-btn ${tab === 'escort' ? 'active' : ''}`} onClick={() => setTab('escort')}>
          <ShieldAlert size={14} /> Prisoner Escort
        </button>
      </div>

      {error && <div className="alert error" style={{ marginBottom: 14 }}>{error}</div>}

      {showForm && (
        <form className="panel" style={{ marginBottom: 18 }} onSubmit={submitForm}>
          <div className="form-grid">
            {tab === 'store' ? (
              <>
                <label className="field">
                  <span>Store Type</span>
                  <select required value={form.storeType || ''} onChange={(e) => setForm({ ...form, storeType: e.target.value })}>
                    <option value="">Select</option>
                    {['IT Store', 'Armory', 'Transport Store', 'General Store', 'Uniform Store'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Item Name</span>
                  <input required value={form.itemName || ''} onChange={(e) => setForm({ ...form, itemName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Item Code</span>
                  <input required value={form.itemCode || ''} onChange={(e) => setForm({ ...form, itemCode: e.target.value })} />
                </label>
                <label className="field">
                  <span>Quantity</span>
                  <input type="number" min={0} required value={form.quantity ?? 0} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} />
                </label>
                <label className="field">
                  <span>Min Stock Level</span>
                  <input type="number" min={0} required value={form.minStockLevel ?? 5} onChange={(e) => setForm({ ...form, minStockLevel: Number(e.target.value) })} />
                </label>
              </>
            ) : (
              <>
                <label className="field">
                  <span>Prisoner Name</span>
                  <input required value={form.prisonerName || ''} onChange={(e) => setForm({ ...form, prisonerName: e.target.value })} />
                </label>
                <label className="field">
                  <span>From Location</span>
                  <input required value={form.fromLocation || ''} onChange={(e) => setForm({ ...form, fromLocation: e.target.value })} />
                </label>
                <label className="field">
                  <span>To Location</span>
                  <select required value={form.toLocation || ''} onChange={(e) => setForm({ ...form, toLocation: e.target.value })}>
                    <option value="">Select</option>
                    {['Court', 'Prison', 'Hospital', 'Other'].map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span>Escort Date</span>
                  <input type="date" required value={form.escortDate || ''} onChange={(e) => setForm({ ...form, escortDate: e.target.value })} />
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
                <th>Status / Stock</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={3} style={{ textAlign: 'center', padding: 24 }}>Loading...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={3} style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>No records found.</td></tr>
              ) : (
                items.map((item) => (
                  <tr key={item._id} onClick={() => setSelected(item)} style={{ cursor: 'pointer' }}>
                    <td><code>{item.itemId || item.escortId}</code></td>
                    <td>
                      {tab === 'store'
                        ? `${item.itemName} (${item.storeType}) · Code: ${item.itemCode}`
                        : `${item.prisonerName} · ${item.fromLocation} → ${item.toLocation} (${item.escortDate})`}
                    </td>
                    <td>
                      <span className="pill">
                        {tab === 'store' ? `Qty: ${item.quantity} (Min: ${item.minStockLevel})` : item.status}
                      </span>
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
