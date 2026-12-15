-- Comparación de tokens: distingue diferencias de formato de cambios reales.
-- No consulta datos de clientes ni ejecuta las funciones.
with esperadas(nombre, cuerpo) as (
 values
 ('validar_financiacion_operacion',$esperado$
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
$esperado$),
('sincronizar_credito_operacion',$esperado$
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
$esperado$),
('validar_pago_credito_activo',$esperado$
declare estado_actual text;
begin
  select estado into strict estado_actual from public.creditos where id = new.credito_id for update;
  if estado_actual = 'anulado' then raise exception 'No se pueden registrar pagos en un crédito anulado.'; end if;
  if TG_OP = 'UPDATE' then
    if old.credito_id <> new.credito_id then raise exception 'No se puede cambiar el crédito del pago.'; end if;
  end if;
  return new;
end;
$esperado$),
('proteger_eliminacion_operacion_financiada',$esperado$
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
$esperado$)
), comparacion as (
 select e.nombre, e.cuerpo, p.prosrc,
 regexp_replace(e.cuerpo, 'raise exception ''[^'']*''', 'raise exception ''MENSAJE''', 'gi') as esperado_sin_mensajes,
 regexp_replace(p.prosrc, 'raise exception ''[^'']*''', 'raise exception ''MENSAJE''', 'gi') as real_sin_mensajes
 from esperadas e
 left join pg_proc p on p.oid=to_regprocedure('public.'||e.nombre||'()')
), lexemas as (
 select c.*,
 array(select m[1] from regexp_matches(c.esperado_sin_mensajes,
  $pat$('([^']|'')*'|[a-zA-Z_][a-zA-Z_0-9]*|[0-9]+(\.[0-9]+)?|->>|->|<>|<=|>=|:=|::|[^[:space:]])$pat$,'g') m) esperado,
 array(select m[1] from regexp_matches(c.real_sin_mensajes,
  $pat$('([^']|'')*'|[a-zA-Z_][a-zA-Z_0-9]*|[0-9]+(\.[0-9]+)?|->>|->|<>|<=|>=|:=|::|[^[:space:]])$pat$,'g') m) real
 from comparacion c
)
select nombre,
 case when prosrc is null then 'FALTA' when esperado = real then 'MISMA LOGICA' else 'DIFIERE' end as logica,
 case when prosrc is null then '-' when position(chr(195) in prosrc)>0 then 'SI' else 'NO' end as texto_mal_codificado,
 case when position('ifexists' in lower(prosrc))>0 then 'SI' else 'NO' end as error_ifexists,
 case when esperado=real then '-' else coalesce((
   select 'Esperado: '||coalesce(esperado[i],'<fin>')||' / Real: '||coalesce(real[i],'<fin>')
   from generate_series(1,greatest(cardinality(esperado),cardinality(real))) i
   where esperado[i] is distinct from real[i]
   order by i limit 1
 ),'-') end as primera_diferencia
from lexemas
order by nombre;
