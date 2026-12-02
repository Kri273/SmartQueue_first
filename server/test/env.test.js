const test = require("node:test");
const assert = require("node:assert/strict");
const { readServerConfig } = require("../src/config/env");

const config = {
  DATABASE_URL: "postgresql://localhost/smartqueue_test",
  JWT_SECRET: "test configuration only",
};

test("server configuration defaults the port and allows an ephemeral port", () => {
  assert.deepEqual(readServerConfig(config), { port: 5101 });
  assert.deepEqual(readServerConfig({ ...config, PORT: "0" }), { port: 0 });
  assert.deepEqual(
    readServerConfig({ ...config, DATABASE_URL: "postgresql:///smartqueue_test" }),
    { port: 5101 },
  );
});

test("server configuration rejects invalid startup settings", () => {
  assert.throws(() => readServerConfig({ ...config, DATABASE_URL: "" }), /DATABASE_URL/);
  assert.throws(() => readServerConfig({ ...config, DATABASE_URL: "https://example.com" }), /DATABASE_URL/);
  assert.throws(() => readServerConfig({ ...config, DATABASE_URL: "postgresql:invalid" }), /DATABASE_URL/);
  assert.throws(() => readServerConfig({ ...config, JWT_SECRET: " " }), /JWT_SECRET/);
  assert.throws(() => readServerConfig({ ...config, PORT: "invalid" }), /PORT/);
});
