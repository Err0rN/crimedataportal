import fs from 'node:fs';
import path from 'node:path';
import xlsx from 'xlsx';

const outDir = path.resolve(process.cwd(), '..', 'samples');
fs.mkdirSync(outDir, { recursive: true });

// 1. Valid Multi-Sheet Workbook (FIR + Accused + Property)
const wbMulti = xlsx.utils.book_new();
const firRows = [
  {
    Case_ID: 'IMP-CASE-101',
    FIR_Number: '100010001202600091',
    Case_Category: 'FIR',
    District: 'DIST-01',
    Police_Station: 'PS-001',
    FIR_Year: 2026,
    FIR_Serial_No: 91,
    Date_of_FIR: '2026-11-25',
    Time_of_FIR: '11:30',
    Date_Time_Received_at_PS: '2026-11-25T11:15',
    Type_of_Information: 'Written',
    Occurrence_Date_From: '2026-11-25',
    Place_of_Occurrence_Address: '18 Riverbend Commercial Arcade',
    Act_Code: 'BNS',
    Section_Code: '303',
    FIR_Contents: 'Synthetic import test: fictional bicycle reported missing from stand.',
    Total_Property_Value: 18500,
    Action_Taken: 'Registered & investigation taken up',
    IO_Name: 'Inspector Mira Rao',
    IO_Rank: 'Inspector',
    Case_Status: 'Registered',
    FIR_Read_Over_Confirmed: true,
    Free_Copy_Given: true,
  },
];
const accusedRows = [
  {
    Case_ID: 'IMP-CASE-101',
    Accused_Type: 'Not ChargeSheeted (Suspect)',
    Name: 'Sagar Kadam',
    Father_Husband_Name: 'Prakash Kadam',
    Age: 27,
    Sex: 'M',
    Nationality: 'Indian',
    Mobile_Number: '9820112233',
    Address: '11 North Colony, Riverbend',
    Status_of_Accused: 'Not Arrested',
  },
];
const propRows = [
  {
    Case_ID: 'IMP-CASE-101',
    Property_Status: 'Stolen',
    Property_Type: 'Vehicle',
    Property_Description: 'Synthetic mountain bicycle (demo)',
    Estimated_Value: 18500,
  },
];
xlsx.utils.book_append_sheet(wbMulti, xlsx.utils.json_to_sheet(firRows), 'FIR Case Registration');
xlsx.utils.book_append_sheet(wbMulti, xlsx.utils.json_to_sheet(accusedRows), 'Accused Suspect Management');
xlsx.utils.book_append_sheet(wbMulti, xlsx.utils.json_to_sheet(propRows), 'Property Muddemal Management');
xlsx.writeFile(wbMulti, path.join(outDir, 'demo-multi-sheet-workbook.xlsx'));

// 2. Partial Failure / Validation Testing Workbook (1 valid, 2 invalid, 1 duplicate)
const wbMixed = xlsx.utils.book_new();
const mixedRows = [
  {
    FIR_Number: '100010001202600092',
    Case_Category: 'FIR',
    District: 'DIST-01',
    Police_Station: 'PS-001',
    FIR_Year: 2026,
    FIR_Serial_No: 92,
    Date_of_FIR: '2026-11-26',
    Time_of_FIR: '09:15',
    Date_Time_Received_at_PS: '2026-11-26T09:00',
    Type_of_Information: 'Oral',
    Occurrence_Date_From: '2026-11-26',
    Place_of_Occurrence_Address: 'North Market Gate',
    Act_Code: 'BNS',
    Section_Code: '318',
    FIR_Contents: 'Valid synthetic row in mixed workbook.',
    Action_Taken: 'Registered & investigation taken up',
    IO_Name: 'SI Kabir Verma',
    Case_Status: 'Registered',
    FIR_Read_Over_Confirmed: true,
    Free_Copy_Given: true,
  },
  {
    FIR_Number: '12345', // Invalid 18-digit format
    Case_Category: 'FIR',
    District: 'DIST-01',
    Police_Station: 'PS-999', // Invalid PS master
    FIR_Year: 2026,
    FIR_Serial_No: 93,
    Date_of_FIR: '2026-11-26',
    Time_of_FIR: '25:99', // Invalid HH:MM
    Date_Time_Received_at_PS: '2026-11-26T09:00',
    Type_of_Information: 'Written',
    Occurrence_Date_From: '2026-11-28', // After FIR date
    Place_of_Occurrence_Address: 'Invalid Test Row',
    Act_Code: 'BNS',
    Section_Code: '9999', // Invalid section for BNS
    FIR_Contents: 'Row intentionally invalid to exercise validation error report.',
    Action_Taken: 'Transferred', // Missing Transfer_PS_Name
    Case_Status: 'Registered',
    FIR_Read_Over_Confirmed: true,
    Free_Copy_Given: true,
  },
  {
    FIR_Number: '100010001202600001', // Duplicate of seeded DEMO-CASE-001
    Case_Category: 'FIR',
    District: 'DIST-01',
    Police_Station: 'PS-001',
    FIR_Year: 2026,
    FIR_Serial_No: 1,
    Date_of_FIR: '2026-11-12',
    Time_of_FIR: '10:35',
    Date_Time_Received_at_PS: '2026-11-12T10:20',
    Type_of_Information: 'Written',
    Occurrence_Date_From: '2026-11-11',
    Place_of_Occurrence_Address: 'Sample Market, Riverbend',
    Act_Code: 'BNS',
    Section_Code: '303',
    FIR_Contents: 'Duplicate FIR row for manual review testing.',
    Delay_Reason: 'Complainant arrived next morning',
    Action_Taken: 'Registered & investigation taken up',
    IO_Name: 'Inspector Mira Rao',
    Case_Status: 'Under Investigation',
    FIR_Read_Over_Confirmed: true,
    Free_Copy_Given: true,
  },
];
xlsx.utils.book_append_sheet(wbMixed, xlsx.utils.json_to_sheet(mixedRows), 'FIR Case Registration');
xlsx.writeFile(wbMixed, path.join(outDir, 'demo-mixed-validation.xlsx'));

// 3. UTF-8 CSV with Hindi + English text (testing SRS Unicode requirement)
const csvSheet = xlsx.utils.json_to_sheet([
  {
    Case_ID: 'DEMO-CASE-001',
    Name: 'रमेश कुमार (Ramesh Kumar)',
    Father_Husband_Name: 'महेश कुमार',
    Age: 38,
    Sex: 'M',
    Mobile_Number: '9876501234',
    Address: '12 सदर बाज़ार, रिवरबेंड',
    Witness_Type: 'Eye Witness',
    Statement_Recorded: true,
    Statement_Date: '2026-11-14',
  },
]);
const csvContent = '\uFEFF' + xlsx.utils.sheet_to_csv(csvSheet);
fs.writeFileSync(path.join(outDir, 'demo-witness-unicode.csv'), csvContent, 'utf8');

// 4. DNHDD 10-FIR Research-Based Import Workbook (multi-sheet)
const wbDnhdd = xlsx.utils.book_new();
const dnhddCases = [
  {
    Case_ID: 'XLS-DNHDD-101',
    FIR_Number: '106014652024000201',
    Case_Category: 'FIR',
    District: 'Dadra and Nagar Haveli',
    Police_Station: 'Silvassa Police Station',
    FIR_Year: 2024,
    FIR_Serial_No: 201,
    Date_of_FIR: '15-03-2024',
    Time_of_FIR: '09:30',
    Date_Time_Received_at_PS: '2024-03-15T09:15',
    Type_of_Information: 'Written',
    Occurrence_Date_From: '14-03-2024',
    Place_of_Occurrence_Address: 'H.No. 12, Amli, Silvassa',
    Act_Code: 'BNS',
    Section_Code: '103(1)',
    FIR_Contents: 'Sample import FIR #1: Murder case at Silvassa',
    Action_Taken: 'Registered & investigation taken up',
    IO_Name: 'SI R. K. Patel',
    IO_Rank: 'Sub-Inspector',
    Case_Status: 'ChargeSheeted',
    FIR_Read_Over_Confirmed: true,
    Free_Copy_Given: true,
  },
  {
    Case_ID: 'XLS-DNHDD-102',
    FIR_Number: '106024632024000202',
    Case_Category: 'FIR',
    District: 'Daman',
    Police_Station: 'Coastal Police Station Kadaiya',
    FIR_Year: 2024,
    FIR_Serial_No: 202,
    Date_of_FIR: '20-05-2024',
    Time_of_FIR: '11:45',
    Date_Time_Received_at_PS: '2024-05-20T11:30',
    Type_of_Information: 'Written',
    Occurrence_Date_From: '19-05-2024',
    Place_of_Occurrence_Address: 'Kadaiya, Nani Daman',
    Act_Code: 'POCSO',
    Section_Code: '4',
    FIR_Contents: 'Sample import FIR #2: POCSO complaint at Coastal PS Kadaiya',
    Action_Taken: 'Registered & investigation taken up',
    IO_Name: 'SI P. J. Desai',
    IO_Rank: 'Sub-Inspector',
    Case_Status: 'Under Investigation',
    FIR_Read_Over_Confirmed: true,
    Free_Copy_Given: true,
  },
  {
    Case_ID: 'XLS-DNHDD-103',
    FIR_Number: '106034642024000204',
    Case_Category: 'FIR',
    District: 'Diu',
    Police_Station: 'Diu Police Station',
    FIR_Year: 2024,
    FIR_Serial_No: 204,
    Date_of_FIR: '05-09-2024',
    Time_of_FIR: '13:15',
    Date_Time_Received_at_PS: '2024-09-05T13:00',
    Type_of_Information: 'Written',
    Occurrence_Date_From: '04-09-2024',
    Place_of_Occurrence_Address: 'Fort Road, Diu',
    Act_Code: 'BNS',
    Section_Code: '309(1)',
    FIR_Contents: 'Sample import FIR #4: Robbery near Fort Road, Diu',
    Total_Property_Value: 25000,
    Action_Taken: 'Registered & investigation taken up',
    IO_Name: 'PSI M. A. Sheikh',
    IO_Rank: 'Sub-Inspector',
    Case_Status: 'ChargeSheeted',
    FIR_Read_Over_Confirmed: true,
    Free_Copy_Given: true,
  },
];
const dnhddComplainants = [
  {
    Case_ID: 'XLS-DNHDD-101',
    Name: 'Suresh Kumar',
    Father_Husband_Name: 'Harish Kumar',
    Age: 42,
    Sex: 'M',
    Nationality: 'Indian',
    Mobile_Number: '9876500011',
    Address_Line1: 'H.No. 12, Amli, Silvassa',
    Village_Town_City: 'Silvassa',
    District_Address: 'Dadra and Nagar Haveli',
    State_Address: 'Dadra and Nagar Haveli and Daman and Diu',
    Signature_Thumb_Impression: true,
  },
];
const dnhddVictims = [
  {
    Case_ID: 'XLS-DNHDD-102',
    Name: '[नाबालिग का नाम गोपनीय]',
    Age: 16,
    Sex: 'F',
    Is_POCSO_Victim: true,
  },
];
const dnhddProperties = [
  {
    Case_ID: 'XLS-DNHDD-103',
    Property_Status: 'Recovered',
    Property_Type: 'Cash',
    Property_Description: '₹15,000 नकद और एक मोबाइल फोन',
    Estimated_Value: 25000,
    Seizure_Date: '06-09-2024',
    Seizing_Officer_Name: 'PSI M. A. Sheikh',
    Recovery_Date: '06-09-2024',
  },
];
xlsx.utils.book_append_sheet(wbDnhdd, xlsx.utils.json_to_sheet(dnhddCases), 'FIR Case Registration');
xlsx.utils.book_append_sheet(wbDnhdd, xlsx.utils.json_to_sheet(dnhddComplainants), 'Complainant Informant');
xlsx.utils.book_append_sheet(wbDnhdd, xlsx.utils.json_to_sheet(dnhddVictims), 'Victim Management');
xlsx.utils.book_append_sheet(wbDnhdd, xlsx.utils.json_to_sheet(dnhddProperties), 'Property Muddemal Management');
xlsx.writeFile(wbDnhdd, path.join(outDir, 'dnhdd-sample-import.xlsx'));

console.log('Generated sample import workbooks in samples/');
