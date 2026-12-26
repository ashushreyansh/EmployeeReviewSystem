const mongoose = require("mongoose");

const user = { type: mongoose.Schema.Types.ObjectId, ref: "User" };
const percent = { type: Number, min: 0, max: 100 };

const goalSchema = new mongoose.Schema({
  title: { type: String, maxlength: 200 },
  target: { type: String, maxlength: 500 },
  weight: percent,
  evidence: { type: String, maxlength: 1000 },
  selfScore: percent,
  score: percent,
  // Set when something outside the employee's control stopped the goal
  blocked: Boolean,
  note: { type: String, maxlength: 500 },
});

// One plan for each employee in each quarter
const goalPlanSchema = new mongoose.Schema(
  {
    employee: { ...user, required: true },
    quarter: { type: String, required: true },
    status: {
      type: String,
      enum: ["draft", "submitted", "approved", "scored"],
      default: "draft",
    },
    goals: [goalSchema],
    returnNote: String,
    result: percent,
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

goalPlanSchema.index({ employee: 1, quarter: 1 }, { unique: true });

module.exports = mongoose.model("GoalPlan", goalPlanSchema);