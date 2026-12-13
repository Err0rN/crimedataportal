import catalog from '../catalog/catalog.json' with { type: 'json' };
import { Master, Record as CrimeRecord } from '../models/index.js';

export interface ValidationIssue {
  field: string;
  code: string;
  message: string;
}

export interface MasterCache {
  districts: Set<string>;
  districtCodes?: Map<string, string>;
  policeStations: Map<string, string>;
  acts: Set<string>;
  sections: Set<string>;
  existingFirs?: Set<string>;
}

export interface ValidationOptions {
  recordId?: string;
  checkMaster?: boolean;
  checkCaseRef?: boolean;
  checkDuplicateFir?: boolean;
  batchCaseIds?: Set<string>;
  masterCache?: MasterCache;
}

const fields = new Map<string, any[]>((catalog as any[]).map((m) => [slug(m.title), m.fields]));

export const CASE_LINKED_MODULES = new Set([
  'complainant-informant',
  'victim-management',
  'accused-suspect-management',
  'arrest-custody',
  'property-muddemal-management',
  'charge-sheet-final-report',
  'court-disposal-appeal',
  'witness-management',
]);

export function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function definitions(module: string) {
  return fields.get(module) || [];
}

export function allModules() {
  return (catalog as any[]).map((m) => ({
    id: m.id,
    title: m.title,
    slug: slug(m.title),
    fields: m.fields,
  }));
}

function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

function parseDateOnly(v: unknown): Date | null {
  if (!v) return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseActsSections(raw: unknown): Array<{ Act_Code: string; Section_Code: string }> {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((item: any) => {
        if (typeof item === 'string') {
          const parts = item.trim().split(/[\s:/-]+/);
          return { Act_Code: parts[0] || '', Section_Code: parts.slice(1).join('-') || '' };
        }
        return {
          Act_Code: String(item?.Act_Code || item?.actCode || '').trim(),
          Section_Code: String(item?.Section_Code || item?.sectionCode || '').trim(),
        };
      })
      .filter((x) => x.Act_Code || x.Section_Code);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        return parseActsSections(JSON.parse(trimmed));
      } catch {
        // fall through to delimited parser
      }
    }
    return trimmed
      .split(/[;,\n]+/)
      .map((chunk) => chunk.trim())
      .filter(Boolean)
      .map((chunk) => {
        const parts = chunk.split(/[\s:/-]+/).filter(Boolean);
        return { Act_Code: parts[0] || '', Section_Code: parts.slice(1).join('-') || '' };
      });
  }
  return [];
}

/**
 * Synchronous structural, format, range, date-order, and conditional validation.
 */
export function validate(module: string, data: Record<string, any>): ValidationIssue[] {
  const problems: ValidationIssue[] = [];
  const defs = fields.get(module) || [];
  if (!defs.length) {
    problems.push({ field: 'module', code: 'ERR_HEADER_MISMATCH', message: `Unknown module: ${module}` });
    return problems;
  }

  // Mandatory checks
  for (const f of defs) {
    if (
      module === 'charge-sheet-final-report' &&
      f.key === 'Accused_ChargeSheeted_List' &&
      data.Final_Report_Type &&
      data.Final_Report_Type !== 'ChargeSheeted'
    ) {
      continue;
    }
    if (f.required && isEmpty(data[f.key])) {
      problems.push({ field: f.key, code: 'ERR_MANDATORY', message: `${f.label || f.key} is required` });
    }
  }

  // Case reference mandatory for child modules
  if (CASE_LINKED_MODULES.has(module) && isEmpty(data.Case_ID)) {
    problems.push({
      field: 'Case_ID',
      code: 'ERR_MANDATORY',
      message: 'Linked Case ID is required for this record',
    });
  }

  // Format checks
  const regexChecks: Array<[RegExp, string, string]> = [
    [/^\d{18}$/, 'FIR_Number', 'FIR number must contain exactly 18 digits'],
    [/^\d{10}$/, 'Mobile_Number', 'Mobile number must contain exactly 10 digits'],
    [/^\d{10}$/, 'IO_Contact', 'IO contact must contain exactly 10 digits'],
    [/^\d{10}$/, 'Arresting_Officer_Contact', 'Arresting officer contact must contain 10 digits'],
    [/^\d{10}$/, 'Relative_Informed_Contact', 'Relative contact must contain 10 digits'],
    [/^\d{12}$/, 'Aadhaar_Number', 'Aadhaar number must contain exactly 12 digits'],
    [/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'PAN_Number', 'PAN format must match AAAAA9999A'],
    [/^\d{6}$/, 'PIN_Code', 'PIN code must contain exactly 6 digits'],
    [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Email_ID', 'Email address format is invalid'],
    [/^([01]\d|2[0-3]):[0-5]\d$/, 'Time_of_FIR', 'Time must be in 24-hour HH:MM format'],
    [/^([01]\d|2[0-3]):[0-5]\d$/, 'GD_Entry_Time', 'Time must be in 24-hour HH:MM format'],
    [/^([01]\d|2[0-3]):[0-5]\d$/, 'Occurrence_Time_From', 'Time must be in 24-hour HH:MM format'],
    [/^([01]\d|2[0-3]):[0-5]\d$/, 'Occurrence_Time_To', 'Time must be in 24-hour HH:MM format'],
    [/^([01]\d|2[0-3]):[0-5]\d$/, 'Arrest_Time', 'Time must be in 24-hour HH:MM format'],
    [/^([01]\d|2[0-3]):[0-5]\d$/, 'Seizure_Time', 'Time must be in 24-hour HH:MM format'],
    [/^[A-Z0-9]{16}$/i, 'CNR_Number', 'CNR number must be 16 alphanumeric characters'],
  ];
  for (const [re, key, message] of regexChecks) {
    const value = String(data[key] ?? '').trim();
    if (value && !re.test(value)) {
      problems.push({ field: key, code: 'ERR_DATATYPE', message });
    }
  }

  // Range checks
  if (!isEmpty(data.Age)) {
    const age = Number(data.Age);
    if (!Number.isFinite(age) || age < 0 || age > 120) {
      problems.push({ field: 'Age', code: 'ERR_RANGE', message: 'Age must be between 0 and 120' });
    }
  }
  if (!isEmpty(data.FIR_Year)) {
    const yr = Number(data.FIR_Year);
    const maxYr = new Date().getFullYear() + 1;
    if (!Number.isInteger(yr) || yr < 1900 || yr > maxYr) {
      problems.push({ field: 'FIR_Year', code: 'ERR_RANGE', message: `FIR year must be between 1900 and ${maxYr}` });
    }
  }
  const nonNegativeFields = [
    'Total_Property_Value',
    'Estimated_Value',
    'Height_cms',
    'Breadth_cms',
    'Depth_cms',
    'Weight_grams',
    'Fine_Amount',
    'Compensation_Awarded',
    'Bond_Amount',
    'Sentence_Duration_Years',
    'Sentence_Duration_Months',
    'Sentence_Duration_Days',
    'Number_of_Enclosures',
    'Statement_Pages',
    'Total_Witnesses_Examined',
    'Total_Accused_Persons',
  ];
  for (const key of nonNegativeFields) {
    if (!isEmpty(data[key])) {
      const n = Number(data[key]);
      if (!Number.isFinite(n) || n < 0) {
        problems.push({ field: key, code: 'ERR_RANGE', message: `${key.replaceAll('_', ' ')} must be 0 or greater` });
      }
    }
  }

  // FIR number should carry FIR year
  if (data.FIR_Number && data.FIR_Year) {
    const firStr = String(data.FIR_Number).trim();
    const yrStr = String(data.FIR_Year).trim();
    if (/^\d{18}$/.test(firStr) && !firStr.includes(yrStr)) {
      problems.push({
        field: 'FIR_Number',
        code: 'ERR_DATE_LOGIC',
        message: '18-digit FIR number must include the FIR year',
      });
    }
  }

  // Date checks
  const nowEnd = new Date();
  nowEnd.setHours(23, 59, 59, 999);

  const firDate = parseDateOnly(data.Date_of_FIR);
  const occFrom = parseDateOnly(data.Occurrence_Date_From);
  const occTo = parseDateOnly(data.Occurrence_Date_To);
  const csDate = parseDateOnly(data.ChargeSheet_Date);
  const judgDate = parseDateOnly(data.Judgment_Date);
  const appealFiling = parseDateOnly(data.Appeal_Filing_Date);
  const appealJudg = parseDateOnly(data.Appeal_Judgment_Date);
  const hsOpen = parseDateOnly(data.Date_of_Opening_History_Sheet);
  const hsExpiry = parseDateOnly(data.Date_of_Expiry);
  const hsClose = parseDateOnly(data.Date_of_Closing);

  if (firDate && firDate > nowEnd) {
    problems.push({ field: 'Date_of_FIR', code: 'ERR_DATE_LOGIC', message: 'FIR date cannot be in the future' });
  }
  if (occFrom && firDate && occFrom > firDate) {
    problems.push({
      field: 'Occurrence_Date_From',
      code: 'ERR_DATE_LOGIC',
      message: 'Occurrence date must not be after FIR date',
    });
  }
  if (occFrom && occTo && occTo < occFrom) {
    problems.push({
      field: 'Occurrence_Date_To',
      code: 'ERR_DATE_LOGIC',
      message: 'Occurrence end date must be on or after start date',
    });
  }
  if (occTo && firDate && occTo > firDate) {
    problems.push({
      field: 'Occurrence_Date_To',
      code: 'ERR_DATE_LOGIC',
      message: 'Occurrence end date must not be after FIR date',
    });
  }
  if (csDate && csDate > nowEnd) {
    problems.push({
      field: 'ChargeSheet_Date',
      code: 'ERR_DATE_LOGIC',
      message: 'Charge sheet date cannot be in the future',
    });
  }
  if (csDate && firDate && csDate < firDate) {
    problems.push({
      field: 'ChargeSheet_Date',
      code: 'ERR_DATE_LOGIC',
      message: 'Charge sheet date must be on or after FIR date',
    });
  }
  if (judgDate && judgDate > nowEnd) {
    problems.push({
      field: 'Judgment_Date',
      code: 'ERR_DATE_LOGIC',
      message: 'Judgment date cannot be in the future',
    });
  }
  if (appealFiling && appealJudg && appealJudg < appealFiling) {
    problems.push({
      field: 'Appeal_Judgment_Date',
      code: 'ERR_DATE_LOGIC',
      message: 'Appeal judgment date must be on or after filing date',
    });
  }
  if (hsOpen && hsExpiry && hsExpiry < hsOpen) {
    problems.push({
      field: 'Date_of_Expiry',
      code: 'ERR_DATE_LOGIC',
      message: 'Expiry date must be on or after opening date',
    });
  }
  if (hsOpen && hsClose && hsClose < hsOpen) {
    problems.push({
      field: 'Date_of_Closing',
      code: 'ERR_DATE_LOGIC',
      message: 'Closing date must be on or after opening date',
    });
  }

  // Conditional mandatory checks per SRS
  if (module === 'fir-case-registration') {
    if (
      (data.Action_Taken === 'Transferred' || data.Action_Taken === 'Transferred to PS jurisdiction') &&
      isEmpty(data.Transfer_PS_Name)
    ) {
      problems.push({
        field: 'Transfer_PS_Name',
        code: 'ERR_CONDITIONAL',
        message: 'Transfer PS name is required when action is Transferred',
      });
    }
    if (
      (data.Action_Taken === 'Registered & investigation taken up' || data.Action_Taken === 'Directed IO') &&
      isEmpty(data.IO_Name)
    ) {
      problems.push({
        field: 'IO_Name',
        code: 'ERR_CONDITIONAL',
        message: 'Investigating Officer name is required when investigation is taken up',
      });
    }
    if (data.Outside_PS_Limit === true && isEmpty(data.Other_PS_Name)) {
      problems.push({
        field: 'Other_PS_Name',
        code: 'ERR_CONDITIONAL',
        message: 'Other PS name is required when occurrence is outside PS limit',
      });
    }
    if (firDate && occFrom) {
      const diffHours = (firDate.getTime() - occFrom.getTime()) / 3_600_000;
      if (diffHours > 24 && isEmpty(data.Delay_Reason)) {
        problems.push({
          field: 'Delay_Reason',
          code: 'ERR_CONDITIONAL',
          message: 'Delay reason is required when FIR is registered more than 24 hours after occurrence',
        });
      }
    }
  }

  if (module === 'victim-management') {
    if (data.Is_POCSO_Victim === true && (!isEmpty(data.Age) ? Number(data.Age) >= 18 : true)) {
      problems.push({
        field: 'Age',
        code: 'ERR_CONDITIONAL',
        message: 'A POCSO victim must have age under 18',
      });
    }
    if (data.Victim_Compensation_Applied === true && isEmpty(data.Compensation_Application_Date)) {
      problems.push({
        field: 'Compensation_Application_Date',
        code: 'ERR_CONDITIONAL',
        message: 'Application date is required when compensation is applied',
      });
    }
  }

  if (module === 'accused-suspect-management') {
    if (data.Finger_Print_Taken === true && isEmpty(data.Finger_Print_Bureau_Serial_No)) {
      problems.push({
        field: 'Finger_Print_Bureau_Serial_No',
        code: 'ERR_CONDITIONAL',
        message: 'Bureau serial number is required when fingerprints are taken',
      });
    }
  }

  if (module === 'arrest-custody') {
    if (
      data.Information_to_Relative === true &&
      (isEmpty(data.Relative_Informed_Name) || isEmpty(data.Relative_Informed_Contact))
    ) {
      problems.push({
        field: isEmpty(data.Relative_Informed_Name)
          ? 'Relative_Informed_Name'
          : 'Relative_Informed_Contact',
        code: 'ERR_CONDITIONAL',
        message: 'Relative name and contact are required when relative is informed',
      });
    }
    if (!isEmpty(data.Date_of_Release_on_Bail) && isEmpty(data.Bail_Type)) {
      problems.push({
        field: 'Bail_Type',
        code: 'ERR_CONDITIONAL',
        message: 'Bail type is required when bail release date is provided',
      });
    }
  }

  if (module === 'property-muddemal-management') {
    if (['Seized', 'Recovered'].includes(data.Property_Status) && isEmpty(data.Seizure_Date) && isEmpty(data.Recovery_Date)) {
      problems.push({
        field: 'Seizure_Date',
        code: 'ERR_CONDITIONAL',
        message: 'Seizure or recovery date is required for seized/recovered property',
      });
    }
    if (['Returned', 'Auctioned', 'Destroyed'].includes(data.Disposal_Status) && isEmpty(data.Disposal_Date)) {
      problems.push({
        field: 'Disposal_Date',
        code: 'ERR_CONDITIONAL',
        message: 'Disposal date is required for final disposal status',
      });
    }
  }

  if (module === 'charge-sheet-final-report') {
    if (data.Final_Report_Type === 'FR Un-occurred' && isEmpty(data.If_FR_Unoccurred_Reason)) {
      problems.push({
        field: 'If_FR_Unoccurred_Reason',
        code: 'ERR_CONDITIONAL',
        message: 'Reason is required when Final Report is FR Un-occurred',
      });
    }
  }

  if (module === 'court-disposal-appeal') {
    if (
      data.Final_Result === 'Convicted' &&
      (isEmpty(data.Conviction_Basis) || isEmpty(data.Sentence_Type))
    ) {
      problems.push({
        field: isEmpty(data.Conviction_Basis) ? 'Conviction_Basis' : 'Sentence_Type',
        code: 'ERR_CONDITIONAL',
        message: 'Conviction basis and sentence type are required when Final Result is Convicted',
      });
    }
    if (
      data.Appeal_Filed === true &&
      (isEmpty(data.Appeal_Number) || isEmpty(data.Appellate_Court) || isEmpty(data.Appeal_Filing_Date))
    ) {
      problems.push({
        field: 'Appeal_Number',
        code: 'ERR_CONDITIONAL',
        message: 'Appeal number, appellate court, and filing date are required when an appeal is filed',
      });
    }
  }

  if (module === 'witness-management') {
    if (data.Statement_Recorded === true && isEmpty(data.Statement_Date)) {
      problems.push({
        field: 'Statement_Date',
        code: 'ERR_CONDITIONAL',
        message: 'Statement date is required when statement is marked recorded',
      });
    }
  }

  return problems;
}

/**
 * Full async validation including Master referential integrity, FIR uniqueness,
 * and cross-collection date logic (Case -> ChargeSheet -> CourtDisposal).
 */
export async function validateAsync(
  module: string,
  data: Record<string, any>,
  options: ValidationOptions = {}
): Promise<ValidationIssue[]> {
  const problems = validate(module, data);
  const {
    recordId,
    checkMaster = true,
    checkCaseRef = true,
    checkDuplicateFir = true,
    batchCaseIds,
    masterCache,
  } = options;

  // Cross-collection Case reference & date logic
  if (CASE_LINKED_MODULES.has(module) && !isEmpty(data.Case_ID)) {
    const caseId = String(data.Case_ID).trim();
    const linkedCase = await CrimeRecord.findOne({
      _id: caseId,
      module: 'fir-case-registration',
      deletedAt: { $exists: false },
    }).lean();

    if (!linkedCase && checkCaseRef && !batchCaseIds?.has(caseId)) {
      problems.push({
        field: 'Case_ID',
        code: 'ERR_INVALID_PS',
        message: `Linked Case ID "${caseId}" does not exist`,
      });
    } else if (linkedCase) {
      const firDate = parseDateOnly((linkedCase as any).data?.Date_of_FIR);
      if (module === 'charge-sheet-final-report' && data.ChargeSheet_Date && firDate) {
        const csDate = parseDateOnly(data.ChargeSheet_Date);
        if (csDate && csDate < firDate) {
          problems.push({
            field: 'ChargeSheet_Date',
            code: 'ERR_DATE_LOGIC',
            message: `Charge sheet date must be on or after linked FIR date (${(linkedCase as any).data.Date_of_FIR})`,
          });
        }
      }
      if (module === 'court-disposal-appeal' && data.Judgment_Date) {
        const judgDate = parseDateOnly(data.Judgment_Date);
        if (judgDate && firDate && judgDate < firDate) {
          problems.push({
            field: 'Judgment_Date',
            code: 'ERR_DATE_LOGIC',
            message: `Judgment date must be on or after linked FIR date (${(linkedCase as any).data.Date_of_FIR})`,
          });
        }
        const csDoc = await CrimeRecord.findOne({
          module: 'charge-sheet-final-report',
          'data.Case_ID': caseId,
          deletedAt: { $exists: false },
        }).lean();
        const csDate = parseDateOnly((csDoc as any)?.data?.ChargeSheet_Date);
        if (judgDate && csDate && judgDate < csDate) {
          problems.push({
            field: 'Judgment_Date',
            code: 'ERR_DATE_LOGIC',
            message: `Judgment date must be on or after Charge Sheet date (${(csDoc as any).data.ChargeSheet_Date})`,
          });
        }
      }
    }
  }

  // Master referential checks
  if (checkMaster) {
    if (!isEmpty(data.Police_Station)) {
      const psCode = String(data.Police_Station).trim();
      let psExists = false;
      let psParent: string | undefined;
      if (masterCache) {
        psExists = masterCache.policeStations.has(psCode);
        psParent = masterCache.policeStations.get(psCode);
      } else {
        const psMaster = (await Master.findOne({
          type: 'police-station',
          $or: [{ code: psCode }, { name: psCode }],
          isActive: true,
        }).lean()) as any;
        psExists = Boolean(psMaster);
        psParent = psMaster?.parentCode;
      }

      if (!psExists) {
        problems.push({
          field: 'Police_Station',
          code: 'ERR_INVALID_PS',
          message: `Police Station "${psCode}" is not found in active master data`,
        });
      } else if (!isEmpty(data.District) && psParent) {
        const distVal = String(data.District).trim();
        const distMaster = masterCache
          ? null
          : ((await Master.findOne({
              type: 'district',
              $or: [{ code: distVal }, { name: distVal }],
              isActive: true,
            }).lean()) as any);
        const distCode = masterCache?.districtCodes?.get(distVal) || distMaster?.code || distVal;
        if (psParent !== distVal && psParent !== distCode) {
          problems.push({
            field: 'Police_Station',
            code: 'ERR_INVALID_PS',
            message: `Police Station "${psCode}" does not belong to District "${data.District}"`,
          });
        }
      }
    }

    if (!isEmpty(data.District)) {
      const distCode = String(data.District).trim();
      const distExists = masterCache
        ? masterCache.districts.has(distCode)
        : Boolean(
            await Master.findOne({
              type: 'district',
              $or: [{ code: distCode }, { name: distCode }],
              isActive: true,
            }).lean()
          );
      if (!distExists) {
        problems.push({
          field: 'District',
          code: 'ERR_INVALID_PS',
          message: `District "${distCode}" is not found in active master data`,
        });
      }
    }

    const actsField = module === 'charge-sheet-final-report' ? 'Acts_Sections_in_ChargeSheet' : 'Acts_Sections';
    const pairs = parseActsSections(data[actsField]);
    for (const pair of pairs) {
      if (!pair.Act_Code || !pair.Section_Code) continue;
      let actCodeResolved = pair.Act_Code;
      let actExists = false;
      if (masterCache) {
        actExists = masterCache.acts.has(pair.Act_Code);
      } else {
        const actDoc = (await Master.findOne({
          type: 'act',
          $or: [{ code: pair.Act_Code }, { name: pair.Act_Code }],
          isActive: true,
        }).lean()) as any;
        actExists = Boolean(actDoc);
        if (actDoc) actCodeResolved = actDoc.code;
      }
      if (!actExists) {
        problems.push({
          field: actsField,
          code: 'ERR_INVALID_SECTION',
          message: `Act "${pair.Act_Code}" does not exist in active master data`,
        });
        continue;
      }
      const secExists = masterCache
        ? masterCache.sections.has(`${actCodeResolved}|${pair.Section_Code}`) ||
          masterCache.sections.has(`${pair.Act_Code}|${pair.Section_Code}`)
        : Boolean(
            await Master.findOne({
              type: 'section',
              code: pair.Section_Code,
              parentCode: actCodeResolved,
              isActive: true,
            }).lean()
          );
      if (!secExists) {
        problems.push({
          field: actsField,
          code: 'ERR_INVALID_SECTION',
          message: `Section "${pair.Section_Code}" does not belong to Act "${pair.Act_Code}"`,
        });
      }
    }
  }

  // FIR uniqueness within PS + Year
  if (
    checkDuplicateFir &&
    module === 'fir-case-registration' &&
    !isEmpty(data.FIR_Number) &&
    !isEmpty(data.Police_Station) &&
    !isEmpty(data.FIR_Year)
  ) {
    const firKey = `${String(data.FIR_Number).trim()}|${String(data.Police_Station).trim()}|${Number(data.FIR_Year)}`;
    let dup = false;
    if (masterCache?.existingFirs && !recordId) {
      dup = masterCache.existingFirs.has(firKey);
    } else {
      const query: any = {
        module: 'fir-case-registration',
        'data.FIR_Number': String(data.FIR_Number).trim(),
        'data.Police_Station': String(data.Police_Station).trim(),
        'data.FIR_Year': Number(data.FIR_Year),
        deletedAt: { $exists: false },
      };
      if (recordId) query._id = { $ne: recordId };
      dup = Boolean(await CrimeRecord.exists(query));
    }
    if (dup) {
      problems.push({
        field: 'FIR_Number',
        code: 'ERR_DUPLICATE_FIR',
        message: 'FIR number already exists for this Police Station and Year',
      });
    }
  }

  return problems;
}

/**
 * Simple American Soundex implementation for phonetic name matching.
 */
export function soundex(input: string): string {
  const s = input.toUpperCase().replace(/[^A-Z]/g, '');
  if (!s) return '';
  const map: Record<string, string> = {
    B: '1', F: '1', P: '1', V: '1',
    C: '2', G: '2', J: '2', K: '2', Q: '2', S: '2', X: '2', Z: '2',
    D: '3', T: '3',
    L: '4',
    M: '5', N: '5',
    R: '6',
  };
  let code = s[0];
  let prev = map[s[0]] || '';
  for (let i = 1; i < s.length && code.length < 4; i++) {
    const ch = s[i];
    const mapped = map[ch] || '';
    if (mapped && mapped !== prev) {
      code += mapped;
    }
    if (ch !== 'H' && ch !== 'W') {
      prev = mapped;
    }
  }
  return code.padEnd(4, '0');
}
