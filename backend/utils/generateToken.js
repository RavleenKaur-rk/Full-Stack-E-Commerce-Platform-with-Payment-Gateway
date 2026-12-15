const jwt = require("jsonwebtoken");

const {
  ACCESS_TOKEN_LIFETIME
} = require("./refreshTokenUtils");

function generateToken(userId, authVersion, tokenFamily) {
  if (
    !Number.isInteger(authVersion) ||
    !tokenFamily
  ) {
    throw new Error("Invalid authentication session");
  }

  return jwt.sign(
    {
      id: userId.toString(),
      type: "access",
      authVersion,
      sid: tokenFamily
    },
    process.env.JWT_SECRET,
    {
      expiresIn: ACCESS_TOKEN_LIFETIME,
      algorithm: "HS256"
    }
  );
}

module.exports = generateToken;
