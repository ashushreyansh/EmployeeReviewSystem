const { test, before, after } = require("node:test");
const assert = require("node:assert");
const request = require("supertest");
const { MongoMemoryServer } = require("mongodb-memory-server-core");

let db, app, mongoose, Review, recentReviews;

before(async () => {
  db = await MongoMemoryServer.create();
  process.env.MONGODB_URI = db.getUri("test");
  process.env.SESSION_SECRET = "test-secret";

  app = require("../app");
  mongoose = require("mongoose");
  Review = require("../model/performanceReviewModel");
  ({ recentReviews } = require("../controller/summary"));
  await mongoose.connection.asPromise();
});

after(async () => {
  await mongoose.disconnect();
  await db.stop();
});

test("repeat and self reviews do not count towards the minimum", async () => {
  const employee = new mongoose.Types.ObjectId();
  const colleague = new mongoose.Types.ObjectId();
  const add = (reviewer) =>
    Review.create({
      employee,
      reviewer,
      status: "finalized",
      submittedAt: new Date(),
    });

  for (let i = 0; i < 4; i++) await add(colleague);
  await add(employee);

  assert.strictEqual((await recentReviews(employee)).length, 1);
});

test("a self-review cannot be assigned", async () => {
  const res = await request(app)
    .post("/admin/add-performance-review-form")
    .type("form")
    .send({ employeeId: "abc", reviewerId: "abc" });
  assert.strictEqual(res.status, 400);
});