const bcrypt = require("bcrypt");
const User = require("../model/userModel");

exports.Signup = async (req, res) => {
  const fail = (errorMessage) => res.render("signupPage", { errorMessage });

  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password || password.length < 8) {
      return fail("Fill in all fields. Password needs 8 or more characters.");
    }
    if (await User.findOne({ email })) {
      return fail("Email is already in use.");
    }

    await User.create({
      username,
      email,
      password: await bcrypt.hash(password, 10),
      role: "employee",
    });
    res.redirect("/login");
  } catch (error) {
    console.error(error);
    fail("Something went wrong. Please try again.");
  }
};