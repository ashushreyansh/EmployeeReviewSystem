const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const { ROLES } = require("../config/roles");

const userSchema = new mongoose.Schema({
  username: { type: String, required: true },
  email: { type: String, unique: true, required: true },
  password: { type: String, required: true },
  role: { type: String, required: true, enum: ROLES },
  department: { type: mongoose.Schema.Types.ObjectId, ref: "Department" },
  performanceReviews: [
    { type: mongoose.Schema.Types.ObjectId, ref: "PerformanceReview" },
  ],
});

userSchema.methods.verifyPassword = function (password) {
  return bcrypt.compare(password, this.password);
};

module.exports = mongoose.model("User", userSchema);