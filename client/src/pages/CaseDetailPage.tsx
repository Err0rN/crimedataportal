import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRightLeft,
  CheckCircle2,
  Edit3,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import catalog from '../lib/catalog.json';
import { api, errorMessage, slug } from '../lib/api';
import { FieldInput, MasterLookups } from '../components/FieldInput';

const CHILD_TABS = [
  { key: 'fir', label: 'FIR Details', module: 'fir-case-registration' },
  { key: 'complainant', label: 'Complainant', module: 'complainant-informant' },
  { key: 'victim', label: 'Victims', module: 'victim-management' },
  { key: 'accused', label: 'Accused', module: 'accused-suspect-management' },
  { key: 'arrest', label: 'Arrests', module: 'arrest-custody' },
  { key: 'property', label: 'Properties', module: 'property-muddemal-management' },
  { key: 'chargesheet', label: 'Charge Sheet / FR', module: 'charge-sheet-final-report' },
  { key: 'disposal', label: 'Court Disposal & Appeal', module: 'court-disposal-appeal' },
  { key: 'witness', label: 'Witnesses', module: 'witness-management' },
];

export default function CaseDetailPage({ currentUser }: { currentUser: any }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState('fir');
  const [caseRec, setCaseRec] = useState<any>(null);
  const [children, setChildren] = useState<Record<string, any[]>>({});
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
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ module: string; item: any | null } | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [transferModal, setTransferModal] = useState(false);
  const [transferForm, setTransferForm] = useState({
    Transfer_PS_Name: '',
    Transfer_District: '',
    Transfer_Reason: '',
  });
  const [deleteTarget, setDeleteTarget] = useState<{ module: string; id: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const canVerify = ['SUPER_ADMIN', 'SHO', 'DISTRICT_SP'].includes(currentUser.role);
  const canEdit = ['SUPER_ADMIN', 'DISTRICT_SP', 'SHO', 'SDPO', 'IO'].includes(currentUser.role);
  const canCreateChild = ['SUPER_ADMIN', 'DISTRICT_SP', 'SHO', 'DATA_ENTRY', 'IO'].includes(
    currentUser.role
  );

  async function loadAll() {
    if (!id) return;
    setLoading(true);
    setError('');
    try {
      const [caseRes, ...childResults] = await Promise.all([
        api.get(`/records/fir-case-registration/${id}`),
        ...CHILD_TABS.filter((t) => t.key !== 'fir').map((t) =>
          api.get(`/cases/${id}/${t.module}`).then((r) => [t.module, r.data.items] as const)
        ),
      ]);
      setCaseRec(caseRes.data.item);
      const childMap: Record<string, any[]> = {};
      for (const [m, items] of childResults) childMap[m] = items;
      setChildren(childMap);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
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
    ])
      .then(([d, ps, a, s, c, rk, rel, occ, oc]) =>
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
        })
      )
      .catch(() => {});
  }, [id]);

  function openForm(module: string, item: any | null) {
    setModal({ module, item });
    setForm(item ? { ...item.data } : { Case_ID: id });
    setError('');
  }

  async function submitForm(e: any) {
    e.preventDefault();
    if (!modal) return;
    setBusy(true);
    setError('');
    try {
      if (modal.item) {
        await api.put(`/records/${modal.module}/${modal.item._id}`, { data: form });
      } else {
        await api.post(`/records/${modal.module}`, { data: { ...form, Case_ID: id } });
      }
      setModal(null);
      await loadAll();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function verifyCase() {
    if (!caseRec) return;
    setBusy(true);
    try {
      await api.post(`/records/fir-case-registration/${caseRec._id}/verify`);
      await loadAll();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function submitTransfer(e: any) {
    e.preventDefault();
    if (!caseRec) return;
    setBusy(true);
    setError('');
    try {
      await api.put(`/records/fir-case-registration/${caseRec._id}`, {
        data: {
          Action_Taken: 'Transferred',
          Case_Status: 'Transferred',
          ...transferForm,
        },
      });
      setTransferModal(false);
      await loadAll();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function reopenCase() {
    if (!caseRec) return;
    const reason = prompt('Enter reason for reopening this closed case:');
    if (!reason) return;
    setBusy(true);
    setError('');
    try {
      await api.put(`/records/fir-case-registration/${caseRec._id}`, {
        data: {
          Case_Status: 'Reopened',
          Remarks: `${caseRec.data?.Remarks ? caseRec.data.Remarks + '\n' : ''}Reopened: ${reason}`,
        },
      });
      await loadAll();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.delete(`/records/${deleteTarget.module}/${deleteTarget.id}`, {
        data: { reason: 'Removed in Case Detail' },
      });
      setDeleteTarget(null);
      await loadAll();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="loading-surface"><div className="spinner" /> Loading case file…</div>;
  if (!caseRec) return <div className="notice error-notice">{error || 'Case not found'}</div>;

  const activeTab = CHILD_TABS.find((t) => t.key === tab) || CHILD_TABS[0];
  const firMeta = (catalog as any[]).find((m) => slug(m.title) === 'fir-case-registration');
  const modalMeta = modal
    ? (catalog as any[]).find((m) => slug(m.title) === modal.module)
    : null;
  const modalFields = (modalMeta?.fields || []).filter((f: any) =>
    modal?.module === 'fir-case-registration' ? !f.auto : !f.auto || f.key === 'Case_ID' || f.key === 'Accused_ID'
  );

  const tabItems = children[activeTab.module] || [];

  return (
    <section>
      <div className="page-heading">
        <div>
          <button
            className="small-link"
            onClick={() => navigate('/cases')}
            style={{ marginBottom: 6 }}
          >
            <ArrowLeft size={14} /> Back to Cases & FIRs
          </button>
          <div className="eyebrow">
            CASE FILE · {caseRec.data?.Case_Category || 'FIR'} · {caseRec.data?.Police_Station}
          </div>
          <h1>FIR {caseRec.data?.FIR_Number || caseRec._id}</h1>
          <p>{caseRec.data?.Place_of_Occurrence_Address}</p>
        </div>
        <div className="heading-actions">
          <button className="button secondary" onClick={() => window.print()}>
            <Printer size={15} /> Print / PDF
          </button>
          {canEdit && ['Registered', 'Under Investigation'].includes(caseRec.data?.Case_Status) && (
            <button
              className="button secondary"
              onClick={() => {
                setTransferForm({ Transfer_PS_Name: '', Transfer_District: '', Transfer_Reason: '' });
                setTransferModal(true);
              }}
            >
              <ArrowRightLeft size={15} /> Transfer Zero FIR
            </button>
          )}
          {canEdit && caseRec.data?.Case_Status === 'Closed' && (
            <button className="button secondary" onClick={reopenCase} disabled={busy}>
              <RotateCcw size={15} /> Reopen Case
            </button>
          )}
          {caseRec.verifiedAt ? (
            <span className="mapped-count">
              <CheckCircle2 size={14} /> Verified
            </span>
          ) : (
            canVerify && (
              <button className="button secondary" onClick={verifyCase} disabled={busy}>
                <ShieldCheck size={15} /> Verify FIR
              </button>
            )
          )}
          {canEdit && (
            <button
              className="button primary"
              onClick={() => openForm('fir-case-registration', caseRec)}
            >
              <Edit3 size={15} /> Edit FIR
            </button>
          )}
        </div>
      </div>

      {error && !modal && (
        <div className="notice error-notice">
          {error}
          <button onClick={() => setError('')}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="tabs-bar">
        {CHILD_TABS.map((t) => {
          const count = t.key === 'fir' ? null : (children[t.module] || []).length;
          return (
            <button
              key={t.key}
              className={`tab-btn ${tab === t.key ? 'active' : ''}`}
              onClick={() => {
                setTab(t.key);
                setModal(null);
                setDeleteTarget(null);
                setError('');
              }}
            >
              {t.label}
              {count !== null && <span className="tab-count">{count}</span>}
            </button>
          );
        })}
      </div>

      {tab === 'fir' ? (
        <div className="panel">
          <div className="panel-heading">
            <div>
              <h3>FIR / Case Registration Details (IIF-I)</h3>
              <p>All 46 SRS fields captured for this case</p>
            </div>
            <span
              className={`status-pill ${String(caseRec.data?.Case_Status || '')
                .toLowerCase()
                .replaceAll(' ', '-')}`}
            >
              {caseRec.data?.Case_Status || 'Registered'}
            </span>
          </div>
          <div className="detail-grid">
            {(firMeta?.fields || []).map((f: any) => {
              const v = caseRec.data?.[f.key];
              let display = '—';
              if (typeof v === 'boolean') display = v ? 'Yes' : 'No';
              else if (Array.isArray(v)) {
                display = v
                  .map((x: any) =>
                    typeof x === 'object' ? `${x.Act_Code || ''} ${x.Section_Code || ''}`.trim() : String(x)
                  )
                  .join(', ');
              } else if (v !== undefined && v !== null && v !== '') display = String(v);
              return (
                <div className="detail-item" key={f.key}>
                  <small>{f.label}</small>
                  <span>{display || '—'}</span>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="table-card">
          <div className="table-toolbar">
            <div>
              <h3>{activeTab.label}</h3>
              <p>Linked to FIR {caseRec.data?.FIR_Number}</p>
            </div>
            {canCreateChild && (
              <button
                className="button primary small"
                onClick={() => openForm(activeTab.module, null)}
              >
                <Plus size={14} /> Add {activeTab.label}
              </button>
            )}
          </div>
          <table>
            <thead>
              <tr>
                <th>IDENTIFIER / NAME</th>
                <th>SUMMARY</th>
                <th>STATUS / TYPE</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tabItems.length === 0 ? (
                <tr>
                  <td colSpan={4} className="empty-row">
                    No {activeTab.label.toLowerCase()} records linked to this case yet.
                  </td>
                </tr>
              ) : (
                tabItems.map((item) => (
                  <tr
                    key={item._id}
                    className="record-row"
                    onClick={() => openForm(activeTab.module, item)}
                  >
                    <td>
                      <b>
                        {item.data?.Name ||
                          item.data?.ChargeSheet_No ||
                          item.data?.Court_Case_Number ||
                          item.data?.Property_Description ||
                          item.data?.Arrest_Date ||
                          item._id}
                      </b>
                      <small className="row-sub">{item._id}</small>
                    </td>
                    <td>
                      {item.data?.Father_Husband_Name ||
                        item.data?.Place_of_Arrest ||
                        item.data?.Court_Name ||
                        item.data?.Property_Type ||
                        item.data?.Witness_Type ||
                        '—'}
                    </td>
                    <td>
                      <span className="status-pill">
                        {item.data?.Status_of_Accused ||
                          item.data?.Property_Status ||
                          item.data?.Final_Report_Type ||
                          item.data?.Final_Result ||
                          item.data?.Injury_Type ||
                          item.data?.Custody_Type ||
                          'Recorded'}
                      </span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()} style={{ textAlign: 'right' }}>
                      {canEdit && (
                        <button
                          className="icon-btn"
                          onClick={() => openForm(activeTab.module, item)}
                          title="Edit"
                        >
                          <Edit3 size={15} />
                        </button>
                      )}
                      {['SUPER_ADMIN', 'SHO'].includes(currentUser.role) && (
                        <button
                          className="icon-btn danger-icon"
                          onClick={() => setDeleteTarget({ module: activeTab.module, id: item._id })}
                          title="Delete"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <form className="panel" style={{ marginTop: 18 }} onSubmit={submitForm}>
          <div className="panel-heading">
            <div>
              <div className="eyebrow">
                {modal.item ? 'UPDATE' : 'ADD'} · {modalMeta?.title}
              </div>
              <h3>{modal.item ? 'Edit record' : `Add ${activeTab.label}`}</h3>
            </div>
            <button type="button" className="icon-btn" onClick={() => setModal(null)}>
              <X size={18} />
            </button>
          </div>
          <div className="form-grid">
            {modalFields.map((f: any) => (
              <FieldInput
                key={f.key}
                field={f}
                value={form[f.key]}
                onChange={(v) => setForm({ ...form, [f.key]: v })}
                form={form}
                masters={{
                  ...masters,
                  cases: [caseRec],
                  accused: children['accused-suspect-management'] || [],
                }}
                lockedCaseId={id}
              />
            ))}
          </div>
          {error && <div className="modal-error" style={{ margin: '14px 0 0' }}>{error}</div>}
          <div className="mapping-actions">
            <div />
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setModal(null)}
              >
                {(modal.item ? canEdit : canCreateChild) ? 'Cancel' : 'Close'}
              </button>
              {(modal.item ? canEdit : canCreateChild) && (
                <button className="button primary" disabled={busy}>
                  <Save size={15} /> {busy ? 'Saving…' : 'Save'}
                </button>
              )}
            </div>
          </div>
        </form>
      )}
      {transferModal && (
        <form className="panel" style={{ marginTop: 18 }} onSubmit={submitTransfer}>
          <div className="panel-heading">
            <div>
              <div className="eyebrow">ZERO FIR / JURISDICTION TRANSFER</div>
              <h3>Transfer Case</h3>
            </div>
            <button type="button" className="icon-btn" onClick={() => setTransferModal(false)}>
              <X size={18} />
            </button>
          </div>
          <div className="form-grid">
            <label className="field">
              <span>
                Target Police Station <i>*</i>
              </span>
              <select
                required
                value={transferForm.Transfer_PS_Name}
                onChange={(e) =>
                  setTransferForm({ ...transferForm, Transfer_PS_Name: e.target.value })
                }
              >
                <option value="">Select destination PS…</option>
                {masters.policeStations.map((p) => (
                  <option key={p.code} value={p.name}>
                    {p.code} — {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>
                Target District <i>*</i>
              </span>
              <select
                required
                value={transferForm.Transfer_District}
                onChange={(e) =>
                  setTransferForm({ ...transferForm, Transfer_District: e.target.value })
                }
              >
                <option value="">Select destination District…</option>
                {masters.districts.map((d) => (
                  <option key={d.code} value={d.name}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field wide-field">
              <span>
                Transfer Reason <i>*</i>
              </span>
              <textarea
                required
                rows={3}
                value={transferForm.Transfer_Reason}
                onChange={(e) =>
                  setTransferForm({ ...transferForm, Transfer_Reason: e.target.value })
                }
                placeholder="Occurrence outside PS jurisdiction"
              />
            </label>
          </div>
          <div className="mapping-actions">
            <div />
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                className="button secondary"
                onClick={() => setTransferModal(false)}
              >
                Cancel
              </button>
              <button className="button primary" disabled={busy}>
                <ArrowRightLeft size={15} /> {busy ? 'Transferring…' : 'Confirm Transfer'}
              </button>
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
                <h2>Archive Linked Record?</h2>
              </div>
              <button type="button" className="icon-btn" onClick={() => setDeleteTarget(null)}>
                <X size={18} />
              </button>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              This will move record <code>{deleteTarget.id}</code> to the deleted archive and log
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
                onClick={confirmDelete}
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
