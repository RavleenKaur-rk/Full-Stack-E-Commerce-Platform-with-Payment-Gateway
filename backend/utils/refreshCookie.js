const {
  REFRESH_COOKIE_NAME
} = require("./refreshTokenUtils");

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/auth"
  };
}

function setRefreshCookie(res, token, expiresAt) {
  res.cookie(
    REFRESH_COOKIE_NAME,
    token,
    {
      ...getCookieOptions(),
      expires: new Date(expiresAt)
    }
  );
}

function clearRefreshCookie(res) {
  res.clearCookie(
    REFRESH_COOKIE_NAME,
    getCookieOptions()
  );
}

function readRefreshCookie(req) {
  return req.cookies?.[REFRESH_COOKIE_NAME] || null;
}

module.exports = {
  setRefreshCookie,
  clearRefreshCookie,
  readRefreshCookie
};
