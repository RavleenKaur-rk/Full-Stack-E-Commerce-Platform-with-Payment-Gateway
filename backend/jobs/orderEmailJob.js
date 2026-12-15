const Order = require("../models/Order");

const {
  sendOrderConfirmation
} = require("../services/orderEmailService");

let running = false;
let timer = null;

const MAX_ATTEMPTS = 5;

async function processOrderEmails() {
  if (running) return;

  running = true;

  try {
    for (let i = 0; i < 20; i++) {

      const order = await Order.findOneAndUpdate(
        {
          paymentStatus: "paid",
          stockStatus: "committed",

          confirmationEmailSent: {
            $ne: true
          },

          confirmationEmailStatus: {
            $nin: ["sending", "sent"]
          },

          $and: [
            {
              $or: [
                {
                  confirmationEmailAttempts: {
                    $lt: MAX_ATTEMPTS
                  }
                },
                {
                  confirmationEmailAttempts: {
                    $exists: false
                  }
                }
              ]
            },
            {
              $or: [
                {
                  confirmationEmailNextRetryAt: {
                    $exists: false
                  }
                },
                {
                  confirmationEmailNextRetryAt: {
                    $lte: new Date()
                  }
                }
              ]
            }
          ]
        },
        {
          $set: {
            confirmationEmailStatus: "sending",
            confirmationEmailClaimedAt: new Date()
          },

          $inc: {
            confirmationEmailAttempts: 1,
            __v: 1
          }
        },
        {
            returnDocument: "after",
          sort: { createdAt: 1 }
        }
      );

      if (!order) break;

      try {
        const sent = await sendOrderConfirmation(
          order._id
        );

        if (!sent) {
          throw new Error("Email not sent");
        }

        console.log(
          "VELORA order email sent:",
          order.orderNumber
        );

      } catch (error) {
        console.error(
          "Order email requires review:",
          order.orderNumber,
          error.name
        );
      }
    }

  } catch (error) {
    console.error(
      "Order email job failed:",
      error.name
    );

  } finally {
    running = false;
  }
}

function startOrderEmailJob() {
  if (timer) return;

  processOrderEmails();

  timer = setInterval(
    processOrderEmails,
    30 * 1000
  );

  console.log(
    "VELORA Order Email Job Started"
  );
}

module.exports = {
  processOrderEmails,
  startOrderEmailJob
};