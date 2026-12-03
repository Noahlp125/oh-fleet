-- =====================================================================
-- OH FLEET · Esquema inicial
-- Sistema de gestión y trazabilidad de vehículos · OH Casas Modulares
-- Ejecutar entero en Supabase › SQL Editor (o con `supabase db push`).
-- =====================================================================

create extension if not exists btree_gist;

-- ---------- Tipos ----------
create type public.rol_usuario as enum ('trabajador', 'admin');
create type public.estado_multa as enum ('pendiente', 'identificada', 'notificada', 'pagada', 'recurrida');
create type public.estado_incidencia as enum ('pendiente', 'revisada');

-- ---------- Tablas ----------
create table public.profiles (
  id                  uuid primary key references auth.users(id) on delete cascade,
  nombre              text not null,
  usuario             text not null unique,
  rol                 public.rol_usuario not null default 'trabajador',
  activo              boolean not null default true,
  sesion_revocada_at  timestamptz,
  ultimo_acceso       timestamptz,
  created_at          timestamptz not null default now()
);

create table public.vehiculos (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,                 -- p. ej. "Ford Transit"
  matricula   text not null unique,
  km_actual   integer check (km_actual >= 0),
  activo      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.desplazamientos (
  id              uuid primary key default gen_random_uuid(),
  vehiculo_id     uuid not null references public.vehiculos(id),
  conductor_id    uuid not null references public.profiles(id),
  salida_at       timestamptz not null default now(),
  km_inicial      integer not null check (km_inicial >= 0),
  destino         text not null,
  motivo          text not null,
  salida_lat      double precision,
  salida_lng      double precision,
  devolucion_at   timestamptz,
  km_final        integer,
  devolucion_lat  double precision,
  devolucion_lng  double precision,
  incidencias     text,
  observaciones   text,
  km_recorridos   integer generated always as (km_final - km_inicial) stored,
  created_at      timestamptz not null default now(),
  constraint km_coherentes     check (km_final is null or km_final >= km_inicial),
  constraint fechas_coherentes check (devolucion_at is null or devolucion_at >= salida_at),
  -- Dos personas no pueden tener el mismo vehículo a la vez (ni en el historial)
  constraint vehiculo_sin_solapes exclude using gist (
    vehiculo_id with =,
    tstzrange(salida_at, coalesce(devolucion_at, 'infinity'::timestamptz)) with &&
  ),
  -- Un trabajador no puede tener dos desplazamientos a la vez
  constraint conductor_sin_solapes exclude using gist (
    conductor_id with =,
    tstzrange(salida_at, coalesce(devolucion_at, 'infinity'::timestamptz)) with &&
  )
);
create index desplazamientos_vehiculo_idx  on public.desplazamientos (vehiculo_id, salida_at desc);
create index desplazamientos_conductor_idx on public.desplazamientos (conductor_id, salida_at desc);

create table public.acompanantes (
  id                 uuid primary key default gen_random_uuid(),
  desplazamiento_id  uuid not null references public.desplazamientos(id) on delete cascade,
  nombre             text not null check (length(trim(nombre)) > 0)
);
create index acompanantes_desplazamiento_idx on public.acompanantes (desplazamiento_id);

create table public.incidencias (
  id                 uuid primary key default gen_random_uuid(),
  desplazamiento_id  uuid references public.desplazamientos(id) on delete set null,
  vehiculo_id        uuid not null references public.vehiculos(id),
  descripcion        text not null,
  estado             public.estado_incidencia not null default 'pendiente',
  created_at         timestamptz not null default now()
);

create table public.multas (
  id                 uuid primary key default gen_random_uuid(),
  vehiculo_id        uuid not null references public.vehiculos(id),
  fecha_hora         timestamptz not null,
  importe            numeric(10,2),
  estado             public.estado_multa not null default 'pendiente',
  desplazamiento_id  uuid references public.desplazamientos(id) on delete set null,
  conductor_id       uuid references public.profiles(id),
  observaciones      text,
  documento_path     text,   -- ruta en el bucket privado "multas"
  created_at         timestamptz not null default now()
);

-- ---------- Funciones auxiliares de permisos ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and rol = 'admin' and activo);
$$;

create or replace function public.is_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and activo);
$$;

-- ---------- Seguridad a nivel de fila (RLS) ----------
alter table public.profiles        enable row level security;
alter table public.vehiculos       enable row level security;
alter table public.desplazamientos enable row level security;
alter table public.acompanantes    enable row level security;
alter table public.incidencias     enable row level security;
alter table public.multas          enable row level security;

create policy "perfil propio o admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "admin gestiona perfiles" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "ver vehiculos" on public.vehiculos
  for select to authenticated using (public.is_activo());
create policy "admin gestiona vehiculos" on public.vehiculos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Los trabajadores solo ven sus desplazamientos; escriben a través de las funciones de abajo
create policy "ver desplazamientos propios o admin" on public.desplazamientos
  for select to authenticated using ((conductor_id = auth.uid() and public.is_activo()) or public.is_admin());
create policy "admin gestiona desplazamientos" on public.desplazamientos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "ver acompanantes" on public.acompanantes
  for select to authenticated using (
    public.is_admin() or exists (
      select 1 from public.desplazamientos d
      where d.id = desplazamiento_id and d.conductor_id = auth.uid()
    )
  );
create policy "admin gestiona acompanantes" on public.acompanantes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin gestiona incidencias" on public.incidencias
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin gestiona multas" on public.multas
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Acciones de la app ----------

-- Llamada al abrir la app: actualiza el último acceso y devuelve el perfil
create or replace function public.marcar_acceso() returns json
language plpgsql security definer set search_path = public as $$
declare v json;
begin
  update profiles set ultimo_acceso = now() where id = auth.uid();
  select row_to_json(p) into v
  from (select id, nombre, usuario, rol, activo, sesion_revocada_at from profiles where id = auth.uid()) p;
  return v;
end $$;

-- Estado de la flota (los trabajadores no ven quién lleva cada coche, solo si está libre)
create or replace function public.estado_flota()
returns table (vehiculo_id uuid, nombre text, matricula text, km_actual integer,
               en_uso boolean, responsable text, desde timestamptz)
language sql stable security definer set search_path = public as $$
  select v.id, v.nombre, v.matricula, v.km_actual,
         d.id is not null,
         case when public.is_admin() then coalesce(p.nombre, ult.nombre) end,
         d.salida_at
  from vehiculos v
  left join desplazamientos d on d.vehiculo_id = v.id and d.devolucion_at is null
  left join profiles p on p.id = d.conductor_id
  left join lateral (
    select pr.nombre from desplazamientos dd join profiles pr on pr.id = dd.conductor_id
    where dd.vehiculo_id = v.id order by dd.salida_at desc limit 1
  ) ult on true
  where v.activo and public.is_activo()
  order by v.nombre;
$$;

create or replace function public.registrar_salida(
  p_vehiculo_id   uuid,
  p_km_inicial    integer,
  p_destino       text,
  p_motivo        text,
  p_lat           double precision default null,
  p_lng           double precision default null,
  p_acompanantes  text[] default '{}'
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_nombre text;
begin
  if not public.is_activo() then
    raise exception 'Usuario no autorizado';
  end if;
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

  insert into desplazamientos (vehiculo_id, conductor_id, km_inicial, destino, motivo, salida_lat, salida_lng)
  values (p_vehiculo_id, auth.uid(), p_km_inicial, trim(p_destino), trim(p_motivo), p_lat, p_lng)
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
  p_km_final       integer,
  p_lat            double precision default null,
  p_lng            double precision default null,
  p_incidencias    text default null,
  p_observaciones  text default null
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  d desplazamientos;
begin
  if not public.is_activo() then
    raise exception 'Usuario no autorizado';
  end if;
  select * into d from desplazamientos
  where conductor_id = auth.uid() and devolucion_at is null
  for update;
  if not found then
    raise exception 'No tienes ningún desplazamiento abierto.';
  end if;
  if p_km_final < d.km_inicial then
    raise exception 'El kilometraje final (%) no puede ser menor que el inicial (%).', p_km_final, d.km_inicial;
  end if;

  update desplazamientos set
    devolucion_at  = now(),
    km_final       = p_km_final,
    devolucion_lat = p_lat,
    devolucion_lng = p_lng,
    incidencias    = nullif(trim(p_incidencias), ''),
    observaciones  = nullif(trim(p_observaciones), '')
  where id = d.id;

  update vehiculos set km_actual = p_km_final where id = d.vehiculo_id;

  if nullif(trim(p_incidencias), '') is not null then
    insert into incidencias (desplazamiento_id, vehiculo_id, descripcion)
    values (d.id, d.vehiculo_id, trim(p_incidencias));
  end if;

  return p_km_final - d.km_inicial;
end $$;

-- ¿Quién usaba el vehículo en este momento? (solo admin)
create or replace function public.quien_conducia(p_vehiculo_id uuid, p_momento timestamptz)
returns table (desplazamiento_id uuid, conductor_id uuid, conductor text, acompanantes text,
               salida_at timestamptz, devolucion_at timestamptz, km_inicial integer,
               km_final integer, destino text, motivo text)
language sql stable security definer set search_path = public as $$
  select d.id, d.conductor_id, p.nombre,
         (select string_agg(a.nombre, ', ') from acompanantes a where a.desplazamiento_id = d.id),
         d.salida_at, d.devolucion_at, d.km_inicial, d.km_final, d.destino, d.motivo
  from desplazamientos d
  join profiles p on p.id = d.conductor_id
  where public.is_admin()
    and d.vehiculo_id = p_vehiculo_id
    and d.salida_at <= p_momento
    and coalesce(d.devolucion_at, 'infinity'::timestamptz) >= p_momento;
$$;

-- Alertas automáticas (solo admin)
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
  order by 4 desc;
$$;

-- Al registrar una multa se identifica sola al conductor si hay desplazamiento a esa hora
create or replace function public.identificar_multa() returns trigger
language plpgsql security definer set search_path = public as $$
declare d desplazamientos;
begin
  if new.conductor_id is null then
    select * into d from desplazamientos
    where vehiculo_id = new.vehiculo_id
      and salida_at <= new.fecha_hora
      and coalesce(devolucion_at, 'infinity'::timestamptz) >= new.fecha_hora
    limit 1;
    if found then
      new.desplazamiento_id := d.id;
      new.conductor_id := d.conductor_id;
      if new.estado = 'pendiente' then new.estado := 'identificada'; end if;
    end if;
  end if;
  return new;
end $$;

create trigger multas_identificar
  before insert or update of vehiculo_id, fecha_hora on public.multas
  for each row execute function public.identificar_multa();

-- ---------- Permisos de ejecución ----------
revoke execute on function public.marcar_acceso()                 from public, anon;
revoke execute on function public.estado_flota()                  from public, anon;
revoke execute on function public.registrar_salida(uuid, integer, text, text, double precision, double precision, text[]) from public, anon;
revoke execute on function public.registrar_devolucion(integer, double precision, double precision, text, text) from public, anon;
revoke execute on function public.quien_conducia(uuid, timestamptz) from public, anon;
revoke execute on function public.alertas(integer)                from public, anon;
grant  execute on function public.marcar_acceso()                 to authenticated;
grant  execute on function public.estado_flota()                  to authenticated;
grant  execute on function public.registrar_salida(uuid, integer, text, text, double precision, double precision, text[]) to authenticated;
grant  execute on function public.registrar_devolucion(integer, double precision, double precision, text, text) to authenticated;
grant  execute on function public.quien_conducia(uuid, timestamptz) to authenticated;
grant  execute on function public.alertas(integer)                to authenticated;

-- ---------- Documentos de multas (bucket privado) ----------
insert into storage.buckets (id, name, public) values ('multas', 'multas', false)
on conflict (id) do nothing;

create policy "admin lee documentos de multas" on storage.objects
  for select to authenticated using (bucket_id = 'multas' and public.is_admin());
create policy "admin sube documentos de multas" on storage.objects
  for insert to authenticated with check (bucket_id = 'multas' and public.is_admin());
create policy "admin borra documentos de multas" on storage.objects
  for delete to authenticated using (bucket_id = 'multas' and public.is_admin());

-- ---------- Datos de ejemplo (descomenta y pon las matrículas reales) ----------
-- insert into public.vehiculos (nombre, matricula, km_actual) values
--   ('Ford Transit',    '0000 AAA', 0),
--   ('Renault Kangoo',  '0000 BBB', 0),
--   ('Peugeot Partner', '0000 CCC', 0);
