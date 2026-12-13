import { useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  Filter,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { api, errorMessage } from '../lib/api';

export default function AuditPage({ currentUser }: { currentUser: any }) {
  const [items, setItems] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [verifyInfo, setVerifyInfo] = useState<{ valid: boolean; checked: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<any | null>(null);

  const admin = currentUser.role === 'SUPER_ADMIN';
  const canAudit = ['SUPER_ADMIN', 'AUDITOR'].includes(currentUser.role);

  async function load() {
    try {
      const r = await api.get('/audit', {
        params: {
          action: action || undefined,
          from: from || undefined,
          to: to || undefined,
        },
      });
      setItems(r.data.items);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  useEffect(() => {
    void load();
  }, [action, from, to]);

  async function verify() {
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/audit/verify');
      setVerifyInfo({ valid: r.data.valid, checked: r.data.checked });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function exportAudit() {
    try {
      const r = await api.get('/audit/export', {
        params: { action: action || undefined },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'audit-trail-export.xlsx';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const filtered = items.filter((x) =>
    `${x.username} ${x.action} ${x.module} ${x.recordId}`
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  return (
    <section>
      <div className="page-heading">
        <div>
          <div className="eyebrow">APPEND-ONLY · HASH-CHAINED</div>
          <h1>Audit trail</h1>
          <p>Review authentication, access denied, record mutations, imports, and exports.</p>
        </div>
        <div className="heading-actions">
          {canAudit && (
            <button className="button secondary" onClick={exportAudit}>
              <Download size={16} /> Export Excel
            </button>
          )}
          {admin && (
            <button className="button primary" onClick={verify} disabled={busy}>
              <ShieldAlert size={16} />
              {busy ? 'Checking…' : 'Verify hash chain'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="notice error-notice">
          {error}
          <button onClick={() => setError('')}>
            <X size={14} />
          </button>
        </div>
      )}

      {verifyInfo !== null && (
        <div className={`notice ${verifyInfo.valid ? 'success-notice' : 'error-notice'}`}>
          {verifyInfo.valid ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
          Hash chain {verifyInfo.valid ? 'is intact' : 'verification failed'} ({verifyInfo.checked}{' '}
          events checked).
        </div>
      )}

      <div className="audit-summary">
        <div className="audit-summary-icon">
          <Activity size={18} />
        </div>
        <div>
          <b>{items.length} recent events</b>
          <span>Newest first · every event includes a SHA-256 content hash and previous-event link</span>
        </div>
        <button className="icon-btn" onClick={load}>
          <RefreshCw size={16} />
        </button>
      </div>

      {currentUser.role === 'AUDITOR' && (
        <div className="notice">
          <ShieldAlert size={16} /> Read-only auditor access. You can inspect and export audit logs.
        </div>
      )}

      <div className="table-card">
        <div className="table-toolbar">
          <div className="searchbox">
            <Search size={16} />
            <input
              placeholder="Search user, event, or record"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="toolbar-actions">
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              style={{
                padding: '6px 8px',
                borderRadius: 7,
                border: '1px solid var(--border)',
                fontSize: 12.5,
              }}
            />
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              style={{
                padding: '6px 8px',
                borderRadius: 7,
                border: '1px solid var(--border)',
                fontSize: 12.5,
              }}
            />
            <label className="filter-select">
              <Filter size={14} />
              <select value={action} onChange={(e) => setAction(e.target.value)}>
                <option value="">All event types</option>
                {Array.from(new Set(items.map((x) => x.action))).map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>EVENT</th>
              <th>USER</th>
              <th>MODULE / RECORD</th>
              <th>TIME</th>
              <th>HASH</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((x: any) => (
              <tr
                key={x._id}
                className="record-row"
                onClick={() => setSelected(x)}
                title="Click to inspect full audit event & before/after state"
              >
                <td>
                  <span
                    className={`event-mark ${
                      x.action.toLowerCase().includes('failed') ||
                      x.action.toLowerCase().includes('denied')
                        ? 'danger'
                        : ''
                    }`}
                  >
                    <Activity size={14} />
                  </span>
                  <b>{x.action}</b>
                </td>
                <td>
                  {x.username || 'System'}
                  <small className="role-caption">{x.role || '—'}</small>
                </td>
                <td>
                  {x.module || '—'}
                  <small className="role-caption">{x.recordId || '—'}</small>
                </td>
                <td>{new Date(x.timestamp).toLocaleString()}</td>
                <td>
                  <code className="hash-value">{x.hash?.slice(0, 14)}…</code>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={5} className="empty-row">
                  No audit events found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="table-footer">
          <span>
            Showing {filtered.length} of {items.length} events
          </span>
          <span>Retention: append-only audit collection</span>
        </div>
      </div>

      {selected && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="record-modal" style={{ maxWidth: 700 }}>
            <div className="modal-header">
              <div>
                <div className="eyebrow">AUDIT EVENT DETAIL</div>
                <h2>{selected.action}</h2>
                <p>
                  {selected.username || 'system'} ({selected.role || '—'}) ·{' '}
                  {new Date(selected.timestamp).toLocaleString()}
                </p>
              </div>
              <button className="icon-btn" onClick={() => setSelected(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="detail-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 14 }}>
                <div className="detail-item">
                  <small>Module / Record</small>
                  <span>{selected.module || '—'} · {selected.recordId || '—'}</span>
                </div>
                <div className="detail-item">
                  <small>IP Address</small>
                  <span>{selected.ipAddress || '—'}</span>
                </div>
                <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                  <small>SHA-256 Hash</small>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{selected.hash}</span>
                </div>
                <div className="detail-item" style={{ gridColumn: '1 / -1' }}>
                  <small>Previous Hash</small>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{selected.previousHash}</span>
                </div>
              </div>
              <strong style={{ fontSize: 12.5, display: 'block', marginBottom: 6 }}>
                Event Payload (Before / After / Details)
              </strong>
              <pre
                style={{
                  background: 'var(--surface-alt)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: 12,
                  fontSize: 12,
                  overflow: 'auto',
                  maxHeight: 280,
                  margin: 0,
                }}
              >
                {JSON.stringify(selected.details || {}, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
