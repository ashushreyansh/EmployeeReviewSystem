const { COMPETENCIES } = require("../config/competencies");
const PerformanceReview = require("../model/performanceReviewModel");

const WINDOW = 20;
const MINIMUM = 4;
const COPIED_WORDS = 6;

const recentReviews = (employeeId) =>
  PerformanceReview.find({ employee: employeeId, status: "finalized" })
    .sort({ submittedAt: -1 })
    .limit(WINDOW);

// A score is shown only when enough reviewers rated that competency
const scores = (reviews) =>
  COMPETENCIES.flatMap(({ key, name }) => {
    const values = reviews.map((r) => r.ratings?.[key]).filter(Boolean);
    if (values.length < MINIMUM) return [];
    const total = values.reduce((a, b) => a + b, 0);
    return {
      key,
      name,
      average: Math.round((total / values.length) * 10) / 10,
      low: Math.min(...values),
      high: Math.max(...values),
    };
  });

const words = (text) =>
  String(text || "")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];

// True if the remarks repeat a run of words from any review
const copiesReview = (remarks, reviews) => {
  const text = ` ${words(remarks).join(" ")} `;
  return reviews.some((review) => {
    const source = words(review.feedback);
    return source.some(
      (_, i) =>
        i + COPIED_WORDS <= source.length &&
        text.includes(` ${source.slice(i, i + COPIED_WORDS).join(" ")} `)
    );
  });
};

module.exports = { recentReviews, scores, copiesReview, MINIMUM };