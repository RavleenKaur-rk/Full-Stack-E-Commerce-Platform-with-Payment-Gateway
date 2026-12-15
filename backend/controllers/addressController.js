const mongoose = require("mongoose");
const Address = require("../models/Address");

const allowedFields = [
  "fullName",
  "phone",
  "addressLine1",
  "addressLine2",
  "landmark",
  "city",
  "state",
  "pincode",
  "addressType"
];

function getAddressData(body) {
  const data = {};

  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      if (typeof body[field] !== "string") {
        throw new Error("INVALID_ADDRESS");
      }

      data[field] = body[field].trim();
    }
  }

  return data;
}

function handleError(error, res) {
  if (
    error.name === "ValidationError" ||
    error.name === "CastError" ||
    error.message === "INVALID_ADDRESS"
  ) {
    return res.status(400).json({
      success: false,
      message: "Please enter valid address details"
    });
  }

  console.error("Address error:", error.name);

  return res.status(500).json({
    success: false,
    message: "Address operation failed"
  });
}

// Get customer's saved addresses

const getAddresses = async (req, res) => {
  try {
    const addresses = await Address.find({
      userId: req.user._id
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      addresses
    });

  } catch (error) {
    handleError(error, res);
  }
};

// Add address

const createAddress = async (req, res) => {
  try {
    const data = getAddressData(req.body || {});

    const address = await Address.create({
      ...data,
      userId: req.user._id,
      country: "India"
    });

    res.status(201).json({
      success: true,
      message: "Address saved successfully",
      address
    });

  } catch (error) {
    handleError(error, res);
  }
};

// Update address

const updateAddress = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid address ID"
      });
    }

    const data = getAddressData(req.body || {});

    const address = await Address.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.user._id
      },
      { $set: data },
      {
        new: true,
        runValidators: true
      }
    );

    if (!address) {
      return res.status(404).json({
        success: false,
        message: "Address not found"
      });
    }

    res.json({
      success: true,
      message: "Address updated successfully",
      address
    });

  } catch (error) {
    handleError(error, res);
  }
};

// Delete address

const deleteAddress = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid address ID"
      });
    }

    const address = await Address.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id
    });

    if (!address) {
      return res.status(404).json({
        success: false,
        message: "Address not found"
      });
    }

    res.json({
      success: true,
      message: "Address deleted successfully"
    });

  } catch (error) {
    handleError(error, res);
  }
};

module.exports = {
  getAddresses,
  createAddress,
  updateAddress,
  deleteAddress
};