import mongoose, { Schema } from 'mongoose';

const notificationSchema = new Schema(
  {
    notificationId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: [
        'CASE_ASSIGNED',
        'STATUS_CHANGED',
        'CHARGE_SHEET_PENDING',
        'VERIFICATION_ASSIGNED',
        'LEAVE_APPROVED',
        'TRANSFER_ORDER',
        'SUMMONS_RECEIVED',
        'LOW_STOCK',
        'GRIEVANCE_ASSIGNED',
        'MFA_ENABLED',
      ],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    link: { type: String },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

const storeItemSchema = new Schema(
  {
    itemId: { type: String, required: true, unique: true, index: true },
    storeType: {
      type: String,
      enum: ['IT Store', 'Armory', 'Transport Store', 'General Store', 'Uniform Store'],
      required: true,
      index: true,
    },
    itemName: { type: String, required: true },
    itemCode: { type: String, required: true },
    category: { type: String },
    quantity: { type: Number, required: true, min: 0, default: 0 },
    minStockLevel: { type: Number, required: true, min: 0, default: 5 },
    unit: { type: String, default: 'pcs' },
    location: { type: String },
    psId: { type: String, index: true },
    district: { type: String, index: true },
  },
  { timestamps: true }
);

const storeTransactionSchema = new Schema(
  {
    transactionId: { type: String, required: true, unique: true, index: true },
    itemId: { type: String, required: true, index: true },
    transactionType: {
      type: String,
      enum: ['Issue', 'Return', 'Condemnation', 'Purchase'],
      required: true,
    },
    quantity: { type: Number, required: true, min: 1 },
    issuedTo: { type: String },
    issuedBy: { type: String, required: true },
    transactionDate: { type: String, required: true },
    remarks: { type: String },
  },
  { timestamps: true }
);

const prisonerEscortSchema = new Schema(
  {
    escortId: { type: String, required: true, unique: true, index: true },
    prisonerName: { type: String, required: true },
    prisonerId: { type: String },
    caseId: { type: String, index: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    fromLocation: { type: String, required: true },
    toLocation: {
      type: String,
      enum: ['Court', 'Prison', 'Hospital', 'Other'],
      required: true,
    },
    escortDate: { type: String, required: true, index: true },
    escortTime: { type: String },
    escortingOfficers: [{ name: String, buckleNo: String }],
    vehicleNumber: { type: String },
    status: {
      type: String,
      enum: ['Scheduled', 'In Transit', 'Completed', 'Cancelled'],
      default: 'Scheduled',
      index: true,
    },
    remarks: { type: String },
  },
  { timestamps: true }
);

const roadAccidentSchema = new Schema(
  {
    accidentId: { type: String, required: true, unique: true, index: true },
    firNumber: { type: String },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    accidentDate: { type: String, required: true, index: true },
    accidentTime: { type: String },
    accidentPlace: { type: String, required: true },
    roadType: {
      type: String,
      enum: ['NH', 'SH', 'MDR', 'Village Road', 'City Road'],
      required: true,
    },
    accidentType: {
      type: String,
      enum: ['Head-on', 'Rear-end', 'Side-impact', 'Skid', 'Overturn', 'Hit-and-run', 'Other'],
      required: true,
    },
    vehiclesInvolved: [{ vehicleType: String, vehicleNumber: String, driverName: String }],
    casualties: [
      {
        personName: String,
        age: { type: Number, min: 0, max: 120 },
        sex: String,
        injuryType: { type: String, enum: ['Fatal', 'Grievous', 'Simple'] },
        hospitalName: String,
      },
    ],
    weatherCondition: { type: String },
    roadCondition: { type: String },
    causeOfAccident: { type: String },
    ioName: { type: String },
  },
  { timestamps: true }
);

const trainingSchema = new Schema(
  {
    trainingId: { type: String, required: true, unique: true, index: true },
    trainingName: { type: String, required: true },
    trainingType: {
      type: String,
      enum: ['Induction', 'Refresher', 'Specialized', 'Promotion Cadre'],
      required: true,
    },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    venue: { type: String, required: true },
    instructor: { type: String },
    seats: { type: Number, default: 30 },
    enrolledPersonnel: [{ type: String }],
    status: {
      type: String,
      enum: ['Upcoming', 'Ongoing', 'Completed'],
      default: 'Upcoming',
      index: true,
    },
  },
  { timestamps: true }
);

const welfareRequestSchema = new Schema(
  {
    requestId: { type: String, required: true, unique: true, index: true },
    personnelId: { type: String, required: true, index: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    welfareType: {
      type: String,
      enum: ['Medical', 'Education', 'Housing', 'Loan', 'Other'],
      required: true,
    },
    amount: { type: Number, required: true, min: 0 },
    purpose: { type: String, required: true },
    status: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected', 'Disbursed'],
      default: 'Pending',
      index: true,
    },
    approvedBy: { type: String },
    disbursedDate: { type: String },
  },
  { timestamps: true }
);

export const Notification =
  mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
export const StoreItem =
  mongoose.models.StoreItem || mongoose.model('StoreItem', storeItemSchema);
export const StoreTransaction =
  mongoose.models.StoreTransaction || mongoose.model('StoreTransaction', storeTransactionSchema);
export const PrisonerEscort =
  mongoose.models.PrisonerEscort || mongoose.model('PrisonerEscort', prisonerEscortSchema);
export const RoadAccident =
  mongoose.models.RoadAccident || mongoose.model('RoadAccident', roadAccidentSchema);
export const Training =
  mongoose.models.Training || mongoose.model('Training', trainingSchema);
export const WelfareRequest =
  mongoose.models.WelfareRequest || mongoose.model('WelfareRequest', welfareRequestSchema);
