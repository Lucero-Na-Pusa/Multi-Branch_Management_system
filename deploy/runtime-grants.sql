-- Run after migrations as the schema owner in a dedicated Pila database.
-- Provision pila_runtime separately as a non-owner without inherited privileges.
BEGIN;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO pila_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public."User", public."Organization", public."OrganizationMembership",
  public."Branch", public."BranchStaffAssignment", public."BranchOperatingHour",
  public."Service", public."BranchService", public."Booking", public."QueueEntry",
  public."Session", public."AccountToken", public."Notice"
TO pila_runtime;
COMMIT;
