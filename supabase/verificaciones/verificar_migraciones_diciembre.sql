-- Auditoría de solo lectura para conciliación del historial de migraciones.
-- Consulta exclusivamente los catálogos de PostgreSQL; no consulta datos de clientes,
-- no llama funciones de negocio ni cambia el esquema o historial.
-- Si alguna comprobación falta o difiere, revisar antes de reparar el historial.
with
funciones(migracion, firma, lenguaje, retorno, definer, volatilidad, cuerpo) as (
  values
  ('20261215180000', 'public.copiar_garante_boleto_credito()', 'plpgsql', 'trigger', false, 'v', $cuerpo$
declare
  garante jsonb;
  documento text;
begin
  if not new.origen_automatico or new.operacion_id is null or nullif(btrim(new.garante_nombre), '') is not null then
    return new;
  end if;
  select datos_boleto_venta->'garante' into garante
    from public.operaciones where id = new.operacion_id and tipo_operacion = 'venta';
  if jsonb_typeof(garante) is distinct from 'object' then
    return new;
  end if;
  documento := nullif(btrim(garante->>'documento'), '');
  new.garante_nombre := nullif(btrim(garante->>'nombre'), '');
  new.garante_domicilio := nullif(btrim(garante->>'domicilio'), '');
  if length(regexp_replace(documento, '[^0-9]', '', 'g')) = 11 then
    new.garante_cuit := documento;
  else
    new.garante_dni := documento;
  end if;
  return new;
end;
$cuerpo$),
  ('20261211100000', 'public.validar_financiacion_operacion()', 'plpgsql', 'trigger', false, 'v', $cuerpo$
declare
  op public.operaciones%rowtype;
  item jsonb;
  anterior date;
  venc date;
  importe numeric;
begin
  select * into strict op from public.operaciones
    where id = case when TG_OP = 'DELETE' then old.operacion_id else new.operacion_id end
    for update;
  if op.tipo_operacion <> 'venta' or op.estado in ('boleto_firmado','entregada','finalizada','cancelada') then
    raise exception 'La financiación solo se puede editar en una venta pendiente.';
  end if;
  if TG_OP = 'DELETE' then return old; end if;
  if TG_OP = 'UPDATE' and old.operacion_id <> new.operacion_id then
    raise exception 'No se puede cambiar la operación vinculada.';
  end if;
  for item in select value from jsonb_array_elements(new.cuotas) loop
    venc := (item->>'fecha')::date;
    importe := (item->>'importe')::numeric;
    if venc is null or importe is null or importe <= 0 or importe <> round(importe,2)
       or importe > 9999999999999999.99 or (anterior is not null and venc < anterior) then
      raise exception 'Cuotas inválidas: verificar importes y vencimientos.';
    end if;
    anterior := venc;
  end loop;
  return new;
end;
$cuerpo$),
  ('20261211100000', 'public.sincronizar_credito_operacion()', 'plpgsql', 'trigger', true, 'v', $cuerpo$
declare
  plan public.operaciones_financiacion%rowtype;
  credito public.creditos%rowtype;
  total numeric;
  cantidad integer;
begin
  select * into plan from public.operaciones_financiacion where operacion_id = new.id;
  if not found then return new; end if;
  if new.tipo_operacion <> 'venta' or new.cliente_id <> old.cliente_id then
    raise exception 'Retire la financiación antes de cambiar el cliente o tipo de operación.';
  end if;
  if new.estado = old.estado then return new; end if;
  if not (select private.es_administrador()) then
    raise exception 'Se requiere autorización administrativa.';
  end if;
  if new.estado = 'cancelada' then
    select * into credito from public.creditos where operacion_id = new.id and origen_automatico for update;
    if found then
      if exists (select 1 from public.pagos_credito where credito_id = credito.id) then
        raise exception 'El crédito tiene cobranzas. Revisar antes de cancelar.';
      end if;
      update public.creditos set estado = 'anulado' where id = credito.id;
    end if;
    return new;
  end if;
  if new.estado not in ('boleto_firmado','entregada','finalizada') then
    if exists (select 1 from public.creditos where operacion_id = new.id and origen_automatico and estado <> 'anulado') then
      raise exception 'La operación tiene un crédito activo. Revisar antes de retroceder.';
    end if;
    return new;
  end if;
  if exists (select 1 from public.creditos where operacion_id = new.id and estado = 'anulado') then
    raise exception 'Existe un crédito anulado. Revisar antes de reactivar la venta.';
  end if;
  if exists (select 1 from public.creditos where operacion_id = new.id and origen_automatico) then return new; end if;
  if exists (select 1 from public.creditos where operacion_id = new.id) then
    raise exception 'Ya existe un crédito manual vinculado. Revisar antes de confirmar.';
  end if;
  select sum((value->>'importe')::numeric), count(*) into total,cantidad from jsonb_array_elements(plan.cuotas);
  insert into public.creditos (cliente_id,operacion_id,tipo_credito,fecha_otorgamiento,moneda,capital_financiado,cantidad_cuotas,importe_cuota,fecha_primera_cuota,periodicidad,interes_mora_mensual,observaciones,estado,origen_automatico)
  values (new.cliente_id,new.id,'financiacion_vehiculo',(now() at time zone 'America/Argentina/Buenos_Aires')::date,plan.moneda,plan.capital,cantidad,round(total/cantidad,2),(plan.cuotas->0->>'fecha')::date,'mensual',plan.mora_mensual,plan.observaciones,'activo',true)
  returning * into credito;
  insert into public.cuotas_credito (credito_id,numero_cuota,fecha_vencimiento,importe_original,saldo_pendiente,estado)
  select credito.id,ordinality,(value->>'fecha')::date,(value->>'importe')::numeric,(value->>'importe')::numeric,'pendiente'
  from jsonb_array_elements(plan.cuotas) with ordinality;
  return new;
end;
$cuerpo$),
  ('20261211100000', 'public.validar_pago_credito_activo()', 'plpgsql', 'trigger', false, 'v', $cuerpo$
declare estado_actual text;
begin
  select estado into strict estado_actual from public.creditos where id = new.credito_id for update;
  if estado_actual = 'anulado' then raise exception 'No se pueden registrar pagos en un crédito anulado.'; end if;
  if TG_OP = 'UPDATE' then
    if old.credito_id <> new.credito_id then raise exception 'No se puede cambiar el crédito del pago.'; end if;
  end if;
  return new;
end;
$cuerpo$),
  ('20261211100000', 'public.proteger_eliminacion_operacion_financiada()', 'plpgsql', 'trigger', true, 'v', $cuerpo$
begin
  if exists (select 1 from public.operaciones_financiacion where operacion_id = old.id) then
    if old.estado in ('borrador','presupuesto_emitido','aceptada') and not exists (select 1 from public.creditos where operacion_id = old.id) then
      delete from public.operaciones_financiacion where operacion_id = old.id;
    else
      raise exception 'La operación financiada debe conservarse. Utilice la cancelación en lugar de eliminarla.';
    end if;
  end if;
  return old;
end;
$cuerpo$),
  ('20261213120000', 'public.contar_solicitudes_credito_estadisticas(timestamptz,timestamptz)', 'plpgsql', 'bigint', true, 's', $cuerpo$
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
$cuerpo$),
  ('20261213100000', 'public.incrementar_metrica_comercial(text,text)', 'sql', 'void', false, 'v', $cuerpo$
  insert into public.metricas_comerciales_diarias (fecha, evento, unidad, cantidad)
  values ((now() at time zone 'America/Argentina/Buenos_Aires')::date, p_evento, p_unidad, 1)
  on conflict (fecha, evento, unidad)
  do update set cantidad = public.metricas_comerciales_diarias.cantidad + 1;
$cuerpo$)
),
columnas(migracion, tabla, columna, tipo, obligatorio) as (
  values
  ('20261211100000','operaciones_financiacion','operacion_id','bigint',true),
  ('20261211100000','operaciones_financiacion','moneda','text',true),
  ('20261211100000','operaciones_financiacion','capital','numeric(18,2)',true),
  ('20261211100000','operaciones_financiacion','cuotas','jsonb',true),
  ('20261211100000','operaciones_financiacion','mora_mensual','numeric',false),
  ('20261211100000','operaciones_financiacion','observaciones','text',false),
  ('20261211100000','creditos','origen_automatico','boolean',true),
  ('20261213100000','metricas_comerciales_diarias','fecha','date',true),
  ('20261213100000','metricas_comerciales_diarias','evento','text',true),
  ('20261213100000','metricas_comerciales_diarias','unidad','text',true),
  ('20261213100000','metricas_comerciales_diarias','cantidad','bigint',true),
  ('20261215180000','operaciones','datos_boleto_venta','jsonb',false)
),
restricciones(migracion, tabla, nombre) as (
  values
  ('20261211100000','operaciones_financiacion','operaciones_financiacion_pkey'),
  ('20261211100000','operaciones_financiacion','operaciones_financiacion_operacion_id_fkey'),
  ('20261211100000','operaciones_financiacion','operaciones_financiacion_moneda_check'),
  ('20261211100000','operaciones_financiacion','operaciones_financiacion_capital_check'),
  ('20261211100000','operaciones_financiacion','operaciones_financiacion_cuotas_check'),
  ('20261211100000','operaciones_financiacion','operaciones_financiacion_mora_mensual_check'),
  ('20261213100000','metricas_comerciales_diarias','metricas_comerciales_diarias_pkey'),
  ('20261213100000','metricas_comerciales_diarias','metricas_comerciales_diarias_evento_check'),
  ('20261213100000','metricas_comerciales_diarias','metricas_comerciales_diarias_unidad_check'),
  ('20261213100000','metricas_comerciales_diarias','metricas_comerciales_diarias_cantidad_check'),
  ('20261215180000','operaciones','operaciones_datos_boleto_venta_check')
),
triggers(migracion, tabla, nombre, tipo) as (
  values
  ('20261211100000','operaciones_financiacion','validar_financiacion_operacion',31),
  ('20261211100000','operaciones','sincronizar_credito_operacion',17),
  ('20261211100000','pagos_credito','validar_pago_credito_activo',23),
  ('20261211100000','operaciones','proteger_eliminacion_operacion_financiada',11),
  ('20261215180000','creditos','copiar_garante_boleto_credito',7)
),
comprobaciones as (
  select f.migracion, 'Función ' || f.firma as objeto,
    coalesce(
      p.prosecdef = f.definer and p.provolatile::text = f.volatilidad
      and l.lanname = f.lenguaje and p.prorettype = to_regtype(f.retorno)
      and 'search_path=""' = any(p.proconfig)
      and regexp_replace(btrim(p.prosrc), '[[:space:]]+', ' ', 'g')
          = regexp_replace(btrim(f.cuerpo), '[[:space:]]+', ' ', 'g'),
      false
    ) as correcto
  from funciones f
  left join pg_proc p on p.oid=to_regprocedure(f.firma)
  left join pg_language l on l.oid=p.prolang
  union all
  select c.migracion, 'Columna ' || c.tabla || '.' || c.columna,
    exists(select 1 from pg_attribute a where a.attrelid=to_regclass('public.'||c.tabla)
      and a.attname=c.columna and not a.attisdropped and a.attnotnull=c.obligatorio
      and format_type(a.atttypid,a.atttypmod)=c.tipo)
  from columnas c
  union all
  select r.migracion, 'Restricción ' || r.nombre,
    exists(select 1 from pg_constraint c where c.conrelid=to_regclass('public.'||r.tabla)
      and c.conname=r.nombre and c.convalidated)
  from restricciones r
  union all
  select t.migracion, 'Trigger ' || t.nombre,
    exists(select 1 from pg_trigger p where p.tgrelid=to_regclass('public.'||t.tabla)
      and p.tgname=t.nombre and p.tgfoid=to_regprocedure('public.'||t.nombre||'()')
      and p.tgtype=t.tipo and p.tgenabled in ('O','A') and not p.tgisinternal
      and (t.nombre <> 'sincronizar_credito_operacion' or
        (select array_agg(a.attname::text order by a.attname::text) from pg_attribute a
          where a.attrelid=p.tgrelid and a.attnum=any(p.tgattr)) = array['cliente_id','estado','tipo_operacion']))
  from triggers t
  union all
  select '20261211100000','Índice único de crédito automático',exists(
    select 1 from pg_index i where i.indexrelid=to_regclass('public.creditos_operacion_automatico_unico')
      and i.indrelid=to_regclass('public.creditos') and i.indisunique and i.indisvalid
      and pg_get_expr(i.indpred,i.indrelid)='origen_automatico'
      and pg_get_indexdef(i.indexrelid,1,true)='operacion_id')
  union all
  select '20261211100000','RLS de financiación y política de administrador',exists(
    select 1 from pg_class c where c.oid=to_regclass('public.operaciones_financiacion') and c.relrowsecurity
    and exists(select 1 from pg_policies p where p.schemaname='public' and p.tablename='operaciones_financiacion'
      and p.policyname='financiacion_admin' and p.cmd='ALL' and 'authenticated'=any(p.roles)
      and p.qual like '%es_administrador%' and p.with_check like '%es_administrador%'))
  union all
  select '20261211100000','Permisos de financiación',coalesce((
    select has_table_privilege('authenticated',c.oid,'SELECT')
       and has_table_privilege('authenticated',c.oid,'INSERT')
       and has_table_privilege('authenticated',c.oid,'UPDATE')
       and has_table_privilege('authenticated',c.oid,'DELETE')
       and not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
    from pg_class c where c.oid=to_regclass('public.operaciones_financiacion')),false)
  union all
  select '20261213100000','RLS y permisos de escritura de métricas',coalesce((
    select c.relrowsecurity
      and has_table_privilege('service_role',c.oid,'SELECT')
      and has_table_privilege('service_role',c.oid,'INSERT')
      and has_table_privilege('service_role',c.oid,'UPDATE')
      and not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
      and not has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE')
    from pg_class c where c.oid=to_regclass('public.metricas_comerciales_diarias')),false)
  union all
  select '20261213100000','Permisos de función de métricas',coalesce((
    select has_function_privilege('service_role',p.oid,'EXECUTE')
      and not has_function_privilege('anon',p.oid,'EXECUTE')
      and not has_function_privilege('authenticated',p.oid,'EXECUTE')
    from pg_proc p where p.oid=to_regprocedure('public.incrementar_metrica_comercial(text,text)')),false)
  union all
  select '20261213110000','Permiso y política de lectura de métricas',coalesce((
    select has_table_privilege('authenticated',c.oid,'SELECT')
      and c.relrowsecurity
      and exists(select 1 from pg_policies p where p.schemaname='public' and p.tablename='metricas_comerciales_diarias'
        and p.policyname='metricas_comerciales_lectura_admin' and p.cmd='SELECT'
        and 'authenticated'=any(p.roles) and p.qual like '%usuarios_permisos%'
        and p.qual like '%auth.uid%' and p.qual like '%administrador%' and p.qual like '%activo%')
    from pg_class c where c.oid=to_regclass('public.metricas_comerciales_diarias')),false)
  union all
  select '20261213120000','Permisos de función de conteo de créditos',coalesce((
    select has_function_privilege('authenticated',p.oid,'EXECUTE')
      and not has_function_privilege('anon',p.oid,'EXECUTE')
    from pg_proc p where p.oid=to_regprocedure('public.contar_solicitudes_credito_estadisticas(timestamptz,timestamptz)')),false)
  union all
  select '20261211100000','Valor inicial de origen automático',exists(
    select 1 from pg_attribute a join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
    where a.attrelid=to_regclass('public.creditos') and a.attname='origen_automatico'
      and pg_get_expr(d.adbin,d.adrelid)='false')
  union all
  select '20261213100000','Valor inicial de cantidad de métricas',exists(
    select 1 from pg_attribute a join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
    where a.attrelid=to_regclass('public.metricas_comerciales_diarias') and a.attname='cantidad'
      and pg_get_expr(d.adbin,d.adrelid) in ('0','0::bigint','(0)::bigint'))
)
select migracion,
  case when bool_and(correcto) then 'VERIFICADA' else 'REVISAR' end as estado,
  count(*) filter (where correcto) || '/' || count(*) as comprobaciones,
  coalesce(string_agg(objeto, '; ' order by objeto) filter (where not correcto), '-') as pendientes
from comprobaciones
group by migracion
order by migracion;
