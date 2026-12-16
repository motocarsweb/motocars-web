-- Accesos comerciales delegados: el rol del usuario sigue siendo vendedor.
-- No se abren créditos, caja, configuración, estadísticas ni datos de otros referidos.
create table public.usuarios_modulos (
  user_id uuid primary key references public.usuarios_permisos(user_id) on delete cascade,
  modulos text[] not null default '{}',
  constraint usuarios_modulos_validos check (
    array_position(modulos, null) is null
    and modulos <@ array['vehiculos','clientes','recibos','presupuestos','solicitudes-web','operaciones']::text[]
  )
);
alter table public.usuarios_modulos enable row level security;
revoke all on public.usuarios_modulos from public, anon, authenticated;
grant select, insert, update on public.usuarios_modulos to authenticated;

create policy empleados_ver_permisos on public.usuarios_modulos for select to authenticated
  using (user_id = (select auth.uid()) or (select private.es_administrador()));
create policy empleados_admin_insert on public.usuarios_modulos for insert to authenticated
  with check ((select private.es_administrador()));
create policy empleados_admin_update on public.usuarios_modulos for update to authenticated
  using ((select private.es_administrador())) with check ((select private.es_administrador()));
create policy empleados_admin_ver_vendedores on public.usuarios_permisos for select to authenticated
  using (rol = 'vendedor' and (select private.es_administrador()));

create function private.tiene_modulo_vendedor(p_modulo text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.usuarios_permisos u
    join public.usuarios_modulos m on m.user_id = u.user_id
    where u.user_id = (select auth.uid()) and u.rol = 'vendedor'
      and u.activo and nullif(btrim(u.codigo_referido), '') is not null
      and p_modulo = any(m.modulos)
  );
$$;
revoke all on function private.tiene_modulo_vendedor(text) from public, anon, authenticated;
grant execute on function private.tiene_modulo_vendedor(text) to authenticated;

-- Políticas independientes por acción. Sin DELETE para empleados.
create policy empleado_leer on public.vehiculos for select to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')));
create policy empleado_crear on public.vehiculos for insert to authenticated with check ((select private.tiene_modulo_vendedor('vehiculos')) and (lower(btrim(coalesce(estado,''))) not in ('cancelado','cancelada','anulado','anulada','eliminado','eliminada','baja','retirado','retirada')));
create policy empleado_editar on public.vehiculos for update to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')) and (lower(btrim(coalesce(estado,''))) not in ('cancelado','cancelada','anulado','anulada','eliminado','eliminada','baja','retirado','retirada'))) with check ((select private.tiene_modulo_vendedor('vehiculos')) and (lower(btrim(coalesce(estado,''))) not in ('cancelado','cancelada','anulado','anulada','eliminado','eliminada','baja','retirado','retirada')));
create policy empleado_no_eliminar on public.vehiculos as restrictive for delete to authenticated using ((select private.es_administrador()));

create policy empleado_leer on public.clientes for select to authenticated using ((select private.tiene_modulo_vendedor('clientes')));
create policy empleado_crear on public.clientes for insert to authenticated with check ((select private.tiene_modulo_vendedor('clientes')) and (activo));
create policy empleado_editar on public.clientes for update to authenticated using ((select private.tiene_modulo_vendedor('clientes')) and (activo)) with check ((select private.tiene_modulo_vendedor('clientes')) and (activo));
create policy empleado_no_eliminar on public.clientes as restrictive for delete to authenticated using ((select private.es_administrador()));

create policy empleado_leer on public.operaciones for select to authenticated using ((select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_crear on public.operaciones for insert to authenticated with check ((select private.tiene_modulo_vendedor('operaciones')) and (estado <> 'cancelada'));
create policy empleado_editar on public.operaciones for update to authenticated using ((select private.tiene_modulo_vendedor('operaciones')) and (estado <> 'cancelada')) with check ((select private.tiene_modulo_vendedor('operaciones')) and (estado <> 'cancelada'));
create policy empleado_no_eliminar on public.operaciones as restrictive for delete to authenticated using ((select private.es_administrador()));

create policy empleado_leer on public.presupuestos for select to authenticated using ((select private.tiene_modulo_vendedor('presupuestos')));
create policy empleado_crear on public.presupuestos for insert to authenticated with check ((select private.tiene_modulo_vendedor('presupuestos')) and (estado <> 'descartado'));
create policy empleado_editar on public.presupuestos for update to authenticated using ((select private.tiene_modulo_vendedor('presupuestos')) and (estado <> 'descartado')) with check ((select private.tiene_modulo_vendedor('presupuestos')) and (estado <> 'descartado'));
create policy empleado_no_eliminar on public.presupuestos as restrictive for delete to authenticated using ((select private.es_administrador()));

create policy empleado_leer on public.ingresos_usados for select to authenticated using ((select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_crear on public.ingresos_usados for insert to authenticated with check ((select private.tiene_modulo_vendedor('operaciones')) and (true));
create policy empleado_editar on public.ingresos_usados for update to authenticated using ((select private.tiene_modulo_vendedor('operaciones')) and (true)) with check ((select private.tiene_modulo_vendedor('operaciones')) and (true));
create policy empleado_no_eliminar on public.ingresos_usados as restrictive for delete to authenticated using ((select private.es_administrador()));

create policy empleado_leer on public.documentos_operacion for select to authenticated using ((select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_crear on public.documentos_operacion for insert to authenticated with check ((select private.tiene_modulo_vendedor('operaciones')) and (estado = 'generado'));
create policy empleado_editar on public.documentos_operacion for update to authenticated using ((select private.tiene_modulo_vendedor('operaciones')) and (estado <> 'anulado')) with check ((select private.tiene_modulo_vendedor('operaciones')) and (estado <> 'anulado'));
create policy empleado_no_eliminar on public.documentos_operacion as restrictive for delete to authenticated using ((select private.es_administrador()));

create policy empleado_leer on public.pagos_compra for select to authenticated using ((select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_crear on public.pagos_compra for insert to authenticated with check ((select private.tiene_modulo_vendedor('operaciones')) and (exists (select 1 from public.operaciones o where o.id = operacion_id and o.estado <> 'cancelada')));
create policy empleado_no_eliminar on public.pagos_compra as restrictive for delete to authenticated using ((select private.es_administrador()));

create policy empleado_catalogo_consulta on public.marcas for select to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')) or (select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_catalogo_consulta on public.modelos for select to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')) or (select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_catalogo_consulta on public.versiones for select to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')) or (select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_catalogo_consulta on public.tipos_vehiculo for select to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')) or (select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_catalogo_consulta on public.estilos_moto for select to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')) or (select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_catalogo_consulta on public.tipos_ingreso for select to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')) or (select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_catalogo_consulta on public.combustibles for select to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')) or (select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_catalogo_consulta on public.transmisiones for select to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')) or (select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_catalogo_consulta on public.tracciones for select to authenticated using ((select private.tiene_modulo_vendedor('vehiculos')) or (select private.tiene_modulo_vendedor('operaciones')));

-- Recibos: conservar los GRANT por columna y la inmutabilidad de los emitidos.
create policy empleado_leer on public.recibos for select to authenticated
  using ((select private.tiene_modulo_vendedor('recibos')));
create policy empleado_emitir on public.recibos for insert to authenticated
  with check ((select private.tiene_modulo_vendedor('recibos'))
    and created_by = (select auth.uid()) and estado = 'emitido');

-- Las solicitudes nacen de la web; el vendedor solamente hace seguimiento.
create policy empleado_leer on public.solicitudes_venta_web for select to authenticated
  using ((select private.tiene_modulo_vendedor('solicitudes-web')));
create policy empleado_seguimiento on public.solicitudes_venta_web for update to authenticated
  using ((select private.tiene_modulo_vendedor('solicitudes-web')) and estado <> 'rechazado')
  with check ((select private.tiene_modulo_vendedor('solicitudes-web')) and estado <> 'rechazado');

-- La documentación de entrega utiliza la sesión del empleado y RLS.
-- Se conserva el acceso administrativo previo durante el despliegue.
grant select, insert, update on public.documentacion_entrega_operacion to authenticated;
create policy documentacion_admin on public.documentacion_entrega_operacion for all to authenticated
  using ((select private.es_administrador())) with check ((select private.es_administrador()));
create policy empleado_leer on public.documentacion_entrega_operacion for select to authenticated
  using ((select private.tiene_modulo_vendedor('operaciones')));
create policy empleado_crear on public.documentacion_entrega_operacion for insert to authenticated
  with check ((select private.tiene_modulo_vendedor('operaciones')) and exists (
    select 1 from public.operaciones o where o.id = operacion_id and o.estado <> 'cancelada'));
create policy empleado_editar on public.documentacion_entrega_operacion for update to authenticated
  using ((select private.tiene_modulo_vendedor('operaciones')) and exists (
    select 1 from public.operaciones o where o.id = operacion_id and o.estado <> 'cancelada'))
  with check ((select private.tiene_modulo_vendedor('operaciones')) and exists (
    select 1 from public.operaciones o where o.id = operacion_id and o.estado <> 'cancelada'));

-- Fotos: nuevas cargas de stock por las rutas habituales. Sin borrado de objetos.
create policy empleado_fotos_stock_select on storage.objects for select to authenticated
  using (bucket_id = 'vehiculos' and (select private.tiene_modulo_vendedor('vehiculos')));
create policy empleado_fotos_stock_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'vehiculos' and name ~ '^vehiculos/[0-9]+-[a-z0-9]+[.]webp$'
    and (select private.tiene_modulo_vendedor('vehiculos')));
create policy empleado_fotos_solicitudes_select on storage.objects for select to authenticated
  using (bucket_id = 'solicitudes-venta-web' and (select private.tiene_modulo_vendedor('solicitudes-web')));

-- No permitir cambiar las claves, numeración o autoría para eludir restricciones.
-- Cada comparación es sobre valores de la fila, sin consultas dinámicas.
create function private.proteger_identidad_empleado()
returns trigger language plpgsql set search_path = ''
as $$
declare anterior jsonb; nuevo jsonb;
begin
  if (select auth.uid()) is null or (select private.es_administrador()) then return new; end if;
  nuevo := to_jsonb(new);
  if tg_op = 'INSERT' then
    if tg_table_name = 'operaciones' then new.numero := null;
    elsif tg_table_name = 'presupuestos' then
      new.numero := null;
      new.creado_por := auth.uid();
    end if;
    return new;
  end if;
  anterior := to_jsonb(old);
  if nuevo->'id' is distinct from anterior->'id'
    or nuevo->'created_at' is distinct from anterior->'created_at'
    or nuevo->'creado_por' is distinct from anterior->'creado_por'
  then raise exception 'No puede modificar la identidad de un registro' using errcode = '42501'; end if;
  if nuevo->'numero' is distinct from anterior->'numero' then
    if tg_table_name <> 'presupuestos' or anterior->>'numero' is not null
      or nuevo->>'numero' is distinct from ('P-' || lpad(nuevo->>'id', greatest(6, length(nuevo->>'id')), '0'))
    then raise exception 'No puede modificar el número de un registro' using errcode = '42501'; end if;
  end if;
  if tg_table_name = 'vehiculos' and anterior->>'en_stock' = 'true' and nuevo->>'en_stock' is distinct from 'true'
    then raise exception 'Solo el administrador puede retirar una unidad del stock' using errcode = '42501'; end if;
  if tg_table_name = 'operaciones' and (
    (anterior->>'estado' = 'boleto_firmado' and nuevo->>'estado' not in ('boleto_firmado','entregada','finalizada'))
    or (anterior->>'estado' = 'entregada' and nuevo->>'estado' not in ('entregada','finalizada'))
    or (anterior->>'estado' = 'finalizada' and nuevo->>'estado' <> 'finalizada')
  ) then raise exception 'Solo el administrador puede revertir una operación confirmada' using errcode = '42501'; end if;
  if tg_table_name = 'documentos_operacion' and (nuevo - array['estado','impreso_at','enviado_at','firmado_at','archivo_url']) is distinct from (anterior - array['estado','impreso_at','enviado_at','firmado_at','archivo_url'])
    then raise exception 'No puede alterar el contenido de un documento registrado' using errcode = '42501'; end if;
  if tg_table_name in ('ingresos_usados','documentacion_entrega_operacion') and nuevo->'operacion_id' is distinct from anterior->'operacion_id'
    then raise exception 'No puede cambiar la operación vinculada' using errcode = '42501'; end if;
  if tg_table_name = 'presupuestos' and anterior->>'convertido_operacion' = 'true'
    and (nuevo->'convertido_operacion' is distinct from anterior->'convertido_operacion'
      or nuevo->'operacion_id' is distinct from anterior->'operacion_id'
      or nuevo->'cliente_id' is distinct from anterior->'cliente_id'
      or nuevo->'estado' is distinct from anterior->'estado')
    then raise exception 'No puede revertir un presupuesto convertido' using errcode = '42501'; end if;
  return new;
end;
$$;
revoke all on function private.proteger_identidad_empleado() from public, anon, authenticated;

create trigger aa_empleado_identidad before insert or update on public.operaciones
  for each row execute function private.proteger_identidad_empleado();
create trigger aa_empleado_identidad before insert or update on public.presupuestos
  for each row execute function private.proteger_identidad_empleado();
create trigger aa_empleado_identidad before update on public.vehiculos
  for each row execute function private.proteger_identidad_empleado();
create trigger aa_empleado_identidad before update on public.clientes
  for each row execute function private.proteger_identidad_empleado();
create trigger aa_empleado_identidad before update on public.ingresos_usados
  for each row execute function private.proteger_identidad_empleado();
create trigger aa_empleado_identidad before update on public.documentos_operacion
  for each row execute function private.proteger_identidad_empleado();
create trigger aa_empleado_identidad before update on public.documentacion_entrega_operacion
  for each row execute function private.proteger_identidad_empleado();

-- Otorgamiento inicial exclusivamente a la cuenta activa confirmada por el dueño.
do $$
declare empleado uuid;
begin
  select user_id into strict empleado from public.usuarios_permisos
  where codigo_referido = 'alexander' and rol = 'vendedor' and activo;
  insert into public.usuarios_modulos(user_id, modulos)
    values (empleado, array['vehiculos','clientes','recibos','presupuestos','solicitudes-web','operaciones']);
end;
$$;
