# VELORA Backend Setup

## Technology Stack

- Node.js and Express.js
- MongoDB and Mongoose
- JWT and bcryptjs
- Nodemailer
- Razorpay
- PDFKit

## Installation

1. Open the backend directory.
2. Run npm ci to install dependencies.
3. Create a .env file using .env.example.
4. Configure MongoDB and JWT credentials.
5. Configure SMTP and Razorpay test credentials.
6. Run npm run dev.

The default backend port is 5001.

## Available Commands

- npm run dev - Start development server
- npm start - Start backend server

## Backend Architecture

- controllers: Request handling
- routes: API endpoint definitions
- models: MongoDB schemas
- middleware: Authentication and authorization
- services: Business logic
- jobs: Background processing
- scripts: Database utilities and testing
- utils: Reusable helper functions

## Security

Never commit the private .env file.
Use test credentials during development.
Use an HTTPS client origin in production.
