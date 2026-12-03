-- =====================================================================
-- OH FLEET · Permisos para las funciones del servidor (service_role)
-- Las Edge Functions (admin-users, notificar) usan la clave service_role.
-- En los proyectos nuevos de Supabase tampoco tiene acceso automático a las
-- tablas creadas por SQL, y sin él "admin-users" responde "Solo administradores".
-- =====================================================================
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
