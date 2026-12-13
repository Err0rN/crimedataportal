import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Search, Sparkles, X } from 'lucide-react';
import { api, errorMessage } from '../lib/api';

export default function GlobalSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const [phonetic, setPhonetic] = useState(true);
  const [items, setItems] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    if (!q.trim()) {
      setItems([]);
      return;
    }
    const timer = setTimeout(async () => {
      setBusy(true);
      setError('');
      try {
        const r = await api.get('/search/global', { params: { q, phonetic } });
        setItems(r.data.items || []);
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [q, phonetic, open]);

  if (!open) return null;

  function openResult(item: any) {
    onClose();
    if (item.module === 'fir-case-registration') {
      navigate(`/cases/${item._id}`);
    } else if (item.data?.Case_ID) {
      navigate(`/cases/${item.data.Case_ID}`);
    } else {
      navigate(`/module/${item.module}`);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="record-modal" style={{ maxWidth: 680 }}>
        <div className="modal-header">
          <div style={{ flex: 1 }}>
            <div className="eyebrow">GLOBAL CROSS-COLLECTION SEARCH</div>
            <div className="searchbox" style={{ maxWidth: '100%', marginTop: 8 }}>
              <Search size={16} />
              <input
                autoFocus
                placeholder="Search FIR number, person name, Aadhaar, mobile, property, or history sheet…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                marginTop: 8,
                fontSize: 12.5,
                color: 'var(--text-muted)',
              }}
            >
              <input
                type="checkbox"
                checked={phonetic}
                onChange={(e) => setPhonetic(e.target.checked)}
              />
              <Sparkles size={13} /> Include Soundex phonetic name matching
            </label>
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="modal-body" style={{ minHeight: 220 }}>
          {error && <div className="error-box">{error}</div>}
          {busy && <div className="muted">Searching across modules…</div>}
          {!busy && q.trim() && items.length === 0 && (
            <div className="empty-row">No matching records found within your jurisdiction.</div>
          )}
          {!q.trim() && (
            <div className="muted">
              Type a keyword, 18-digit FIR number, phone number, or name to search across all 11 record modules.
            </div>
          )}
          {items.map((item) => (
            <div
              key={`${item.module}-${item._id}`}
              className="pending-row"
              onClick={() => openResult(item)}
            >
              <div>
                <span className="role-tag">{item.moduleTitle}</span>
              </div>
              <div>
                <b>
                  {item.data?.FIR_Number ||
                    item.data?.Name ||
                    item.data?.Name_with_Aliases ||
                    item.data?.History_Sheet_No ||
                    item.data?.Property_Description ||
                    item._id}
                </b>
                <small>
                  {item.data?.Police_Station || item.jurisdiction?.ps || '—'} ·{' '}
                  {item.data?.Case_Status ||
                    item.data?.Accused_Type ||
                    item.data?.Property_Status ||
                    item.data?.Register_Type ||
                    item._id}
                </small>
              </div>
              <ArrowRight size={15} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
