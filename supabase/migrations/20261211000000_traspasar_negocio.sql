-- =====================================================================
--  ORDEVA 2.0.34 · Copiar un negocio de una cuenta a otra (desde ORDEVA Admin)
--
--  Pedido del dueño: «traspasar la información de un usuario a otro usuario desde el administrador».
--  Es una COPIA (la cuenta de origen NO se toca): deja el negocio en las dos cuentas.
--    • Los datos del negocio (productos, inventario, ventas, fiados, cuentas, historial) viven en datos_negocio.datos:
--      se copian tal cual al negocio del destino y se sube la versión (sus celulares lo bajan solo). Las tablas de
--      informes (productos/ventas) se vuelven a llenar solas con el repaso (proyección), como con cualquier guardado.
--    • El equipo (empleados) y la suscripción NO se copian: el destino queda como dueño con su propio equipo y su
--      propio plan. Si el destino no tenía negocio, se le crea uno.
--    • Si el destino YA tiene un negocio: no se pisa a menos que el administrador confirme (p_reemplazar = true); en ese
--      caso se sobrescriben los datos del negocio que ya tenía (se guarda un respaldo antes de la versión nueva).
--
--  Solo la llama el servidor (Edge Function vento-suscripciones), que antes revisa que sea administrador de ORDEVA.
--  No borra ni cambia tablas: solo agrega una función (create or replace) y sus permisos.
-- =====================================================================

create or replace function public.srv_admin_traspasar(
    p_negocio uuid, p_email text, p_reemplazar boolean default false, p_admin uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_nombre text; v_datos jsonb; v_dest uuid; v_correo text := lower(trim(coalesce(p_email, '')));
  v_destneg uuid; v_destnombre text; v_destino uuid; v_ver bigint; v_reemplazo boolean := false;
begin
  -- 1) El negocio de origen (y sus datos)
  select n.nombre, coalesce(d.datos, '{}'::jsonb) into v_nombre, v_datos
    from negocios n left join datos_negocio d on d.negocio_id = n.id where n.id = p_negocio;
  if v_nombre is null then return jsonb_build_object('ok', true, 'estado', 'origen_no_existe'); end if;

  -- 2) La cuenta de destino (por su correo)
  select id into v_dest from auth.users where lower(email) = v_correo;
  if v_dest is null then return jsonb_build_object('ok', true, 'estado', 'destino_no_existe'); end if;

  -- 3) ¿El destino ya tiene un negocio como dueño?
  select n.id, n.nombre into v_destneg, v_destnombre
    from miembros m join negocios n on n.id = m.negocio_id
    where m.usuario_id = v_dest and m.rol = 'dueno' order by n.creado_en limit 1;

  -- 3a) Esa cuenta ya es la dueña de ESTE mismo negocio: no hay nada que copiar.
  if v_destneg = p_negocio then return jsonb_build_object('ok', true, 'estado', 'mismo_dueno'); end if;

  -- 3b) Tiene otro negocio y no se confirmó reemplazar: se avisa para que el administrador decida.
  if v_destneg is not null and not coalesce(p_reemplazar, false) then
    return jsonb_build_object('ok', true, 'estado', 'destino_con_negocio',
      'destino', jsonb_build_object('id', v_dest, 'email', v_correo),
      'negocio_destino', jsonb_build_object('id', v_destneg, 'nombre', v_destnombre));
  end if;

  if v_destneg is not null then
    -- 4a) Reemplazar: se sobrescriben los datos del negocio que ya tenía el destino (se pierde lo que tenía ahí).
    insert into respaldos(negocio_id, datos, version, creado_por)
      select v_destneg, d.datos, d.version, p_admin from datos_negocio d where d.negocio_id = v_destneg;   -- respaldo de lo que había
    update datos_negocio set datos = v_datos, version = version + 1, actualizado_por = p_admin, actualizado_en = now()
      where negocio_id = v_destneg returning version into v_ver;
    insert into respaldos(negocio_id, datos, version, creado_por) values (v_destneg, v_datos, v_ver, p_admin);
    v_destino := v_destneg; v_reemplazo := true;
  else
    -- 4b) Crear un negocio nuevo para el destino con los datos copiados.
    insert into negocios(nombre, creado_por) values (left(coalesce(nullif(trim(v_nombre), ''), 'Mi negocio'), 80), v_dest) returning id into v_destino;
    insert into miembros(negocio_id, usuario_id, rol, email) values (v_destino, v_dest, 'dueno', v_correo);
    insert into datos_negocio(negocio_id, datos, version, actualizado_por) values (v_destino, v_datos, 1, p_admin);
    insert into respaldos(negocio_id, datos, version, creado_por) values (v_destino, v_datos, 1, p_admin);
  end if;

  perform vento_auditar(v_destino, p_admin, null, 'negocio_copiado',
    jsonb_build_object('de', p_negocio, 'a', v_correo, 'reemplazo', v_reemplazo));
  return jsonb_build_object('ok', true, 'estado', 'copiado', 'negocio_destino', v_destino,
    'reemplazo', v_reemplazo, 'destino', jsonb_build_object('id', v_dest, 'email', v_correo));
end $$;

revoke all on function public.srv_admin_traspasar(uuid, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.srv_admin_traspasar(uuid, text, boolean, uuid) to service_role;
