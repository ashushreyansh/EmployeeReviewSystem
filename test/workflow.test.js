const { test, before, after } = require("node:test");
const assert = require("node:assert");
const request = require("supertest");
const bcrypt = require("bcrypt");
const { MongoMemoryServer } = require("mongodb-memory-server-core");

let db, app, mongoose, User, Review, Department, people, review;

before(async () => {
  db = await MongoMemoryServer.create();
  process.env.MONGODB_URI = db.getUri("test");
  process.env.SESSION_SECRET = "test-secret";

  app = require("../app");
  mongoose = require("mongoose");
  User = require("../model/userModel");
  Review = require("../model/performanceReviewModel");
  Department = require("../model/departmentModel");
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

  people = {
    boss: await add("boss", "manager"),
    hr: await add("hr", "hr"),
    subject: await add("subject", "employee"),
    writer: await add("writer", "employee"),
  };
  review = await Review.create({
    employee: people.subject._id,
    reviewer: people.writer._id,
    status: "completed",
    ratings: { teamwork: 2 },
    feedback: "Missed two team meetings.",
  });
});

after(async () => {
  await mongoose.disconnect();
  await db.stop();
});

const decide = async (name, action, note = "") => {
  const agent = request.agent(app);
  await agent
    .post("/login")
    .type("form")
    .send({ email: `${name}@test.com`, password: "password123" });
  const page = await agent.get("/reviews/queue");
  const res = await agent
    .post(`/reviews/${review._id}/decide`)
    .type("form")
    .send({ action, note });
  return { page, res };
};

const status = async () => (await Review.findById(review._id)).status;

test("employees cannot use the review queue", async () => {
  const { page } = await decide("subject", "approve");
  assert.strictEqual(page.headers.location, "/login");
  assert.strictEqual(await status(), "completed");
});

test("HR waits while a manager can decide", async () => {
  const { res } = await decide("hr", "approve");
  assert.strictEqual(res.status, 404);
});

test("a manager escalates with a reason and HR decides", async () => {
  await decide("boss", "escalate");
  assert.strictEqual(await status(), "completed");

  const first = await decide("boss", "escalate", "Possible personal dispute");
  assert.match(first.page.text, /Missed two team meetings/);
  assert.strictEqual(await status(), "under HR discussion");

  await decide("hr", "exclude", "Not supported by evidence");
  assert.strictEqual(await status(), "excluded");
  assert.strictEqual((await Review.findById(review._id)).history.length, 2);
});