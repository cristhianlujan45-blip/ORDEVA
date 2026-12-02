# Seguridad al quitar productos de las mesas — diseño (opción A)

Fecha: 2026-12-02 · Pedido por el dueño: «diseñemos un sistema de seguridad en las mesas para que no se pueda quitar los
productos tan fácilmente». Preocupación: **las dos cosas**, que alguien del equipo quite productos a propósito (cobra y se
queda con la plata) y que se borren por error con un toque.

## Cómo funciona hoy
- «−» en la cuenta (`attachQtyStepperHandlers`, app/04a): quita 1 unidad sin preguntar; si queda en 0 el producto
  desaparece y vuelve al inventario. Lo puede hacer cualquiera (dueño, cajero, mesero).
- 🗑️ en la cuenta y en la cuenta de una persona (app/04c, ~l.385 y ~l.1005): pide confirmar, pero sin clave.
- Voz: «quita dos cervezas» (`mode: 'subtract'`) y «cervezas cero» (`mode: 'set'` a 0) (app/04a ~l.2215): sin preguntar.
- Nada de eso queda en la «Actividad del equipo» (`ventoAuditar`, app/17). Solo queda la «ronda» manual (`noteManualChange`).
- Ya existe la **clave de autorización** del dueño (app/28 `autorizar(que)`: PBKDF2, 5 intentos y 5 min de espera) y los
  roles (app/27 `ventoRoles.esJefe()`: dueño y administrador = jefe; cajero, empleado y mesero = equipo).

## Objetivos
1. Nadie del equipo puede quitar un producto ya pedido sin la clave del dueño o del administrador.
2. Un toque equivocado nunca borra nada: quitar algo «viejo» siempre pide confirmar, también al jefe.
3. Corregir un error inmediato no estorba: lo que uno mismo agregó hace menos de **2 minutos** se quita sin clave ni
   confirmación.
4. Todo lo quitado queda registrado: qué, cuánto, valor, mesa, quién, hora, motivo y si fue con clave.
5. El dueño ve «🗑️ Productos quitados hoy».

## No objetivos
- No cambia agregar productos, cobrar, mover productos entre mesas, combinar ni «Reiniciar» (ya es solo del administrador).
- No cambia el historial de ventas (ya tiene su propia protección con la misma clave).
- No hay aprobación remota desde el celular del dueño (opción C descartada). Nada de ntfy.

## Anti-objetivos (sería un fracaso aunque funcione)
- Que el mesero tenga que escribir la clave cada vez que toca «−» varias veces seguidas.
- Que el dueño tenga que confirmar cuando corrige algo que acaba de agregar.
- Que se pierda un producto o el inventario quede descuadrado.

## Opciones consideradas
- **A (elegida por el dueño).** Clave del dueño para el equipo, con 2 minutos de margen, confirmación para todos y registro.
- B. Sin clave: solo confirmar, poner el motivo y que quede vigilado. Descartada: no impide el robo.
- C. Pedir permiso al celular del dueño. Descartada: es lento, y la mesa espera si el dueño no tiene señal.

## Diseño
**Una sola puerta.** Todos los caminos que quitan unidades de una mesa (el «−», el 🗑️ de la cuenta y de la persona, y por
voz restar o poner en 0) pasan por una función nueva, `ventoQuitar.pedir({ mesa, item, cantidad, via })`. Esa función
devuelve si se puede o no, y solo entonces el código de siempre quita y devuelve al inventario, como hoy.

**Margen de 2 minutos.** Desde ahora `recordItemHistory` guarda también quién agregó (`by: authUser`). Las «unidades
libres» de un producto son las que agregó este mismo usuario en los últimos 2 minutos, menos las que ya quitó. Si lo que
se quiere quitar cabe en las unidades libres, se quita directo, como hoy. El deshacer de la voz cuenta igual.

**Fuera del margen:**
- **Jefe:** una ventana pide confirmar: «¿Quitar 2 Águila ($7.000) de la Mesa 4?».
- **Equipo:** una ventana con la cantidad, el motivo y la clave de autorización (se reutiliza `autorizar` de app/28 con
  su bloqueo de 5 intentos).
- **Motivos (botones):** «Se equivocó al pedir», «El cliente no lo quiso / lo devolvió», «Se dañó o se regó» y «Otro»
  (texto corto).
- **Sin clave puesta por el dueño:** el equipo NO puede quitar. Aparece el aviso «Pídele al dueño que lo quite o que ponga
  la clave en Ajustes → Negocio → Permisos del equipo», y el dueño ve un recordatorio para ponerla. *(Decisión de Claude,
  propuesta y no objetada.)*

**Sin repetir la clave.** Después de autorizar, por **60 segundos** y en esa misma cuenta abierta, los siguientes «−» no
vuelven a pedir clave ni confirmación. Se cuentan como la misma autorización y quedan registrados. *(Decisión de Claude.)*

**Inventario.** Como hoy, lo quitado vuelve al inventario, salvo con el motivo «Se dañó o se regó»: eso no vuelve, porque
ya no se puede vender. *(Decisión de Claude, para que el inventario cuadre con la realidad.)*

**Registro.**
- Cada vez que se quita algo se llama a `ventoAuditar('producto quitado', …)` con `{ mesa, producto, cantidad, valor,
  motivo, autorizado: 'clave' | 'jefe' | 'margen' }`.
- Lo quitado dentro del margen de 2 minutos no se registra como «quitado»: es una corrección inmediata.
- Los intentos sin clave o con clave mala también quedan registrados (ya lo hace `autorizar`).

**«🗑️ Productos quitados hoy».** Una tarjeta para el jefe (dueño y administrador) en la «Actividad del equipo» con:
- el total del día (número de productos y valor);
- una lista: hora · mesa · producto × cantidad · valor · quién · motivo · 🔑 si fue con clave.

Además, en el cuadre de caja va una línea «Quitados hoy: N productos ($X)» que abre esa lista.

## Límite conocido (se le dice al dueño)
La protección vive en el celular, igual que la del historial. Alguien con conocimientos técnicos podría saltársela
manipulando la app. Para el uso normal del local la frena, y el registro deja rastro.

## Pruebas
- Prueba nueva con un mesero y con el dueño:
  - margen de 2 minutos;
  - confirmar fuera del margen;
  - el mesero sin clave puesta queda bloqueado;
  - clave buena y clave mala;
  - 60 s sin repetir la clave;
  - voz (restar y poner en 0);
  - 🗑️ de la persona;
  - el inventario vuelve, salvo «se dañó»;
  - el registro y la tarjeta «quitados hoy».
- Además deben seguir pasando las pruebas que ya existen: mesa, cuentas, mesapersonas, cuentacliente, vozcomandos, vozundo,
  microfono, productomesa y las de roles y permisos.

## Qué queda a criterio del constructor
Los textos exactos de las ventanas, dónde va exactamente la línea del cuadre de caja y el estilo de la tarjeta (siguiendo
el diseño actual).
