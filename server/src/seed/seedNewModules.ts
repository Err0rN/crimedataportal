import mongoose from 'mongoose';
import { DutyRoster, LeaveRequest, ACR, TransferOrder, Promotion } from '../models/hrms.js';
import { CourtProcess, CourtHearing, ProsecutionSanction } from '../models/court.js';
import { VerificationRequest, NOCRequest, VehicleNOC, Complaint } from '../models/citizen.js';
import { MissingPerson, UnidentifiedBody, StationRegister, Grievance } from '../models/operations.js';
import { StoreItem, PrisonerEscort, RoadAccident, Training, WelfareRequest } from '../models/adminOps.js';

export async function seedNewModules() {
  const today = new Date().toISOString().slice(0, 10);

  if ((await DutyRoster.countDocuments()) === 0) {
    await DutyRoster.insertMany([
      { rosterId: 'RST-2026-001', psId: 'PS-SILVASSA', district: 'DNH', date: today, shift: 'Morning', personnelId: 'DNH-101', personnelName: 'SI R. K. Patel', rank: 'SI', dutyType: 'Patrol', beatNumber: 'Beat-1', assignedBy: 'demo.admin' },
      { rosterId: 'RST-2026-002', psId: 'PS-NANI-DAMAN', district: 'DAMAN', date: today, shift: 'Evening', personnelId: 'DMN-204', personnelName: 'HC B. R. Patel', rank: 'HC', dutyType: 'Nakabandi', beatNumber: 'Beat-3', assignedBy: 'demo.admin' },
      { rosterId: 'RST-2026-003', psId: 'PS-DIU', district: 'DIU', date: today, shift: 'Night', personnelId: 'DIU-302', personnelName: 'PSI M. A. Sheikh', rank: 'PSI', dutyType: 'Station Duty', assignedBy: 'demo.admin' },
    ]);
  }

  if ((await LeaveRequest.countDocuments()) === 0) {
    await LeaveRequest.insertMany([
      { leaveId: 'LV-2026-001', personnelId: 'DNH-101', personnelName: 'SI R. K. Patel', psId: 'PS-SILVASSA', district: 'DNH', leaveType: 'Casual', fromDate: today, toDate: today, totalDays: 1, reason: 'Family function', status: 'Pending' },
      { leaveId: 'LV-2026-002', personnelId: 'DMN-204', personnelName: 'HC B. R. Patel', psId: 'PS-NANI-DAMAN', district: 'DAMAN', leaveType: 'Earned', fromDate: '2026-12-20', toDate: '2026-12-22', totalDays: 3, reason: 'Personal travel', status: 'Approved', approvedBy: 'demo.admin' },
    ]);
  }

  if ((await ACR.countDocuments()) === 0) {
    await ACR.insertMany([
      { acrId: 'ACR-2026-001', personnelId: 'DNH-101', personnelName: 'SI R. K. Patel', psId: 'PS-SILVASSA', district: 'DNH', reportingYear: 2026, selfAssessment: 'Completed 95% investigation targets on time.', selfRating: 9, status: 'Submitted' },
    ]);
  }

  if ((await TransferOrder.countDocuments()) === 0) {
    await TransferOrder.insertMany([
      { orderId: 'TRF-2026-001', personnelId: 'DNH-105', personnelName: 'ASI V. K. Singh', currentPsId: 'PS-SILVASSA', newPsId: 'PS-NANI-DAMAN', transferType: 'Administrative', orderDate: today, effectiveDate: '2026-12-25', status: 'Pending' },
    ]);
  }

  if ((await Promotion.countDocuments()) === 0) {
    await Promotion.insertMany([
      { promotionId: 'PRM-2026-001', personnelId: 'DNH-101', fromRank: 'ASI', toRank: 'SI', promotionType: 'Regular', effectiveDate: '2026-01-15', orderNumber: 'DNH-ORD-2026-12', orderDate: '2026-01-10', approvedBy: 'demo.admin' },
    ]);
  }

  if ((await CourtProcess.countDocuments()) === 0) {
    await CourtProcess.insertMany([
      { processId: 'PRC-2026-001', caseId: '106014652024000101', psId: 'PS-SILVASSA', district: 'DNH', processType: 'Summon', issuedBy: 'JMFC Silvassa', issueDate: '2026-12-01', issuedAgainst: 'Ramesh Kumar', receivedDate: '2026-12-02', status: 'Pending' },
      { processId: 'PRC-2026-002', caseId: '106034642024000104', psId: 'PS-DIU', district: 'DIU', processType: 'Warrant', issuedBy: 'Sessions Court Diu', issueDate: '2026-11-25', issuedAgainst: 'Salim Khan', receivedDate: '2026-11-26', status: 'Served', servedDate: '2026-12-05' },
    ]);
  }

  if ((await CourtHearing.countDocuments()) === 0) {
    await CourtHearing.insertMany([
      { hearingId: 'HRG-2026-001', caseId: '106014652024000101', psId: 'PS-SILVASSA', district: 'DNH', courtName: 'Sessions Court Silvassa', courtCaseNumber: 'CC/45/2024', hearingDate: '2026-12-28', purpose: 'Evidence' },
    ]);
  }

  if ((await ProsecutionSanction.countDocuments()) === 0) {
    await ProsecutionSanction.insertMany([
      { sanctionId: 'SNC-2026-001', caseId: '106014652024000101', psId: 'PS-SILVASSA', district: 'DNH', sanctionType: 'Prosecution', appliedDate: '2026-12-01', authority: 'District Magistrate, DNH', status: 'Pending' },
    ]);
  }

  if ((await VerificationRequest.countDocuments()) === 0) {
    await VerificationRequest.insertMany([
      { requestId: 'VER-2026-001', psId: 'PS-SILVASSA', district: 'DNH', verificationType: 'Tenant', applicantName: 'Suresh Shah', applicantMobile: '9876543210', subjectName: 'Rahul Verma', purpose: 'Residential tenancy', status: 'Submitted' },
      { requestId: 'VER-2026-002', psId: 'PS-NANI-DAMAN', district: 'DAMAN', verificationType: 'Character', applicantName: 'Anita Desai', applicantMobile: '9876543211', subjectName: 'Anita Desai', purpose: 'Employment', status: 'Approved' },
    ]);
  }

  if ((await NOCRequest.countDocuments()) === 0) {
    await NOCRequest.insertMany([
      { nocId: 'NOC-2026-001', psId: 'PS-SILVASSA', district: 'DNH', nocType: 'Event', applicantName: 'Silvassa Cultural Trust', applicantMobile: '9876543212', eventDate: '2026-12-31', eventVenue: 'Amli Ground, Silvassa', status: 'Submitted' },
    ]);
  }

  if ((await VehicleNOC.countDocuments()) === 0) {
    await VehicleNOC.insertMany([
      { nocId: 'VNOC-2026-001', psId: 'PS-NANI-DAMAN', district: 'DAMAN', vehicleNumber: 'DD-03-AB-1234', vehicleType: 'Car', ownerName: 'Kishore Mehta', purpose: 'Transfer', status: 'Submitted' },
    ]);
  }

  if ((await Complaint.countDocuments()) === 0) {
    await Complaint.insertMany([
      { complaintId: 'CMP-2026-001', acknowledgementNumber: 'ACK-2026-DNH01', complainantName: 'Deepak Patel', complainantMobile: '9876543213', complaintText: 'Lost mobile phone near Silvassa bus stand', psId: 'PS-SILVASSA', district: 'DNH', status: 'Submitted' },
    ]);
  }

  if ((await MissingPerson.countDocuments()) === 0) {
    await MissingPerson.insertMany([
      { missingId: 'MP-2026-001', personName: 'Rohan Joshi', age: 24, sex: 'M', lastSeenDate: '2026-12-01', lastSeenPlace: 'Moti Daman Jetty', complainantName: 'Suresh Joshi', complainantMobile: '9876543214', psId: 'PS-MOTI-DAMAN', district: 'DAMAN', status: 'Missing' },
    ]);
  }

  if ((await UnidentifiedBody.countDocuments()) === 0) {
    await UnidentifiedBody.insertMany([
      { bodyId: 'UDB-2026-001', foundDate: '2026-12-03', foundPlace: 'Vanakbara Coast, Diu', approximateAge: 45, sex: 'M', identificationMarks: 'Scar on left forearm', psId: 'PS-VANAKBARA', district: 'DIU', status: 'Unidentified' },
    ]);
  }

  if ((await StationRegister.countDocuments()) === 0) {
    await StationRegister.insertMany([
      { registerId: 'REG-2026-001', psId: 'PS-SILVASSA', district: 'DNH', registerType: 'GD', entryDate: today, entryNumber: 'GD-014', entryData: { summary: 'Morning roll call and beat patrol dispatch' }, createdBy: 'demo.admin' },
      { registerId: 'REG-2026-002', psId: 'PS-SILVASSA', district: 'DNH', registerType: 'Malkhana Register', entryDate: today, entryNumber: 'MLK-009', entryData: { summary: 'Seized mobile phone deposited in Malkhana' }, createdBy: 'demo.admin' },
    ]);
  }

  if ((await Grievance.countDocuments()) === 0) {
    await Grievance.insertMany([
      { grievanceId: 'GRV-2026-001', ticketNumber: 'TKT-2026-001', complainantName: 'Manoj Tiwari', complainantMobile: '9876543215', grievanceType: 'Service Delay', description: 'Delay in tenant verification report', psId: 'PS-NANI-DAMAN', district: 'DAMAN', status: 'Open' },
    ]);
  }

  if ((await StoreItem.countDocuments()) === 0) {
    await StoreItem.insertMany([
      { itemId: 'ITM-2026-001', storeType: 'IT Store', itemName: 'Body-Worn Camera', itemCode: 'BWC-100', quantity: 12, minStockLevel: 5, psId: 'PS-SILVASSA', district: 'DNH' },
      { itemId: 'ITM-2026-002', storeType: 'Transport Store', itemName: 'Patrol Bike Helmet', itemCode: 'PBH-020', quantity: 3, minStockLevel: 5, psId: 'PS-NANI-DAMAN', district: 'DAMAN' },
    ]);
  }

  if ((await PrisonerEscort.countDocuments()) === 0) {
    await PrisonerEscort.insertMany([
      { escortId: 'ESC-2026-001', prisonerName: 'Mahesh Yadav', psId: 'PS-SILVASSA', district: 'DNH', fromLocation: 'Sub Jail Silvassa', toLocation: 'Court', escortDate: today, status: 'Scheduled' },
    ]);
  }

  if ((await RoadAccident.countDocuments()) === 0) {
    await RoadAccident.insertMany([
      { accidentId: 'ACC-2026-001', psId: 'PS-SILVASSA', district: 'DNH', accidentDate: '2026-12-04', accidentPlace: 'Silvassa-Vapi Road, Amli', roadType: 'SH', accidentType: 'Rear-end' },
    ]);
  }

  if ((await Training.countDocuments()) === 0) {
    await Training.insertMany([
      { trainingId: 'TRN-2026-001', trainingName: 'BNSS & Cyber Forensics Workshop', trainingType: 'Specialized', startDate: '2026-12-20', endDate: '2026-12-22', venue: 'Police HQ Silvassa', status: 'Upcoming' },
    ]);
  }

  if ((await WelfareRequest.countDocuments()) === 0) {
    await WelfareRequest.insertMany([
      { requestId: 'WLF-2026-001', personnelId: 'DNH-101', psId: 'PS-SILVASSA', district: 'DNH', welfareType: 'Education', amount: 25000, purpose: 'Children higher education grant', status: 'Pending' },
    ]);
  }

  console.log('Seeded new modules (A1-A12) successfully.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const uri = process.env.MONGODB_URI || 'mongodb+srv://errornadge:1234567890@backend.hfovmm3.mongodb.net/crime_portal_demo';
  mongoose.connect(uri).then(async () => {
    await seedNewModules();
    process.exit(0);
  });
}
