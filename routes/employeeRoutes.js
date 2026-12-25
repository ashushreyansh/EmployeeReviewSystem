const express = require("express");
const employeeController = require("../controller/employeeController");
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

employeeRouter.get(
  "/employee/feedback-form/:reviewId",
  isEmployee,
  async (req, res) => {
    try {
      const review = await PerformanceReview.findOne(ownPendingReview(req))
        .populate("employee", "username")
        .populate("reviewer", "username");

      if (!review) return res.status(404).send("Review not found");

      res.render("feedbackForm", {
        authenticated: true,
        user: req.user,
        review,
      });
    } catch (error) {
      console.error(error);
      res.redirect("/employee");
    }
  }
);

employeeRouter.post(
  "/submit-feedback/:reviewId",
  isEmployee,
  async (req, res) => {
    try {
      const review = await PerformanceReview.findOneAndUpdate(
        ownPendingReview(req),
        { feedback: req.body.feedback, status: "completed" }
      );

      if (!review) return res.status(404).send("Review not found");

      res.redirect("/employee");
    } catch (error) {
      console.error("Error updating feedback:", error);
      res.status(500).send("Internal Server Error");
    }
  }
);

module.exports = employeeRouter;