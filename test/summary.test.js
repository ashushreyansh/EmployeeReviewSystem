const { test, before, after } = require("node:test");
const assert = require("node:assert");
const request = require("supertest");
const bcrypt = require("bcrypt");
const { MongoMemoryServer } = require("mongodb-memory-server-core");

let db, app, mongoose, User, Review, subject;
const SECRET = "Sam often joins the Monday meeting very late";

before(async () => {
  db = await MongoMemoryServer.create();
  process.env.MONGODB_URI = db.getUri("test");
  process.env.SESSION_SECRET = "test-secret";

  app = require("../app");
  mongoose = require("mongoose");
  User = require("../model/userModel");
  Review = require("../model/performanceReviewModel");
  const Department = require("../model/departmentModel");
  await mongoose.connection.asPromise();

  const sales = await Department.create({ name: "Sales" });
  const password = await bcrypt.hash("password123", 10);
  const add = (username, role) =>
    User.create({
      username,
      email: `${username}@test.com`,
      password,
      role,
      department: sales._id,
    });

  await add("boss", "manager");
  await add("admin", "admin");
  subject = await add("subject", "employee");
  for (let i = 1; i <= 4; i++) {
    const writer = await add(`writer${i}`, "employee");
    await Review.create({
      employee: subject._id,
      reviewer: writer._id,
      status: "finalized",
      ratings: { teamwork: i },
      feedback: i === 1 ? SECRET : "Helpful.",
      submittedAt: new Date(),
    });
  }
});

after(async () => {
  await mongoose.disconnect();
  await db.stop();
});

const as = async (name) => {
  const agent = request.agent(app);
  await agent
    .post("/login")
    .type("form")
    .send({ email: `${name}@test.com`, password: "password123" });
  return agent;
};

const publish = async (name, remarks) =>
  (await as(name))
    .post(`/summaries/${subject._id}`)
    .type("form")
    .send({ remarks });

test("only the manager can publish, in their own words", async () => {
  assert.strictEqual((await publish("writer1", "Good")).status, 404);
  assert.strictEqual((await publish("boss", SECRET)).status, 400);
  assert.strictEqual((await publish("boss", "Work on punctuality")).status, 302);
  assert.strictEqual((await publish("boss", "Again")).status, 409);
});

test("the employee sees the summary but no individual review", async () => {
  const page = await (await as("subject")).get("/my-results");
  assert.match(page.text, /Work on punctuality/);
  assert.match(page.text, /2\.5/);
  assert.ok(!page.text.includes(SECRET));
});

test("the admin list does not show review text", async () => {
  const page = await (await as("admin")).get("/admin/performance-reviews");
  assert.strictEqual(page.status, 200);
  assert.ok(!page.text.includes(SECRET));
});