-- Financiación administrativa privada. No modifica documentos comerciales.
create table public.operaciones_financiacion (
  operacion_id bigint primary key references public.operaciones(id) on delete restrict,
  moneda text not null check (moneda in ('ARS','USD')),
  capital numeric(18,2) not null check (capital > 0),
  cuotas jsonb not null check (jsonb_typeof(cuotas) = 'array' and jsonb_array_length(cuotas) between 1 and 120),
  mora_mensual numeric check (mora_mensual >= 0),
  observaciones text
);
alter table public.operaciones_financiacion enable row level security;
revoke all on public.operaciones_financiacion from anon, authenticated;
grant select, insert, update, delete on public.operaciones_financiacion to authenticated;
create policy financiacion_admin on public.operaciones_financiacion
for all to authenticated
using ((select private.es_administrador()))
with check ((select private.es_administrador()));

-- Marca únicamente los créditos creados por esta automatización.
alter table public.creditos add column if not exists origen_automatico boolean not null default false;
create unique index creditos_operacion_automatico_unico
on public.creditos(operacion_id) where origen_automatico;

create function public.validar_financiacion_operacion() returns trigger
language plpgsql security invoker set search_path = '' as $$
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
$$;
create trigger validar_financiacion_operacion
before insert or update or delete on public.operaciones_financiacion
for each row execute function public.validar_financiacion_operacion();

create function public.sincronizar_credito_operacion() returns trigger
language plpgsql security definer set search_path = '' as $$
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
$$;
create trigger sincronizar_credito_operacion
after update of estado, cliente_id, tipo_operacion on public.operaciones
for each row execute function public.sincronizar_credito_operacion();

-- Impide nuevas cobranzas o modificaciones de pagos en créditos anulados.
create function public.validar_pago_credito_activo() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare estado_actual text;
begin
  select estado into strict estado_actual from public.creditos where id = new.credito_id for update;
  if estado_actual = 'anulado' then raise exception 'No se pueden registrar pagos en un crédito anulado.'; end if;
  if TG_OP = 'UPDATE' then
    if old.credito_id <> new.credito_id then raise exception 'No se puede cambiar el crédito del pago.'; end if;
  end if;
  return new;
end;
$$;
create trigger validar_pago_credito_activo before insert or update on public.pagos_credito
for each row execute function public.validar_pago_credito_activo();

-- Una operación financiada confirmada se conserva como antecedente administrativo.
create function public.proteger_eliminacion_operacion_financiada() returns trigger
language plpgsql security definer set search_path = '' as $$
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
$$;
create trigger proteger_eliminacion_operacion_financiada before delete on public.operaciones
for each row execute function public.proteger_eliminacion_operacion_financiada();
