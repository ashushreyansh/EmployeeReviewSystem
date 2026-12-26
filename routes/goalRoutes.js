const express = require("express");
const GoalPlan = require("../model/goalPlanModel");
const goals = require("../controller/goals");

const goalRouter = express.Router();

const handle = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// Admins do not have goals and do not check them
const isStaff = (req, res, next) => {
  if (req.isAuthenticated() && req.user.role !== "admin") return next();
  res.redirect("/login");
};

const back = (req, res, path, message) => {
  if (message) req.flash("errorMessage", message);
  res.redirect(path);
};

const view = (req, data) => ({ authenticated: true, user: req.user, ...data });

goalRouter.get(
  "/goals",
  isStaff,
  handle(async (req, res) => {
    const plans = await GoalPlan.find({ employee: req.user._id }).sort({
      quarter: -1,
    });
    const quarter = goals.currentQuarter();
    if (!plans.some((p) => p.quarter === quarter)) {
      plans.unshift(new GoalPlan({ employee: req.user._id, quarter }));
    }
    res.render(
      "goals",
      view(req, { plans, quarter, rows: goals.MAX_GOALS })
    );
  })
);

// Saves this quarter's draft and, if asked, sends it for approval
goalRouter.post(
  "/goals",
  isStaff,
  handle(async (req, res) => {
    const quarter = goals.currentQuarter();
    const key = { employee: req.user._id, quarter };
    const plan = (await GoalPlan.findOne(key)) || new GoalPlan(key);
    if (plan.status !== "draft") {
      return back(req, res, "/goals", "These goals are locked.");
    }

    plan.goals = goals.readGoals(req.body);
    let error = "";
    if (req.body.action === "submit") {
      error = goals.submitError(plan.goals);
      if (!error) {
        plan.status = "submitted";
        plan.returnNote = "";
        plan.history.push({ by: req.user._id, action: "submitted" });
      }
    }
    await plan.save();
    back(req, res, "/goals", error);
  })
);

goalRouter.post(
  "/goals/:id/report",
  isStaff,
  handle(async (req, res) => {
    const plan = await GoalPlan.findOne({
      _id: req.params.id,
      employee: req.user._id,
      status: "approved",
    }).catch(() => null);
    if (!plan) return res.status(404).send("Goals not found");

    plan.goals.forEach((goal, i) => {
      goal.evidence = goals.text(req.body[`evidence_${i}`], 1000);
      const score = goals.toPercent(req.body[`self_${i}`]);
      goal.selfScore = score ?? undefined;
    });
    await plan.save();
    back(req, res, "/goals");
  })
);

goalRouter.get(
  "/goals/team",
  isStaff,
  handle(async (req, res) => {
    if (!["manager", "hr"].includes(req.user.role)) return res.redirect("/");

    const found = await GoalPlan.find({
      status: { $in: ["submitted", "approved"] },
    }).populate("employee");

    const plans = [];
    for (const plan of found) {
      if (await goals.canManage(req.user, plan.employee)) plans.push(plan);
    }
    res.render("teamGoals", view(req, { plans }));
  })
);

// Marks every goal, or returns a message explaining what is missing
const scorePlan = (plan, body) => {
  const ended = plan.quarter < goals.currentQuarter();
  for (const [i, goal] of plan.goals.entries()) {
    if (!ended && goal.selfScore == null) {
      return "Wait for the employee to report every goal.";
    }
    const blocked = body[`blocked_${i}`] === "on";
    const score = goals.toPercent(body[`score_${i}`]);
    const note = goals.text(body[`note_${i}`], 500);
    if (!blocked && score === null) return "Score every goal from 0 to 100.";
    if ((blocked || score !== goal.selfScore) && !note) {
      return "Give a reason for a blocked goal or a different score.";
    }
    goal.blocked = blocked;
    goal.score = blocked ? undefined : score;
    goal.note = note;
  }
  plan.result = goals.result(plan.goals);
  plan.status = "scored";
  return "";
};

goalRouter.post(
  "/goals/team/:id",
  isStaff,
  handle(async (req, res) => {
    const plan = await GoalPlan.findById(req.params.id)
      .populate("employee")
      .catch(() => null);
    if (!plan || !(await goals.canManage(req.user, plan.employee))) {
      return res.status(404).send("Goals not found");
    }

    const { action } = req.body;
    const reason = goals.text(req.body.reason, 500);
    const fail = (message) => back(req, res, "/goals/team", message);

    if (action === "approve" && plan.status === "submitted") {
      plan.status = "approved";
    } else if (
      action === "return" &&
      ["submitted", "approved"].includes(plan.status) &&
      // Only this quarter's goals can still be edited
      plan.quarter === goals.currentQuarter()
    ) {
      if (!reason) return fail("Write a reason for returning the goals.");
      plan.status = "draft";
      plan.returnNote = reason;
    } else if (action === "score" && plan.status === "approved") {
      const error = scorePlan(plan, req.body);
      if (error) return fail(error);
    } else {
      return res.status(400).send("Action not allowed");
    }

    plan.history.push({ by: req.user._id, action, note: reason });
    await plan.save();
    back(req, res, "/goals/team");
  })
);

module.exports = goalRouter;