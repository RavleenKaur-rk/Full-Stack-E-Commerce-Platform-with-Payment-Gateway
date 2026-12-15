const express = require("express");

const {
  handleWebhook
} = require("../controllers/paymentController");

const router = express.Router();

router.post(
  "/webhook",
  express.raw({
    type: "application/json",
    limit: "1mb"
  }),
  handleWebhook
);

module.exports = router;