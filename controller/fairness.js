const { COMPETENCIES } = require("../config/competencies");
const PerformanceReview = require("../model/performanceReviewModel");

// Starting thresholds: adjust them after seeing real review cycles
const OUTLIER_GAP = 1.5;
const BIAS_GAP = 1;
const BIAS_PEOPLE = 3;
const LOW_AVERAGE = 2.5;
const PAYBACK_DAYS = 90;
const EXAMPLE_WORDS = 15;

const SUBMITTED = ["completed", "under HR discussion", "finalized"];

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;

const scoresOf = (review) =>
  COMPETENCIES.map(({ key }) => review.ratings?.[key]).filter(Boolean);

const averageOf = (review) => {
  const scores = scoresOf(review);
  return scores.length ? mean(scores) : null;
};

const id = (user) => String(user?._id ?? user);

// Submitted reviews about one person, leaving out self-reviews
const reviewsAbout = async (employee) => {
  const reviews = await PerformanceReview.find({
    employee,
    status: { $in: SUBMITTED },
  });
  return reviews.filter((r) => id(r.reviewer) !== id(r.employee));
};

const outlier = (review, others) =>
  COMPETENCIES.filter(({ key }) => {
    const scores = others.map((o) => o.ratings?.[key]).filter(Boolean);
    const score = review.ratings?.[key];
    if (!score || scores.length < 2) return false;
    return Math.abs(score - mean(scores)) >= OUTLIER_GAP;
  }).map(({ name }) => name);

// True if this low review follows a low review going the other way
const isPayback = async (review) => {
  const average = averageOf(review);
  if (!review.submittedAt || average === null || average > LOW_AVERAGE) {
    return false;
  }
  const since = new Date(review.submittedAt - PAYBACK_DAYS * 86400000);
  const earlier = await PerformanceReview.find({
    employee: review.reviewer._id,
    reviewer: review.employee._id,
    status: { $in: [...SUBMITTED, "excluded"] },
    submittedAt: { $gte: since, $lt: review.submittedAt },
  });
  return earlier.some((r) => (averageOf(r) ?? 5) <= LOW_AVERAGE);
};

// How far this reviewer usually is from others rating the same people
const reviewerBias = async (reviewer) => {
  const written = await PerformanceReview.find({
    reviewer,
    status: { $in: SUBMITTED },
  });
  const gaps = new Map();

  for (const review of written) {
    const own = averageOf(review);
    const others = (await reviewsAbout(review.employee))
      .filter((r) => id(r.reviewer) !== id(reviewer))
      .map(averageOf)
      .filter((value) => value !== null);
    if (own === null || others.length < 2) continue;
    gaps.set(id(review.employee), own - mean(others));
  }

  return gaps.size < BIAS_PEOPLE ? 0 : mean([...gaps.values()]);
};

// How much weight the scores for one person can carry
const confidence = (reviews) => {
  const byReviewer = new Map();
  for (const review of reviews) {
    const average = averageOf(review);
    if (average !== null) byReviewer.set(id(review.reviewer), average);
  }
  const values = [...byReviewer.values()];
  if (values.length < 4) return "Low";

  const average = mean(values);
  const spread = Math.sqrt(mean(values.map((v) => (v - average) ** 2)));
  return values.length >= 6 && spread <= 0.7 ? "High" : "Medium";
};

// Reasons for a second look. Nothing here changes a score.
const checkReview = async (review) => {
  const all = await reviewsAbout(review.employee._id);
  const others = all.filter((r) => r.id !== review.id);
  const flags = [];

  const unusual = outlier(review, others);
  if (unusual.length > 0) {
    flags.push(`Differs a lot from other reviewers: ${unusual.join(", ")}`);
  }
  if (await isPayback(review)) {
    flags.push("Possible payback: this person recently rated the reviewer low");
  }
  const bias = await reviewerBias(review.reviewer._id);
  if (Math.abs(bias) >= BIAS_GAP) {
    const kind = bias < 0 ? "lower" : "higher";
    flags.push(`This reviewer usually rates ${kind} than others`);
  }
  const words = String(review.feedback || "").split(/\s+/).filter(Boolean);
  if (scoresOf(review).some((s) => s <= 2) && words.length < EXAMPLE_WORDS) {
    flags.push("Low rating with very little evidence");
  }

  return { flags, confidence: confidence(all) };
};

module.exports = { checkReview, confidence };