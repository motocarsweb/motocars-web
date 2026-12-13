create table if not exists public.metricas_comerciales_diarias (
  fecha date not null,
  evento text not null check (evento in ('visualizacion', 'whatsapp')),
  unidad text not null check (length(unidad) between 1 and 100),
  cantidad bigint not null default 0 check (cantidad >= 0),
  primary key (fecha, evento, unidad)
);

alter table public.metricas_comerciales_diarias enable row level security;
revoke all on public.metricas_comerciales_diarias from public, anon, authenticated;
grant select, insert, update on public.metricas_comerciales_diarias to service_role;

create or replace function public.incrementar_metrica_comercial(p_evento text, p_unidad text)
returns void
language sql
security invoker
set search_path = ''
as $$
  insert into public.metricas_comerciales_diarias (fecha, evento, unidad, cantidad)
  values ((now() at time zone 'America/Argentina/Buenos_Aires')::date, p_evento, p_unidad, 1)
  on conflict (fecha, evento, unidad)
  do update set cantidad = public.metricas_comerciales_diarias.cantidad + 1;
$$;

revoke all on function public.incrementar_metrica_comercial(text, text) from public, anon, authenticated;
grant execute on function public.incrementar_metrica_comercial(text, text) to service_role;
