const crypto = require("crypto");
const express = require("express");
const { ROLES } = require("../config/roles");
const Department = require("../model/departmentModel");
const Invite = require("../model/inviteModel");
const User = require("../model/userModel");

const departmentRouter = express.Router();
const PAGE = "/admin/departments";
const INVITE_DAYS = 3;

const isAdmin = (req, res, next) => {
  if (req.isAuthenticated() && req.user.role === "admin") return next();
  res.redirect("/login");
};

const handle = (fn) => (req, res, next) => fn(req, res, next).catch(next);

const fail = (req, res, message) => {
  req.flash("errorMessage", message);
  res.redirect(PAGE);
};

const showPage = async (req, res, newInvite = null) => {
  const [departments, users, invites] = await Promise.all([
    Department.find().sort("name"),
    User.find().sort("username").populate("department"),
    Invite.find({ expiresAt: { $gt: new Date() } }).populate("department"),
  ]);
  res.render("departmentsPage", {
    authenticated: true,
    user: req.user,
    roles: ROLES,
    departments,
    users,
    invites,
    newInvite,
  });
};

// Returns the chosen department id, undefined for none, or null if invalid
const findDepartment = async (id) => {
  if (!id) return undefined;
  const department = await Department.findById(id).catch(() => null);
  return department ? department._id : null;
};

departmentRouter.get(
  PAGE,
  isAdmin,
  handle((req, res) => showPage(req, res))
);

departmentRouter.post(
  PAGE,
  isAdmin,
  handle(async (req, res) => {
    const name = (req.body.name || "").trim();
    if (!name) return fail(req, res, "Enter a department name.");

    const existing = await Department.findOne({ name }).collation({
      locale: "en",
      strength: 2,
    });
    if (existing) return fail(req, res, "That department already exists.");

    await Department.create({ name });
    res.redirect(PAGE);
  })
);

departmentRouter.post(
  "/admin/invites",
  isAdmin,
  handle(async (req, res) => {
    const email = (req.body.email || "").trim().toLowerCase();
    const { role } = req.body;
    const department = await findDepartment(req.body.department);

    if (!email || !ROLES.includes(role) || department === null) {
      return fail(req, res, "Check the invite details.");
    }
    if (role === "manager" && !department) {
      return fail(req, res, "A review manager needs a department.");
    }

    const code = crypto.randomBytes(16).toString("hex");
    await Invite.deleteMany({ email });
    await Invite.create({
      email,
      role,
      department,
      codeHash: Invite.hash(code),
      expiresAt: new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000),
    });
    // The code is shown once and never stored in plain text
    await showPage(req, res, { email, code, days: INVITE_DAYS });
  })
);

departmentRouter.post(
  "/admin/invites/:id/cancel",
  isAdmin,
  handle(async (req, res) => {
    await Invite.findByIdAndDelete(req.params.id);
    res.redirect(PAGE);
  })
);

departmentRouter.post(
  "/admin/assign",
  isAdmin,
  handle(async (req, res) => {
    const { userId, role } = req.body;
    const department = await findDepartment(req.body.department);
    const target = await User.findById(userId);

    if (!target || !ROLES.includes(role) || department === null) {
      return fail(req, res, "Check the role and department.");
    }
    if (target.id === req.user.id && role !== "admin") {
      return fail(req, res, "You can't remove your own admin role.");
    }
    if (role === "manager" && !department) {
      return fail(req, res, "A review manager needs a department.");
    }

    console.log(
      `Role change: ${req.user.email} set ${target.email} to ${role}`
    );
    target.role = role;
    target.department = department;
    await target.save();
    res.redirect(PAGE);
  })
);

module.exports = departmentRouter;