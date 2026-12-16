-- Consulta de solo lectura. No devuelve datos de clientes ni identificadores de cuenta.
select u.codigo_referido as vendedor, u.rol, u.activo,
       coalesce(m.modulos, array[]::text[]) as modulos,
       case when u.codigo_referido = 'alexander' then
         case when u.rol = 'vendedor' and u.activo and
           m.modulos @> array['vehiculos','clientes','recibos','presupuestos','solicitudes-web','operaciones']::text[]
           then 'VERIFICADO' else 'REVISAR' end
       else 'SIN CAMBIO AUTOMATICO' end as estado
from public.usuarios_permisos u
left join public.usuarios_modulos m on m.user_id = u.user_id
where u.rol = 'vendedor'
order by u.codigo_referido;
