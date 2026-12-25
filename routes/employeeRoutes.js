const express = require("express");
const employeeController = require("../controller/employeeController");
const { readReview } = require("../controller/reviewForm");
const { COMPETENCIES } = require("../config/competencies");
const PerformanceReview = require("../model/performanceReviewModel");

const employeeRouter = express.Router();

const isEmployee = (req, res, next) => {
  // Managers and HR also write reviews, so only admins are excluded
  if (req.isAuthenticated() && req.user.role !== "admin") return next();
  res.redirect("/login");
};

// Matches only a pending review assigned to the logged-in user
const ownPendingReview = (req) => ({
  _id: req.params.reviewId,
  reviewer: req.user._id,
  status: "pending",
});

employeeRouter.get("/employee", isEmployee, async (req, res, next) => {
  try {
    const performanceReviews = await employeeController.getPerformanceReviews(
      req.user._id
    );
    res.render("employeeDashboard", {
      authenticated: true,
      user: req.user,
      performanceReviews,
    });
  } catch (error) {
    next(error);
  }
});

const findOwnReview = (req) =>
  PerformanceReview.findOne(ownPendingReview(req)).populate(
    "employee",
    "username"
  );

const showForm = (req, res, review, error = "", values = {}) =>
  res.render("feedbackForm", {
    authenticated: true,
    user: req.user,
    review,
    competencies: COMPETENCIES,
    error,
    values,
  });

employeeRouter.get(
  "/employee/feedback-form/:reviewId",
  isEmployee,
  async (req, res, next) => {
    try {
      const review = await findOwnReview(req);
      if (!review || !review.employee) {
        return res.status(404).send("Review not found");
      }
      showForm(req, res, review);
    } catch (error) {
      next(error);
    }
  }
);

employeeRouter.post(
  "/submit-feedback/:reviewId",
  isEmployee,
  async (req, res, next) => {
    try {
      const review = await findOwnReview(req);
      if (!review || !review.employee) {
        return res.status(404).send("Review not found");
      }

      const { ratings, feedback, error } = readReview(req.body);
      if (error) {
        res.status(400);
        return showForm(req, res, review, error, req.body);
      }

      review.ratings = ratings;
      review.feedback = feedback;
      review.status = "completed";
      review.submittedAt = new Date();
      await review.save();
      res.redirect("/employee");
    } catch (error) {
      next(error);
    }
  }
);

module.exports = employeeRouter;