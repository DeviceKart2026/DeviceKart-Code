# DeviceKart Partners (Vendor App)

Expo app for field vendors who claim sell pickup orders.

## Run

```bash
cd "Vendor-App"
npm start
```

## Login
1. Admin creates a vendor at `/admin/vendors` (phone must match).
2. Vendor opens app → OTP login.
3. Session expires at **12:00 AM IST** every day.

## API
Uses `EXPO_PUBLIC_API_BASE_URL` + `/vendor/*` endpoints.
