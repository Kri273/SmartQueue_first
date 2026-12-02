function readServerConfig(env = process.env) {
  const databaseUrl = env.DATABASE_URL?.trim();
  const jwtSecret = env.JWT_SECRET;
  const portValue = env.PORT?.trim() || "5101";
  const port = Number(portValue);

  let url;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL.");
  }
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !/^postgres(?:ql)?:\/\//i.test(databaseUrl)
  ) {
    throw new Error("DATABASE_URL must be a PostgreSQL connection URL.");
  }
  if (!jwtSecret?.trim()) {
    throw new Error("JWT_SECRET must be configured before starting the API.");
  }
  if (!/^\d+$/.test(portValue) || port > 65535) {
    throw new Error("PORT must be an integer between 0 and 65535.");
  }

  return { port };
}

module.exports = { readServerConfig };
