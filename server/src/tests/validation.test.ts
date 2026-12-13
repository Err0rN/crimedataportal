import test from 'node:test';
import assert from 'node:assert/strict';
import { soundex, validate } from '../services/validation.js';
import { computeAuditHash } from '../services/audit.js';
import {
  decryptField,
  decryptRecordPII,
  encryptField,
  encryptRecordPII,
  generateTotpCode,
  generateTotpSecret,
  verifyTotpCode,
} from '../services/crypto.js';

test('FIR validation enforces 18-digit format, year match, date ordering, and conditional delay reason', () => {
  const validCase = {
    FIR_Number: '100010001202600001',
    Case_Category: 'FIR',
    District: 'DIST-01',
    Police_Station: 'PS-001',
    FIR_Year: 2026,
    FIR_Serial_No: 1,
    Date_of_FIR: '2026-11-12',
    Time_of_FIR: '10:35',
    Date_Time_Received_at_PS: '2026-11-12T10:20',
    Type_of_Information: 'Written',
    Occurrence_Date_From: '2026-11-12',
    Place_of_Occurrence_Address: 'Market Road',
    Acts_Sections: [{ Act_Code: 'BNS', Section_Code: '303' }],
    FIR_Contents: 'Test report',
    Action_Taken: 'Registered & investigation taken up',
    IO_Name: 'Inspector Rao',
    Case_Status: 'Registered',
    FIR_Read_Over_Confirmed: true,
    Free_Copy_Given: true,
  };
  assert.deepEqual(validate('fir-case-registration', validCase), []);

  const invalid = validate('fir-case-registration', {
    ...validCase,
    FIR_Number: '12345',
    Time_of_FIR: '29:99',
    Occurrence_Date_From: '2026-11-15',
    Action_Taken: 'Transferred',
  });
  const codes = new Set(invalid.map((x) => x.code));
  assert.ok(codes.has('ERR_DATATYPE'));
  assert.ok(codes.has('ERR_DATE_LOGIC'));
  assert.ok(codes.has('ERR_CONDITIONAL'));
});

test('Victim POCSO validation requires age under 18', () => {
  const issues = validate('victim-management', {
    Case_ID: 'DEMO-CASE-001',
    Name: 'Test Person',
    Age: 22,
    Sex: 'F',
    Is_POCSO_Victim: true,
  });
  assert.ok(issues.some((i) => i.field === 'Age' && i.code === 'ERR_CONDITIONAL'));
});

test('Complainant identifier formats (PAN, Aadhaar, Mobile, PIN, Email)', () => {
  const issues = validate('complainant-informant', {
    Case_ID: 'DEMO-CASE-001',
    Name: 'Aarav',
    Father_Husband_Name: 'Dev',
    Sex: 'M',
    Nationality: 'Indian',
    Address_Line1: '14 Lane',
    Village_Town_City: 'Riverbend',
    District_Address: 'North District',
    State_Address: 'Demo State',
    Signature_Thumb_Impression: true,
    Aadhaar_Number: '12345',
    PAN_Number: 'BADPAN',
    Mobile_Number: '9876',
    PIN_Code: '4000',
    Email_ID: 'not-an-email',
  });
  assert.equal(issues.filter((i) => i.code === 'ERR_DATATYPE').length, 5);
});

test('Soundex phonetic matching groups similar sounding names', () => {
  assert.equal(soundex('Ramesh'), soundex('Rames'));
  assert.equal(soundex('Suresh'), soundex('Sures'));
});

test('Audit hash computation is canonical regardless of omitted optional keys', () => {
  const ts = new Date('2026-12-01T10:00:00.000Z');
  const h1 = computeAuditHash({
    username: 'demo.admin',
    action: 'LOGIN',
    previousHash: 'GENESIS',
    timestamp: ts,
  });
  const h2 = computeAuditHash({
    userId: undefined,
    username: 'demo.admin',
    role: undefined,
    action: 'LOGIN',
    module: undefined,
    recordId: undefined,
    details: undefined,
    ipAddress: undefined,
    previousHash: 'GENESIS',
    timestamp: ts.toISOString(),
  });
  assert.equal(h1, h2);
});

test('AES-256-GCM field encryption encrypts Aadhaar/PAN with blind index and round-trips cleanly', () => {
  const cipher = encryptField('451288901234');
  assert.ok(cipher.startsWith('enc:v1:'));
  assert.notEqual(cipher, '451288901234');
  assert.equal(decryptField(cipher), '451288901234');

  const encData = encryptRecordPII({ Name: 'Aarav', Aadhaar_Number: '451288901234' });
  assert.ok(encData._Aadhaar_Number_hash);
  assert.ok(String(encData.Aadhaar_Number).startsWith('enc:v1:'));

  const dec = decryptRecordPII({ _id: '1', data: encData });
  assert.equal(dec.data.Aadhaar_Number, '451288901234');
  assert.equal(dec.data._Aadhaar_Number_hash, undefined);
});

test('RFC 6238 TOTP generates and verifies valid 6-digit authenticator codes', () => {
  const secret = generateTotpSecret();
  const code = generateTotpCode(secret);
  assert.match(code, /^\d{6}$/);
  assert.equal(verifyTotpCode(secret, code), true);
  assert.equal(verifyTotpCode(secret, '000000' === code ? '111111' : '000000'), false);
});
