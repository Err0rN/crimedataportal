import mongoose, { Schema } from 'mongoose';

const dutyRosterSchema = new Schema(
  {
    rosterId: { type: String, required: true, unique: true, index: true },
    psId: { type: String, required: true, index: true },
    district: { type: String, index: true },
    date: { type: String, required: true, index: true },
    shift: {
      type: String,
      enum: ['Morning', 'Evening', 'Night', 'General'],
      required: true,
    },
    personnelId: { type: String, required: true, index: true },
    personnelName: { type: String, required: true },
    rank: { type: String },
    dutyType: {
      type: String,
      enum: [
        'Patrol',
        'Nakabandi',
        'Sentry',
        'Escort',
        'Court Duty',
        'VIP Duty',
        'Station Duty',
        'Other',
      ],
      required: true,
    },
    beatNumber: { type: String },
    vehicleNumber: { type: String },
    remarks: { type: String },
    assignedBy: { type: String, required: true },
  },
  { timestamps: true }
);

const leaveRequestSchema = new Schema(
  {
    leaveId: { type: String, required: true, unique: true, index: true },
    personnelId: { type: String, required: true, index: true },
    personnelName: { type: String, required: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    leaveType: {
      type: String,
      enum: ['Casual', 'Earned', 'Medical', 'Maternity', 'Paternity', 'Special', 'LWP'],
      required: true,
    },
    fromDate: { type: String, required: true },
    toDate: { type: String, required: true },
    totalDays: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected', 'Cancelled'],
      default: 'Pending',
      index: true,
    },
    approvedBy: { type: String },
    approvedAt: { type: Date },
    rejectionReason: { type: String },
    attachmentUrl: { type: String },
  },
  { timestamps: true }
);

const leaveBalanceSchema = new Schema(
  {
    personnelId: { type: String, required: true, index: true },
    leaveType: {
      type: String,
      enum: ['Casual', 'Earned', 'Medical', 'Maternity', 'Paternity', 'Special', 'LWP'],
      required: true,
    },
    total: { type: Number, required: true, default: 12 },
    used: { type: Number, required: true, default: 0 },
    remaining: { type: Number, required: true, default: 12 },
    year: { type: Number, required: true },
  },
  { timestamps: true }
);
leaveBalanceSchema.index({ personnelId: 1, leaveType: 1, year: 1 }, { unique: true });

const acrSchema = new Schema(
  {
    acrId: { type: String, required: true, unique: true, index: true },
    personnelId: { type: String, required: true, index: true },
    personnelName: { type: String, required: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    reportingYear: { type: Number, required: true },
    selfAssessment: { type: String, required: true },
    selfRating: { type: Number, min: 1, max: 10 },
    reportingOfficerRemarks: { type: String },
    reportingOfficerRating: { type: Number, min: 1, max: 10 },
    reviewingOfficerRemarks: { type: String },
    reviewingOfficerRating: { type: Number, min: 1, max: 10 },
    overallGrade: {
      type: String,
      enum: ['Outstanding', 'Very Good', 'Good', 'Average', 'Below Average'],
    },
    status: {
      type: String,
      enum: ['Draft', 'Submitted', 'Reviewed', 'Finalized'],
      default: 'Draft',
      index: true,
    },
  },
  { timestamps: true }
);

const transferOrderSchema = new Schema(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    personnelId: { type: String, required: true, index: true },
    personnelName: { type: String, required: true },
    currentPsId: { type: String, required: true },
    newPsId: { type: String, required: true },
    currentDistrict: { type: String },
    newDistrict: { type: String },
    transferType: {
      type: String,
      enum: ['Administrative', 'Request', 'Promotion', 'Punishment'],
      required: true,
    },
    orderDate: { type: String, required: true },
    effectiveDate: { type: String, required: true },
    reason: { type: String },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Relieved', 'Joined'],
      default: 'Pending',
      index: true,
    },
    approvedBy: { type: String },
  },
  { timestamps: true }
);

const promotionSchema = new Schema(
  {
    promotionId: { type: String, required: true, unique: true, index: true },
    personnelId: { type: String, required: true, index: true },
    fromRank: { type: String, required: true },
    toRank: { type: String, required: true },
    promotionType: {
      type: String,
      enum: ['Regular', 'Out-of-turn', 'Ad-hoc'],
      required: true,
    },
    effectiveDate: { type: String, required: true },
    orderNumber: { type: String, required: true },
    orderDate: { type: String, required: true },
    approvedBy: { type: String, required: true },
  },
  { timestamps: true }
);

export const DutyRoster =
  mongoose.models.DutyRoster || mongoose.model('DutyRoster', dutyRosterSchema);
export const LeaveRequest =
  mongoose.models.LeaveRequest || mongoose.model('LeaveRequest', leaveRequestSchema);
export const LeaveBalance =
  mongoose.models.LeaveBalance || mongoose.model('LeaveBalance', leaveBalanceSchema);
export const ACR = mongoose.models.ACR || mongoose.model('ACR', acrSchema);
export const TransferOrder =
  mongoose.models.TransferOrder || mongoose.model('TransferOrder', transferOrderSchema);
export const Promotion =
  mongoose.models.Promotion || mongoose.model('Promotion', promotionSchema);
