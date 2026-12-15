-- Datos opcionales del boleto, conservados en la operación.
-- Las operaciones existentes quedan con el texto habitual y sin garante.
alter table public.operaciones
  add column if not exists datos_boleto_venta jsonb
  check (datos_boleto_venta is null or jsonb_typeof(datos_boleto_venta) = 'object');

-- Al crear un crédito automático, reutiliza el garante registrado en el boleto.
-- No modifica créditos existentes ni los créditos de carga manual.
create or replace function public.copiar_garante_boleto_credito() returns trigger
language plpgsql security invoker set search_path = '' as $$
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
$$;

create trigger copiar_garante_boleto_credito
before insert on public.creditos
for each row execute function public.copiar_garante_boleto_credito();
