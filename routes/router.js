const express = require("express");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const flash = require("connect-flash");
const { rateLimit } = require("express-rate-limit");
const passport = require("../config/passportStrategy");
const userController = require("../controller/userController");
const adminRoutes = require("./adminRoutes");
const employeeRoutes = require("./employeeRoutes");
const accountRoutes = require("./accountRoutes");
const departmentRoutes = require("./departmentRoutes");
const reviewRoutes = require("./reviewRoutes");

const Router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: "Too many attempts. Try again in 15 minutes.",
});

Router.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: process.env.MONGODB_URI }),
    cookie: {
      maxAge: 24 * 60 * 60 * 1000,
      httpOnly: true,
      sameSite: "lax",
      secure: "auto",
    },
  })
);
Router.use(passport.initialize());
Router.use(passport.session());
Router.use(flash());

Router.use((req, res, next) => {
  res.locals.errorMessage = req.flash("errorMessage");
  next();
});

Router.get("/", (req, res) => {
  if (req.isAuthenticated()) {
    if (req.user.role === "admin") return res.redirect("/admin");
    return res.redirect("/employee");
  }
  res.redirect("/login");
});

// Comes before adminRoutes so that its edit lock applies first
Router.use("/", reviewRoutes);
Router.use("/", adminRoutes);
Router.use("/", employeeRoutes);
Router.use("/", accountRoutes);
Router.use("/", departmentRoutes);

Router.get("/login", (req, res) => {
  res.render("loginPage", {
    message: req.flash("error"),
    authenticated: req.isAuthenticated(),
  });
});

Router.get("/signup", (req, res) => {
  res.render("signupPage", { errorMessage: "" });
});

Router.post("/signup", authLimiter, userController.Signup);

Router.post(
  "/login",
  authLimiter,
  passport.authenticate("local", {
    successRedirect: "/",
    failureRedirect: "/login",
    failureFlash: true,
  })
);

Router.get("/logout", (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    res.redirect("/login");
  });
});

module.exports = Router;