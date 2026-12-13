import { Plus, Trash2 } from 'lucide-react';

export interface FieldDef {
  key: string;
  label: string;
  type: string;
  required: boolean;
  auto?: boolean;
  rule?: string;
}

export interface MasterLookups {
  districts: any[];
  policeStations: any[];
  acts: any[];
  sections: any[];
  courts: any[];
  ranks: any[];
  religions: any[];
  occupations: any[];
  offenderClasses: any[];
  cases?: any[];
  accused?: any[];
}

export const ENUM_CHOICES: Record<string, string[]> = {
  Case_Category: ['FIR', 'Zero FIR', 'UDR', 'PAR', 'NCR', 'MLC'],
  Type_of_Information: ['Written', 'Oral', 'Electronic'],
  Occurrence_Day: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  Action_Taken: [
    'Registered & investigation taken up',
    'Directed IO',
    'Refused',
    'Transferred',
    'Transferred to PS jurisdiction',
  ],
  Case_Status: [
    'Registered',
    'Under Investigation',
    'ChargeSheeted',
    'Court',
    'Closed',
    'Transferred',
    'Reopened',
  ],
  Sex: ['M', 'F', 'O'],
  Caste_Category: ['General', 'SC', 'ST', 'OBC', 'Other'],
  Address_Type: ['Permanent', 'Present', 'Temporary'],
  Educational_Qualification: ['Illiterate', 'Primary', 'Secondary', 'Graduate', 'Post-Graduate'],
  Income_Group: ['BPL', 'Middle', 'High'],
  Living_Status: ['Alone', 'With Family', 'With Associate', 'Pucca House', 'Kachcha House', 'Slum', 'Homeless'],
  Build: ['Thin', 'Medium', 'Stout'],
  Complexion: ['Fair', 'Wheatish', 'Dark'],
  Hair: ['Black', 'Brown', 'Grey', 'White', 'Bald', 'Other'],
  Eyes: ['Black', 'Brown', 'Hazel', 'Grey', 'Other'],
  Teeth: ['Normal', 'Broken', 'Missing', 'Dentures', 'Protruding'],
  Injury_Type: ['Simple', 'Grievous', 'Fatal', 'No Injury'],
  Compensation_Status: ['Pending', 'Sanctioned', 'Rejected'],
  Accused_Type: [
    'ChargeSheeted',
    'Not ChargeSheeted (Suspect)',
    'Absconding',
    'Proclaimed Offender',
    'Unknown',
    'Multiple',
  ],
  Status_of_Accused: [
    'Not Arrested',
    'Bailed by Police',
    'Bailed by Court',
    'Judicial Custody',
    'Evading',
    'Proclaimed Offender',
  ],
  Custody_Type: ['Police Custody', 'Judicial Custody'],
  Bail_Type: ['Police Bail', 'Court Bail'],
  Property_Status: ['Stolen', 'Recovered', 'Seized', 'Involved', 'Unclaimed', 'Intestate'],
  Property_Type: ['Vehicle', 'Electronics', 'Jewellery', 'Cash', 'Firearm', 'Document', 'Other'],
  Disposal_Status: ['In Malkhana', 'Court', 'Returned', 'Auctioned', 'Destroyed'],
  Condition_of_Property: ['Good', 'Damaged', 'Perishable'],
  Final_Report_Type: [
    'ChargeSheeted',
    'Not ChargeSheeted (want of evidence)',
    'FR Undetected',
    'FR Untraced',
    'FR Offence Abated',
    'FR Un-occurred',
  ],
  If_FR_Unoccurred_Reason: [
    'False',
    'Mistake of Fact',
    'Mistake of Law',
    'Non-Cognizable',
    'Civil Nature',
  ],
  ChargeSheet_Type: ['Original', 'Supplementary'],
  Final_Result: ['Convicted', 'Acquitted', 'Discharged', 'Compounded', 'Abated'],
  Conviction_Basis: ['Plea of Guilt at Charge', 'Plea of Guilt Later', 'After Trial'],
  Sentence_Type: ['Imprisonment', 'Fine', 'Both', 'Probation', 'Death', 'Life'],
  Appeal_Result: [
    'Conviction Upheld',
    'Set Aside',
    'Modified',
    'Conviction Modified',
    'Acquittal Reversed',
  ],
  Witness_Type: ['Eye Witness', 'Expert Witness', 'IO', 'Other'],
  KD_Suspect_Flag: ['K.D. (Known Depredator)', 'Suspect'],
  Register_Type: [
    'General Diary (GD) Register',
    'Station Crime History',
    'Stolen Properties',
    'Case Property (Muddemal)',
    'Arrests',
    'Absconders / PROs',
    'Missing Persons',
    'Unidentified / Unclaimed Property',
    'Firearms',
    'Surveillance / History Sheets',
  ],
};

const SUB_DOC_FIELDS: Record<string, Array<{ key: string; label: string }>> = {
  Previous_Convictions: [
    { key: 'FIR_No', label: 'FIR No' },
    { key: 'District', label: 'District / PS' },
    { key: 'Description', label: 'Case & Conviction Details' },
  ],
  Accused_wise_Result: [
    { key: 'Accused_ID', label: 'Accused Name / ID' },
    { key: 'Result', label: 'Result (Convicted/Acquitted)' },
    { key: 'Sentence', label: 'Sentence / Fine' },
  ],
  Juvenile_Details: [
    { key: 'Name', label: 'Juvenile Name' },
    { key: 'Age', label: 'Age' },
    { key: 'JJB_Order', label: 'JJB Order Details' },
  ],
  Relatives_Details: [
    { key: 'Name', label: 'Relative Name' },
    { key: 'Relation', label: 'Relation' },
    { key: 'Address', label: 'Address' },
  ],
  Associates_Details: [
    { key: 'Name', label: 'Associate Name' },
    { key: 'Relation', label: 'Association' },
    { key: 'Address', label: 'Address' },
  ],
  Convictions_Details: [
    { key: 'Case_No', label: 'Case No' },
    { key: 'Court', label: 'Court & Section' },
    { key: 'Sentence', label: 'Sentence & Date' },
  ],
  Acquittals_Discharges: [
    { key: 'Case_No', label: 'Case No' },
    { key: 'Court', label: 'Court & Date' },
    { key: 'Reason', label: 'Reason' },
  ],
  Documents_Relied_Upon: [
    { key: 'Title', label: 'Document Details' },
    { key: 'Pages', label: 'Pages' },
    { key: 'Brief', label: 'Brief Contents' },
  ],
  Material_Objects_Relied_Upon: [
    { key: 'Description', label: 'Object Description' },
    { key: 'Nature', label: 'Perishable / Permanent' },
    { key: 'Location', label: 'Location / Disposal' },
  ],
};

const STRUCTURED_ARRAY_KEYS = new Set([
  ...Object.keys(SUB_DOC_FIELDS),
  'Accused_ChargeSheeted_List',
  'Accused_Not_ChargeSheeted_List',
  'Witness_List',
]);

export function FieldInput({
  field,
  value,
  onChange,
  form,
  masters,
  lockedCaseId,
}: {
  field: FieldDef;
  value: any;
  onChange: (v: any) => void;
  form: Record<string, any>;
  masters?: MasterLookups;
  lockedCaseId?: string;
}) {
  if (field.type === 'boolean') {
    return (
      <label className="boolean-field">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>
          {field.label}
          {field.required && <i>*</i>}
        </span>
      </label>
    );
  }

  // Case_ID selector for child modules
  if (field.key === 'Case_ID' && masters?.cases) {
    return (
      <label className="field">
        <span>
          {field.label} <i>*</i>
        </span>
        <select
          required
          disabled={Boolean(lockedCaseId)}
          value={lockedCaseId || value || ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select linked FIR / Case</option>
          {masters.cases.map((c: any) => (
            <option key={c._id} value={c._id}>
              {c.data?.FIR_Number || c._id} · {c.data?.Police_Station || ''} ({c.data?.Case_Status || ''})
            </option>
          ))}
        </select>
        <small>Linked FIR record</small>
      </label>
    );
  }

  // Accused_ID selector on Arrest
  if (field.key === 'Accused_ID' && masters?.accused) {
    const filteredAcc = form.Case_ID
      ? masters.accused.filter((a: any) => a.data?.Case_ID === form.Case_ID)
      : masters.accused;
    return (
      <label className="field">
        <span>{field.label}</span>
        <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select Accused (optional)</option>
          {filteredAcc.map((a: any) => (
            <option key={a._id} value={a._id}>
              {a.data?.Name || a._id} ({a.data?.Accused_Type || 'Accused'})
            </option>
          ))}
        </select>
      </label>
    );
  }

  // Acts_Sections structured editor
  if (field.key === 'Acts_Sections' || field.key === 'Acts_Sections_in_ChargeSheet') {
    const list: Array<{
      Act_Code: string;
      Section_Code: string;
      Act_Name?: string;
      Section_Description?: string;
    }> = Array.isArray(value) ? value : [];

    const acts = masters?.acts || [];
    const sections = masters?.sections || [];

    function updateItem(idx: number, patch: Record<string, string>) {
      const next = [...list];
      const merged = { ...next[idx], ...patch };
      const actObj = acts.find((a) => a.code === merged.Act_Code);
      const secObj = sections.find(
        (s) => s.code === merged.Section_Code && (!merged.Act_Code || s.parentCode === merged.Act_Code)
      );
      if (actObj) merged.Act_Name = actObj.name;
      if (secObj) merged.Section_Description = secObj.name;
      next[idx] = merged;
      onChange(next);
    }

    return (
      <div className="field wide-field">
        <span>
          {field.label}
          {field.required && <i>*</i>}
        </span>
        <div className="array-editor">
          {list.map((item, idx) => {
            const availSections = sections.filter(
              (s) => !item.Act_Code || s.parentCode === item.Act_Code
            );
            return (
              <div className="array-item-row" key={idx}>
                <select
                  value={item.Act_Code || ''}
                  onChange={(e) => updateItem(idx, { Act_Code: e.target.value, Section_Code: '' })}
                >
                  <option value="">Select Act…</option>
                  {acts.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
                <select
                  value={item.Section_Code || ''}
                  onChange={(e) => updateItem(idx, { Section_Code: e.target.value })}
                >
                  <option value="">Select Section…</option>
                  {availSections.map((s) => (
                    <option key={`${s.parentCode}-${s.code}`} value={s.code}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="icon-btn danger-icon"
                  onClick={() => onChange(list.filter((_, i) => i !== idx))}
                  title="Remove"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
          <div>
            <button
              type="button"
              className="button secondary small"
              onClick={() => onChange([...list, { Act_Code: '', Section_Code: '' }])}
            >
              <Plus size={14} /> Add Act & Section
            </button>
          </div>
        </div>
        <small>Validated against Act and Section master collections</small>
      </div>
    );
  }

  // Generic structured array editor
  if (STRUCTURED_ARRAY_KEYS.has(field.key)) {
    const subCols = SUB_DOC_FIELDS[field.key];
    const arr: any[] = Array.isArray(value)
      ? value
      : typeof value === 'string' && value.trim()
      ? [value]
      : [];
    return (
      <div className="field wide-field">
        <span>
          {field.label}
          {field.required && <i>*</i>}
        </span>
        <div className="array-editor">
          {arr.map((item, idx) =>
            subCols ? (
              <div className="array-item-row" key={idx}>
                {subCols.map((col) => {
                  const obj = typeof item === 'object' && item !== null ? item : {};
                  return (
                    <input
                      key={col.key}
                      placeholder={col.label}
                      value={obj[col.key] ?? ''}
                      onChange={(e) => {
                        const next = [...arr];
                        next[idx] = { ...obj, [col.key]: e.target.value };
                        onChange(next);
                      }}
                    />
                  );
                })}
                <button
                  type="button"
                  className="icon-btn danger-icon"
                  onClick={() => onChange(arr.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ) : (
              <div className="array-item-row" key={idx}>
                <input
                  value={typeof item === 'object' ? JSON.stringify(item) : String(item)}
                  onChange={(e) => {
                    const next = [...arr];
                    const raw = e.target.value;
                    try {
                      next[idx] = raw.trim().startsWith('{') ? JSON.parse(raw) : raw;
                    } catch {
                      next[idx] = raw;
                    }
                    onChange(next);
                  }}
                  placeholder="Enter ID or detail"
                />
                <button
                  type="button"
                  className="icon-btn danger-icon"
                  onClick={() => onChange(arr.filter((_, i) => i !== idx))}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )
          )}
          <div>
            <button
              type="button"
              className="button secondary small"
              onClick={() => onChange([...arr, subCols ? {} : ''])}
            >
              <Plus size={14} /> Add item
            </button>
          </div>
        </div>
        {field.rule && <small>{field.rule}</small>}
      </div>
    );
  }

  // Master-driven dropdowns
  if (field.key === 'District' && masters?.districts?.length) {
    return (
      <label className="field">
        <span>
          {field.label}
          {field.required && <i>*</i>}
        </span>
        <select
          required={field.required}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select District</option>
          {masters.districts.map((d) => (
            <option key={d.code} value={d.code}>
              {d.code} — {d.name}
            </option>
          ))}
        </select>
      </label>
    );
  }

  if (field.key === 'Police_Station' && masters?.policeStations?.length) {
    const filteredPs = form.District
      ? masters.policeStations.filter((p) => !p.parentCode || p.parentCode === form.District)
      : masters.policeStations;
    return (
      <label className="field">
        <span>
          {field.label}
          {field.required && <i>*</i>}
        </span>
        <select
          required={field.required}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select Police Station</option>
          {filteredPs.map((p) => (
            <option key={p.code} value={p.code}>
              {p.code} — {p.name}
            </option>
          ))}
        </select>
        {form.District && <small>Filtered by District {form.District}</small>}
      </label>
    );
  }

  const masterListMap: Record<string, any[] | undefined> = {
    Court_Name: masters?.courts,
    IO_Rank: masters?.ranks,
    Arresting_Officer_Rank: masters?.ranks,
    Religion: masters?.religions,
    Occupation: masters?.occupations,
    Class_of_Offender: masters?.offenderClasses,
  };
  const masterOpts = masterListMap[field.key];
  if (masterOpts?.length) {
    return (
      <label className="field">
        <span>
          {field.label}
          {field.required && <i>*</i>}
        </span>
        <select
          required={field.required}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select {field.label}</option>
          {masterOpts.map((m) => (
            <option key={m.code} value={m.name}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
    );
  }

  const selectOptions = ENUM_CHOICES[field.key];
  const isTextarea =
    field.type === 'textarea' ||
    ['FIR_Contents', 'Place_of_Occurrence_Address', 'Address', 'Brief_Facts_of_Case', 'Remarks'].includes(
      field.key
    );
  const inputType =
    field.type === 'number'
      ? 'number'
      : field.type === 'date'
      ? 'date'
      : field.type === 'datetime-local'
      ? 'datetime-local'
      : 'text';

  return (
    <label className={`field ${isTextarea ? 'wide-field' : ''}`}>
      <span>
        {field.label}
        {field.required && <i>*</i>}
      </span>
      {selectOptions ? (
        <select
          required={field.required}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select an option</option>
          {selectOptions.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : isTextarea ? (
        <textarea
          required={field.required}
          value={typeof value === 'object' && value !== null ? JSON.stringify(value) : value ?? ''}
          rows={3}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.rule || 'Enter details'}
        />
      ) : (
        <input
          type={inputType}
          required={field.required}
          min={field.type === 'number' ? 0 : undefined}
          max={field.key === 'Age' ? 120 : undefined}
          value={value ?? ''}
          onChange={(e) =>
            onChange(
              field.type === 'number'
                ? e.target.value === ''
                  ? ''
                  : Number(e.target.value)
                : e.target.value
            )
          }
          placeholder={field.rule || ''}
        />
      )}
      {field.rule && field.rule.length < 110 && <small>{field.rule}</small>}
    </label>
  );
}
