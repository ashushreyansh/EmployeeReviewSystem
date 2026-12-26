const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const mongoose = require("mongoose");
const Review = require("../model/performanceReviewModel");
const { checkReview, confidence } = require("../controller/fairness");

let db;

before(async () => {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri("test"));
});

after(async () => {
  await mongoose.disconnect();
  await db.stop();
});

const person = () => new mongoose.Types.ObjectId();

const add = (reviewer, employee, score, day) =>
  Review.create({
    reviewer,
    employee,
    status: "completed",
    ratings: { teamwork: score },
    feedback: "Bad.",
    submittedAt: new Date(2026, 0, day),
  });

// The routes pass reviews with employee and reviewer loaded
const check = (review) =>
  checkReview(
    Object.assign(review, {
      employee: { _id: review.employee },
      reviewer: { _id: review.reviewer },
    })
  );

test("flags payback and thin evidence", async () => {
  const [a, b] = [person(), person()];
  const first = await add(a, b, 1, 1);
  const reply = await add(b, a, 1, 5);

  const { flags } = await check(reply);
  assert.ok(flags.some((f) => f.startsWith("Possible payback")));
  assert.ok(flags.includes("Low rating with very little evidence"));

  const earlier = await check(first);
  assert.ok(!earlier.flags.some((f) => f.startsWith("Possible payback")));
});

test("flags a reviewer who is usually harsh", async () => {
  const harsh = person();
  let last;
  for (let i = 0; i < 3; i++) {
    const employee = person();
    await add(person(), employee, 4, 1);
    await add(person(), employee, 4, 2);
    last = await add(harsh, employee, 2, 3);
  }

  const { flags } = await check(last);
  assert.ok(flags.includes("This reviewer usually rates lower than others"));
});

test("confidence depends on reviewers and agreement", () => {
  const reviews = (scores) =>
    scores.map((teamwork) => ({ reviewer: person(), ratings: { teamwork } }));

  assert.strictEqual(confidence(reviews([4, 4, 4])), "Low");
  assert.strictEqual(confidence(reviews([1, 5, 1, 5, 1, 5])), "Medium");
  assert.strictEqual(confidence(reviews([4, 4, 4, 4, 4, 5])), "High");
});