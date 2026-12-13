import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Filter,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { api, errorMessage, slug } from '../lib/api';
import catalog from '../lib/catalog.json';
import { ENUM_CHOICES, FieldDef, FieldInput, MasterLookups } from '../components/FieldInput';

type Item = {
  _id: string;
  module: string;
  data: Record<string, any>;
  jurisdiction?: any;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
};

interface QueryCondition {
  field: string;
  operator: '=' | '!=' | '>' | '<' | '>=' | '<=' | 'contains' | 'starts_with' | 'between';
  value: string;
  value2?: string;
}

export default function RecordsPage({
  module,
  title,
  currentUser,
  onOpenGlobalSearch,
}: {
  module: string;
  title: string;
  currentUser?: any;
  onOpenGlobalSearch?: () => void;
}) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const meta = (catalog as any[]).find((x) => slug(x.title) === module);
  const fields = (meta?.fields || []) as FieldDef[];
  const caseModule = module === 'fir-case-registration';

  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [phonetic, setPhonetic] = useState(false);
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [registerType, setRegisterType] = useState('');
  const [districtFilter, setDistrictFilter] = useState(searchParams.get('district') || '');
  const [psFilter, setPsFilter] = useState(searchParams.get('ps') || '');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showQB, setShowQB] = useState(false);
  const [logic, setLogic] = useState<'AND' | 'OR'>('AND');
  const [conditions, setConditions] = useState<QueryCondition[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const formPanelRef = useRef<HTMLFormElement | null>(null);
  const [current, setCurrent] = useState<Item | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [deleteTarget, setDeleteTarget] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<any[]>([]);
  const [saveName, setSaveName] = useState('');
  const [sortCol, setSortCol] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [masters, setMasters] = useState<MasterLookups>({
    districts: [],
    policeStations: [],
    acts: [],
    sections: [],
    courts: [],
    ranks: [],
    religions: [],
    occupations: [],
    offenderClasses: [],
    cases: [],
    accused: [],
  });

  const canCreate = ['SUPER_ADMIN', 'DISTRICT_SP', 'SHO', 'DATA_ENTRY', 'IO'].includes(
    currentUser?.role || ''
  );
  const canVerify = ['SUPER_ADMIN', 'DISTRICT_SP', 'SHO'].includes(currentUser?.role || '');
  const canDelete = ['SUPER_ADMIN', 'SHO'].includes(currentUser?.role || '');

  async function load() {
    setLoading(true);
    try {
      const r = await api.get(`/records/${module}`, {
        params: {
          search: search || undefined,
          phonetic: phonetic ? 'true' : undefined,
          status: status || undefined,
          registerType: registerType || undefined,
          district: districtFilter || undefined,
          ps: psFilter || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          logic: conditions.length ? logic : undefined,
          conditions: conditions.length ? JSON.stringify(conditions) : undefined,
          page,
          limit: 25,
        },
      });
      setItems(r.data.items);
      setTotal(r.data.total);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPage(1);
    setConditions([]);
    setShowQB(false);
  }, [module]);

  useEffect(() => {
    void load();
  }, [module, search, phonetic, status, registerType, districtFilter, psFilter, fromDate, toDate, page, logic, conditions]);

  useEffect(() => {
    api
      .get('/saved-searches', { params: { module } })
      .then((r) => setSaved(r.data.items || []))
      .catch(() => {});
  }, [module]);

  useEffect(() => {
    Promise.all([
      api.get('/masters/district'),
      api.get('/masters/police-station'),
      api.get('/masters/act'),
      api.get('/masters/section'),
      api.get('/masters/court'),
      api.get('/masters/rank'),
      api.get('/masters/religion'),
      api.get('/masters/occupation'),
      api.get('/masters/offender-class'),
      api.get('/records/fir-case-registration', { params: { limit: 100 } }),
      api.get('/records/accused-suspect-management', { params: { limit: 100 } }),
    ])
      .then(([d, ps, a, s, c, rk, rel, occ, oc, casesRes, accRes]) =>
        setMasters({
          districts: d.data.items,
          policeStations: ps.data.items,
          acts: a.data.items,
          sections: s.data.items,
          courts: c.data.items,
          ranks: rk.data.items,
          religions: rel.data.items,
          occupations: occ.data.items,
          offenderClasses: oc.data.items,
          cases: casesRes.data.items,
          accused: accRes.data.items,
        })
      )
      .catch(() => {});
  }, [module]);

  function open(item?: Item) {
    setCurrent(item || null);
    setForm(item ? { ...item.data } : {});
    setError('');
    setModal(true);
    requestAnimationFrame(() => {
      formPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  async function submit(e: any) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (current) {
        await api.put(`/records/${module}/${current._id}`, { data: form });
      } else {
        await api.post(`/records/${module}`, { data: form });
      }
      setModal(false);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function verifyRecord(item: Item) {
    setBusy(true);
    setError('');
    try {
      await api.post(`/records/${module}/${item._id}/verify`);
      setModal(false);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.delete(`/records/${module}/${deleteTarget._id}`, {
        data: { reason: 'Removed in portal' },
      });
      setDeleteTarget(null);
      setModal(false);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    try {
      const r = await api.get(`/export/${module}`, {
        params: {
          search: search || undefined,
          status: status || undefined,
          ps: psFilter || undefined,
          from: fromDate || undefined,
          to: toDate || undefined,
          logic: conditions.length ? logic : undefined,
          conditions: conditions.length ? JSON.stringify(conditions) : undefined,
        },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${module}-filtered-export.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function saveSearch() {
    if (!saveName.trim()) return;
    try {
      const r = await api.post('/saved-searches', {
        name: saveName,
        module,
        filters: { search, status, psFilter, fromDate, toDate, logic, conditions },
      });
      setSaved([r.data.item, ...saved]);
      setSaveName('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function deleteSaved(id: string) {
    try {
      await api.delete(`/saved-searches/${id}`);
      setSaved(saved.filter((x) => x._id !== id));
    } catch {
      // ignore
    }
  }

  const canSaveModal = current
    ? ['SUPER_ADMIN', 'DISTRICT_SP', 'SHO', 'SDPO', 'IO'].includes(currentUser?.role || '')
    : canCreate;

  const visibleFields = fields.filter((f) =>
    caseModule ? !f.auto : !f.auto || f.key === 'Case_ID' || f.key === 'Accused_ID'
  );
  const displayFields = useMemo(
    () =>
      caseModule
        ? ['FIR_Number', 'Police_Station', 'Date_of_FIR', 'Case_Status', 'IO_Name']
        : fields
            .filter((f) => !f.auto)
            .slice(0, 4)
            .map((f) => f.key),
    [module]
  );

  const sortedItems = useMemo(() => {
    if (!sortCol) return items;
    return [...items].sort((a, b) => {
      const av = String(a.data?.[sortCol] ?? '');
      const bv = String(b.data?.[sortCol] ?? '');
      return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [items, sortCol, sortDir]);

  function toggleSort(col: string) {
    if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortCol(col);
      setSortDir('asc');
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            RECORD MANAGEMENT · {String(fields.length).padStart(2, '0')} FIELDS
          </div>
          <h1>{title}</h1>
          <p>
            {caseModule
              ? 'Review FIR records, open full tabbed case dossiers, or launch the guided Case Wizard.'
              : 'Create and maintain this record type within your assigned jurisdiction.'}
          </p>
        </div>
        <div className="heading-actions">
          <button className="button secondary" onClick={download}>
            <Download size={16} /> Export filtered
          </button>
          {caseModule && canCreate && (
            <button className="button secondary" onClick={() => navigate('/cases/new')}>
              <Wand2 size={16} /> Case Wizard
            </button>
          )}
          {canCreate && (!caseModule || currentUser?.role !== 'IO') && (
            <button className="button primary" onClick={() => open()}>
              <Plus size={17} /> New record
            </button>
          )}
        </div>
      </div>

      {error && !modal && (
        <div className="notice error-notice">
          {error}
          <button onClick={() => setError('')}>
            <X size={15} />
          </button>
        </div>
      )}

      <div className="stats-strip">
        <div>
          <small>RECORDS IN SCOPE</small>
          <strong>{total.toLocaleString()}</strong>
        </div>
        <div>
          <small>THIS PAGE</small>
          <strong>{items.length}</strong>
        </div>
        <div>
          <small>MODULE</small>
          <strong>
            {String(fields.length).padStart(2, '0')}
            <span> fields</span>
          </strong>
        </div>
        <div className="scope-note">
          <ShieldAlert size={16} />
          <span>Scoped to {currentUser?.role || 'assigned'} jurisdiction</span>
        </div>
      </div>

      <div className="table-card">
        <div className="table-toolbar">
          <div className="searchbox">
            <Search size={16} />
            <input
              placeholder="Search records…"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
            />
            {onOpenGlobalSearch && (
              <kbd onClick={onOpenGlobalSearch} style={{ cursor: 'pointer' }} title="Global Search">
                ⌘ K
              </kbd>
            )}
          </div>
          <div className="toolbar-actions">
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 12.5,
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
              title="Soundex phonetic name matching"
            >
              <input
                type="checkbox"
                checked={phonetic}
                onChange={(e) => setPhonetic(e.target.checked)}
              />
              <Sparkles size={13} /> Phonetic
            </label>
            {caseModule && (
              <label className="filter-select">
                <Filter size={14} />
                <select value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">All statuses</option>
                  {ENUM_CHOICES.Case_Status.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
            {module === 'station-registers' && (
              <label className="filter-select">
                <Filter size={14} />
                <select value={registerType} onChange={(e) => setRegisterType(e.target.value)}>
                  <option value="">All registers</option>
                  {ENUM_CHOICES.Register_Type.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="filter-select">
              <select value={districtFilter} onChange={(e) => setDistrictFilter(e.target.value)}>
                <option value="">All Districts</option>
                {masters.districts.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-select">
              <select value={psFilter} onChange={(e) => setPsFilter(e.target.value)}>
                <option value="">All PS</option>
                {masters.policeStations.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.code}
                  </option>
                ))}
              </select>
            </label>
            <span className="divider" />
            <button className="icon-btn" title="Refresh" onClick={load}>
              <RefreshCw size={16} />
            </button>
            <button
              className="icon-btn"
              title="Advanced Query Builder"
              onClick={() => setShowQB(!showQB)}
              style={{ color: showQB ? 'var(--accent)' : undefined }}
            >
              <SlidersHorizontal size={16} />
            </button>
          </div>
        </div>

        {showQB && (
          <div className="query-builder">
            <div className="qb-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <b style={{ fontSize: 13 }}>Advanced Query Builder</b>
                <select
                  value={logic}
                  onChange={(e) => setLogic(e.target.value as 'AND' | 'OR')}
                  style={{
                    padding: '4px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--border-strong)',
                    fontSize: 12,
                  }}
                >
                  <option value="AND">Match ALL (AND)</option>
                  <option value="OR">Match ANY (OR)</option>
                </select>
                <span className="muted">Date range:</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border-strong)', fontSize: 12 }}
                />
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border-strong)', fontSize: 12 }}
                />
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="button secondary small"
                  onClick={() =>
                    setConditions([
                      ...conditions,
                      { field: fields[0]?.key || 'Name', operator: 'contains', value: '' },
                    ])
                  }
                >
                  <Plus size={13} /> Add condition
                </button>
                <button
                  className="button text-button small"
                  onClick={() => {
                    setConditions([]);
                    setFromDate('');
                    setToDate('');
                    setStatus('');
                    setPsFilter('');
                    setSearch('');
                  }}
                >
                  Clear all
                </button>
              </div>
            </div>
            {conditions.map((c, idx) => (
              <div className="qb-row" key={idx}>
                <select
                  value={c.field}
                  onChange={(e) => {
                    const next = [...conditions];
                    next[idx] = { ...c, field: e.target.value };
                    setConditions(next);
                  }}
                >
                  {fields.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>
                <select
                  value={c.operator}
                  onChange={(e) => {
                    const next = [...conditions];
                    next[idx] = { ...c, operator: e.target.value as any };
                    setConditions(next);
                  }}
                >
                  <option value="=">=</option>
                  <option value="!=">!=</option>
                  <option value="contains">contains</option>
                  <option value="starts_with">starts with</option>
                  <option value=">">&gt;</option>
                  <option value="<">&lt;</option>
                  <option value=">=">&gt;=</option>
                  <option value="<=">&lt;=</option>
                  <option value="between">between</option>
                </select>
                <input
                  placeholder="Value"
                  value={c.value}
                  onChange={(e) => {
                    const next = [...conditions];
                    next[idx] = { ...c, value: e.target.value };
                    setConditions(next);
                  }}
                />
                {c.operator === 'between' ? (
                  <input
                    placeholder="And value"
                    value={c.value2 || ''}
                    onChange={(e) => {
                      const next = [...conditions];
                      next[idx] = { ...c, value2: e.target.value };
                      setConditions(next);
                    }}
                  />
                ) : (
                  <div />
                )}
                <button
                  className="icon-btn danger-icon"
                  onClick={() => setConditions(conditions.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {saved.length > 0 && (
          <div className="saved-queries">
            Saved filters:
            {saved.map((x: any) => (
              <span className="saved-query-chip" key={x._id}>
                <button
                  onClick={() => {
                    setSearch(x.filters?.search || '');
                    setStatus(x.filters?.status || '');
                    setPsFilter(x.filters?.psFilter || '');
                    setFromDate(x.filters?.fromDate || '');
                    setToDate(x.filters?.toDate || '');
                    setLogic(x.filters?.logic || 'AND');
                    setConditions(x.filters?.conditions || []);
                  }}
                >
                  {x.name}
                </button>
                <button onClick={() => deleteSaved(x._id)} title="Remove saved filter">
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}

        <table>
          <thead>
            <tr>
              {displayFields.map((k) => (
                <th
                  key={k}
                  onClick={() => toggleSort(k)}
                  style={{ cursor: 'pointer', userSelect: 'none' }}
                  title="Click to sort"
                >
                  {fields.find((f) => f.key === k)?.label || k.replaceAll('_', ' ')}
                  {sortCol === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                </th>
              ))}
              <th>LAST UPDATED</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={displayFields.length + 2} className="empty-row">
                  Loading records…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={displayFields.length + 2} className="empty-row">
                  <div className="empty-icon">
                    <FileText size={20} />
                  </div>
                  <b>No records found</b>
                  <span>Create a record or adjust your search filters.</span>
                  {canCreate && (
                    <button className="button secondary small" onClick={() => open()}>
                      <Plus size={14} /> New record
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              sortedItems.map((item) => (
                <tr
                  key={item._id}
                  onClick={() => (caseModule ? navigate(`/cases/${item._id}`) : open(item))}
                  className="record-row"
                >
                  {displayFields.map((k) => (
                    <td key={k}>
                      {k === 'Case_Status' ? (
                        <span
                          className={`status-pill ${String(item.data[k] || '')
                            .toLowerCase()
                            .replaceAll(' ', '-')}`}
                        >
                          {item.data[k] || '—'}
                        </span>
                      ) : k === 'FIR_Number' ? (
                        <>
                          <b className="fir-number">{item.data[k] || '—'}</b>
                          <small className="row-sub">
                            {item.data.Case_Category || 'Case'} · {item.data.FIR_Year || '—'}
                            {item.verifiedAt ? ' · Verified' : ''}
                          </small>
                        </>
                      ) : (
                        <span>{formatValue(item.data[k])}</span>
                      )}
                    </td>
                  ))}
                  <td>
                    <span className="muted">
                      {new Date(item.updatedAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
                    {caseModule && (
                      <button
                        className="icon-btn"
                        onClick={() => navigate(`/cases/${item._id}`)}
                        title="Open Case Dossier"
                      >
                        <ExternalLink size={16} />
                      </button>
                    )}
                    <button
                      className="icon-btn row-menu"
                      onClick={() => open(item)}
                      aria-label="Edit record"
                      title="Edit / Inspect"
                    >
                      <MoreHorizontal size={17} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="table-footer">
          <span>
            Showing {total === 0 ? 0 : (page - 1) * 25 + 1}–{Math.min(page * 25, total)} of {total}{' '}
            records
          </span>
          <div>
            <button className="icon-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft size={16} />
            </button>
            <span className="page-index">{page}</span>
            <button
              className="icon-btn"
              disabled={page * 25 >= total}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      <div className="save-filter-row">
        <span>Need this view again?</span>
        <input
          placeholder="Name this filter"
          value={saveName}
          onChange={(e) => setSaveName(e.target.value)}
        />
        <button
          className="button text-button"
          onClick={saveSearch}
          disabled={!saveName.trim()}
        >
          Save current search
        </button>
      </div>

      {modal && (
        <form ref={formPanelRef} className="panel" style={{ marginTop: 18 }} onSubmit={submit}>
          <div className="panel-heading">
            <div>
              <div className="eyebrow">
                {current ? 'EDIT RECORD' : 'NEW RECORD'} · {fields.length} FIELDS
              </div>
              <h3>
                {current ? 'Update' : 'Create'} {title}
              </h3>
              <p>Fields marked required follow the SRS record definition.</p>
            </div>
            <button type="button" className="icon-btn" onClick={() => setModal(false)}>
              <X size={19} />
            </button>
          </div>
          <div className="form-grid">
            {visibleFields.map((f) => (
              <FieldInput
                key={f.key}
                field={f}
                value={form[f.key]}
                onChange={(v) => setForm({ ...form, [f.key]: v })}
                form={form}
                masters={masters}
              />
            ))}
          </div>
          {error && <div className="modal-error" style={{ margin: '14px 0 0' }}>{error}</div>}
          <div className="mapping-actions">
            <div style={{ display: 'flex', gap: 10 }}>
              {current && canDelete && (
                <button
                  type="button"
                  className="button danger-ghost"
                  onClick={() => setDeleteTarget(current)}
                >
                  <Trash2 size={15} /> Delete
                </button>
              )}
              {current && canVerify && !current.verifiedAt && (
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => verifyRecord(current)}
                  disabled={busy}
                >
                  <ShieldCheck size={15} /> Verify
                </button>
              )}
              {current?.verifiedAt && (
                <span className="mapped-count">
                  <CheckCircle2 size={14} /> Verified
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="button secondary" onClick={() => setModal(false)}>
                {canSaveModal ? 'Cancel' : 'Close'}
              </button>
              {canSaveModal && (
                <button className="button primary" disabled={busy}>
                  <Save size={15} />
                  {busy ? 'Saving…' : current ? 'Save changes' : 'Create record'}
                </button>
              )}
            </div>
          </div>
        </form>
      )}

      {deleteTarget && (
        <div
          className="modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div className="small-modal">
            <div className="modal-header">
              <div>
                <div className="eyebrow">CONFIRM DELETE</div>
                <h2>Archive Record?</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setDeleteTarget(null)}>
                <X size={18} />
              </button>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              This will move record <code>{deleteTarget._id}</code> to the deleted archive and log
              the action in the audit trail.
            </p>
            <div className="modal-footer">
              <div />
              <button
                type="button"
                className="button secondary"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button danger-ghost"
                disabled={busy}
                onClick={confirmRemove}
              >
                <Trash2 size={15} /> {busy ? 'Deleting…' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function formatValue(v: any) {
  if (v === undefined || v === null || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (Array.isArray(v)) {
    return v
      .map((x) =>
        typeof x === 'object' && x !== null
          ? `${x.Act_Code || ''} ${x.Section_Code || ''}`.trim() || JSON.stringify(x)
          : String(x)
      )
      .join(', ');
  }
  return String(v);
}
