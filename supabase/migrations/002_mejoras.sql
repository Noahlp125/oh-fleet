-- =====================================================================
-- OH FLEET · Mejoras (fase 1.1)
--   1. Ubicación en directo durante el desplazamiento + mapa
--   2. Foto del cuentakilómetros al salir y al devolver
--   3. Fotos de daños en las incidencias
--   4. Caducidades de cada vehículo (ITV, seguro, revisión…)
--   5. Repostajes
--   6. (Avisos por correo: función "notificar", ver README)
--   7. Registro de cambios (auditoría)
-- Ejecutar entero en Supabase › SQL Editor, DESPUÉS de 001_oh_fleet.sql.
-- =====================================================================

-- ---------- 2 y 3. Columnas para fotos ----------
alter table public.desplazamientos
  add column if not exists foto_km_salida     text,
  add column if not exists foto_km_devolucion text,
  -- El trabajador decide al salir si comparte la ubicación durante el desplazamiento
  add column if not exists compartir_ubicacion boolean not null default false;
alter table public.incidencias
  add column if not exists fotos text[] not null default '{}';

-- Bucket privado de fotos. Cada usuario sube solo a su carpeta (<su id>/...)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy "subir fotos propias" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text and public.is_activo());
create policy "ver fotos propias o admin" on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos' and (public.is_admin() or (storage.foldername(name))[1] = auth.uid()::text));
create policy "admin borra fotos" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos' and public.is_admin());

-- Comprueba que una ruta de foto pertenece a quien la envía
create or replace function public.foto_propia(p_ruta text) returns boolean
language sql stable as $$
  select p_ruta is null or p_ruta like (auth.uid()::text || '/%');
$$;

-- ---------- 1. Ubicaciones durante el desplazamiento ----------
create table public.ubicaciones (
  id                 bigint generated always as identity primary key,
  desplazamiento_id  uuid not null references public.desplazamientos(id) on delete cascade,
  lat                double precision not null,
  lng                double precision not null,
  precision_m        real,
  created_at         timestamptz not null default now()
);
create index ubicaciones_desplazamiento_idx on public.ubicaciones (desplazamiento_id, created_at desc);
alter table public.ubicaciones enable row level security;
create policy "admin ve ubicaciones" on public.ubicaciones
  for select to authenticated using (public.is_admin());

-- Solo guarda posición si el trabajador tiene un desplazamiento ABIERTO
-- y como máximo una cada 90 segundos.
create or replace function public.registrar_ubicacion(
  p_lat double precision, p_lng double precision, p_precision real default null
) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_activo() then return false; end if;
  select id into v_id from desplazamientos
  where conductor_id = auth.uid() and devolucion_at is null and compartir_ubicacion;
  if not found then return false; end if;
  if exists (select 1 from ubicaciones where desplazamiento_id = v_id and created_at > now() - interval '90 seconds') then
    return false;
  end if;
  insert into ubicaciones (desplazamiento_id, lat, lng, precision_m) values (v_id, p_lat, p_lng, p_precision);
  return true;
end $$;

-- Última posición conocida de cada vehículo en uso (para el mapa del panel)
create or replace function public.posiciones_actuales()
returns table (desplazamiento_id uuid, vehiculo text, matricula text, conductor text, destino text,
               salida_at timestamptz, lat double precision, lng double precision, momento timestamptz, origen text)
language sql stable security definer set search_path = public as $$
  select d.id, v.nombre, v.matricula, p.nombre, d.destino, d.salida_at,
         coalesce(u.lat, d.salida_lat), coalesce(u.lng, d.salida_lng),
         case when u.id is not null then u.created_at else d.salida_at end,
         case when u.id is not null then 'directo' when d.salida_lat is not null then 'salida' else 'sin_ubicacion' end
  from desplazamientos d
  join vehiculos v on v.id = d.vehiculo_id
  join profiles p on p.id = d.conductor_id
  left join lateral (
    select x.id, x.lat, x.lng, x.created_at from ubicaciones x
    where x.desplazamiento_id = d.id order by x.created_at desc limit 1
  ) u on true
  where public.is_admin() and d.devolucion_at is null
  order by v.nombre;
$$;

-- Borra posiciones antiguas (proporcionalidad). Por defecto, más de 90 días.
create or replace function public.purgar_ubicaciones(p_dias integer default 90) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Solo administradores'; end if;
  delete from ubicaciones where created_at < now() - make_interval(days => p_dias);
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- 4. Caducidades de vehículos ----------
create table public.vencimientos (
  id             uuid primary key default gen_random_uuid(),
  vehiculo_id    uuid not null references public.vehiculos(id) on delete cascade,
  tipo           text not null,               -- ITV, Seguro, Revisión, Ruedas, Otro
  fecha          date not null,
  observaciones  text,
  created_at     timestamptz not null default now()
);
create index vencimientos_fecha_idx on public.vencimientos (fecha);
alter table public.vencimientos enable row level security;
create policy "admin gestiona vencimientos" on public.vencimientos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- 5. Repostajes ----------
create table public.repostajes (
  id                 uuid primary key default gen_random_uuid(),
  vehiculo_id        uuid not null references public.vehiculos(id),
  conductor_id       uuid references public.profiles(id),
  desplazamiento_id  uuid references public.desplazamientos(id) on delete set null,
  fecha              timestamptz not null default now(),
  litros             numeric(7,2) check (litros > 0),
  importe            numeric(8,2) check (importe >= 0),
  km                 integer check (km >= 0),
  ticket_path        text,
  created_at         timestamptz not null default now()
);
create index repostajes_vehiculo_idx on public.repostajes (vehiculo_id, fecha desc);
alter table public.repostajes enable row level security;
create policy "ver repostajes propios o admin" on public.repostajes
  for select to authenticated using (conductor_id = auth.uid() or public.is_admin());
create policy "admin gestiona repostajes" on public.repostajes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.registrar_repostaje(
  p_litros numeric, p_importe numeric, p_km integer default null, p_ticket_path text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare d desplazamientos; v_id uuid;
begin
  if not public.is_activo() then raise exception 'Usuario no autorizado'; end if;
  if not public.foto_propia(p_ticket_path) then raise exception 'Foto no válida'; end if;
  select * into d from desplazamientos where conductor_id = auth.uid() and devolucion_at is null;
  if not found then raise exception 'Solo puedes registrar un repostaje con un vehículo en uso.'; end if;
  insert into repostajes (vehiculo_id, conductor_id, desplazamiento_id, litros, importe, km, ticket_path)
  values (d.vehiculo_id, auth.uid(), d.id, p_litros, p_importe, p_km, p_ticket_path)
  returning id into v_id;
  return v_id;
end $$;

-- ---------- 2. Salida y devolución con foto ----------
drop function if exists public.registrar_salida(uuid, integer, text, text, double precision, double precision, text[]);
drop function if exists public.registrar_devolucion(integer, double precision, double precision, text, text);

create or replace function public.registrar_salida(
  p_vehiculo_id   uuid,
  p_km_inicial    integer,
  p_destino       text,
  p_motivo        text,
  p_lat           double precision default null,
  p_lng           double precision default null,
  p_acompanantes  text[] default '{}',
  p_foto_km       text default null,
  p_compartir_ubicacion boolean default false
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_nombre text;
begin
  if not public.is_activo() then raise exception 'Usuario no autorizado'; end if;
  if not public.foto_propia(p_foto_km) then raise exception 'Foto no válida'; end if;
  if exists (select 1 from desplazamientos where conductor_id = auth.uid() and devolucion_at is null) then
    raise exception 'Ya tienes un desplazamiento abierto. Registra primero la devolución.';
  end if;
  if not exists (select 1 from vehiculos where id = p_vehiculo_id and activo) then
    raise exception 'Vehículo no disponible.';
  end if;
  if exists (select 1 from desplazamientos where vehiculo_id = p_vehiculo_id and devolucion_at is null) then
    raise exception 'Este vehículo ya está en uso.';
  end if;
  if coalesce(trim(p_destino), '') = '' or coalesce(trim(p_motivo), '') = '' then
    raise exception 'Indica el destino y el motivo.';
  end if;

  insert into desplazamientos (vehiculo_id, conductor_id, km_inicial, destino, motivo, salida_lat, salida_lng, foto_km_salida, compartir_ubicacion)
  values (p_vehiculo_id, auth.uid(), p_km_inicial, trim(p_destino), trim(p_motivo), p_lat, p_lng, p_foto_km, coalesce(p_compartir_ubicacion, false))
  returning id into v_id;

  foreach v_nombre in array coalesce(p_acompanantes, '{}') loop
    if length(trim(v_nombre)) > 0 then
      insert into acompanantes (desplazamiento_id, nombre) values (v_id, trim(v_nombre));
    end if;
  end loop;
  return v_id;
exception
  when exclusion_violation then
    raise exception 'El vehículo o el trabajador ya tienen un desplazamiento abierto.';
end $$;

create or replace function public.registrar_devolucion(
  p_km_final           integer,
  p_lat                double precision default null,
  p_lng                double precision default null,
  p_incidencias        text default null,
  p_observaciones      text default null,
  p_foto_km            text default null,
  p_fotos_incidencia   text[] default '{}'
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  d desplazamientos;
  f text;
begin
  if not public.is_activo() then raise exception 'Usuario no autorizado'; end if;
  if not public.foto_propia(p_foto_km) then raise exception 'Foto no válida'; end if;
  foreach f in array coalesce(p_fotos_incidencia, '{}') loop
    if not public.foto_propia(f) then raise exception 'Foto no válida'; end if;
  end loop;
  select * into d from desplazamientos where conductor_id = auth.uid() and devolucion_at is null for update;
  if not found then raise exception 'No tienes ningún desplazamiento abierto.'; end if;
  if p_km_final < d.km_inicial then
    raise exception 'El kilometraje final (%) no puede ser menor que el inicial (%).', p_km_final, d.km_inicial;
  end if;

  update desplazamientos set
    devolucion_at      = now(),
    km_final           = p_km_final,
    devolucion_lat     = p_lat,
    devolucion_lng     = p_lng,
    incidencias        = nullif(trim(p_incidencias), ''),
    observaciones      = nullif(trim(p_observaciones), ''),
    foto_km_devolucion = p_foto_km
  where id = d.id;

  update vehiculos set km_actual = p_km_final where id = d.vehiculo_id;

  if nullif(trim(p_incidencias), '') is not null or cardinality(coalesce(p_fotos_incidencia, '{}')) > 0 then
    insert into incidencias (desplazamiento_id, vehiculo_id, descripcion, fotos)
    values (d.id, d.vehiculo_id, coalesce(nullif(trim(p_incidencias), ''), 'Fotos de daños sin descripción'), coalesce(p_fotos_incidencia, '{}'));
  end if;

  return p_km_final - d.km_inicial;
end $$;

-- ---------- Alertas ampliadas (caducidades) ----------
create or replace function public.alertas(p_horas_max integer default 10)
returns table (tipo text, descripcion text, referencia uuid, fecha timestamptz)
language sql stable security definer set search_path = public as $$
  select 'fuera_demasiado', v.nombre || ' lleva más de ' || p_horas_max || ' h fuera (' || p.nombre || ')', d.id, d.salida_at
  from desplazamientos d join vehiculos v on v.id = d.vehiculo_id join profiles p on p.id = d.conductor_id
  where public.is_admin() and d.devolucion_at is null and d.salida_at < now() - make_interval(hours => p_horas_max)
  union all
  select 'sin_cerrar', 'Devolución sin registrar: ' || v.nombre || ' · ' || p.nombre || ' (salió el ' || to_char(d.salida_at at time zone 'Europe/Madrid', 'DD/MM') || ')', d.id, d.salida_at
  from desplazamientos d join vehiculos v on v.id = d.vehiculo_id join profiles p on p.id = d.conductor_id
  where public.is_admin() and d.devolucion_at is null
    and (d.salida_at at time zone 'Europe/Madrid')::date < (now() at time zone 'Europe/Madrid')::date
  union all
  select 'incidencia', 'Incidencia pendiente · ' || v.nombre || ': ' || left(i.descripcion, 80), i.id, i.created_at
  from incidencias i join vehiculos v on v.id = i.vehiculo_id
  where public.is_admin() and i.estado = 'pendiente'
  union all
  select 'multa', 'Multa sin identificar · ' || v.nombre || ' · ' || to_char(m.fecha_hora at time zone 'Europe/Madrid', 'DD/MM HH24:MI'), m.id, m.fecha_hora
  from multas m join vehiculos v on v.id = m.vehiculo_id
  where public.is_admin() and m.estado = 'pendiente'
  union all
  select 'caducidad',
         case when c.fecha < current_date then c.tipo || ' caducada · ' || v.nombre || ' (' || to_char(c.fecha, 'DD/MM/YYYY') || ')'
              else c.tipo || ' caduca el ' || to_char(c.fecha, 'DD/MM/YYYY') || ' · ' || v.nombre end,
         c.id, c.fecha::timestamptz
  from vencimientos c join vehiculos v on v.id = c.vehiculo_id
  where public.is_admin() and v.activo and c.fecha <= current_date + 30
  order by 4 desc;
$$;

-- ---------- 7. Registro de cambios (auditoría) ----------
create table public.auditoria (
  id              bigint generated always as identity primary key,
  tabla           text not null,
  accion          text not null,           -- INSERT, UPDATE, DELETE
  registro_id     text,
  usuario_id      uuid,
  usuario_nombre  text,
  antes           jsonb,
  despues         jsonb,
  created_at      timestamptz not null default now()
);
create index auditoria_fecha_idx on public.auditoria (created_at desc);
alter table public.auditoria enable row level security;
-- Solo lectura para admin. Nadie puede modificarla ni borrarla desde la app.
create policy "admin lee auditoria" on public.auditoria
  for select to authenticated using (public.is_admin());

create or replace function public.auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nombre text; v_fila jsonb;
begin
  -- Abrir la app actualiza "ultimo_acceso": eso no es un cambio relevante
  if tg_table_name = 'profiles' and tg_op = 'UPDATE'
     and (to_jsonb(new) - 'ultimo_acceso') = (to_jsonb(old) - 'ultimo_acceso') then
    return new;
  end if;
  select nombre into v_nombre from profiles where id = auth.uid();
  v_fila := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into auditoria (tabla, accion, registro_id, usuario_id, usuario_nombre, antes, despues)
  values (tg_table_name, tg_op, v_fila->>'id', auth.uid(), coalesce(v_nombre, 'Sistema'),
          case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['vehiculos', 'desplazamientos', 'multas', 'incidencias', 'profiles', 'vencimientos', 'repostajes'] loop
    execute format('create trigger auditar_%1$s after insert or update or delete on public.%1$s
                    for each row execute function public.auditar()', t);
  end loop;
end $$;

-- ---------- Permisos de ejecución ----------
revoke execute on function public.registrar_ubicacion(double precision, double precision, real) from public, anon;
revoke execute on function public.posiciones_actuales() from public, anon;
revoke execute on function public.purgar_ubicaciones(integer) from public, anon;
revoke execute on function public.registrar_repostaje(numeric, numeric, integer, text) from public, anon;
revoke execute on function public.registrar_salida(uuid, integer, text, text, double precision, double precision, text[], text, boolean) from public, anon;
revoke execute on function public.registrar_devolucion(integer, double precision, double precision, text, text, text, text[]) from public, anon;
grant execute on function public.registrar_ubicacion(double precision, double precision, real) to authenticated;
grant execute on function public.posiciones_actuales() to authenticated;
grant execute on function public.purgar_ubicaciones(integer) to authenticated;
grant execute on function public.registrar_repostaje(numeric, numeric, integer, text) to authenticated;
grant execute on function public.registrar_salida(uuid, integer, text, text, double precision, double precision, text[], text, boolean) to authenticated;
grant execute on function public.registrar_devolucion(integer, double precision, double precision, text, text, text, text[]) to authenticated;
