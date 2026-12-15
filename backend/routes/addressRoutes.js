const express = require("express");
const protect = require("../middleware/authMiddleware");

const {
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress
} = require("../controllers/addressController");

const router = express.Router();

router.use(protect);

router.get("/", getAddresses);
router.post("/", createAddress);
router.patch("/:id", updateAddress);
router.delete("/:id", deleteAddress);

module.exports = router;