-- =====================================================================
-- OH FLEET · Registro diario (sin app para trabajadores)
-- Administración llama a los encargados al final del día y apunta:
-- quién fue, en qué vehículo, quién conducía, horas, sitios y qué hicieron.
-- Ejecutar en Supabase › SQL Editor DESPUÉS de 001 y 002.
-- =====================================================================

-- ---------- Personal (no necesitan usuario ni app) ----------
create table public.personal (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  encargado   boolean not null default false,
  activo      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------- Obras y sitios guardados ----------
create table public.obras (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  direccion   text,
  lat         double precision,
  lng         double precision,
  activo      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------- Registro diario: uno por encargado y día ----------
create table public.registros (
  id                    uuid primary key default gen_random_uuid(),
  fecha                 date not null,
  encargado_id          uuid not null references public.personal(id),
  vehiculo_id           uuid references public.vehiculos(id),
  conductor_id          uuid references public.personal(id),
  hora_salida           time,
  hora_vuelta           time,
  actividad             text,
  incidencias           text,
  incidencia_revisada   boolean not null default false,
  creado_por            uuid default auth.uid() references public.profiles(id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  constraint un_registro_por_encargado_y_dia unique (fecha, encargado_id),
  constraint horas_coherentes check (hora_salida is null or hora_vuelta is null or hora_vuelta >= hora_salida),
  constraint conductor_si_hay_vehiculo check (conductor_id is null or vehiculo_id is not null),
  -- Un vehículo no puede estar en dos equipos a la vez el mismo día
  constraint vehiculo_sin_solapes_dia exclude using gist (
    vehiculo_id with =,
    tsrange(fecha + coalesce(hora_salida, '00:00'::time), fecha + coalesce(hora_vuelta, '23:59:59'::time), '[]') with &&
  ) where (vehiculo_id is not null)
);
create index registros_fecha_idx on public.registros (fecha desc);

create table public.registro_personas (
  registro_id  uuid not null references public.registros(id) on delete cascade,
  persona_id   uuid not null references public.personal(id),
  primary key (registro_id, persona_id)
);

create table public.registro_sitios (
  id           uuid primary key default gen_random_uuid(),
  registro_id  uuid not null references public.registros(id) on delete cascade,
  orden        integer not null,
  obra_id      uuid references public.obras(id) on delete set null,
  nombre       text not null,
  lat          double precision,
  lng          double precision,
  hora         time
);
create index registro_sitios_registro_idx on public.registro_sitios (registro_id, orden);

-- ---------- Multas: identificar también con el registro diario ----------
alter table public.multas
  add column if not exists registro_id uuid references public.registros(id) on delete set null,
  add column if not exists persona_id  uuid references public.personal(id);

create or replace function public.identificar_multa() returns trigger
language plpgsql security definer set search_path = public as $$
declare d desplazamientos; r registros; v_local timestamp;
begin
  if new.conductor_id is null and new.persona_id is null then
    -- 1) Desplazamientos registrados con la app (versión anterior)
    select * into d from desplazamientos
    where vehiculo_id = new.vehiculo_id and salida_at <= new.fecha_hora
      and coalesce(devolucion_at, 'infinity'::timestamptz) >= new.fecha_hora
    limit 1;
    if found then
      new.desplazamiento_id := d.id;
      new.conductor_id := d.conductor_id;
    else
      -- 2) Registro diario: mismo día y dentro de las horas apuntadas
      v_local := new.fecha_hora at time zone 'Europe/Madrid';
      select * into r from registros
      where vehiculo_id = new.vehiculo_id and fecha = v_local::date
        and v_local::time between coalesce(hora_salida, '00:00') and coalesce(hora_vuelta, '23:59:59')
      limit 1;
      if found then
        new.registro_id := r.id;
        new.persona_id := r.conductor_id;
      end if;
    end if;
    if (new.conductor_id is not null or new.persona_id is not null) and new.estado = 'pendiente' then
      new.estado := 'identificada';
    end if;
  end if;
  return new;
end $$;

-- ¿Quién llevaba el vehículo en este momento?
create or replace function public.quien_llevaba(p_vehiculo_id uuid, p_momento timestamptz)
returns table (registro_id uuid, fecha date, encargado text, conductor text, equipo text,
               hora_salida time, hora_vuelta time, sitios text, actividad text)
language sql stable security definer set search_path = public as $$
  select r.id, r.fecha, e.nombre, c.nombre,
         (select string_agg(p.nombre, ', ' order by p.nombre) from registro_personas rp join personal p on p.id = rp.persona_id where rp.registro_id = r.id),
         r.hora_salida, r.hora_vuelta,
         (select string_agg(s.nombre, ' → ' order by s.orden) from registro_sitios s where s.registro_id = r.id),
         r.actividad
  from registros r
  join personal e on e.id = r.encargado_id
  left join personal c on c.id = r.conductor_id
  where public.is_admin()
    and r.vehiculo_id = p_vehiculo_id
    and r.fecha = (p_momento at time zone 'Europe/Madrid')::date
    and (p_momento at time zone 'Europe/Madrid')::time between coalesce(r.hora_salida, '00:00') and coalesce(r.hora_vuelta, '23:59:59');
$$;

-- Guarda el registro de un encargado (crea o reemplaza) con su equipo y sus sitios, todo de una vez
create or replace function public.guardar_registro(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_sitio jsonb;
  v_orden integer := 0;
begin
  if not public.is_admin() then raise exception 'Solo administración'; end if;

  insert into registros (fecha, encargado_id, vehiculo_id, conductor_id, hora_salida, hora_vuelta, actividad, incidencias)
  values (
    (p->>'fecha')::date,
    (p->>'encargado_id')::uuid,
    nullif(p->>'vehiculo_id', '')::uuid,
    nullif(p->>'conductor_id', '')::uuid,
    nullif(p->>'hora_salida', '')::time,
    nullif(p->>'hora_vuelta', '')::time,
    nullif(trim(p->>'actividad'), ''),
    nullif(trim(p->>'incidencias'), '')
  )
  on conflict (fecha, encargado_id) do update set
    vehiculo_id  = excluded.vehiculo_id,
    conductor_id = excluded.conductor_id,
    hora_salida  = excluded.hora_salida,
    hora_vuelta  = excluded.hora_vuelta,
    actividad    = excluded.actividad,
    -- si cambian las incidencias, vuelven a estar pendientes de revisar
    incidencia_revisada = case when registros.incidencias is distinct from excluded.incidencias then false else registros.incidencia_revisada end,
    incidencias  = excluded.incidencias,
    updated_at   = now()
  returning id into v_id;

  delete from registro_personas where registro_id = v_id;
  insert into registro_personas (registro_id, persona_id)
  select distinct v_id, x::uuid from jsonb_array_elements_text(coalesce(p->'personas', '[]'::jsonb)) x;

  delete from registro_sitios where registro_id = v_id;
  for v_sitio in select * from jsonb_array_elements(coalesce(p->'sitios', '[]'::jsonb)) loop
    v_orden := v_orden + 1;
    insert into registro_sitios (registro_id, orden, obra_id, nombre, lat, lng, hora)
    values (v_id, v_orden, nullif(v_sitio->>'obra_id', '')::uuid, v_sitio->>'nombre',
            nullif(v_sitio->>'lat', '')::double precision, nullif(v_sitio->>'lng', '')::double precision,
            nullif(v_sitio->>'hora', '')::time);
  end loop;

  return v_id;
exception
  when exclusion_violation then
    raise exception 'Ese vehículo ya está apuntado en otro equipo ese día a esas horas.';
end $$;

-- ---------- Alertas (registro diario) ----------
create or replace function public.alertas(p_horas_max integer default 10)
returns table (tipo text, descripcion text, referencia uuid, fecha timestamptz)
language sql stable security definer set search_path = public as $$
  select 'incidencia', 'Incidencia · ' || coalesce(v.nombre, 'sin vehículo') || ' (' || e.nombre || ', ' || to_char(r.fecha, 'DD/MM') || '): ' || left(r.incidencias, 80), r.id, r.fecha::timestamptz
  from registros r join personal e on e.id = r.encargado_id left join vehiculos v on v.id = r.vehiculo_id
  where public.is_admin() and r.incidencias is not null and not r.incidencia_revisada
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

-- ---------- Seguridad: todo solo para administración ----------
alter table public.personal          enable row level security;
alter table public.obras             enable row level security;
alter table public.registros         enable row level security;
alter table public.registro_personas enable row level security;
alter table public.registro_sitios   enable row level security;

create policy "admin personal"          on public.personal          for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin obras"             on public.obras             for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin registros"         on public.registros         for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin registro_personas" on public.registro_personas for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin registro_sitios"   on public.registro_sitios   for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Los administradores también pueden leer la flota sin pasar por la app antigua
-- (la política "ver vehiculos" ya lo permite a usuarios activos).

-- ---------- Registro de cambios ----------
do $$
declare t text;
begin
  foreach t in array array['personal', 'obras', 'registros'] loop
    execute format('create trigger auditar_%1$s after insert or update or delete on public.%1$s
                    for each row execute function public.auditar()', t);
  end loop;
end $$;

-- ---------- Permisos ----------
revoke execute on function public.quien_llevaba(uuid, timestamptz) from public, anon;
revoke execute on function public.guardar_registro(jsonb) from public, anon;
grant  execute on function public.quien_llevaba(uuid, timestamptz) to authenticated;
grant  execute on function public.guardar_registro(jsonb) to authenticated;
