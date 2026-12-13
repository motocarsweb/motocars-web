grant select on public.metricas_comerciales_diarias to authenticated;

create policy metricas_comerciales_lectura_admin
on public.metricas_comerciales_diarias
for select
to authenticated
using (
  exists (
    select 1
    from public.usuarios_permisos p
    where p.user_id = (select auth.uid())
      and p.rol = 'administrador'
      and p.activo = true
  )
);
