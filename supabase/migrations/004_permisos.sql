-- =====================================================================
-- OH FLEET · Permisos de tablas para usuarios con sesión iniciada
-- Los proyectos nuevos de Supabase no dan acceso automático a las tablas
-- creadas por SQL ("permission denied for table ..."). Aquí se da a
-- "authenticated"; quién ve o cambia qué lo siguen controlando las
-- políticas RLS (solo administración). "anon" (sin sesión) no recibe nada.
-- =====================================================================
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Para las tablas que se creen en el futuro
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
