-- =====================================================================
-- OH FLEET · Parte del día enviado por el encargado (por enlace)
-- Cada encargado tiene un enlace personal secreto. Con él rellena el parte
-- desde el móvil, sin usuario ni PIN, y entra como "pendiente de revisar".
-- El enlace solo permite: ver su equipo, la lista de vehículos y obras,
-- y enviar o corregir SUS partes de los últimos 7 días no revisados.
-- =====================================================================

alter table public.personal
  add column if not exists parte_token text unique;

alter table public.registros
  add column if not exists origen   text not null default 'admin' check (origen in ('admin', 'encargado')),
  add column if not exists revisado boolean not null default true;

-- ---------- Guardado común (interno, no se puede llamar desde fuera) ----------
create or replace function public.guardar_registro_interno(p jsonb, p_origen text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_sitio jsonb;
  v_orden integer := 0;
  v_obra obras;
  v_nombre text;
begin
  insert into registros (fecha, encargado_id, vehiculo_id, conductor_id, hora_salida, hora_vuelta, actividad, incidencias, origen, revisado, creado_por)
  values (
    (p->>'fecha')::date,
    (p->>'encargado_id')::uuid,
    nullif(p->>'vehiculo_id', '')::uuid,
    nullif(p->>'conductor_id', '')::uuid,
    nullif(p->>'hora_salida', '')::time,
    nullif(p->>'hora_vuelta', '')::time,
    left(nullif(trim(p->>'actividad'), ''), 3000),
    left(nullif(trim(p->>'incidencias'), ''), 2000),
    p_origen,
    p_origen = 'admin',
    auth.uid()
  )
  on conflict (fecha, encargado_id) do update set
    vehiculo_id  = excluded.vehiculo_id,
    conductor_id = excluded.conductor_id,
    hora_salida  = excluded.hora_salida,
    hora_vuelta  = excluded.hora_vuelta,
    actividad    = excluded.actividad,
    incidencia_revisada = case when registros.incidencias is distinct from excluded.incidencias then false else registros.incidencia_revisada end,
    incidencias  = excluded.incidencias,
    origen       = case when p_origen = 'admin' then registros.origen else excluded.origen end,
    revisado     = excluded.revisado,
    updated_at   = now()
  returning id into v_id;

  delete from registro_personas where registro_id = v_id;
  insert into registro_personas (registro_id, persona_id)
  select distinct v_id, x::uuid from jsonb_array_elements_text(coalesce(p->'personas', '[]'::jsonb)) x;

  delete from registro_sitios where registro_id = v_id;
  for v_sitio in select * from jsonb_array_elements(coalesce(p->'sitios', '[]'::jsonb)) loop
    v_nombre := left(trim(v_sitio->>'nombre'), 200);
    continue when coalesce(v_nombre, '') = '';
    v_orden := v_orden + 1;
    v_obra := null;
    -- Si el nombre coincide con una obra guardada, se sitúa sola en el mapa
    if nullif(v_sitio->>'obra_id', '') is null and nullif(v_sitio->>'lat', '') is null then
      select * into v_obra from obras where activo and lower(nombre) = lower(v_nombre) limit 1;
    end if;
    insert into registro_sitios (registro_id, orden, obra_id, nombre, lat, lng, hora)
    values (v_id, v_orden,
            coalesce(nullif(v_sitio->>'obra_id', '')::uuid, v_obra.id),
            v_nombre,
            coalesce(nullif(v_sitio->>'lat', '')::double precision, v_obra.lat),
            coalesce(nullif(v_sitio->>'lng', '')::double precision, v_obra.lng),
            nullif(v_sitio->>'hora', '')::time);
  end loop;

  return v_id;
exception
  when exclusion_violation then
    raise exception 'Ese vehículo ya está apuntado en otro equipo ese día a esas horas.';
end $$;
revoke execute on function public.guardar_registro_interno(jsonb, text) from public, anon, authenticated;

-- Administración: guarda y da por revisado
create or replace function public.guardar_registro(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo administración'; end if;
  return public.guardar_registro_interno(p, 'admin');
end $$;

-- ---------- Enlaces ----------
create or replace function public.generar_enlace_parte(p_persona uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_token text;
begin
  if not public.is_admin() then raise exception 'Solo administración'; end if;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  update personal set parte_token = v_token where id = p_persona and encargado;
  if not found then raise exception 'Solo los encargados tienen enlace de parte'; end if;
  return v_token;
end $$;

create or replace function public.quitar_enlace_parte(p_persona uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Solo administración'; end if;
  update personal set parte_token = null where id = p_persona;
end $$;

-- ---------- Lo que ve el encargado con su enlace ----------
create or replace function public.parte_datos(p_token text) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  e personal;
  v_hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
  if length(coalesce(p_token, '')) < 32 then raise exception 'Enlace no válido'; end if;
  select * into e from personal where parte_token = p_token and encargado and activo;
  if not found then raise exception 'Enlace no válido o desactivado. Pide uno nuevo a administración.'; end if;

  return json_build_object(
    'hoy', v_hoy,
    'encargado', json_build_object('id', e.id, 'nombre', e.nombre),
    'equipo', coalesce((select json_agg(json_build_object('id', p.id, 'nombre', p.nombre) order by p.nombre)
                        from personal p where p.activo and p.equipo_de = e.id), '[]'),
    'personal', coalesce((select json_agg(json_build_object('id', p.id, 'nombre', p.nombre) order by p.nombre)
                          from personal p where p.activo and p.id <> e.id), '[]'),
    'vehiculos', coalesce((select json_agg(json_build_object('id', v.id, 'nombre', v.nombre, 'matricula', v.matricula) order by v.nombre)
                           from vehiculos v where v.activo), '[]'),
    'obras', coalesce((select json_agg(o.nombre order by o.nombre) from obras o where o.activo), '[]'),
    'partes', coalesce((
      select json_agg(json_build_object(
        'fecha', r.fecha, 'revisado', r.revisado, 'origen', r.origen,
        'vehiculo_id', r.vehiculo_id, 'conductor_id', r.conductor_id,
        'hora_salida', to_char(r.hora_salida, 'HH24:MI'), 'hora_vuelta', to_char(r.hora_vuelta, 'HH24:MI'),
        'actividad', r.actividad, 'incidencias', r.incidencias,
        'personas', (select coalesce(json_agg(rp.persona_id), '[]') from registro_personas rp where rp.registro_id = r.id),
        'sitios', (select coalesce(json_agg(s.nombre order by s.orden), '[]') from registro_sitios s where s.registro_id = r.id)
      ) order by r.fecha desc)
      from registros r where r.encargado_id = e.id and r.fecha between v_hoy - 7 and v_hoy), '[]')
  );
end $$;

create or replace function public.parte_enviar(p_token text, p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e personal;
  v_fecha date := (p->>'fecha')::date;
  v_hoy date := (now() at time zone 'Europe/Madrid')::date;
  r registros;
  v_personas jsonb;
begin
  if length(coalesce(p_token, '')) < 32 then raise exception 'Enlace no válido'; end if;
  select * into e from personal where parte_token = p_token and encargado and activo;
  if not found then raise exception 'Enlace no válido o desactivado. Pide uno nuevo a administración.'; end if;
  if v_fecha is null or v_fecha > v_hoy or v_fecha < v_hoy - 7 then
    raise exception 'Solo puedes enviar partes de los últimos 7 días.';
  end if;

  select * into r from registros where fecha = v_fecha and encargado_id = e.id;
  if found and r.revisado then
    raise exception 'Administración ya ha revisado el parte de ese día. Si hay que cambiar algo, avísales.';
  end if;

  -- El encargado siempre forma parte de su parte; solo personal activo
  select coalesce(jsonb_agg(distinct x), '[]'::jsonb) into v_personas
  from (
    select e.id::text as x
    union
    select y from jsonb_array_elements_text(coalesce(p->'personas', '[]'::jsonb)) y
    where exists (select 1 from personal pp where pp.id::text = y and pp.activo)
  ) t;

  return public.guardar_registro_interno(
    jsonb_build_object(
      'fecha', v_fecha,
      'encargado_id', e.id,
      'vehiculo_id', (select id from vehiculos where id::text = p->>'vehiculo_id' and activo),
      'conductor_id', case when p->>'conductor_id' is not null and v_personas ? (p->>'conductor_id') then p->>'conductor_id' end,
      'hora_salida', p->>'hora_salida',
      'hora_vuelta', p->>'hora_vuelta',
      'actividad', p->>'actividad',
      'incidencias', p->>'incidencias',
      'personas', v_personas,
      -- Del enlace solo se aceptan nombres de sitios (sin coordenadas)
      'sitios', coalesce((select jsonb_agg(jsonb_build_object('nombre', s)) from jsonb_array_elements_text(coalesce(p->'sitios', '[]'::jsonb)) s), '[]'::jsonb)
    ),
    'encargado');
end $$;

-- ---------- Permisos ----------
revoke execute on function public.generar_enlace_parte(uuid) from public, anon;
revoke execute on function public.quitar_enlace_parte(uuid) from public, anon;
grant  execute on function public.generar_enlace_parte(uuid) to authenticated;
grant  execute on function public.quitar_enlace_parte(uuid) to authenticated;
-- Las dos funciones del parte se usan SIN sesión: el token es la credencial
grant  execute on function public.parte_datos(text) to anon, authenticated;
grant  execute on function public.parte_enviar(text, jsonb) to anon, authenticated;
