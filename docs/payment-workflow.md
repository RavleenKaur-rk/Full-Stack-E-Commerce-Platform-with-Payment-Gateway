# VELORA Payment Workflow

## Overview

VELORA uses Razorpay for online payment processing.

## Checkout Workflow

1. Customer adds products to the shopping cart.
2. Customer selects a delivery address.
3. Customer reviews the checkout summary.
4. Customer proceeds with order placement.
5. Online payments are processed through Razorpay.
6. Customer checks the order status.

## Payment Configuration

The backend environment configuration includes:

- RAZORPAY_KEY_ID
- RAZORPAY_KEY_SECRET
- RAZORPAY_WEBHOOK_SECRET

Use Razorpay test credentials during development.

## Payment Webhook

Endpoint: POST /api/payments/webhook

The webhook route accepts a raw JSON request body.

## Related Order APIs

- GET /api/orders/checkout
- POST /api/orders
- GET /api/orders/:id
- POST /api/orders/:id/cancel
- GET /api/orders/:id/invoice

## Security Guidelines

- Never expose Razorpay secret keys in frontend code.
- Never commit private environment variables.
- Verify payment authenticity on the backend.
- Use test mode before enabling live payments.
- Do not rely solely on frontend payment confirmation.

## Recommended Testing Scenarios

- Successful payment
- Failed payment
- Cancelled payment
- Duplicate webhook notification
- Order cancellation
- Refund processing

These scenarios should be tested using a development
environment before production deployment.
