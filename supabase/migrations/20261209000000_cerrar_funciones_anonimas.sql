-- ORDEVA 2.0.1 · Asesor de seguridad de Supabase (anon_security_definer_function_executable).
-- Estas funciones reciben el número de un negocio y YA revisan por dentro que quien llama sea miembro (es_miembro /
-- rol_en): sin sesión responden «sin_permiso». Por capas, se cierran también a quien no ha entrado (anon). Las que sí
-- son públicas a propósito (canales del QR y la música, ORDEVA PLAY, reservas públicas, soporte con clave, avisos del
-- celular con token, es_correo_admin del panel de administración) quedan como estaban.
-- No borra ni cambia datos: solo permisos de ejecución.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('reserva_aviso_asignar', 'reserva_aviso_guardar', 'reserva_ical_sincronizar',
      'reservas_avisos_lista', 'reservas_ical_links_guardar', 'reservas_ical_links_ver', 'reservas_ical_puede')
  loop
    execute format('revoke execute on function %s from public, anon', f.fn);
    execute format('grant execute on function %s to authenticated, service_role', f.fn);
  end loop;
end $$;
