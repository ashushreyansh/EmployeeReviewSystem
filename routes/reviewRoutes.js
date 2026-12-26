const express = require("express");
const { COMPETENCIES } = require("../config/competencies");
const PerformanceReview = require("../model/performanceReviewModel");
const User = require("../model/userModel");

const reviewRouter = express.Router();
const HR_STATUS = "under HR discussion";
const FLAG_GAP = 1.5;

const ACTIONS = {
  manager: {
    approve: "finalized",
    return: "pending",
    escalate: HR_STATUS,
  },
  hr: {
    approve: "finalized",
    return: "pending",
    exclude: "excluded",
  },
};

const handle = (fn) => (req, res, next) => fn(req, res, next).catch(next);

const isReviewStaff = (req, res, next) => {
  if (req.isAuthenticated() && ACTIONS[req.user.role]) return next();
  res.redirect("/login");
};

// Nobody decides on a review they wrote or received
const isInvolved = (review, user) =>
  review.employee.id === user.id || review.reviewer.id === user.id;

const hasEligibleManager = async (review) =>
  Boolean(
    review.employee.department &&
      (await User.exists({
        role: "manager",
        department: review.employee.department,
        _id: { $nin: [review.employee._id, review.reviewer._id] },
      }))
  );

const canDecide = async (review, user) => {
  if (!review.employee || !review.reviewer || isInvolved(review, user)) {
    return false;
  }
  if (user.role === "manager") {
    return (
      review.status === "completed" &&
      Boolean(user.department) &&
      String(review.employee.department) === String(user.department)
    );
  }
  if (review.status === HR_STATUS) return true;
  // HR also handles reviews that no manager is able to
  return review.status === "completed" && !(await hasEligibleManager(review));
};

// Competencies where this score is far from the other reviewers' average
const unusualScores = async (review) => {
  const others = await PerformanceReview.find({
    _id: { $ne: review._id },
    employee: review.employee._id,
    status: { $in: ["completed", "finalized"] },
  });

  return COMPETENCIES.filter(({ key }) => {
    const scores = others.map((o) => o.ratings?.[key]).filter(Boolean);
    const score = review.ratings?.[key];
    if (!score || scores.length < 2) return false;
    const average = scores.reduce((a, b) => a + b, 0) / scores.length;
    return Math.abs(score - average) >= FLAG_GAP;
  }).map(({ name }) => name);
};

// Submitted reviews are locked, so admins cannot rewrite them
reviewRouter.use(
  "/admin/update-performance-review/:id",
  handle(async (req, res, next) => {
    const review = await PerformanceReview.findById(req.params.id);
    if (review && review.status !== "pending") {
      return res.status(403).send("Submitted reviews cannot be edited.");
    }
    next();
  })
);

reviewRouter.get(
  "/reviews/queue",
  isReviewStaff,
  handle(async (req, res) => {
    const reviews = await PerformanceReview.find({
      status: { $in: ["completed", HR_STATUS] },
    })
      .sort("submittedAt")
      .populate("employee reviewer history.by");

    const queue = [];
    for (const review of reviews) {
      if (await canDecide(review, req.user)) {
        queue.push({ review, flags: await unusualScores(review) });
      }
    }

    res.render("reviewQueue", {
      authenticated: true,
      user: req.user,
      queue,
      competencies: COMPETENCIES,
      actions: Object.keys(ACTIONS[req.user.role]),
    });
  })
);

reviewRouter.post(
  "/reviews/:id/decide",
  isReviewStaff,
  handle(async (req, res) => {
    const review = await PerformanceReview.findById(req.params.id)
      .populate("employee reviewer")
      .catch(() => null);
    if (!review || !(await canDecide(review, req.user))) {
      return res.status(404).send("Review not found");
    }

    const { action } = req.body;
    const note = String(req.body.note || "").trim().slice(0, 1000);
    if (!Object.hasOwn(ACTIONS[req.user.role], action)) {
      return res.status(400).send("Unknown action");
    }
    if (action !== "approve" && !note) {
      req.flash("errorMessage", "Write a reason for that action.");
      return res.redirect("/reviews/queue");
    }

    // Matching on the old status stops two people deciding at once
    await PerformanceReview.updateOne(
      { _id: review._id, status: review.status },
      {
        status: ACTIONS[req.user.role][action],
        returnNote: action === "return" ? note : "",
        $push: { history: { by: req.user._id, action, note } },
      }
    );
    res.redirect("/reviews/queue");
  })
);

module.exports = reviewRouter;