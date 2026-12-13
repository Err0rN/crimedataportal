import mongoose, { Schema } from 'mongoose';

const courtProcessSchema = new Schema(
  {
    processId: { type: String, required: true, unique: true, index: true },
    caseId: { type: String, index: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    processType: {
      type: String,
      enum: ['Summon', 'Warrant', 'Permanent Warrant', 'NBW', 'Search Warrant'],
      required: true,
    },
    issuedBy: { type: String, required: true },
    issueDate: { type: String, required: true },
    issuedAgainst: { type: String, required: true },
    issuedAgainstAddress: { type: String },
    issuedTo: { type: String },
    receivedDate: { type: String, required: true },
    status: {
      type: String,
      enum: ['Received', 'Assigned', 'Served', 'Unserved', 'Returned', 'Pending'],
      default: 'Received',
      index: true,
    },
    servedDate: { type: String },
    servingOfficer: { type: String },
    unservedReason: {
      type: String,
      enum: ['Absconding', 'Address not found', 'Refused', 'Death', 'Other', ''],
    },
    remarks: { type: String },
  },
  { timestamps: true }
);

const courtHearingSchema = new Schema(
  {
    hearingId: { type: String, required: true, unique: true, index: true },
    caseId: { type: String, required: true, index: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    courtName: { type: String, required: true },
    courtCaseNumber: { type: String, required: true },
    hearingDate: { type: String, required: true, index: true },
    hearingTime: { type: String },
    purpose: {
      type: String,
      enum: ['Evidence', 'Arguments', 'Judgment', 'Bail', 'Charge', 'Other'],
      required: true,
    },
    nextHearingDate: { type: String },
    judgeRemarks: { type: String },
    attendanceStatus: { type: String },
  },
  { timestamps: true }
);

const prosecutionSanctionSchema = new Schema(
  {
    sanctionId: { type: String, required: true, unique: true, index: true },
    caseId: { type: String, required: true, index: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    sanctionType: {
      type: String,
      enum: ['Prosecution', 'Detention', 'Appeal'],
      required: true,
    },
    appliedDate: { type: String, required: true },
    authority: { type: String, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Granted', 'Rejected'],
      default: 'Pending',
      index: true,
    },
    grantedDate: { type: String },
    rejectionReason: { type: String },
  },
  { timestamps: true }
);

export const CourtProcess =
  mongoose.models.CourtProcess || mongoose.model('CourtProcess', courtProcessSchema);
export const CourtHearing =
  mongoose.models.CourtHearing || mongoose.model('CourtHearing', courtHearingSchema);
export const ProsecutionSanction =
  mongoose.models.ProsecutionSanction ||
  mongoose.model('ProsecutionSanction', prosecutionSanctionSchema);
