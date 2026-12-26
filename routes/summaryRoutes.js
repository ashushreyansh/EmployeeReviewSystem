const express = require("express");
const {
  recentReviews,
  scores,
  copiesReview,
  MINIMUM,
} = require("../controller/summary");
const Summary = require("../model/summaryModel");
const User = require("../model/userModel");

const summaryRouter = express.Router();

const handle = (fn) => (req, res, next) => fn(req, res, next).catch(next);

const isLoggedIn = (req, res, next) => {
  if (req.isAuthenticated()) return next();
  res.redirect("/login");
};

const view = (req, data) => ({ authenticated: true, user: req.user, ...data });

// The department's manager writes the summary; HR does if there is none
const canSummarise = async (author, employee) => {
  if (author.id === employee.id || employee.role === "admin") return false;
  if (author.role === "manager") {
    return (
      Boolean(author.department) &&
      String(author.department) === String(employee.department)
    );
  }
  if (author.role !== "hr") return false;
  return !(
    employee.department &&
    (await User.exists({
      role: "manager",
      department: employee.department,
      _id: { $ne: employee._id },
    }))
  );
};

// Explains whether a new summary can be published yet
const progress = async (employee) => {
  const reviews = await recentReviews(employee._id);
  const last = await Summary.findOne({ employee: employee._id }).sort({
    createdAt: -1,
  });
  const used = new Set(last?.reviews.map(String));
  const fresh = reviews.filter((review) => !used.has(review.id)).length;
  return { reviews, fresh, ready: fresh >= MINIMUM };
};

// Loads the employee and checks that the user may summarise them
const loadEmployee = handle(async (req, res, next) => {
  const employee = await User.findById(req.params.id).catch(() => null);
  if (!employee || !(await canSummarise(req.user, employee))) {
    return res.status(404).send("Employee not found");
  }
  req.employee = employee;
  next();
});

summaryRouter.get(
  "/summaries",
  isLoggedIn,
  handle(async (req, res) => {
    if (!["manager", "hr"].includes(req.user.role)) return res.redirect("/");

    const people = [];
    for (const employee of await User.find().sort("username")) {
      if (!(await canSummarise(req.user, employee))) continue;
      const { reviews, fresh, ready } = await progress(employee);
      people.push({ employee, total: reviews.length, fresh, ready });
    }
    res.render("summaryList", view(req, { people, minimum: MINIMUM }));
  })
);

const showForm = async (req, res, error = "", remarks = "") => {
  const { reviews, ready } = await progress(req.employee);
  if (!ready) return res.redirect("/summaries");
  res.render(
    "summaryForm",
    view(req, {
      employee: req.employee,
      reviews,
      competencies: scores(reviews),
      error,
      remarks,
    })
  );
};

summaryRouter.get(
  "/summaries/:id",
  isLoggedIn,
  loadEmployee,
  handle((req, res) => showForm(req, res))
);

summaryRouter.post(
  "/summaries/:id",
  isLoggedIn,
  loadEmployee,
  handle(async (req, res) => {
    const { reviews, ready } = await progress(req.employee);
    if (!ready) return res.status(409).send("Not enough new reviews yet.");

    const remarks = String(req.body.remarks || "").trim();
    let error = "";
    if (!remarks || remarks.length > 3000) {
      error = "Write remarks of up to 3000 characters.";
    } else if (copiesReview(remarks, reviews)) {
      error = "Use your own words. Part of this copies a review.";
    }
    if (error) {
      res.status(400);
      return showForm(req, res, error, remarks);
    }

    await Summary.create({
      employee: req.employee._id,
      publishedBy: req.user._id,
      remarks,
      competencies: scores(reviews),
      reviews: reviews.map((review) => review._id),
    });
    res.redirect("/summaries");
  })
);

summaryRouter.get(
  "/my-results",
  isLoggedIn,
  handle(async (req, res) => {
    // Only published summaries are read here, never individual reviews
    const summaries = await Summary.find({ employee: req.user._id })
      .sort({ createdAt: 1 })
      .select("remarks competencies createdAt")
      .lean();
    res.render("myResults", view(req, { summaries }));
  })
);

module.exports = summaryRouter;