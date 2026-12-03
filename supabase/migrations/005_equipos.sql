-- =====================================================================
-- OH FLEET · Equipos fijos: cada trabajador pertenece a un encargado
-- Al apuntar el registro del día, el equipo se rellena solo.
-- =====================================================================
alter table public.personal
  add column if not exists equipo_de uuid references public.personal(id) on delete set null;

create index if not exists personal_equipo_idx on public.personal (equipo_de);

-- Un encargado no pertenece al equipo de otro
alter table public.personal drop constraint if exists encargado_sin_equipo;
alter table public.personal add constraint encargado_sin_equipo check (not (encargado and equipo_de is not null));
