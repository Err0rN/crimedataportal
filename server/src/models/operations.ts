import mongoose, { Schema } from 'mongoose';

const missingPersonSchema = new Schema(
  {
    missingId: { type: String, required: true, unique: true, index: true },
    personName: { type: String, required: true, index: true },
    alias: { type: String },
    age: { type: Number, min: 0, max: 120, required: true },
    sex: { type: String, enum: ['M', 'F', 'O'], required: true },
    dateOfBirth: { type: String },
    fatherName: { type: String },
    address: { type: String },
    mobile: { type: String },
    aadhaar: { type: String }, // encrypted
    lastSeenDate: { type: String, required: true },
    lastSeenPlace: { type: String, required: true },
    lastSeenWearing: { type: String },
    physicalDescription: { type: String },
    identificationMarks: { type: String },
    photoUrl: { type: String },
    complainantName: { type: String, required: true },
    complainantMobile: { type: String, required: true },
    complainantRelation: { type: String },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    status: {
      type: String,
      enum: ['Missing', 'Found', 'Dead', 'Traced', 'Untraced'],
      default: 'Missing',
      index: true,
    },
    foundDate: { type: String },
    foundPlace: { type: String },
    foundCondition: { type: String },
  },
  { timestamps: true }
);

const unidentifiedBodySchema = new Schema(
  {
    bodyId: { type: String, required: true, unique: true, index: true },
    foundDate: { type: String, required: true },
    foundTime: { type: String },
    foundPlace: { type: String, required: true },
    bodyCondition: { type: String },
    approximateAge: { type: Number, min: 0, max: 120 },
    sex: { type: String, enum: ['M', 'F', 'O'], required: true },
    height: { type: String },
    build: { type: String },
    complexion: { type: String },
    clothesDescription: { type: String },
    belongingsDescription: { type: String },
    identificationMarks: { type: String },
    photoUrl: { type: String },
    postMortemDone: { type: Boolean, default: false },
    postMortemReportUrl: { type: String },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    status: {
      type: String,
      enum: ['Unidentified', 'Identified', 'Claimed', 'Disposed'],
      default: 'Unidentified',
      index: true,
    },
    identifiedPersonName: { type: String },
    identifiedBy: { type: String },
  },
  { timestamps: true }
);

const stationRegisterSchema = new Schema(
  {
    registerId: { type: String, required: true, unique: true, index: true },
    psId: { type: String, required: true, index: true },
    district: { type: String, index: true },
    registerType: {
      type: String,
      enum: [
        'GD',
        'DOR',
        'Station House Report',
        'Malkhana Register',
        'Stolen Property Register',
        'Arrest Register',
        'Bail Bond Register',
        'Process Register',
        'Absconder Register',
        'Missing Person Register',
        'UDB Register',
        'Firearm Register',
        'Kit Inspection Register',
        'Orderly Room Register',
        'Welfare Register',
        'Departmental Proceedings Register',
        'Vehicle Register',
        'Armory Register',
      ],
      required: true,
      index: true,
    },
    entryDate: { type: String, required: true, index: true },
    entryNumber: { type: String, required: true },
    entryData: { type: Schema.Types.Mixed, default: {} },
    createdBy: { type: String, required: true },
  },
  { timestamps: true }
);

const grievanceSchema = new Schema(
  {
    grievanceId: { type: String, required: true, unique: true, index: true },
    ticketNumber: { type: String, required: true, unique: true, index: true },
    complainantName: { type: String, required: true },
    complainantMobile: { type: String, required: true },
    complainantEmail: { type: String },
    grievanceType: {
      type: String,
      enum: ['Service Delay', 'Misbehavior', 'Corruption', 'Property Issue', 'Other'],
      required: true,
    },
    description: { type: String, required: true },
    psId: { type: String, index: true },
    district: { type: String, index: true },
    status: {
      type: String,
      enum: ['Open', 'In Progress', 'Resolved', 'Escalated', 'Closed'],
      default: 'Open',
      index: true,
    },
    assignedTo: { type: String },
    resolution: { type: String },
    resolvedAt: { type: Date },
    satisfactionRating: { type: Number, min: 1, max: 5 },
  },
  { timestamps: true }
);

export const MissingPerson =
  mongoose.models.MissingPerson || mongoose.model('MissingPerson', missingPersonSchema);
export const UnidentifiedBody =
  mongoose.models.UnidentifiedBody || mongoose.model('UnidentifiedBody', unidentifiedBodySchema);
export const StationRegister =
  mongoose.models.StationRegister || mongoose.model('StationRegister', stationRegisterSchema);
export const Grievance =
  mongoose.models.Grievance || mongoose.model('Grievance', grievanceSchema);
