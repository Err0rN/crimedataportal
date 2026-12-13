import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function RecordDetailPanel({
  item,
  title = 'Record Details',
  onClose,
}: {
  item: Record<string, any> | null;
  title?: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (item) {
      requestAnimationFrame(() => {
        ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, [item]);

  if (!item) return null;

  const entries = Object.entries(item).filter(
    ([k, v]) => !['_id', '__v'].includes(k) && v !== undefined && v !== null && v !== ''
  );

  return (
    <div ref={ref} className="panel" style={{ marginTop: 18 }}>
      <div className="panel-heading">
        <div>
          <div className="eyebrow">INLINE RECORD VIEW</div>
          <h3>{title}</h3>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} title="Close">
          <X size={18} />
        </button>
      </div>
      <div className="form-grid" style={{ marginTop: 12 }}>
        {entries.map(([key, val]) => (
          <div key={key} className="field">
            <span style={{ textTransform: 'capitalize' }}>
              {key.replace(/([A-Z])/g, ' $1').trim()}
            </span>
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 8,
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                fontSize: 13,
                wordBreak: 'break-word',
              }}
            >
              {typeof val === 'object' ? JSON.stringify(val) : String(val)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
