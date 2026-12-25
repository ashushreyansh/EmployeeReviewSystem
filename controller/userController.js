const bcrypt = require("bcrypt");
const User = require("../model/userModel");
const Invite = require("../model/inviteModel");

exports.Signup = async (req, res) => {
  const fail = (errorMessage) => res.render("signupPage", { errorMessage });

  try {
    const { username, email, password, inviteCode = "" } = req.body;

    if (!username || !email || !password || password.length < 8) {
      return fail("Fill in all fields. Password needs 8 or more characters.");
    }
    if (await User.findOne({ email })) {
      return fail("Email is already in use.");
    }

    let invite = null;
    if (inviteCode.trim()) {
      // Deleting while reading means a code can only be used once
      invite = await Invite.findOneAndDelete({
        codeHash: Invite.hash(inviteCode.trim()),
        email: email.trim().toLowerCase(),
        expiresAt: { $gt: new Date() },
      });
      if (!invite) return fail("Invalid or expired invite code.");
    }

    await User.create({
      username,
      email,
      password: await bcrypt.hash(password, 10),
      role: invite ? invite.role : "employee",
      department: invite?.department,
    });
    res.redirect("/login");
  } catch (error) {
    console.error(error);
    fail("Something went wrong. Please try again.");
  }
};