const express = require("express");
const helmet = require("helmet");
const path = require("path");
require("./config/mongoose");
const Router = require("./routes/router");
const summaryRoutes = require("./routes/summaryRoutes");
const goalRoutes = require("./routes/goalRoutes");

const app = express();

app.set("trust proxy", 1);
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// CSP is off for now because the pages use inline scripts
app.use(
  helmet({
    contentSecurityPolicy: false,
    referrerPolicy: { policy: "same-origin" },
  })
);

// Reject POST requests sent from other websites
app.use((req, res, next) => {
  const origin = req.get("origin");
  if (req.method !== "POST" || !origin) return next();
  if (URL.canParse(origin) && new URL(origin).host === req.get("host")) {
    return next();
  }
  res.status(403).send("Cross-site request blocked");
});

// extended: false stops form fields being turned into query objects
app.use(express.urlencoded({ extended: false }));
app.use(express.static(path.join(__dirname, "public")));

// Nobody can be assigned to review themselves
app.post(
  [
    "/admin/add-performance-review-form",
    "/admin/update-performance-review/:id",
  ],
  (req, res, next) => {
    const { employeeId, reviewerId } = req.body || {};
    if (employeeId && employeeId === reviewerId) {
      return res.status(400).send("An employee cannot review themselves.");
    }
    next();
  }
);

app.use("/", Router);
// Uses the session and login that Router sets up
app.use("/", summaryRoutes);
app.use("/", goalRoutes);

module.exports = app;