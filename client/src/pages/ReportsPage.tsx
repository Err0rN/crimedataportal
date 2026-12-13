import { useEffect, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, Printer } from 'lucide-react';
import { api, errorMessage } from '../lib/api';

const REPORT_TYPES = [
  { id: 'monthly-crime', name: 'Monthly Crime Report', desc: 'PS and crime-head breakdown by month' },
  { id: 'case-status', name: 'Case Status Report', desc: 'All active and closed cases with IO & status' },
  { id: 'accused-wise', name: 'Accused-wise Report', desc: 'Accused persons, type, dangerous/recidivist flags' },
  { id: 'property', name: 'Property & Muddemal Report', desc: 'Stolen, recovered, and malkhana disposal status' },
  { id: 'court-disposal', name: 'Court Disposal Report', desc: 'Convictions, acquittals, sentences, and appeals' },
  { id: 'io-performance', name: 'IO Performance Report', desc: 'Case load and charge sheet disposal per IO' },
  { id: 'criminal-history', name: 'Criminal History Report', desc: 'History sheets, KD/Suspect status, MO summary' },
];

export default function ReportsPage() {
  const [selected, setSelected] = useState('monthly-crime');
  const [data, setData] = useState<{ title: string; rows: any[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function loadReport(type: string) {
    setSelected(type);
    setBusy(true);
    setError('');
    try {
      const r = await api.get(`/reports/${type}`);
      setData(r.data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void loadReport(selected);
  }, []);

  async function downloadExcel() {
    try {
      const r = await api.get(`/reports/${selected}`, {
        params: { format: 'xlsx' },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selected}-report.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  const cols = data?.rows?.length ? Object.keys(data.rows[0]) : [];

  return (
    <section>
      <div className="page-heading">
        <div>
          <div className="eyebrow">OPERATIONAL REPORTING · MODULE 15</div>
          <h1>Standard Reports</h1>
          <p>Generate and export jurisdictional crime, property, disposal, and IO reports.</p>
        </div>
        <div className="heading-actions">
          <button className="button secondary" onClick={() => window.print()}>
            <Printer size={15} /> Print / Save PDF
          </button>
          <button className="button primary" onClick={downloadExcel}>
            <Download size={15} /> Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {error && <div className="notice error-notice">{error}</div>}

      <div className="admin-layout">
        <aside className="master-types">
          {REPORT_TYPES.map((r) => (
            <button
              key={r.id}
              className={selected === r.id ? 'selected' : ''}
              onClick={() => loadReport(r.id)}
            >
              <BarChart3 size={15} />
              <span>{r.name}</span>
            </button>
          ))}
        </aside>

        <div className="table-card">
          <div className="table-toolbar">
            <div>
              <h3>{data?.title || 'Report Preview'}</h3>
              <p>{REPORT_TYPES.find((x) => x.id === selected)?.desc}</p>
            </div>
            <span className="mapped-count">
              <FileSpreadsheet size={14} /> {data?.rows?.length || 0} rows
            </span>
          </div>
          {busy ? (
            <div className="loading-surface">
              <div className="spinner" /> Generating report…
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    {cols.map((c) => (
                      <th key={c}>{c.replaceAll('_', ' ')}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {!data?.rows?.length ? (
                    <tr>
                      <td colSpan={Math.max(1, cols.length)} className="empty-row">
                        No records matched for this report within your jurisdiction.
                      </td>
                    </tr>
                  ) : (
                    data.rows.map((row, idx) => (
                      <tr key={idx}>
                        {cols.map((c) => (
                          <td key={c}>{String(row[c] ?? '—')}</td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
