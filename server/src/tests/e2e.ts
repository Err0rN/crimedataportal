import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import xlsx from 'xlsx';
import { generateTotpCode } from '../services/crypto.js';

const BASE = process.env.API_BASE || 'http://127.0.0.1:4000/api/v1';

async function req(p: string, init: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body && !(init.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${BASE}${p}`, { ...init, headers });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, ok: res.ok, json, headers: res.headers };
}

async function login(username: string, password: string, totpSecret?: string) {
  const r1 = await req('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  assert.equal(r1.status, 200, `Login failed for ${username}: ${JSON.stringify(r1.json)}`);
  if (totpSecret) {
    assert.equal(r1.json.mfaRequired, true);
    const code = generateTotpCode(totpSecret);
    const r2 = await req('/auth/mfa', {
      method: 'POST',
      body: JSON.stringify({ challenge: r1.json.challenge, code }),
    });
    assert.equal(r2.status, 200);
    return r2.json.accessToken as string;
  }
  return r1.json.accessToken as string;
}

async function main() {
  console.log('1. Health check...');
  const h = await req('/health');
  assert.equal(h.status, 200);

  console.log('2. Auth & MFA + Failed Login...');
  const bad = await req('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'demo.sho', password: 'WrongPassword123' }),
  });
  assert.equal(bad.status, 401);

  const adminToken = await login('demo.admin', 'DemoAccess2026!', 'KRSXG5CTMVRXEZLU');
  const spToken = await login('demo.sp', 'DemoAccess2026!');
  const shoToken = await login('demo.sho', 'DemoAccess2026!');
  const ioToken = await login('demo.io', 'DemoAccess2026!');
  const entryToken = await login('demo.entry', 'DemoAccess2026!');
  const auditToken = await login('demo.audit', 'DemoAccess2026!');

  console.log('3. RBAC & Jurisdiction isolation...');
  const ioCases = await req('/records/fir-case-registration', {}, ioToken);
  assert.equal(ioCases.status, 200);
  assert.equal(ioCases.json.total, 2, 'IO should see exactly 2 assigned cases');

  const shoCases = await req('/records/fir-case-registration', {}, shoToken);
  assert.equal(shoCases.status, 200);
  assert.ok(shoCases.json.items.every((c: any) => c.jurisdiction.ps === 'PS-001'));

  const auditDenied = await req('/audit', {}, shoToken);
  assert.equal(auditDenied.status, 403, 'SHO must be denied audit log access');

  const entryExportDenied = await req('/export/fir-case-registration', {}, entryToken);
  assert.equal(entryExportDenied.status, 403, 'DATA_ENTRY must be denied export');

  const auditWriteDenied = await req(
    '/records/fir-case-registration',
    { method: 'POST', body: JSON.stringify({ data: {} }) },
    auditToken
  );
  assert.equal(auditWriteDenied.status, 403, 'AUDITOR must be denied write');

  console.log('4. Case CRUD, Validation, Verify & Delete...');
  const invalidFir = await req(
    '/records/fir-case-registration',
    {
      method: 'POST',
      body: JSON.stringify({
        data: { FIR_Number: '123', Police_Station: 'PS-001', FIR_Year: 2026 },
      }),
    },
    shoToken
  );
  assert.equal(invalidFir.status, 422);

  const created = await req(
    '/records/fir-case-registration',
    {
      method: 'POST',
      body: JSON.stringify({
        data: {
          FIR_Number: '100010001202600088',
          Case_Category: 'FIR',
          District: 'DIST-01',
          Police_Station: 'PS-001',
          FIR_Year: 2026,
          FIR_Serial_No: 88,
          Date_of_FIR: '2026-12-01',
          Time_of_FIR: '12:15',
          Date_Time_Received_at_PS: '2026-12-01T12:00',
          Type_of_Information: 'Written',
          Occurrence_Date_From: '2026-12-01',
          Place_of_Occurrence_Address: 'E2E Test Plaza',
          Acts_Sections: [{ Act_Code: 'BNS', Section_Code: '303' }],
          FIR_Contents: 'E2E test case creation',
          Action_Taken: 'Registered & investigation taken up',
          IO_Name: 'Inspector Mira Rao',
          Case_Status: 'Registered',
          FIR_Read_Over_Confirmed: true,
          Free_Copy_Given: true,
        },
      }),
    },
    shoToken
  );
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const caseId = created.json.item._id;

  const verified = await req(
    `/records/fir-case-registration/${caseId}/verify`,
    { method: 'POST' },
    shoToken
  );
  assert.equal(verified.status, 200);
  assert.ok(verified.json.item.verifiedAt);

  // State machine check: Registered -> Closed -> Court (rejected) -> Reopened (allowed)
  const closed = await req(
    `/records/fir-case-registration/${caseId}`,
    { method: 'PUT', body: JSON.stringify({ data: { Case_Status: 'Closed' } }) },
    shoToken
  );
  assert.equal(closed.status, 200);
  const badTransition = await req(
    `/records/fir-case-registration/${caseId}`,
    { method: 'PUT', body: JSON.stringify({ data: { Case_Status: 'Court' } }) },
    shoToken
  );
  assert.equal(badTransition.status, 422, 'Closed -> Court must be blocked by state machine');
  const reopened = await req(
    `/records/fir-case-registration/${caseId}`,
    { method: 'PUT', body: JSON.stringify({ data: { Case_Status: 'Reopened' } }) },
    shoToken
  );
  assert.equal(reopened.status, 200);

  console.log('5. Excel Import (template -> upload -> validate -> re-validate -> error report -> commit)...');
  const tpl = await fetch(`${BASE}/import/template/fir-case-registration`, {
    headers: { Authorization: `Bearer ${shoToken}` },
  });
  assert.equal(tpl.status, 200);

  const samplePath = path.resolve(process.cwd(), '../samples/demo-mixed-validation.xlsx');
  const fd = new FormData();
  fd.append('file', new Blob([fs.readFileSync(samplePath)]), 'demo-mixed-validation.xlsx');
  const up = await req('/import/upload', { method: 'POST', body: fd }, shoToken);
  assert.equal(up.status, 201, JSON.stringify(up.json));
  const batchId = up.json.batchId;

  const mapping = { 'FIR Case Registration': 'fir-case-registration' };
  const val1 = await req(
    '/import/validate',
    { method: 'POST', body: JSON.stringify({ batchId, mapping }) },
    shoToken
  );
  assert.equal(val1.status, 200);
  assert.equal(val1.json.summary.rowCount, 3);
  assert.equal(val1.json.summary.validCount, 1);
  assert.equal(val1.json.duplicates.length, 1);

  // Re-validate same batch to confirm rawSheets fix
  const val2 = await req(
    '/import/validate',
    { method: 'POST', body: JSON.stringify({ batchId, mapping }) },
    shoToken
  );
  assert.equal(val2.status, 200, 'Re-validation on staged rawSheets must succeed');

  const errXlsx = await fetch(`${BASE}/import/error-report/${batchId}`, {
    headers: { Authorization: `Bearer ${shoToken}` },
  });
  assert.equal(errXlsx.status, 200);

  const committed = await req(
    '/import/commit',
    { method: 'POST', body: JSON.stringify({ batchId, approveDuplicates: [] }) },
    shoToken
  );
  assert.equal(committed.status, 200);
  assert.equal(committed.json.committed, 1);

  const rolledBack = await req(`/import/rollback/${batchId}`, { method: 'POST' }, shoToken);
  assert.equal(rolledBack.status, 200);
  assert.equal(rolledBack.json.rolledBack, 1);

  console.log('6. Export, PII-Masked Search, Global Search, Dashboard, Reports & Audit Verify...');
  const shoComp = await req('/records/complainant-informant?search=451288901234', {}, shoToken);
  assert.equal(shoComp.status, 200);
  assert.ok(shoComp.json.items.length >= 1, 'Blind-index Aadhaar search must still find encrypted record');
  assert.ok(String(shoComp.json.items[0].data.Aadhaar_Number).includes('•'), 'SHO API view must mask Aadhaar');
  const expSho = await req('/export/complainant-informant?format=csv', {}, shoToken);
  assert.equal(expSho.status, 200);
  assert.ok(String(expSho.json).includes('••••'), 'SHO export should mask PII');

  const expSp = await req('/export/complainant-informant?format=csv', {}, spToken);
  assert.equal(expSp.status, 200);
  assert.ok(String(expSp.json).includes('451288901234'), 'District SP export should unmask PII');

  const gSearch = await req('/search/global?q=Aarav&phonetic=true', {}, adminToken);
  assert.equal(gSearch.status, 200);
  assert.ok(gSearch.json.items.length >= 1);

  const dash = await req('/dashboard/summary', {}, adminToken);
  assert.equal(dash.status, 200);
  assert.ok(dash.json.totalCases >= 7);
  assert.ok((dash.json.drilldown?.districts?.length || 0) >= 2);

  const dashDrill = await req('/dashboard/summary?district=DIST-01&ps=PS-001', {}, adminToken);
  assert.equal(dashDrill.status, 200);
  assert.ok(dashDrill.json.totalCases <= dash.json.totalCases);

  console.log('7. 500-row messy Excel validation benchmark...');
  const wb500 = xlsx.utils.book_new();
  const rows500 = Array.from({ length: 500 }, (_, i) => ({
    'FIR No': `1000100012026${String(200 + i).padStart(5, '0')}`,
    'District Code': 'DIST-01',
    PS: 'PS-001',
    FIR_Year: 2026,
    FIR_Serial_No: 200 + i,
    Case_Category: 'FIR',
    'Date of FIR': i % 2 === 0 ? '15-11-2026' : '2026-11-15',
    Time_of_FIR: '10:30',
    Date_Time_Received_at_PS: '2026-11-15T10:15',
    Type_of_Information: 'Written',
    Occurrence_Date_From: '2026-11-15',
    Place_of_Occurrence_Address: `Demo Sector ${i}`,
    Act_Code: 'BNS',
    Section_Code: '303',
    FIR_Contents: `Synthetic bulk row ${i}`,
    Action_Taken: 'Registered & investigation taken up',
    IO_Name: 'Inspector Mira Rao',
    Case_Status: 'Registered',
    FIR_Read_Over_Confirmed: true,
    Free_Copy_Given: true,
  }));
  xlsx.utils.book_append_sheet(wb500, xlsx.utils.json_to_sheet(rows500), 'FIR Case Registration');
  const buf500 = xlsx.write(wb500, { type: 'buffer', bookType: 'xlsx' });
  const fd500 = new FormData();
  fd500.append('file', new Blob([buf500]), 'bulk-500.xlsx');
  const up500 = await req('/import/upload', { method: 'POST', body: fd500 }, shoToken);
  assert.equal(up500.status, 201);
  const val500 = await req(
    '/import/validate',
    { method: 'POST', body: JSON.stringify({ batchId: up500.json.batchId, mapping }) },
    shoToken
  );
  assert.equal(val500.status, 200);
  assert.equal(val500.json.summary.rowCount, 500);
  assert.equal(val500.json.summary.validCount, 500);

  const rep = await req('/reports/io-performance', {}, adminToken);
  assert.equal(rep.status, 200);
  assert.ok(rep.json.rows.length >= 1);

  const verifyAudit = await req('/audit/verify', { method: 'POST' }, adminToken);
  assert.equal(verifyAudit.status, 200);
  assert.equal(verifyAudit.json.valid, true, 'SHA-256 audit hash chain must verify intact!');

  // Cleanup test records so seeded DB stays clean
  await req(`/records/fir-case-registration/${caseId}`, { method: 'DELETE' }, shoToken);

  console.log('ALL E2E INTEGRATION CHECKS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
