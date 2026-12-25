const mongoose = require("mongoose");
const { COMPETENCIES } = require("../config/competencies");

// One optional 1-5 score per competency; a missing score means "not observed"
const ratings = Object.fromEntries(
  COMPETENCIES.map(({ key }) => [key, { type: Number, min: 1, max: 5 }])
);

const performanceReviewSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    reviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    ratings,
    feedback: { type: String, maxlength: 2000 },
    status: {
      type: String,
      enum: ["pending", "completed"],
      default: "pending",
    },
    submittedAt: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model("PerformanceReview", performanceReviewSchema);