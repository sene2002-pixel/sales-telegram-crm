-- Existing dedicated Pico database, PostgreSQL 17. Run as the owner after
-- postgres-roles.sql and migrations. Stop the application and verify a backup first.
-- No logins, memberships or object ownership are changed here.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = pg_catalog, public;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.users, public.companies, public.records, public.reports, public.outbox,
  public.ai_budget_requests, public.api_limit_windows, public.ai_usage_daily,
  public.import_column_requests, public.import_photo_requests, public.company_imports,
  public.csv_downloads, public.letter_signatures, public.letter_numbers,
  public.team_invitations, public.pico_star_invoices, public.error_logs,
  public.diagnostic_logs, public.pico_ideas, public.processing_messages,
  public.file_downloads, public.letter_jobs, public.signature_drafts,
  public.task_messages, public.dialogue_state, public.dialogue_actions,
  public.file_storage_reservations, public.request_history, public.analytics_settings,
  public.request_events
TO crm_runtime;
REVOKE ALL ON public.schema_migrations, public.audit FROM crm_runtime;
GRANT SELECT, INSERT ON public.audit TO crm_runtime;

-- Serial sequence names can differ after restoration.
SELECT format('GRANT USAGE, SELECT ON SEQUENCE %s TO crm_runtime',
              pg_get_serial_sequence(relation, field))
FROM (VALUES
  ('public.audit', 'analytics_seq'),
  ('public.reports', 'received_seq'),
  ('public.diagnostic_logs', 'seq'),
  ('public.dialogue_actions', 'sequence'),
  ('public.request_events', 'id')
) AS serials(relation, field)
\gexec
COMMIT;
