# VELORA REST API Reference

Base URL: http://localhost:5001/api

## Health Check

| Method | Endpoint |
|---|---|
| GET | /health |

## Authentication

| Method | Endpoint |
|---|---|
| POST | /auth/register |
| POST | /auth/login |
| POST | /auth/verify-otp |
| POST | /auth/resend-otp |
| POST | /auth/forgot-password |
| POST | /auth/reset-password |
| POST | /auth/refresh |
| POST | /auth/logout |
| GET | /auth/profile |
| GET | /auth/admin-check |

## Product Catalogue

| Method | Endpoint |
|---|---|
| GET | /products |
| GET | /products/categories |
| GET | /products/:id |

## Shopping Cart and Wishlist

| Method | Endpoint |
|---|---|
| POST | /shop/merge |
| GET | /shop/cart |
| POST | /shop/cart/add |
| PATCH | /shop/cart/update |
| DELETE | /shop/cart/remove |
| GET | /shop/wishlist |
| POST | /shop/wishlist/toggle |
| DELETE | /shop/wishlist/remove |

## Customer Addresses

| Method | Endpoint |
|---|---|
| GET | /addresses |
| POST | /addresses |
| PATCH | /addresses/:id |
| DELETE | /addresses/:id |

## Order Management

| Method | Endpoint |
|---|---|
| GET | /orders/checkout |
| GET | /orders |
| POST | /orders |
| GET | /orders/:id |
| GET | /orders/:id/invoice |
| POST | /orders/:id/cancel |

## Payment Gateway

| Method | Endpoint |
|---|---|
| POST | /payments/webhook |

## Product Reviews

| Method | Endpoint |
|---|---|
| GET | /reviews/product/:productId |
| GET | /reviews/product/:productId/eligibility |
| POST | /reviews/product/:productId |
| PATCH | /reviews/:reviewId |
| DELETE | /reviews/:reviewId |

## Admin Product Management

| Method | Endpoint |
|---|---|
| GET | /admin/products |
| GET | /admin/products/:id |
| POST | /admin/products |
| PATCH | /admin/products/:id |
| DELETE | /admin/products/:id |
| PATCH | /admin/products/:id/restore |

## Admin Inventory

| Method | Endpoint |
|---|---|
| GET | /admin/inventory |
| PATCH | /admin/products/:id/inventory |

## Admin Customers

| Method | Endpoint |
|---|---|
| GET | /admin/customers |
| PATCH | /admin/customers/:id/status |

## Admin Orders and Analytics

| Method | Endpoint |
|---|---|
| GET | /admin/orders |
| GET | /admin/orders/:id |
| PATCH | /admin/orders/:id/status |
| GET | /admin/analytics |

## Admin Coupons

| Method | Endpoint |
|---|---|
| GET | /admin/coupons |
| POST | /admin/coupons |
| PATCH | /admin/coupons/:id |
| DELETE | /admin/coupons/:id |
| PATCH | /admin/coupons/:id/restore |

## Admin Reviews

| Method | Endpoint |
|---|---|
| GET | /admin/reviews |
| PATCH | /admin/reviews/:reviewId/visibility |

## Security and Access Control

- Protected endpoints require authentication.
- Admin endpoints require administrator privileges.
- Authentication POST endpoints use origin validation.
- Rate limiting is applied to sensitive operations.
- Payment webhook routes accept raw JSON request bodies.
