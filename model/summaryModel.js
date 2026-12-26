const mongoose = require("mongoose");

const user = { type: mongoose.Schema.Types.ObjectId, ref: "User" };

// A published snapshot; later reviews do not change it
const summarySchema = new mongoose.Schema(
  {
    employee: { ...user, required: true },
    publishedBy: { ...user, required: true },
    remarks: { type: String, required: true, maxlength: 3000 },
    competencies: [
      {
        _id: false,
        key: String,
        name: String,
        average: Number,
        low: Number,
        high: Number,
      },
    ],
    reviews: [
      { type: mongoose.Schema.Types.ObjectId, ref: "PerformanceReview" },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Summary", summarySchema);