# VELORA Troubleshooting and Testing Guide

## Common Issues

### Frontend Not Starting

- Verify Node.js and npm installation.
- Run npm ci inside the frontend directory.
- Start the application using npm run dev.
- Check whether port 5173 is available.

### Backend Not Starting

- Install backend dependencies using npm ci.
- Verify the backend environment configuration.
- Check whether port 5001 is available.
- Verify MongoDB connectivity.

### Database Connection Failure

- Verify MONGO_URI in the environment file.
- Check MongoDB Atlas network access settings.
- Verify database credentials.

### OTP Email Not Received

- Verify SMTP configuration.
- Check email credentials and app password.
- Check spam and junk folders.
- Check OTP resend limits.

### Payment Failure

- Verify Razorpay test credentials.
- Check backend connectivity.
- Verify webhook configuration.
- Review backend error logs without exposing secrets.

### Frontend API Connection Failure

- Ensure the backend server is running.
- Verify the Vite proxy configuration.
- Check CLIENT_URL and CORS configuration.

## Recommended Testing Checklist

- Customer registration and login
- OTP verification and expiration
- Product search and filtering
- Cart and wishlist operations
- Checkout and order placement
- Payment success and failure
- Order cancellation and invoice download
- Admin authentication and inventory management

## Testing Safety

- Use a separate development database.
- Never execute destructive tests on production data.
- Use Razorpay test mode.
- Never commit credentials or private environment files.

## Git Collaboration

- Pull the latest changes before starting work.
- Review changes using git status and git diff.
- Use descriptive commit messages.
- Avoid force pushing to the shared main branch.
