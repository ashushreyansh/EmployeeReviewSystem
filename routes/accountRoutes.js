const express = require("express");
const bcrypt = require("bcrypt");
const { rateLimit } = require("express-rate-limit");

const accountRouter = express.Router();

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 });

const isLoggedIn = (req, res, next) => {
  if (req.isAuthenticated()) return next();
  res.redirect("/login");
};

const show = (req, res, message = "", success = false) =>
  res.render("passwordPage", {
    authenticated: true,
    user: req.user,
    message,
    success,
  });

accountRouter.get("/account/password", isLoggedIn, (req, res) => {
  show(req, res);
});

accountRouter.post(
  "/account/password",
  isLoggedIn,
  limiter,
  async (req, res, next) => {
    try {
      const { currentPassword = "", newPassword = "" } = req.body;

      if (!(await req.user.verifyPassword(currentPassword))) {
        return show(req, res, "Current password is wrong.");
      }
      if (newPassword.length < 8) {
        return show(req, res, "New password needs 8 or more characters.");
      }

      req.user.password = await bcrypt.hash(newPassword, 10);
      await req.user.save();
      show(req, res, "Password changed.", true);
    } catch (error) {
      next(error);
    }
  }
);

module.exports = accountRouter;