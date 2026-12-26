const mongoose = require("mongoose");
const { COMPETENCIES } = require("../config/competencies");

// One optional 1-5 score per competency; a missing score means "not observed"
const ratings = Object.fromEntries(
  COMPETENCIES.map(({ key }) => [key, { type: Number, min: 1, max: 5 }])
);

// "completed" means submitted and waiting for a decision
const STATUSES = [
  "pending",
  "completed",
  "under HR discussion",
  "finalized",
  "excluded",
];

const user = { type: mongoose.Schema.Types.ObjectId, ref: "User" };

const performanceReviewSchema = new mongoose.Schema(
  {
    employee: { ...user, required: true },
    reviewer: { ...user, required: true },
    ratings,
    feedback: { type: String, maxlength: 2000 },
    status: { type: String, enum: STATUSES, default: "pending" },
    submittedAt: Date,
    // Shown to the reviewer when a review is returned
    returnNote: String,
    // Who decided what, and why
    history: [
      {
        by: user,
        action: String,
        note: String,
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model("PerformanceReview", performanceReviewSchema);