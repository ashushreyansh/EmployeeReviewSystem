const { test, before, after } = require("node:test");
const assert = require("node:assert");
const request = require("supertest");
const bcrypt = require("bcrypt");
const { MongoMemoryServer } = require("mongodb-memory-server-core");

let db, app, User, Review, mongoose, admin, employee, other, review;

const account = async (username, role) =>
  User.create({
    username,
    email: `${username}@test.com`,
    password: await bcrypt.hash("password123", 10),
    role,
  });

const login = async (user, password = "password123") => {
  const agent = request.agent(app);
  const res = await agent
    .post("/login")
    .type("form")
    .send({ email: user.email, password });
  return { agent, res };
};

before(async () => {
  // A temporary database, so tests never touch your real data
  db = await MongoMemoryServer.create();
  process.env.MONGODB_URI = db.getUri("test");
  process.env.SESSION_SECRET = "test-secret";

  app = require("../app");
  mongoose = require("mongoose");
  User = require("../model/userModel");
  Review = require("../model/performanceReviewModel");
  await mongoose.connection.asPromise();

  admin = await account("admin", "admin");
  employee = await account("employee", "employee");
  other = await account("other", "employee");
  review = await Review.create({ employee: other._id, reviewer: employee._id });
});

after(async () => {
  await mongoose.disconnect();
  await db.stop();
});

test("visitors are sent to the login page", async () => {
  const res = await request(app).get("/admin");
  assert.strictEqual(res.headers.location, "/login");
});

test("a wrong password is rejected", async () => {
  const { res } = await login(employee, "wrong-password");
  assert.strictEqual(res.headers.location, "/login");
});

test("employees cannot open admin pages", async () => {
  const { agent } = await login(employee);
  const res = await agent.get("/admin/employees");
  assert.strictEqual(res.headers.location, "/login");
});

test("an employee added by an admin can log in", async () => {
  const { agent } = await login(admin);
  await agent.post("/admin/add-employee").type("form").send({
    employeeName: "new",
    employeeEmail: "new@test.com",
    employeeRole: "employee",
    employeePassword: "password123",
  });
  const { res } = await login({ email: "new@test.com" });
  assert.strictEqual(res.headers.location, "/");
});

const form = (overrides = {}) => ({
  rating_communication: "4",
  rating_teamwork: "5",
  rating_ownership: "3",
  rating_quality: "4",
  rating_delivery: "na",
  feedback: "Great work",
  ...overrides,
});

const submit = async (user, body) => {
  const { agent } = await login(user);
  return agent.post(`/submit-feedback/${review._id}`).type("form").send(body);
};

test("a low rating needs a written example", async () => {
  const res = await submit(employee, form({ rating_teamwork: "1" }));
  assert.strictEqual(res.status, 400);
  assert.match(res.text, /needs a written example/);
});

test("only the assigned reviewer can submit a review", async () => {
  assert.strictEqual((await submit(other, form())).status, 404);
  assert.strictEqual((await submit(employee, form())).status, 302);

  const saved = await Review.findById(review._id);
  assert.strictEqual(saved.status, "completed");
  assert.strictEqual(saved.ratings.teamwork, 5);
  assert.strictEqual(saved.ratings.delivery, undefined);
});