create or replace function public.contar_solicitudes_credito_estadisticas(p_desde timestamptz, p_hasta timestamptz)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.usuarios_permisos
    where user_id = auth.uid() and rol = 'administrador' and activo = true
  ) then
    raise exception 'Acceso restringido a administradores' using errcode = '42501';
  end if;
  return (select count(*) from public.solicitudes_credito
    where created_at >= p_desde and created_at < p_hasta);
end;
$$;
revoke all on function public.contar_solicitudes_credito_estadisticas(timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.contar_solicitudes_credito_estadisticas(timestamptz,timestamptz) to authenticated;
