const User = require("../model/userModel");

const MAX_GOALS = 5;
const MIN_GOALS = 3;

const currentQuarter = (date = new Date()) =>
  `${date.getFullYear()}-Q${Math.floor(date.getMonth() / 3) + 1}`;

const text = (value, limit) => String(value || "").trim().slice(0, limit);

// Returns a whole number from 0 to 100, or null
const toPercent = (value) => {
  const number = Number(value);
  const valid = String(value ?? "").trim() !== "" && Number.isInteger(number);
  return valid && number >= 0 && number <= 100 ? number : null;
};

// Reads the filled rows of the goal form
const readGoals = (body) => {
  const goals = [];
  for (let i = 0; i < MAX_GOALS; i++) {
    const title = text(body[`title_${i}`], 200);
    const target = text(body[`target_${i}`], 500);
    const weight = toPercent(body[`weight_${i}`]);
    if (title || target || weight !== null) {
      goals.push({ title, target, weight: weight ?? 0 });
    }
  }
  return goals;
};

const submitError = (goals) => {
  if (goals.length < MIN_GOALS) return `Add at least ${MIN_GOALS} goals.`;
  if (goals.some((g) => !g.title || !g.target || !g.weight)) {
    return "Every goal needs a title, a target and a weight.";
  }
  const total = goals.reduce((sum, g) => sum + g.weight, 0);
  return total === 100 ? "" : `Weights must add up to 100, not ${total}.`;
};

// Weighted average of the goals that were not blocked
const result = (goals) => {
  const counted = goals.filter((g) => !g.blocked);
  const weight = counted.reduce((sum, g) => sum + g.weight, 0);
  if (weight === 0) return undefined;
  const total = counted.reduce((sum, g) => sum + g.score * g.weight, 0);
  return Math.round(total / weight);
};

// The department's manager checks goals; HR does if there is none
const canManage = async (manager, employee) => {
  if (!employee || employee.role === "admin") return false;
  if (manager.id === employee.id) return false;
  if (manager.role === "manager") {
    return (
      Boolean(manager.department) &&
      String(manager.department) === String(employee.department)
    );
  }
  if (manager.role !== "hr") return false;
  return !(
    employee.department &&
    (await User.exists({
      role: "manager",
      department: employee.department,
      _id: { $ne: employee._id },
    }))
  );
};

module.exports = {
  MAX_GOALS,
  currentQuarter,
  text,
  toPercent,
  readGoals,
  submitError,
  result,
  canManage,
};