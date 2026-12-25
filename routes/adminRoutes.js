const express = require("express");
const bcrypt = require("bcrypt");
const User = require("../model/userModel");
const PerformanceReview = require("../model/performanceReviewModel");

const adminRouter = express.Router();
const ROLES = ["admin", "employee"];

const isAdmin = (req, res, next) => {
  if (req.isAuthenticated() && req.user.role === "admin") return next();
  res.redirect("/login");
};

// Passes errors from async routes to Express
const handle = (fn) => (req, res, next) => fn(req, res, next).catch(next);

const view = (req, data = {}) => ({
  authenticated: true,
  user: req.user,
  ...data,
});

adminRouter.get("/admin", isAdmin, (req, res) => {
  res.render("adminPage", view(req));
});

adminRouter.get(
  "/admin/employees",
  isAdmin,
  handle(async (req, res) => {
    const employees = await User.find({});
    res.render("employeePage", view(req, { employees }));
  })
);

adminRouter.post(
  "/admin/add-employee",
  isAdmin,
  handle(async (req, res) => {
    const { employeeName, employeeEmail, employeeRole, employeePassword } =
      req.body;

    const fail = (message) => {
      req.flash("errorMessage", message);
      res.redirect("/admin/employees");
    };

    if (!employeePassword || employeePassword.length < 8) {
      return fail("Password must be at least 8 characters.");
    }
    if (!ROLES.includes(employeeRole)) return fail("Invalid role.");
    if (await User.findOne({ email: employeeEmail })) {
      return fail("Employee with this email already exists.");
    }

    await User.create({
      username: employeeName,
      email: employeeEmail,
      password: await bcrypt.hash(employeePassword, 10),
      role: employeeRole,
    });
    res.redirect("/admin/employees");
  })
);

adminRouter.post(
  "/admin/remove-employee/:id",
  isAdmin,
  handle(async (req, res) => {
    const { id } = req.params;

    if (id === req.user.id) {
      return res.status(400).json({ message: "You can't remove yourself." });
    }

    const removed = await User.findByIdAndDelete(id);
    if (!removed) {
      return res.status(404).json({ message: "Employee not found" });
    }

    await PerformanceReview.deleteMany({
      $or: [{ employee: id }, { reviewer: id }],
    });
    res.json({ success: true });
  })
);

adminRouter.get(
  "/admin/update-employee/:id",
  isAdmin,
  handle(async (req, res) => {
    const employee = await User.findById(req.params.id);
    if (!employee) return res.status(404).send("Employee not found");
    res.render("updateEmployeePage", view(req, { employee }));
  })
);

adminRouter.post(
  "/admin/update-employee/:id",
  isAdmin,
  handle(async (req, res) => {
    const { updatedEmployeeName, updatedEmployeeEmail, updatedEmployeeRole } =
      req.body;

    const employee = await User.findById(req.params.id);
    if (!employee) return res.status(404).send("Employee not found");

    const taken = await User.findOne({
      email: updatedEmployeeEmail,
      _id: { $ne: employee._id },
    });
    if (taken) {
      req.flash("errorMessage", "That email is already in use.");
      return res.redirect("/admin/employees");
    }

    employee.username = updatedEmployeeName;
    employee.email = updatedEmployeeEmail;
    // Admins can't change their own role
    if (employee.id !== req.user.id && ROLES.includes(updatedEmployeeRole)) {
      employee.role = updatedEmployeeRole;
    }
    await employee.save();
    res.redirect("/admin/employees");
  })
);

adminRouter.get(
  "/admin/performance-reviews",
  isAdmin,
  handle(async (req, res) => {
    const reviews = await PerformanceReview.find({}).populate(
      "employee reviewer"
    );
    // Skip reviews left over from previously deleted users
    const performanceReviews = reviews.filter((r) => r.employee && r.reviewer);
    res.render(
      "adminPerformanceReviews",
      view(req, { performanceReviews })
    );
  })
);

adminRouter.get(
  "/admin/add-performance-review-form",
  isAdmin,
  handle(async (req, res) => {
    const employeesAndReviewers = await User.find({});
    res.render(
      "addPerformanceReviewForm",
      view(req, { employeesAndReviewers })
    );
  })
);

adminRouter.post(
  "/admin/add-performance-review-form",
  isAdmin,
  handle(async (req, res) => {
    const { employeeId, reviewerId, status } = req.body;
    await PerformanceReview.create({
      employee: employeeId,
      reviewer: reviewerId,
      status,
    });
    res.redirect("/admin/performance-reviews");
  })
);

adminRouter.get(
  "/admin/update-performance-review/:id",
  isAdmin,
  handle(async (req, res) => {
    const performanceReview = await PerformanceReview.findById(
      req.params.id
    ).populate("employee reviewer");
    if (!performanceReview) return res.status(404).send("Review not found");
    res.render(
      "updatePerformanceReviewForm",
      view(req, { performanceReview })
    );
  })
);

adminRouter.post(
  "/admin/update-performance-review/:id",
  isAdmin,
  handle(async (req, res) => {
    const { employeeId, reviewerId, feedback, status } = req.body;
    const review = await PerformanceReview.findByIdAndUpdate(
      req.params.id,
      { employee: employeeId, reviewer: reviewerId, feedback, status },
      { runValidators: true }
    );
    if (!review) return res.status(404).send("Review not found");
    res.redirect("/admin/performance-reviews");
  })
);

module.exports = adminRouter;