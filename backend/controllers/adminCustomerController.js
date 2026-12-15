const mongoose = require("mongoose");
const User = require("../models/User");

const customerFields =
  "name email phone authProvider isEmailVerified isPhoneVerified isActive createdAt lastLogin";

const getCustomers = async (req, res) => {
  try {
    const customers = await User.find({
      role: "customer"
    })
      .select(customerFields)
      .sort({ createdAt: -1 })
      .lean();

    const summary = {
      totalCustomers: customers.length,

      verifiedCustomers: customers.filter(
        (customer) => customer.isEmailVerified === true
      ).length,

      unverifiedCustomers: customers.filter(
        (customer) => customer.isEmailVerified !== true
      ).length,

      activeCustomers: customers.filter(
        (customer) => customer.isActive !== false
      ).length,

      blockedCustomers: customers.filter(
        (customer) => customer.isActive === false
      ).length
    };

    res.status(200).json({
      success: true,
      summary,
      customers
    });

  } catch (error) {
    console.error("Customer fetch failed:", error.name);

    res.status(500).json({
      success: false,
      message: "Unable to fetch customers"
    });
  }
};

const updateCustomerStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID"
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Invalid account status"
      });
    }

    const customer = await User.findOneAndUpdate(
      {
        _id: id,
        role: "customer"
      },
      {
        $set: { isActive }
      },
      {
        new: true,
        runValidators: true
      }
    ).select(customerFields);

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found"
      });
    }

    res.status(200).json({
      success: true,
      message: isActive
        ? "Customer unblocked successfully"
        : "Customer blocked successfully",
      customer
    });

  } catch (error) {
    console.error("Customer update failed:", error.name);

    res.status(500).json({
      success: false,
      message: "Unable to update customer status"
    });
  }
};

module.exports = {
  getCustomers,
  updateCustomerStatus
};