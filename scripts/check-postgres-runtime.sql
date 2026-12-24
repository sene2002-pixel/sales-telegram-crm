-- PostgreSQL 17. Connect as the application login to the dedicated Pico database.
-- All columns must be true. Only inspect privileges, never read application rows.
SELECT
  EXISTS (
    SELECT FROM pg_roles WHERE rolname = 'crm_runtime' AND pg_has_role(current_user, oid, 'USAGE')
  ) AS inherits_runtime,
  bool_and(NOT (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR r.rolbypassrls))
    AS no_elevated_roles,
  bool_and(NOT pg_has_role(r.oid, 'pg_database_owner', 'USAGE')
    AND NOT pg_has_role(r.oid, n.nspowner, 'USAGE')
    AND NOT has_database_privilege(r.oid, current_database(), 'CREATE')
    AND NOT has_schema_privilege(r.oid, n.oid, 'CREATE')
    AND NOT EXISTS (
      SELECT FROM pg_class c WHERE c.relnamespace = n.oid
        AND pg_has_role(r.oid, c.relowner, 'USAGE')
    )) AS no_ddl_or_ownership,
  bool_and(NOT has_any_column_privilege(r.oid, 'public.schema_migrations', 'SELECT, INSERT, UPDATE, REFERENCES')
    AND NOT has_table_privilege(r.oid, 'public.schema_migrations', 'DELETE, TRUNCATE, TRIGGER, MAINTAIN'))
    AS migrations_private,
  has_schema_privilege('public', 'USAGE')
    AND has_table_privilege('public.audit', 'SELECT')
    AND has_table_privilege('public.audit', 'INSERT')
    AND coalesce(has_sequence_privilege(pg_get_serial_sequence('public.audit', 'analytics_seq'), 'USAGE'), false)
    AS audit_read_append,
  bool_and(NOT has_any_column_privilege(r.oid, 'public.audit', 'UPDATE, REFERENCES')
    AND NOT has_table_privilege(r.oid, 'public.audit', 'DELETE, TRUNCATE, TRIGGER, MAINTAIN'))
    AS audit_protected
FROM pg_roles r
CROSS JOIN pg_namespace n
WHERE n.nspname = 'public'
  -- Include roles available via SET ROLE even when their grants are not inherited.
  AND pg_has_role(current_user, r.oid, 'SET');
