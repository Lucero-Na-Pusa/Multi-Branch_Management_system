-- Synthetic records for an empty local test database only.
INSERT INTO "Organization" (id, name, "updatedAt") VALUES
  ('studio', 'Northstar Studio', now()), ('repair', 'Loop Repair', now());
INSERT INTO "Branch" (id, "organizationId", name, address, "contactNumber", "updatedAt") VALUES
  ('east', 'studio', 'East Wing', '12 Park Avenue, Makati', 'private', now()),
  ('west', 'studio', 'West Wing', '8 Lake Street, Pasig', NULL, now()),
  ('central', 'repair', 'Central', '20 Garden Street, Taguig', NULL, now());
INSERT INTO "BranchOperatingHour" (id, "branchId", weekday, "opensAt", "closesAt") VALUES
  ('pm', 'east', 'MONDAY', '13:00', '17:00'),
  ('am', 'east', 'MONDAY', '09:00', '12:00');
INSERT INTO "Service" (id, "organizationId", name, "updatedAt") VALUES
  ('portrait', 'studio', 'Portrait session', now()),
  ('retouch', 'studio', 'Retouching', now()),
  ('diagnostic', 'repair', 'Device check', now());
INSERT INTO "BranchService" (id, "branchId", "serviceId", price, "durationMinutes", "isActive", "updatedAt") VALUES
  ('east-portrait', 'east', 'portrait', 500, 45, true, now()),
  ('east-retouch', 'east', 'retouch', 250, 15, false, now()),
  ('central-diagnostic', 'central', 'diagnostic', 350, 30, true, now());
