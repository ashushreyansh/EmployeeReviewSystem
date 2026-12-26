const { test, before, after } = require("node:test");
const assert = require("node:assert");
const request = require("supertest");
const bcrypt = require("bcrypt");
const { MongoMemoryServer } = require("mongodb-memory-server-core");

let db, app, mongoose, User, GoalPlan, worker, boss;

before(async () => {
  db = await MongoMemoryServer.create();
  process.env.MONGODB_URI = db.getUri("test");
  process.env.SESSION_SECRET = "test-secret";

  app = require("../app");
  mongoose = require("mongoose");
  User = require("../model/userModel");
  GoalPlan = require("../model/goalPlanModel");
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
  await add("worker", "employee");

  const login = async (name) => {
    const agent = request.agent(app);
    await agent
      .post("/login")
      .type("form")
      .send({ email: `${name}@test.com`, password: "password123" });
    return agent;
  };
  worker = await login("worker");
  boss = await login("boss");
});

after(async () => {
  await mongoose.disconnect();
  await db.stop();
});

const goalForm = (weights) => {
  const body = { action: "submit" };
  weights.forEach((weight, i) => {
    body[`title_${i}`] = `Goal ${i}`;
    body[`target_${i}`] = "Ship it";
    body[`weight_${i}`] = weight;
  });
  return body;
};

const post = (agent, url, body) => agent.post(url).type("form").send(body);
const plan = () => GoalPlan.findOne();

test("weights must add up to 100", async () => {
  assert.match((await worker.get("/goals")).text, /Send for approval/);
  await post(worker, "/goals", goalForm([50, 30, 10]));
  assert.strictEqual((await plan()).status, "draft");

  await post(worker, "/goals", goalForm([50, 30, 20]));
  assert.strictEqual((await plan()).status, "submitted");
});

test("approval locks goals, then the manager scores them", async () => {
  const { id } = await plan();
  const own = await post(worker, `/goals/team/${id}`, { action: "approve" });
  assert.strictEqual(own.status, 404);

  await post(boss, `/goals/team/${id}`, { action: "approve" });
  assert.match((await worker.get("/goals")).text, /Save progress/);
  await post(worker, "/goals", goalForm([40, 30, 30]));
  assert.strictEqual((await plan()).goals[0].weight, 50);

  await post(worker, `/goals/${id}/report`, {
    self_0: "80",
    self_1: "100",
    self_2: "50",
  });
  assert.strictEqual((await boss.get("/goals/team")).status, 200);
  await post(boss, `/goals/team/${id}`, {
    action: "score",
    score_0: "80",
    score_1: "100",
    score_2: "50",
  });

  const scored = await plan();
  assert.strictEqual(scored.status, "scored");
  assert.strictEqual(scored.result, 80);
  assert.match((await worker.get("/goals")).text, /80%/);
});