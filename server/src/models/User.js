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
      required() { return !this.googleSubject },
      select: false,
    },
    googleSubject: {
      type: String,
      unique: true,
      sparse: true,
      immutable: true,
      maxlength: 255,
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
        delete result.googleSubject
        delete result.passwordHash
        delete result.__v
        return result
      },
    },
  },
)

const User = mongoose.models.User ?? mongoose.model('User', userSchema)

export default User
