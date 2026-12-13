import { useEffect, useState } from 'react';
import { ArrowDownToLine, ShieldCheck } from 'lucide-react';
import catalog from '../lib/catalog.json';
import { api, errorMessage, slug } from '../lib/api';
import { ENUM_CHOICES } from '../components/FieldInput';

export default function ExportPage({ currentUser }: { currentUser?: any }) {
  const canExport = currentUser?.role !== 'DATA_ENTRY';
  const [module, setModule] = useState('fir-case-registration');
  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [preset, setPreset] = useState('');
  const [status, setStatus] = useState('');
  const [district, setDistrict] = useState('');
  const [ps, setPs] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');
  const [selectedCols, setSelectedCols] = useState<string[]>([]);
  const [districts, setDistricts] = useState<any[]>([]);
  const [policeStations, setPoliceStations] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const modMeta = (catalog as any[]).find((m) => slug(m.title) === module);
  const allFields = (modMeta?.fields || []).map((f: any) => f.key);

  useEffect(() => {
    setSelectedCols([]);
    setPreset('');
  }, [module]);

  useEffect(() => {
    Promise.all([api.get('/masters/district'), api.get('/masters/police-station')])
      .then(([d, p]) => {
        setDistricts(d.data.items || []);
        setPoliceStations(p.data.items || []);
      })
      .catch(() => {});
  }, []);

  function toggleCol(col: string) {
    setSelectedCols((prev) =>
      prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col]
    );
  }

  async function download() {
    try {
      setBusy(true);
      setMsg('');
      const r = await api.get(`/export/${module}`, {
        params: {
          format,
          preset: preset || undefined,
          columns: selectedCols.length ? selectedCols.join(',') : undefined,
          status: status || undefined,
          district: district || undefined,
          ps: ps || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          search: search || undefined,
        },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${module}-export.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      setMsg('Export downloaded and logged in the audit trail.');
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <div className="eyebrow">DATA OUTPUT · MODULE 13</div>
          <h1>Export records</h1>
          <p>
            Export filtered records, pick columns or predefined templates, and generate watermarked
            Excel or UTF-8 CSV files.
          </p>
        </div>
      </div>

      {!canExport && (
        <div className="notice error-notice">
          <ShieldCheck size={16} /> Data Entry Operators cannot export bulk datasets. Contact your
          SHO or District SP for exports.
        </div>
      )}

      <div className="panel export-panel">
        <div className="panel-heading">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="file-icon">
              <ArrowDownToLine size={20} />
            </div>
            <div>
              <h3>Export configuration</h3>
              <p>
                Includes a Data worksheet and Metadata worksheet with timestamp, user, filters, and
                watermark.
              </p>
            </div>
          </div>
        </div>

        <div className="form-grid">
          <label className="field">
            <span>Record module</span>
            <select value={module} onChange={(e) => setModule(e.target.value)}>
              {(catalog as any[]).map((m) => (
                <option value={slug(m.title)} key={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Output format</span>
            <select value={format} onChange={(e) => setFormat(e.target.value as 'xlsx' | 'csv')}>
              <option value="xlsx">Excel Workbook (.xlsx)</option>
              <option value="csv">UTF-8 CSV with BOM (.csv)</option>
            </select>
          </label>

          <label className="field">
            <span>Template preset (optional)</span>
            <select value={preset} onChange={(e) => setPreset(e.target.value)}>
              <option value="">All / Custom Columns</option>
              <option value="court">Court-style Preset</option>
              <option value="ncrb">NCRB-style Preset</option>
            </select>
          </label>

          <label className="field">
            <span>District filter</span>
            <select value={district} onChange={(e) => setDistrict(e.target.value)}>
              <option value="">All within jurisdiction</option>
              {districts.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Police Station filter</span>
            <select value={ps} onChange={(e) => setPs(e.target.value)}>
              <option value="">All within jurisdiction</option>
              {policeStations.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </label>

          {module === 'fir-case-registration' && (
            <label className="field">
              <span>Case Status filter</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All statuses</option>
                {ENUM_CHOICES.Case_Status.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}

          <label className="field">
            <span>Keyword filter</span>
            <input
              placeholder="Optional search keyword"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>

          <label className="field">
            <span>Date from</span>
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </label>

          <label className="field">
            <span>Date to</span>
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </label>
        </div>

        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 8,
            }}
          >
            <strong style={{ fontSize: 13.5 }}>
              Column selection ({selectedCols.length ? `${selectedCols.length} selected` : 'All columns'})
            </strong>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="button secondary small"
                onClick={() => setSelectedCols(['Record_ID', ...allFields])}
              >
                Select all
              </button>
              <button
                type="button"
                className="button text-button small"
                onClick={() => setSelectedCols([])}
              >
                Reset (All)
              </button>
            </div>
          </div>
          <div className="export-columns-grid">
            {['Record_ID', ...allFields].map((col) => (
              <label className="export-col-check" key={col}>
                <input
                  type="checkbox"
                  checked={selectedCols.includes(col)}
                  onChange={() => toggleCol(col)}
                />
                <span>{col}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="mapping-actions">
          <span>Sensitive PII (Aadhaar, mobile, address, POCSO identity) is masked below District SP.</span>
          <button className="button primary" onClick={download} disabled={busy || !canExport}>
            {busy ? 'Preparing…' : `Download .${format}`}
          </button>
        </div>

        {msg && <div className="notice">{msg}</div>}
      </div>

      <div className="hint-card" style={{ marginTop: 14 }}>
        <ShieldCheck size={17} />
        <span>
          Exported personal identifiers are masked according to your role. Every export is recorded
          in the immutable audit trail.
        </span>
      </div>
    </section>
  );
}
