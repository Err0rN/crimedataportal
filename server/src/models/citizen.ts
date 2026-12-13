import mongoose, { Schema } from 'mongoose';

const verificationRequestSchema = new Schema(
  {
    requestId: { type: String, required: true, unique: true, index: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    verificationType: {
      type: String,
      enum: ['Tenant', 'Servant', 'Character', 'Passport', 'Employment', 'Senior Citizen'],
      required: true,
    },
    applicantName: { type: String, required: true },
    applicantMobile: { type: String, required: true },
    applicantEmail: { type: String },
    applicantAddress: { type: String },
    subjectName: { type: String, required: true },
    subjectAddress: { type: String },
    subjectAadhaar: { type: String }, // encrypted
    subjectMobile: { type: String },
    landlordName: { type: String },
    landlordAddress: { type: String },
    purpose: { type: String },
    status: {
      type: String,
      enum: ['Submitted', 'Assigned', 'Enquiry in Progress', 'Report Submitted', 'Approved', 'Rejected'],
      default: 'Submitted',
      index: true,
    },
    assignedTo: { type: String },
    enquiryReport: { type: String },
    recommendation: { type: String, enum: ['Positive', 'Negative', ''] },
  },
  { timestamps: true }
);

const nocRequestSchema = new Schema(
  {
    nocId: { type: String, required: true, unique: true, index: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    nocType: {
      type: String,
      enum: ['Procession', 'Event', 'Protest', 'Loudspeaker', 'Performance', 'Other'],
      required: true,
    },
    applicantName: { type: String, required: true },
    applicantMobile: { type: String, required: true },
    organizationName: { type: String },
    eventDate: { type: String, required: true },
    eventTime: { type: String },
    eventVenue: { type: String, required: true },
    expectedCrowd: { type: Number },
    purpose: { type: String },
    status: {
      type: String,
      enum: ['Submitted', 'Under Review', 'Approved', 'Rejected'],
      default: 'Submitted',
      index: true,
    },
    approvedBy: { type: String },
    rejectionReason: { type: String },
    validFrom: { type: String },
    validTill: { type: String },
  },
  { timestamps: true }
);

const vehicleNocSchema = new Schema(
  {
    nocId: { type: String, required: true, unique: true, index: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    vehicleNumber: { type: String, required: true, index: true },
    vehicleType: { type: String, required: true },
    ownerName: { type: String, required: true },
    ownerAddress: { type: String },
    purpose: {
      type: String,
      enum: ['Sale', 'Transfer', 'Inter-state movement'],
      required: true,
    },
    status: {
      type: String,
      enum: ['Submitted', 'Issued', 'Rejected'],
      default: 'Submitted',
      index: true,
    },
    vahanVerified: { type: Boolean, default: false },
    issuedBy: { type: String },
    issuedDate: { type: String },
    validTill: { type: String },
  },
  { timestamps: true }
);

const complaintSchema = new Schema(
  {
    complaintId: { type: String, required: true, unique: true, index: true },
    acknowledgementNumber: { type: String, required: true, unique: true, index: true },
    complainantName: { type: String, required: true },
    complainantMobile: { type: String, required: true },
    complainantEmail: { type: String },
    complaintText: { type: String, required: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    status: {
      type: String,
      enum: ['Submitted', 'Acknowledged', 'Under Enquiry', 'Converted to FIR', 'Closed'],
      default: 'Submitted',
      index: true,
    },
    acknowledgedAt: { type: Date },
    firNumber: { type: String },
    closedReason: { type: String },
  },
  { timestamps: true }
);

export const VerificationRequest =
  mongoose.models.VerificationRequest ||
  mongoose.model('VerificationRequest', verificationRequestSchema);
export const NOCRequest =
  mongoose.models.NOCRequest || mongoose.model('NOCRequest', nocRequestSchema);
export const VehicleNOC =
  mongoose.models.VehicleNOC || mongoose.model('VehicleNOC', vehicleNocSchema);
export const Complaint =
  mongoose.models.Complaint || mongoose.model('Complaint', complaintSchema);
