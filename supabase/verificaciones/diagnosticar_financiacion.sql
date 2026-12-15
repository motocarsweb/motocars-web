-- Diagnóstico de solo lectura de las cuatro funciones de financiación.
-- No se ejecutan estas funciones ni se consultan registros de operaciones o clientes.
select
  p.oid::regprocedure::text as funcion,
  p.prosecdef as security_definer,
  p.provolatile::text as volatilidad,
  p.proconfig as configuracion,
  l.lanname as lenguaje,
  pg_get_functiondef(p.oid) as definicion
from pg_proc p
join pg_namespace n on n.oid=p.pronamespace
join pg_language l on l.oid=p.prolang
where n.nspname='public'
  and p.proname in (
    'validar_financiacion_operacion',
    'sincronizar_credito_operacion',
    'validar_pago_credito_activo',
    'proteger_eliminacion_operacion_financiada'
  )
  and p.pronargs=0
order by p.proname;
