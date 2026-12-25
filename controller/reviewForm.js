const { COMPETENCIES } = require("../config/competencies");

const MIN_EXAMPLE = 20;

// Turns the submitted form into ratings and feedback, or an error message
const readReview = (body) => {
  const ratings = {};
  let hasLowScore = false;

  for (const { key, name } of COMPETENCIES) {
    const value = body[`rating_${key}`];
    if (value === "na") continue;
    if (!["1", "2", "3", "4", "5"].includes(value)) {
      return { error: `Choose a rating for ${name}.` };
    }
    ratings[key] = Number(value);
    if (ratings[key] <= 2) hasLowScore = true;
  }

  const feedback = String(body.feedback || "").trim();

  if (Object.keys(ratings).length === 0) {
    return { error: "Rate at least one competency." };
  }
  if (hasLowScore && feedback.length < MIN_EXAMPLE) {
    return { error: "A rating of 1 or 2 needs a written example." };
  }
  if (feedback.length > 2000) {
    return { error: "Keep the remarks under 2000 characters." };
  }
  return { ratings, feedback };
};

module.exports = { readReview };