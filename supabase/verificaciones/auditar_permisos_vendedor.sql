-- Diagnóstico de solo lectura para diseñar permisos por módulo.
-- No lee registros de clientes, operaciones, presupuestos, recibos, stock ni solicitudes.
-- Solo devuelve metadatos del esquema, políticas, permisos y el estado del referido alexander.
with tablas_objetivo(esquema,tabla) as (
  values
    ('public','usuarios_permisos'),('public','usuarios_admin'),
    ('public','vehiculos'),('public','clientes'),('public','recibos'),
    ('public','presupuestos'),('public','solicitudes_venta_web'),
    ('public','operaciones'),('public','ingresos_usados'),
    ('public','pagos_compra'),('public','documentos_operacion'),
    ('public','documentacion_entrega_operacion'),('public','operaciones_financiacion'),
    ('public','creditos'),('public','cuotas_credito'),('public','pagos_credito'),
    ('public','marcas'),('public','modelos'),('public','versiones'),
    ('public','tipos_vehiculo'),('public','estilos_moto'),('public','tipos_ingreso'),
    ('public','combustibles'),('public','transmisiones'),('public','tracciones'),
    ('public','red_vehiculos'),('public','red_contactos'),('storage','objects')
), relaciones as (
  select t.esquema,t.tabla,c.oid,c.relkind,c.relrowsecurity,c.relforcerowsecurity
  from tablas_objetivo t
  left join pg_namespace n on n.nspname=t.esquema
  left join pg_class c on c.relnamespace=n.oid and c.relname=t.tabla
), funciones as (
  select p.oid,n.nspname esquema,p.proname nombre
  from pg_proc p
  join pg_namespace n on n.oid=p.pronamespace
  where p.prokind in ('f','p') and (
    p.oid in (select g.tgfoid from pg_trigger g where g.tgrelid in (select oid from relaciones) and not g.tgisinternal)
    or (n.nspname='private' and p.prosrc ~* 'usuarios_(permisos|admin)')
    or (n.nspname='public' and (
      p.proname in ('crear_venta_con_permuta_atomica','crear_compra_atomica',
        'eliminar_operacion_completa','anular_recibo','red_incorporar_solicitud_web',
        'es_administrador','es_admin')
      or (p.prosecdef and p.prosrc ~* '(public\\.)?(usuarios_permisos|usuarios_admin|vehiculos|clientes|recibos|presupuestos|solicitudes_venta_web|operaciones|ingresos_usados|pagos_compra|documentos_operacion|documentacion_entrega_operacion|creditos)\\M')
    ))
  )
)
select jsonb_build_object(
  'alexander',coalesce((
    select jsonb_agg(jsonb_build_object('rol',rol,'activo',activo,'codigo_referido',codigo_referido))
    from public.usuarios_permisos
    where lower(codigo_referido)='alexander'
  ),'[]'::jsonb),
  'relaciones',coalesce((
    select jsonb_agg(jsonb_build_object(
      'esquema',r.esquema,'tabla',r.tabla,'existe',r.oid is not null,
      'tipo',r.relkind,'rls',r.relrowsecurity,'rls_forzada',r.relforcerowsecurity,
      'authenticated',case when r.oid is not null then jsonb_build_object(
        'select',has_table_privilege('authenticated',r.oid,'SELECT'),
        'insert',has_table_privilege('authenticated',r.oid,'INSERT'),
        'update',has_table_privilege('authenticated',r.oid,'UPDATE'),
        'delete',has_table_privilege('authenticated',r.oid,'DELETE')
      ) end,
      'anon',case when r.oid is not null then jsonb_build_object(
        'select',has_table_privilege('anon',r.oid,'SELECT'),
        'insert',has_table_privilege('anon',r.oid,'INSERT'),
        'update',has_table_privilege('anon',r.oid,'UPDATE'),
        'delete',has_table_privilege('anon',r.oid,'DELETE')
      ) end,
      'columnas',coalesce((select jsonb_agg(jsonb_build_object('nombre',a.attname,
        'tipo',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull,
        'defecto',pg_get_expr(d.adbin,d.adrelid)) order by a.attnum)
        from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attrelid=r.oid and a.attnum>0 and not a.attisdropped),'[]'::jsonb),
      'restricciones',coalesce((select jsonb_agg(jsonb_build_object('nombre',c.conname,
        'definicion',pg_get_constraintdef(c.oid),'tipo',c.contype))
        from pg_constraint c where c.conrelid=r.oid),'[]'::jsonb),
      'politicas',coalesce((select jsonb_agg(to_jsonb(p) order by p.policyname)
        from pg_policies p where p.schemaname=r.esquema and p.tablename=r.tabla),'[]'::jsonb),
      'triggers',coalesce((select jsonb_agg(jsonb_build_object('nombre',g.tgname,
        'definicion',pg_get_triggerdef(g.oid),'activo',g.tgenabled))
        from pg_trigger g where g.tgrelid=r.oid and not g.tgisinternal),'[]'::jsonb)
    ) order by r.esquema,r.tabla)
    from relaciones r
  ),'[]'::jsonb),
  'funciones',coalesce((
    select jsonb_agg(jsonb_build_object('esquema',f.esquema,'nombre',f.nombre,
      'firma',f.oid::regprocedure::text,
      'definicion',pg_get_functiondef(f.oid),
      'execute_authenticated',has_function_privilege('authenticated',f.oid,'EXECUTE'),
      'execute_anon',has_function_privilege('anon',f.oid,'EXECUTE'))
      order by f.esquema,f.nombre,f.oid)
    from funciones f
  ),'[]'::jsonb)
) as auditoria;
