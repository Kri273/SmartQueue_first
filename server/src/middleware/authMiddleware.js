
const jwt = require("jsonwebtoken");
const { isUuid } = require("../utils/identifiers");

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Login required",
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    if (!isUuid(decoded?.sub)) {
      return res.status(401).json({ message: "Login expired or token is incorrect." });
    }

    req.userId = decoded.sub;

    next();
  } catch (error) {
    return res.status(401).json({
      message: "Login expired or token is incorrect.",
    });
  }
}

module.exports = authMiddleware;
