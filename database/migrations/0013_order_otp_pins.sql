-- Dynamic 6-digit unique-digit OTP PINs for pickup & delivery verification
ALTER TABLE orders ADD COLUMN pickup_otp TEXT;
ALTER TABLE orders ADD COLUMN delivery_otp TEXT;
