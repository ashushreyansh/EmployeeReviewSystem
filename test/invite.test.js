const { test, before, after } = require("node:test");
const assert = require("node:assert");
const request = require("supertest");
const bcrypt = require("bcrypt");
const { MongoMemoryServer } = require("mongodb-memory-server-core");

let db, app, mongoose, User, Department, adminAgent, department;

before(async () => {
  db = await MongoMemoryServer.create();
  process.env.MONGODB_URI = db.getUri("test");
  process.env.SESSION_SECRET = "test-secret";

  app = require("../app");
  mongoose = require("mongoose");
  User = require("../model/userModel");
  Department = require("../model/departmentModel");
  await mongoose.connection.asPromise();

  await User.create({
    username: "admin",
    email: "admin@test.com",
    password: await bcrypt.hash("password123", 10),
    role: "admin",
  });
  department = await Department.create({ name: "Sales" });

  adminAgent = request.agent(app);
  await adminAgent
    .post("/login")
    .type("form")
    .send({ email: "admin@test.com", password: "password123" });
});

after(async () => {
  await mongoose.disconnect();
  await db.stop();
});

const signup = (email, inviteCode) =>
  request(app)
    .post("/signup")
    .type("form")
    .send({ username: "sam", email, password: "password123", inviteCode });

test("an invite code works once, and only for its email", async () => {
  const page = await adminAgent.post("/admin/invites").type("form").send({
    email: "sam@test.com",
    role: "manager",
    department: department.id,
  });
  const code = page.text.match(/<code>([0-9a-f]+)<\/code>/)[1];

  await signup("someone@test.com", code);
  assert.strictEqual(await User.countDocuments({ role: "manager" }), 0);

  await signup("sam@test.com", code);
  const sam = await User.findOne({ email: "sam@test.com" });
  assert.strictEqual(sam.role, "manager");
  assert.strictEqual(sam.department.toString(), department.id);

  const again = await signup("sam2@test.com", code);
  assert.match(again.text, /Invalid or expired/);
});

test("signup without a code creates an employee", async () => {
  await signup("plain@test.com", "");
  const user = await User.findOne({ email: "plain@test.com" });
  assert.strictEqual(user.role, "employee");
});

test("a manager can reach the dashboard but not admin pages", async () => {
  const agent = request.agent(app);
  await agent
    .post("/login")
    .type("form")
    .send({ email: "sam@test.com", password: "password123" });

  assert.strictEqual((await agent.get("/employee")).status, 200);
  const res = await agent.get("/admin/departments");
  assert.strictEqual(res.headers.location, "/login");
});