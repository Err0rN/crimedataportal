import mongoose, { Schema } from 'mongoose';
import { randomUUID } from 'node:crypto';

const userSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      required: true,
      enum: [
        'SUPER_ADMIN',
        'STATE_OFFICER',
        'RANGE_DIG',
        'DISTRICT_SP',
        'SDPO',
        'SHO',
        'IO',
        'DATA_ENTRY',
        'AUDITOR',
      ],
    },
    jurisdiction: {
      state: String,
      range: String,
      district: String,
      subdivision: String,
      ps: String,
      assignedCases: [String],
    },
    mfaEnabled: { type: Boolean, default: false },
    mfaSecret: { type: String },
    isActive: { type: Boolean, default: true },
    lastLogin: Date,
  },
  { timestamps: true }
);

const roleSchema = new Schema(
  {
    roleName: { type: String, required: true, unique: true },
    label: { type: String, required: true },
    permissions: [{ type: String }],
    scopeLevel: {
      type: String,
      enum: ['STATE', 'RANGE', 'DISTRICT', 'SUBDIVISION', 'PS', 'ASSIGNED', 'DEFINED'],
      required: true,
    },
    description: String,
  },
  { timestamps: true }
);

const recordSchema = new Schema(
  {
    _id: { type: String, default: () => randomUUID() },
    module: { type: String, required: true, index: true },
    data: { type: Schema.Types.Mixed, default: {} },
    jurisdiction: {
      state: String,
      range: String,
      district: String,
      subdivision: String,
      ps: String,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedAt: Date,
    deleteReason: String,
    verifiedAt: Date,
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, strict: true }
);

recordSchema.index(
  { module: 1, 'data.FIR_Number': 1, 'data.Police_Station': 1, 'data.FIR_Year': 1 },
  {
    unique: true,
    partialFilterExpression: {
      module: 'fir-case-registration',
      deletedAt: { $exists: false },
    },
  }
);
recordSchema.index({ module: 1, 'data.Police_Station': 1, 'data.FIR_Year': 1 });
recordSchema.index({ module: 1, 'data.Date_of_FIR': 1 });
recordSchema.index({ module: 1, 'data.Case_ID': 1 });
recordSchema.index({ module: 1, 'data.Aadhaar_Number': 1 }, { sparse: true });
recordSchema.index({ module: 1, 'data.Mobile_Number': 1 }, { sparse: true });
recordSchema.index({
  module: 1,
  'data.Name': 'text',
  'data.Name_with_Aliases': 'text',
  'data.FIR_Number': 'text',
  'data.FIR_Contents': 'text',
  'data.History_Sheet_No': 'text',
  'data.Place_of_Occurrence_Address': 'text',
  'data.Property_Description': 'text',
  'data.Subject': 'text',
});

const auditSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    username: String,
    role: String,
    action: { type: String, required: true },
    module: String,
    recordId: String,
    details: Schema.Types.Mixed,
    ipAddress: String,
    timestamp: { type: Date, default: Date.now },
    previousHash: { type: String, required: true },
    hash: { type: String, required: true },
  },
  { versionKey: false, capped: { size: 52428800, max: 100000 } }
);
auditSchema.index({ timestamp: -1, userId: 1, action: 1 });
auditSchema.pre(['updateOne', 'findOneAndUpdate', 'updateMany'], function () {
  throw new Error('AuditLog is append-only and cannot be modified');
});

const masterSchema = new Schema(
  {
    type: { type: String, required: true, index: true },
    code: { type: String, required: true },
    name: { type: String, required: true },
    parentCode: String,
    details: Schema.Types.Mixed,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);
masterSchema.index({ type: 1, code: 1, parentCode: 1 }, { unique: true });

const querySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    module: { type: String, required: true },
    filters: Schema.Types.Mixed,
  },
  { timestamps: true }
);

const importSchema = new Schema(
  {
    batchId: { type: String, index: true },
    filename: String,
    owner: { type: Schema.Types.ObjectId, ref: 'User' },
    module: String,
    status: { type: String, default: 'uploaded' },
    mapping: Schema.Types.Mixed,
    columnMapping: Schema.Types.Mixed,
    rawSheets: [Schema.Types.Mixed],
    rows: [Schema.Types.Mixed],
    errors: [Schema.Types.Mixed],
    committedRecordIds: [String],
    summary: Schema.Types.Mixed,
  },
  { timestamps: true, suppressReservedKeysWarning: true }
);

export const User = mongoose.models.User || mongoose.model('User', userSchema);
export const Role = mongoose.models.Role || mongoose.model('Role', roleSchema);
export const Record = mongoose.models.Record || mongoose.model('Record', recordSchema);
export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditSchema);
export const Master = mongoose.models.Master || mongoose.model('Master', masterSchema);
export const SavedQuery = mongoose.models.SavedQuery || mongoose.model('SavedQuery', querySchema);
export const ImportBatch = mongoose.models.ImportBatch || mongoose.model('ImportBatch', importSchema);
