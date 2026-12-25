const crypto = require("crypto");
const mongoose = require("mongoose");
const { ROLES } = require("../config/roles");

const inviteSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true },
  role: { type: String, required: true, enum: ROLES },
  department: { type: mongoose.Schema.Types.ObjectId, ref: "Department" },
  codeHash: { type: String, required: true, unique: true },
  // MongoDB deletes the invite after this time
  expiresAt: { type: Date, required: true, expires: 0 },
});

// Only the hash is stored, so a database leak does not reveal usable codes
inviteSchema.statics.hash = (code) =>
  crypto.createHash("sha256").update(code).digest("hex");

module.exports = mongoose.model("Invite", inviteSchema);