import mongoose from 'mongoose'

export const userRoles = Object.freeze({
  STUDENT: 'STUDENT',
  FACULTY: 'FACULTY',
  ADMIN: 'ADMIN',
})

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(userRoles),
      required: true,
      immutable: true,
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
      min: 0,
      select: false,
    },
    loginLockedUntil: {
      type: Date,
      default: null,
      select: false,
    },
    emailVerifiedAt: { type: Date, default: null },
    verificationHash: { type: String, default: null, select: false },
    verificationExpiresAt: { type: Date, default: null, select: false },
    sessionVersion: { type: Number, default: 0 },
    dataWriteVersion: { type: Number, default: 0, select: false },
    suspendedAt: { type: Date, default: null },
    profileImageUrl: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
    strict: 'throw',
    toJSON: {
      transform(_document, result) {
        delete result.sessionVersion
        delete result.dataWriteVersion
        delete result.passwordHash
        delete result.verificationHash
        delete result.verificationExpiresAt
        delete result.__v
        return result
      },
    },
  },
)

const User = mongoose.models.User ?? mongoose.model('User', userSchema)

export default User
