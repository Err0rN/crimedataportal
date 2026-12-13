import { Fragment, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Save } from 'lucide-react';
import catalog from '../lib/catalog.json';
import { api, errorMessage, slug } from '../lib/api';
import { FieldInput, MasterLookups } from '../components/FieldInput';

const WIZARD_STEPS = [
  { key: 'fir', title: 'FIR Registration', subtitle: 'Module 1 · Core case details', module: 'fir-case-registration', required: true },
  { key: 'complainant', title: 'Complainant', subtitle: 'Module 2 · Informant', module: 'complainant-informant', required: true },
  { key: 'victim', title: 'Victim (Optional)', subtitle: 'Module 3 · Injury / POCSO', module: 'victim-management', required: false },
  { key: 'accused', title: 'Accused (Optional)', subtitle: 'Module 4 · Suspect details', module: 'accused-suspect-management', required: false },
  { key: 'property', title: 'Property (Optional)', subtitle: 'Module 6 · Muddemal', module: 'property-muddemal-management', required: false },
];

export default function NewCaseWizard() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [skipStep, setSkipStep] = useState<Record<string, boolean>>({
    victim: false,
    accused: false,
    property: false,
  });
  const [forms, setForms] = useState<Record<string, Record<string, any>>>({
    fir: {
      Case_Category: 'FIR',
      FIR_Year: new Date().getFullYear(),
      Type_of_Information: 'Written',
      Action_Taken: 'Registered & investigation taken up',
      Case_Status: 'Registered',
      FIR_Read_Over_Confirmed: true,
      Free_Copy_Given: true,
      Acts_Sections: [{ Act_Code: 'BNS', Section_Code: '303' }],
    },
    complainant: { Nationality: 'Indian', Sex: 'M', Signature_Thumb_Impression: true },
    victim: { Nationality: 'Indian', Sex: 'M', Injury_Type: 'No Injury' },
    accused: { Nationality: 'Indian', Sex: 'M', Accused_Type: 'Not ChargeSheeted (Suspect)', Status_of_Accused: 'Not Arrested' },
    property: { Property_Status: 'Stolen', Property_Type: 'Electronics' },
  });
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [createdCaseId, setCreatedCaseId] = useState('');

  useEffect(() => {
    if (createdCaseId) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [createdCaseId]);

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
  }, []);

  const currentStep = WIZARD_STEPS[step];
  const meta = (catalog as any[]).find((m) => slug(m.title) === currentStep.module);
  const fields = (meta?.fields || []).filter((f: any) => !f.auto);

  function setField(key: string, val: any) {
    setForms((prev) => ({
      ...prev,
      [currentStep.key]: { ...prev[currentStep.key], [key]: val },
    }));
  }

  async function finishWizard() {
    setBusy(true);
    setError('');
    try {
      let caseId = createdCaseId;
      if (!caseId) {
        const firRes = await api.post('/records/fir-case-registration', { data: forms.fir });
        caseId = firRes.data.item._id;
        setCreatedCaseId(caseId);
      }

      if (!skipStep.complainant && forms.complainant?.Name) {
        await api.post('/records/complainant-informant', {
          data: { ...forms.complainant, Case_ID: caseId },
        });
      }
      if (!skipStep.victim && forms.victim?.Name) {
        await api.post('/records/victim-management', {
          data: { ...forms.victim, Case_ID: caseId },
        });
      }
      if (!skipStep.accused && forms.accused?.Name) {
        await api.post('/records/accused-suspect-management', {
          data: { ...forms.accused, Case_ID: caseId },
        });
      }
      if (!skipStep.property && forms.property?.Property_Description) {
        await api.post('/records/property-muddemal-management', {
          data: { ...forms.property, Case_ID: caseId },
        });
      }
      navigate(`/cases/${caseId}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <div className="page-heading">
        <div>
          <button
            className="small-link"
            onClick={() => navigate('/cases')}
            style={{ marginBottom: 6 }}
          >
            <ArrowLeft size={14} /> Back to Cases
          </button>
          <div className="eyebrow">MULTI-STEP CASE REGISTRATION WIZARD</div>
          <h1>Register new case</h1>
          <p>Capture FIR, Complainant, Victim, Accused, and Property details in one guided workflow.</p>
        </div>
      </div>

      <div className="stepper">
        {WIZARD_STEPS.map((s, idx) => (
          <Fragment key={s.key}>
            <div
              className={`step ${idx <= step ? 'active' : ''}`}
              style={{ cursor: 'pointer' }}
              onClick={() => setStep(idx)}
            >
              <span>{idx < step ? <Check size={14} /> : `0${idx + 1}`}</span>
              <div>
                <b>{s.title}</b>
                <small>{s.subtitle}</small>
              </div>
            </div>
            {idx < WIZARD_STEPS.length - 1 && <i />}
          </Fragment>
        ))}
      </div>

      {error && <div className="notice error-notice">{error}</div>}

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h3>{currentStep.title}</h3>
            <p>{currentStep.subtitle} · {fields.length} configurable fields</p>
          </div>
          {!currentStep.required && (
            <label className="boolean-field">
              <input
                type="checkbox"
                checked={Boolean(skipStep[currentStep.key])}
                onChange={(e) =>
                  setSkipStep({ ...skipStep, [currentStep.key]: e.target.checked })
                }
              />
              <span>Skip this step</span>
            </label>
          )}
        </div>

        {!skipStep[currentStep.key] ? (
          <div className="form-grid">
            {fields.map((f: any) => (
              <FieldInput
                key={f.key}
                field={f}
                value={forms[currentStep.key]?.[f.key]}
                onChange={(v) => setField(f.key, v)}
                form={forms[currentStep.key] || {}}
                masters={masters}
              />
            ))}
          </div>
        ) : (
          <div className="empty-row">
            This optional step will be skipped. You can add these records later from Case Detail.
          </div>
        )}

        <div className="mapping-actions">
          <button
            type="button"
            className="button secondary"
            disabled={step === 0}
            onClick={() => setStep(step - 1)}
          >
            <ArrowLeft size={14} /> Previous
          </button>
          <div style={{ display: 'flex', gap: 10 }}>
            {step < WIZARD_STEPS.length - 1 ? (
              <button
                type="button"
                className="button primary"
                onClick={() => setStep(step + 1)}
              >
                Next step <ArrowRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                className="button primary"
                disabled={busy}
                onClick={finishWizard}
              >
                <Save size={15} /> {busy ? 'Submitting case…' : 'Create Case & Linked Records'}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
