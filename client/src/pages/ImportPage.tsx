import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  LoaderCircle,
  RotateCcw,
  UploadCloud,
  X,
} from 'lucide-react';
import { api, errorMessage, slug } from '../lib/api';
import catalog from '../lib/catalog.json';

function autoMatchModule(sheetName: string): string {
  const s = slug(sheetName);
  const direct = (catalog as any[]).find((m) => slug(m.title) === s);
  if (direct) return slug(direct.title);
  if (/fir|case/.test(s)) return 'fir-case-registration';
  if (/complainant|informant/.test(s)) return 'complainant-informant';
  if (/victim/.test(s)) return 'victim-management';
  if (/accused|suspect/.test(s)) return 'accused-suspect-management';
  if (/arrest|custody/.test(s)) return 'arrest-custody';
  if (/property|muddemal/.test(s)) return 'property-muddemal-management';
  if (/charge/.test(s)) return 'charge-sheet-final-report';
  if (/court|disposal|appeal/.test(s)) return 'court-disposal-appeal';
  if (/history|dossier/.test(s)) return 'criminal-history-dossier-history-sheet';
  if (/witness/.test(s)) return 'witness-management';
  if (/register|station/.test(s)) return 'station-registers';
  return '';
}

function autoMapColumns(headers: string[], moduleSlug: string): Record<string, string> {
  const mod = (catalog as any[]).find((m) => slug(m.title) === moduleSlug);
  if (!mod) return {};
  const fieldsByNorm = new Map<string, string>(
    mod.fields.map((f: any) => [f.key.toLowerCase(), f.key])
  );
  const map: Record<string, string> = {};
  for (const h of headers) {
    const norm = h.trim().replace(/\s+/g, '_').toLowerCase();
    if (fieldsByNorm.has(norm)) map[h] = fieldsByNorm.get(norm)!;
    else if (norm === 'act_code' || norm === 'section_code') map[h] = h.trim().replace(/\s+/g, '_');
  }
  return map;
}

export default function ImportPage({ currentUser }: { currentUser?: any }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<any[]>([]);
  const [batchId, setBatchId] = useState('');
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [columnMapping, setColumnMapping] = useState<Record<string, Record<string, string>>>({});
  const [preview, setPreview] = useState<any>(null);
  const [approveDuplicates, setApproveDuplicates] = useState<string[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [templateMod, setTemplateMod] = useState('fir-case-registration');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<any>(null);

  async function loadHistory() {
    try {
      const r = await api.get('/import/history');
      setHistory(r.data.items || []);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void loadHistory();
  }, []);

  async function upload(f: File) {
    setFile(f);
    setPreview(null);
    setDone(null);
    setApproveDuplicates([]);
    setError('');
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', f);
      const r = await api.post('/import/upload', body, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSheets(r.data.sheets);
      setBatchId(r.data.batchId);
      const initialMap: Record<string, string> = {};
      const initialColMap: Record<string, Record<string, string>> = {};
      for (const s of r.data.sheets) {
        const modSlug = autoMatchModule(s.name);
        initialMap[s.name] = modSlug;
        initialColMap[s.name] = autoMapColumns(s.headers, modSlug);
      }
      setMapping(initialMap);
      setColumnMapping(initialColMap);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function changeSheetModule(sheetName: string, headers: string[], modSlug: string) {
    setMapping((prev) => ({ ...prev, [sheetName]: modSlug }));
    setColumnMapping((prev) => ({
      ...prev,
      [sheetName]: autoMapColumns(headers, modSlug),
    }));
  }

  async function validate() {
    setBusy(true);
    setError('');
    setApproveDuplicates([]);
    try {
      const r = await api.post('/import/validate', { batchId, mapping, columnMapping });
      setPreview(r.data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function downloadErrors() {
    try {
      const r = await api.get(`/import/error-report/${batchId}`, { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `import-errors-${batchId.slice(0, 8)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function downloadTemplate() {
    try {
      const r = await api.get(`/import/template/${templateMod}`, { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${templateMod}-template.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function rollbackBatch(id: string) {
    if (!confirm('Roll back all records committed in this import batch?')) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/import/rollback/${id}`);
      await loadHistory();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/import/commit', { batchId, approveDuplicates });
      setDone(r.data);
      await loadHistory();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const canImport = !currentUser || ['SUPER_ADMIN', 'DISTRICT_SP', 'SHO', 'DATA_ENTRY'].includes(currentUser.role);
  const errors = preview?.errors || [];
  const dupRows = (preview?.rows || []).filter((r: any) => r.isDuplicate);
  const committableCount =
    (preview?.summary?.validCount || 0) + approveDuplicates.length;

  return (
    <section>
      <div className="page-heading">
        <div>
          <div className="eyebrow">BULK DATA ENTRY · EXCEL / CSV</div>
          <h1>Import workbook</h1>
          <p>
            Map worksheets and columns to SRS modules, review validation errors, handle duplicate
            FIRs, and commit valid rows.
          </p>
        </div>
        <div className="heading-actions">
          <select
            value={templateMod}
            onChange={(e) => setTemplateMod(e.target.value)}
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              border: '1px solid var(--border-strong)',
              background: 'var(--surface)',
              fontSize: 13,
            }}
          >
            {(catalog as any[]).map((m) => (
              <option key={m.id} value={slug(m.title)}>
                {m.title}
              </option>
            ))}
          </select>
          <button className="button secondary" onClick={downloadTemplate}>
            <Download size={15} /> Blank template
          </button>
        </div>
      </div>

      <div className="stepper">
        <div className="step active">
          <span>01</span>
          <div>
            <b>Upload</b>
            <small>Choose workbook</small>
          </div>
        </div>
        <i />
        <div className={`step ${sheets.length ? 'active' : ''}`}>
          <span>02</span>
          <div>
            <b>Map sheets & columns</b>
            <small>Assign modules & fields</small>
          </div>
        </div>
        <i />
        <div className={`step ${preview ? 'active' : ''}`}>
          <span>03</span>
          <div>
            <b>Validate</b>
            <small>Review errors & duplicates</small>
          </div>
        </div>
        <i />
        <div className={`step ${done ? 'active' : ''}`}>
          <span>04</span>
          <div>
            <b>Commit</b>
            <small>Import records</small>
          </div>
        </div>
      </div>

      {!canImport && (
        <div className="notice">
          <AlertCircle size={16} />
          Your role ({currentUser?.role}) is read-only for bulk imports. Only Super Admin, District
          SP, SHO, and Data Entry Operator can import workbooks.
        </div>
      )}

      {error && (
        <div className="notice error-notice">
          <AlertCircle size={16} />
          {error}
          <button onClick={() => setError('')}>
            <X size={15} />
          </button>
        </div>
      )}

      {done ? (
        <div className="panel import-success">
          <div className="success-large">
            <Check size={24} />
          </div>
          <div className="eyebrow">IMPORT COMPLETE</div>
          <h2>Records added to the workspace.</h2>
          <p>
            {done.committed} rows inserted · {done.updated || 0} duplicates updated · {done.skipped}{' '}
            rows skipped
          </p>
          <button
            className="button secondary"
            onClick={() => {
              setFile(null);
              setSheets([]);
              setPreview(null);
              setDone(null);
            }}
          >
            Import another workbook
          </button>
        </div>
      ) : (
        <>
          <div className="panel upload-panel">
            {!file ? (
              <button
                className="dropzone"
                onClick={() => input.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files[0];
                  if (f) void upload(f);
                }}
              >
                <div className="drop-icon">
                  <UploadCloud size={24} />
                </div>
                <b>
                  Drop workbook here, or <em>browse files</em>
                </b>
                <span>Excel .xlsx / .xls or UTF-8 CSV · Up to 10 MB · Multi-sheet supported</span>
                <input
                  ref={input}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(f);
                  }}
                />
                {busy && <small>Reading workbook…</small>}
              </button>
            ) : (
              <div className="selected-file">
                <div className="file-icon">
                  <FileSpreadsheet size={21} />
                </div>
                <div className="file-copy">
                  <b>{file.name}</b>
                  <span>
                    {(file.size / 1024).toFixed(0)} KB · {sheets.length} worksheet
                    {sheets.length === 1 ? '' : 's'}
                  </span>
                </div>
                <button
                  className="icon-btn"
                  onClick={() => {
                    setFile(null);
                    setSheets([]);
                    setPreview(null);
                  }}
                >
                  <X size={17} />
                </button>
              </div>
            )}
          </div>

          {sheets.length > 0 && (
            <div className="panel mapping-panel">
              <div className="section-title">
                <div>
                  <h3>Map worksheets & columns</h3>
                  <p>Assign each worksheet to a record module and verify column mappings.</p>
                </div>
                <span className="mapped-count">
                  <CheckCircle2 size={14} />
                  {sheets.length} sheets found
                </span>
              </div>
              {sheets.map((sheet) => {
                const modSlug = mapping[sheet.name] || '';
                const modMeta = (catalog as any[]).find((m) => slug(m.title) === modSlug);
                const targetFields = modMeta?.fields || [];
                return (
                  <div className="sheet-map" key={sheet.name}>
                    <div className="sheet-icon">
                      <FileSpreadsheet size={17} />
                    </div>
                    <div className="sheet-info">
                      <b>{sheet.name}</b>
                      <span>
                        {sheet.rowCount.toLocaleString()} rows · {sheet.headers.length} columns
                      </span>
                    </div>
                    <select
                      value={modSlug}
                      onChange={(e) => changeSheetModule(sheet.name, sheet.headers, e.target.value)}
                    >
                      <option value="">Choose module…</option>
                      {(catalog as any[]).map((m) => (
                        <option key={m.id} value={slug(m.title)}>
                          {m.title}
                        </option>
                      ))}
                    </select>

                    {modSlug && sheet.headers.length > 0 && (
                      <div className="col-map-grid">
                        {sheet.headers.map((h: string) => (
                          <div className="col-map-item" key={h}>
                            <span>{h}</span>
                            <select
                              value={columnMapping[sheet.name]?.[h] || ''}
                              onChange={(e) =>
                                setColumnMapping((prev) => ({
                                  ...prev,
                                  [sheet.name]: {
                                    ...(prev[sheet.name] || {}),
                                    [h]: e.target.value,
                                  },
                                }))
                              }
                            >
                              <option value="__skip__">— Skip column —</option>
                              {modSlug === 'fir-case-registration' && (
                                <>
                                  <option value="Act_Code">Act_Code (Acts helper)</option>
                                  <option value="Section_Code">Section_Code (Acts helper)</option>
                                </>
                              )}
                              {targetFields.map((tf: any) => (
                                <option key={tf.key} value={tf.key}>
                                  {tf.key} {tf.required ? '*' : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="mapping-actions">
                <span>Rows are staged in MongoDB until you confirm the import.</span>
                <button
                  className="button primary"
                  disabled={busy || Object.values(mapping).some((v) => !v)}
                  onClick={validate}
                >
                  {busy ? <LoaderCircle className="spin" size={15} /> : null}
                  Validate rows
                </button>
              </div>
            </div>
          )}

          {preview && (
            <div className="panel validation-panel">
              <div className="section-title">
                <div>
                  <h3>Validation preview</h3>
                  <p>Review row-level issues and duplicate FIRs before committing.</p>
                </div>
                <div className="validation-counts">
                  <span className="valid-count">
                    <CheckCircle2 size={14} />
                    {preview.summary.validCount} valid
                  </span>
                  <span className="error-count">
                    <AlertCircle size={14} />
                    {preview.summary.errorCount} issues
                  </span>
                  {errors.length > 0 && (
                    <button className="button secondary small" onClick={downloadErrors}>
                      <Download size={13} /> Error report (.xlsx)
                    </button>
                  )}
                </div>
              </div>

              <div className="validation-summary">
                <b>{preview.summary.rowCount} rows analyzed</b>
                <span>
                  Invalid rows are excluded automatically. Duplicate FIRs can be reviewed below.
                </span>
              </div>

              {dupRows.length > 0 && (
                <div style={{ marginBottom: 14 }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: 13.5 }}>
                    Duplicate FIR Review Queue ({dupRows.length})
                  </h4>
                  <div className="array-editor">
                    {dupRows.map((d: any) => (
                      <label key={d.rowKey} className="boolean-field">
                        <input
                          type="checkbox"
                          checked={approveDuplicates.includes(d.rowKey)}
                          onChange={(e) =>
                            setApproveDuplicates((prev) =>
                              e.target.checked
                                ? [...prev, d.rowKey]
                                : prev.filter((k) => k !== d.rowKey)
                            )
                          }
                        />
                        <span>
                          Row {d.sourceRow} ({d.sheet}) · FIR <code>{d.data?.FIR_Number}</code> at{' '}
                          {d.data?.Police_Station} — Approve update of existing record
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {errors.length > 0 && (
                <div className="error-table-wrap">
                  <table className="error-table">
                    <thead>
                      <tr>
                        <th>SHEET</th>
                        <th>ROW</th>
                        <th>FIELD</th>
                        <th>ERROR CODE</th>
                        <th>DETAIL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {errors.slice(0, 100).map((e: any, i: number) => (
                        <tr key={i}>
                          <td>{e.sheet}</td>
                          <td>{e.row}</td>
                          <td>{e.field}</td>
                          <td>
                            <code>{e.code}</code>
                          </td>
                          <td>{e.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {errors.length === 0 && (
                <div className="clean-message">
                  <CheckCircle2 size={17} /> No validation issues found.
                </div>
              )}

              <div className="mapping-actions">
                <span>Imported rows are audited with the current user and batch ID.</span>
                <button
                  className="button primary"
                  disabled={busy || committableCount === 0}
                  onClick={commit}
                >
                  {busy ? 'Committing…' : `Commit ${committableCount} valid rows`}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <div className="table-card" style={{ marginTop: 18 }}>
        <div className="table-toolbar">
          <div>
            <h3>
              <History size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Recent Import Batches
            </h3>
            <p>Staging and commit history</p>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>FILENAME</th>
              <th>STATUS</th>
              <th>ROWS</th>
              <th>VALID / ERRORS</th>
              <th>DATE</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {history.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty-row">
                  No prior import batches found.
                </td>
              </tr>
            ) : (
              history.map((h) => (
                <tr key={h._id}>
                  <td>
                    <b>{h.filename}</b>
                    <small className="row-sub">{h.batchId}</small>
                  </td>
                  <td>
                    <span className="status-pill">{h.status}</span>
                  </td>
                  <td>{h.summary?.rowCount ?? '—'}</td>
                  <td>
                    {h.summary
                      ? `${h.summary.validCount} valid · ${h.summary.errorCount} issues`
                      : '—'}
                  </td>
                  <td>{new Date(h.createdAt).toLocaleString()}</td>
                  <td style={{ textAlign: 'right' }}>
                    {h.status === 'committed' &&
                      (!currentUser || ['SUPER_ADMIN', 'SHO'].includes(currentUser.role)) && (
                        <button
                          className="button danger-ghost small"
                          disabled={busy}
                          onClick={() => rollbackBatch(h.batchId)}
                          title="Undo this import batch"
                        >
                          <RotateCcw size={13} /> Rollback
                        </button>
                      )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="hint-card" style={{ marginTop: 14 }}>
        <AlertCircle size={16} />
        <span>
          Demo environment: sample workbooks are available in the repository <code>samples/</code>{' '}
          folder. Duplicate FIRs are flagged for manual review; they are never silently overwritten.
        </span>
      </div>
    </section>
  );
}
