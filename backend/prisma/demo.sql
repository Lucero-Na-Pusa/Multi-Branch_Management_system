-- Synthetic records for an empty local test database only.
INSERT INTO "Organization" (id, name, "updatedAt") VALUES
  ('studio', 'Northstar Studio', now()), ('repair', 'Loop Repair', now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO "Branch" (id, "organizationId", name, address, "contactNumber", "nextQueueNumber", "updatedAt") VALUES
  ('east', 'studio', 'East Wing', '12 Park Avenue, Makati', 'private', 2, now()),
  ('west', 'studio', 'West Wing', '8 Lake Street, Pasig', NULL, 1, now()),
  ('central', 'repair', 'Central', '20 Garden Street, Taguig', NULL, 1, now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO "BranchOperatingHour" (id, "branchId", weekday, "opensAt", "closesAt") VALUES
  ('pm', 'east', 'MONDAY', '13:00', '17:00'),
  ('am', 'east', 'MONDAY', '09:00', '12:00')
ON CONFLICT (id) DO NOTHING;
INSERT INTO "Service" (id, "organizationId", name, "updatedAt") VALUES
  ('portrait', 'studio', 'Portrait session', now()),
  ('retouch', 'studio', 'Retouching', now()),
  ('diagnostic', 'repair', 'Device check', now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO "BranchService" (id, "branchId", "serviceId", price, "durationMinutes", "isActive", "updatedAt") VALUES
  ('east-portrait', 'east', 'portrait', 500, 45, true, now()),
  ('east-retouch', 'east', 'retouch', 250, 15, false, now()),
  ('central-diagnostic', 'central', 'diagnostic', 350, 30, true, now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO "OrganizationMembership" (id, "organizationId", "userId", role) VALUES
  ('studio-admin','studio','demo-admin','ADMIN'),
  ('studio-staff','studio','demo-staff','STAFF')
ON CONFLICT (id) DO NOTHING;
INSERT INTO "BranchStaffAssignment" (id, "branchId", "userId") VALUES
  ('east-staff','east','demo-staff')
ON CONFLICT (id) DO NOTHING;
INSERT INTO "Booking" (id, "customerId", "branchServiceId", "scheduledAt", status, "updatedAt") VALUES
  ('demo-booking','demo-customer','east-portrait','2026-01-05 09:00','COMPLETED',now())
ON CONFLICT (id) DO NOTHING;
INSERT INTO "QueueEntry" (id, "branchId", "branchServiceId", "bookingId", "customerId", "queueNumber", status, "updatedAt") VALUES
  ('demo-visit','east','east-portrait','demo-booking','demo-customer',1,'COMPLETED',now())
ON CONFLICT (id) DO NOTHING;
