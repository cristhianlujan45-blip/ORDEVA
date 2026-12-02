-- ORDEVA 2.0.5 · Asesor de seguridad de Supabase (function_search_path_mutable): 16 funciones de ayuda sin search_path
-- fijo. Ninguna es SECURITY DEFINER (riesgo bajo), pero se fija igual (public, extensions), como en el resto de ORDEVA.
-- No borra ni cambia datos: solo la configuración de esas funciones.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('canal_pub', 'daviplata_texto_incierto', 'dian_doc_publico', 'lic_correos_de',
      'pago_publico', 'pago_puede_pasar', 'play_dice_palabra', 'play_err', 'play_grosero', 'play_hoy', 'play_i', 'play_ms',
      'play_norm', 'play_torneo_ref', 'soporte_diag_limpio', 'sub_largo')
      and (p.proconfig is null or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))
  loop
    execute format('alter function %s set search_path = public, extensions', f.fn);
  end loop;
end $$;

-- Asesor de rendimiento de Supabase (auth_rls_initplan): la regla «pagos_ver» llamaba auth.uid() una vez POR FILA.
-- Con (select auth.uid()) se calcula una sola vez por consulta. Mismo permiso: el dueño y el administrador ven los
-- pagos del negocio; cada quien ve los que creó.
drop policy if exists pagos_ver on public.pagos;
create policy pagos_ver on public.pagos for select using (public.rol_en(negocio_id) in ('dueno', 'admin') or creado_por = (select auth.uid()));
