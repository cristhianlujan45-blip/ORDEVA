# ORDEVA 1.99.52 — Un pago por SMS ya no vuelve a sonar cuando llega el siguiente

## La causa real del «me sonó 3.500 y después 1.400 que habían puesto antes» (23/11)
Registros del servidor de esa franja (sin nombres): en el Samsung los pagos de Nequi llegan por SMS (código 890806).
- 3:31:29 p. m. llega el SMS de $1.400 → se toma y suena (bien).
- 3:37:36 p. m. llega el SMS de $3.500 → suena (bien).
- 3:37:41 p. m. el de $1.400 se toma OTRA VEZ (mismo texto, misma hora del banco 3:31) → sonó y quedó anotado dos veces.
Igual con $6.000 (3:25 → otra vez 3:28) y $8.100 (3:28 → otra vez 3:30).

Por qué: el SMS llega por dos lados (directo y en el aviso de la app de mensajes). El lector directo dejaba una marca para
que el aviso no lo repitiera, y el aviso la GASTABA. Cuando llegaba el SMS siguiente, la app de mensajes volvía a publicar la
conversación con el SMS anterior; ya no había marca y ese pago viejo se tomaba como nuevo.

Arreglo: cada mensaje de la conversación (su hora + su texto) se maneja una sola vez. Dos pagos iguales de verdad (dos SMS
de $1.400 a distinta hora) siguen sonando los dos.

## Pruebas
- Android (sin celular): 380/380, con el caso real (antes: «1400, 3500, 1400, 3500»; ahora «1400, 3500»). Sin el arreglo la
  prueba falla.

## Diagnósticos nuevos (solo lectura)
- `diagnostico-pagos`: ventana de tiempo de un negocio (eventos y pagos con hora del banco y del celular, sin nombres).
- `diagnostico-formatos`: ¿se escapó un pago? (avisos no entendidos por las reglas, solo palabras clave, nunca el texto).
- `diagnostico-fiados`: integridad de los datos y qué parte pesa más.

# 1.99.53 — Auditoría de la Caja POS y de Laya
- **Caja POS (un día simulado en la agropecuaria):** efectivo con vueltas, pago mixto, descuento 10 % y fiado a Tania →
  FV-0001 a FV-0004, inventario descontado, caja $88.000, Contabilidad $73.000 vendido / $15.000 por cobrar / costo
  $49.000. Todo cuadra, sin errores.
- **Laya («no debe inventar cifras»):** a «¿cuánto hay en caja?» respondía $73.000 (TODO lo vendido, con transferencias y
  fiado). Ahora dice el efectivo del cajón: «En la caja debe haber $88.000 en efectivo: base $50.000 + ventas en efectivo
  $38.000», y aclara que lo de transferencias y lo fiado no está en la caja. Sin caja abierta, el efectivo que entró.
- «¿Cuánto vendí hoy?» decía «4 cuentas cobradas» aunque una quedó fiada: ahora «4 ventas (de eso $15.000 quedó fiado)».
- «¿Cómo va todo?» decía «0 facturas este mes» (eran las de proveedor): ahora «facturas de proveedor».
- Aviso «el equipo de la música no da señales»: se recuerda en el equipo (antes volvía a salir a los 5 min de abrir ORDEVA).
- Pruebas: `laya1953` 6/6 (nueva), musicaautoplay 13, layafinanzas 10, vozcomandos 109, guia 47, resumendia 7, agencia 13,
  musicaanuncios 22, pagosguia 29, proveedores 8.

## 1.99.54 — Cuadre de caja (vista sencilla)
- Problema: la pestaña «Cuadre» solo contaba el efectivo de las ventas. Los fiados que pagaron en efectivo (libreta, «Ya pagó», abonos de crédito) no aparecían en ningún lado, y si no se abre caja con base, esa plata no cuadraba.
- Arreglo: nueva fila «📒 Fiados que pagaron (efectivo X · otros Y)» y fila resaltada «💵 Efectivo que debe haber»: con caja abierta usa lo esperado del turno (base + ventas + entradas − salidas); sin caja, efectivo de ventas + fiados cobrados en efectivo.
- Prueba: pruebas/cuadre1954.test.js 5/5. También pasan cajateclado 17, vistasencilla 45, cuadrefiados1946 8, cerrarcaja 27, mejoras 32, cajamas 45.

## 1.99.55 — Anular una factura de proveedor
- Problema: una factura de proveedor aplicada por error (por ejemplo dos veces) no se podía quitar: el inventario quedaba inflado y el gasto contado doble en Contabilidad.
- Arreglo (autorizado por el dueño): en «📚 Facturas anteriores» → la factura → «🚫 Anular esta factura». Pide la autorización (el jefe pasa; el equipo con la clave del dueño) y el motivo, igual que anular una venta.
  - Sale de las compras (deja de contar como gasto e IVA). Lo que sumó al inventario se descuenta, sin bajar de 0 (avisa cuáles no alcanzan).
  - Se quitan sus movimientos de inventario y su lote con vencimiento (desde ahora cada lote guarda de qué factura vino).
  - Si estaba enlazada a un pago a proveedor de la libreta, el pago pasa a otra factura igual del mismo proveedor (la buena); si no hay, el pago cuenta solo.
  - Queda en data.anuladas (tipo 'compra') y se ve en Historial → «Anuladas». La nube (ventoQuitarAnuladas) la quita si otro equipo todavía la tiene, así no vuelve.
  - El costo de los productos no se toca.
- Prueba: pruebas/anularcompra1955.test.js 14/14.

## 1.99.55 — Libreta y caja
- Error real: en la libreta por voz, «… por Nequi / por transferencia / con DaviPlata» quedaba como parte del nombre («Pedro Nequi», «Agro Sur Transferencia»), y después «le pagué a Pedro» se iba a «Pedro Nequi». Ahora se quita antes de leer el nombre y el pago queda como transferencia.
- Con la caja abierta, pagarle en efectivo a un empleado o a un proveedor desde la libreta es una salida de la caja (antes solo entraban los fiados cobrados, y el cuadre decía que debía haber más plata). Por transferencia no sale; «me equivoqué» quita la salida.
- Sin caja abierta, «Cuadre» resta lo pagado en efectivo desde la libreta en su propio renglón («💸 Pagos en efectivo de la libreta»).
- Prueba: pruebas/libretacaja1955.test.js 12/12. También pasan cuadre1954, libreta, libretanombres1942, fiadosnombres, pagocuenta1948, cuadrefiados1946, laya1953, mejoras, vistasencilla, cerrarcaja, y para lo de anular facturas: anularventas, esquinas, facturascan, finanzas, girofactura, guia, inventario5, ivaexcel, proveedores, salidas, sincroniza.

## 1.99.56 — Formulario de la libreta: efectivo o transferencia
- Los botones «Me pagaron», «Pagué a un empleado» y «Pagué a un proveedor» ahora preguntan cómo fue: 💵 Efectivo (por defecto) o 📱 Transferencia. Con la 1.99.55 el efectivo entra o sale de la caja, así que hacía falta poder decir que fue por transferencia sin hablar.
- Diagnóstico real (solo conteos): la libreta del negocio no tiene ningún nombre con «nequi/transferencia» pegado (3 apuntes, todos «me debe»). No hay nada que limpiar.
- Prueba: libretacaja1955 16/16; libreta 24, libretanombres1942 12, fiadosnombres 28, pagocuenta1948 8, cuadrefiados1946 8.

## 1.99.57 — Las propinas no son venta (mismas cifras en todas las pantallas)
- Auditoría de consistencia: las mismas ventas del día deben dar lo mismo en Cierre, Contabilidad, Estadísticas, Corte X, «Hoy» del punto de venta, el asistente y Laya.
- El cierre de caja y Contabilidad ya sacaban la propina de «Vendido» (es de los empleados). Pero la sumaban como venta:
  - Estadísticas («💰 Ventas», horas, mesas, empleados, comparativo semana/mes, vs. período anterior) y mostraba «🙏 Propina» como producto vendido.
  - El análisis de ventas (app/23): la sumaba a las ventas y a la GANANCIA.
  - Laya «¿cuánto hay en caja?» («Hoy vendiste…»), el asistente («¿cuánto vendí?», ventas de hoy/semana) y el total por voz.
  - El Corte X (total y por cajero) y la pantalla «Hoy» del punto de venta.
- Ahora todas usan la venta sin propina. El Corte X muestra «🤝 Propinas» en su renglón (ya van dentro de los medios de pago, como en el cierre). La descarga de Excel de Estadísticas sigue con lo cobrado renglón por renglón.
- También el «Total vendido» de arriba del Historial. Y en «Anuladas» las facturas de proveedor se cuentan aparte con su valor.
- Prueba: pruebas/propinas1957.test.js 13/13; anularcompra1955 15/15; anularventas 27/27; equipoactividad 32; historialorden1947 9; y ajustesequipo, cerrarcaja, cobrosimple, confirmapago, facil, finanzas, flujocompleto, guia, impuestoconsumo, inventario5, laya1953, layafinanzas, musicaanuncios, pagosguia, practica, propinas, tablero, v183, v195, v1954 todas bien.

## 1.99.58 — El inventario vuelve al producto que se vendió
- Error real (el negocio tiene 4 productos con el mismo nombre y distinto tamaño): al anular o corregir una venta, el inventario volvía buscando el producto por NOMBRE → iba al primero con ese nombre (Purina 1 kg en vez de Purina 5 kg). Si el producto se había renombrado, no volvía a ninguno. Un combo no devolvía sus productos.
- La devolución buscaba «mismo id O mismo nombre» y se quedaba con el primero de la lista: el mismo problema.
- Ahora anular y corregir van por invOnSale (como la venta: por id, combos a sus productos, de vuelta a su lote) y la devolución busca primero por id y reparte los combos.
- Anular un día entero sigue sin devolver inventario (así lo dice el mensaje; no se cambió).
- Prueba: pruebas/inventariodevuelve1958.test.js 7/7 (con el código de antes: 2 bien 5 mal, todo iba a la Purina 1 kg).
- Además: editar un producto por voz o con el asistente («súbele el precio a Purina», «súmale 4 a Purina») tomaba el PRIMER producto con ese nombre. Ahora usa el tamaño que se dijo; si no se dijo y hay varios, pregunta cuál y no cambia nada. El asistente pasa el id del producto que ya escogió y muestra el tamaño al confirmar («Voy a sumar 4 unidades a Purina 5 kg»).
- Prueba: inventariodevuelve1958 10/10.

## 1.99.59 — Venta rápida sin los datos del domicilio
- Error real (desde la 1.95.0): «⚡ Venta rápida» de mostrador mostraba siempre «Nombre del cliente», «Teléfono», «Dirección de entrega» y el valor del envío en 0. El estilo display:flex de la etiqueta le ganaba a hidden. Ahora solo salen en «🛵 Domicilio».
- Revisado también: con dos productos del mismo nombre la búsqueda muestra el tamaño de cada uno y se vende el que se escoge.
- Prueba: pruebas/ventarapida1959.test.js 5/5.
- El mismo error en otras ventanas (buscado en toda la app: elementos con hidden y display escrito en la etiqueta):
  - «Exportar ventas a Excel»: los campos de rango de fechas y de cierre salían siempre, aunque se eligiera «Hoy» o «Mes».
  - «🐞 Reportar un problema»: el recuadro de la captura automática salía vacío (imagen rota) cuando no había captura.
  - Los demás casos ya se manejaban bien (cambian style.display); no se tocaron.
- Prueba: ventarapida1959 9/9 (con el código de antes: 4 bien 5 mal). erroresreal 33, ventanas1933 9.

## 1.99.60 — Caja: misma cifra en Cuadre y en Laya, y el negativo se entiende
- «Efectivo que debe haber» en negativo se veía «$-20.000». Ahora «−$20.000» con la nota «Salió más efectivo del que entró…» (si esos pagos no salieron del cajón, márcalos como transferencia en la libreta).
- Laya «¿cuánto hay en caja?» sin caja abierta decía solo el efectivo de las ventas de HOY; «Cuadre» decía otra cifra (desde el último cierre, con fiados cobrados y pagos de la libreta). Ahora las dos usan la misma cuenta (window.ventoCuentaCaja) y Laya dice el detalle.
- Prueba: libretacaja1955 17/17; laya1953 6, propinas1957 13, cuadre1954 5, vistasencilla 45, cuadrefiados1946 8.

## 1.99.61 — El arqueo del cierre cuenta los fiados cobrados y los pagos de la libreta
- Error real (el dueño cierra sin abrir la caja con base): el arqueo del cierre decía «Debía haber» = solo lo vendido en efectivo. Con un fiado pagado en efectivo ese día, al contar salía «sobran»; con un pago a proveedor desde la libreta, «faltan». En la prueba: debía haber $10.000 y al contar $36.000 → «sobran $26.000».
- Ahora, sin caja abierta, el arqueo (y el cierre automático sin contar) suma «Fiados que pagaron en efectivo» como entrada y resta «Pagos en efectivo de la libreta» como salida, del mismo periodo. Quedan en el resumen del cierre (WhatsApp e imagen). Con la caja abierta no cambia nada (eso ya lo llevan sus entradas y salidas).
- Una sola cuenta para «Cuadre», Laya y el cierre (window.ventoMovsSinCaja).
- Prueba: pruebas/cierrefuera1961.test.js 8/8 (con el código de antes: 3 bien 5 mal). Y 22 pruebas de caja y cierre bien (cajagastos, cajamas, cajapro, cajateclado, cerrarcaja, contraste, cuadre1954, cuadrefiados1946, doscierres, laya1953, libretacaja1955, mejoras, pagocuenta1948, propinas, salidas, sincstress, v184, v190, v193, v1954, vistasencilla, cierreauto1947).

## 1.99.62 — «¿Quién me debe?» dice lo mismo que la libreta
- Error real: el asistente («¿quién me debe?», «¿cuánto me deben?») sumaba solo las cuentas fiadas del Historial. La libreta «Me deben» suma también lo anotado en ella («Rosa me debe 20 mil»). Con los datos reales del negocio: Historial $328.600, libreta $355.125.
- Ahora el asistente usa la misma lista de la libreta (window.libretaDeudores): total, personas y lo de cada una.
- Prueba: pruebas/fiadostotal1962.test.js 6/6; cierrefuera1961 8, cuadre1954 5, cuadrefiados1946 8, fiadosnombres 28, laya1953 6, libreta 24, libretacaja1955 17, pagocuenta1948 8.

## 1.99.63 — Devoluciones y caja; la libreta no se cuenta dos veces
- Error real: con la caja abierta, devolver plata en efectivo restaba dos veces: bajaba el pago de la venta (eso ya baja lo que la caja espera) Y anotaba la salida completa. Venta $70.000 en efectivo, devuelve $35.000 → la caja esperaba $0 (al contar: «sobran $35.000»). Ahora en efectivo baja primero el pago en efectivo y solo lo que se había pagado por otro medio es salida. Sin efectivo (saldo a favor / otro medio) baja primero lo fiado y los otros medios; si toca el efectivo, queda como entrada («esa plata sigue en la caja»).
- Una devolución en efectivo (y la venta de un bono en efectivo) con la caja cerrada ABRÍA una caja sola con base $0 (movimiento() abre una si no hay). Ahora solo con la caja abierta.
- Error mío de la 1.99.55: con la caja abierta, pagar en efectivo desde la libreta a un proveedor o empleado se contaba DOS veces en Contabilidad (el gasto de la libreta y el de la salida de caja). Ahora la salida de caja de la libreta no crea otro gasto (movimiento(..., { sinContab: true })).
- Prueba: pruebas/devolucioncaja1963.test.js 7/7 (con el código de antes: 2 bien 5 mal). 46 pruebas relacionadas bien. mejoras paso 4 esperaba la salida de caja de la doble resta: ahora revisa que la caja espere $58.000 (base 50.000 + 13.000 − 5.000).
- CI de la 1.99.62 falló en dos pruebas por cómo están escritas (aquí pasan):
  - mejoras paso 3: la ventana del producto se redibujó por un aviso de Laya y borró «desde» antes del toque (ya había pasado en la 1.99.43). Ahora reescribe y reintenta hasta 3 veces.
  - stocklogpartes paso 3: comparaba dos consumos por día calculados con milisegundos de diferencia con tolerancia 1e-9 (difieren en la 8.ª cifra). Ahora tolerancia relativa de una millonésima.

## 1.99.64 — Borrar y unir productos
- «¿Eliminar producto?» decía solo el nombre («Purina»): con dos del mismo nombre no se sabía cuál. Ahora dice el tamaño («Purina 5 kg») y avisa si está dentro de un combo (al venderlo ya no se descontaría) y si está en cuentas abiertas.
- Unir productos repetidos (Productos → duplicados, y Laya «fusionar»): los combos que traían el producto que se va quedaban apuntando a un producto que ya no existe (dejaban de descontarlo). Ahora pasan al que se queda, igual que su kárdex y sus lotes con vencimiento.
- Prueba: pruebas/productosborrar1964.test.js 8/8 (con el código de antes: 2 bien 6 mal). diseno199 50, inventariodevuelve1958 10, memoria1940 10, productosorden1942 12, recetas 21, sincroniza 27.

## 1.99.65 — Las ventas de las cuentas guardan qué producto y qué tamaño
- Error real: al cobrar una CUENTA (mesa o cuenta de persona), la venta guardaba solo el nombre del producto (sin su id ni su tamaño). Por eso el arreglo de la 1.99.58 no aplicaba a esas ventas: anular, corregir o devolver devolvía el inventario al PRIMER producto con ese nombre (Purina 1 kg en vez de Purina 5 kg). Y «lo más vendido» sumaba los tamaños como un solo producto («6 × Purina»).
- Ahora las ventas de cuentas y de venta rápida guardan el id y el tamaño. «Lo más vendido» (Estadísticas, asistente, Laya, resumen del cierre) separa los tamaños; en ventas viejas con id, el tamaño sale del producto.
- Liberar una venta (volver a su cuenta) buscaba el producto por nombre y perdía el tamaño: ahora usa el id.
- Prueba: pruebas/tamanosventas1965.test.js 8/8 (con el código de antes: 1 bien 6 mal); anularventas, inventariodevuelve1958.
- Error real (ventas por kilo): «Corregir venta» redondeaba las cantidades a entero. Al corregir OTRO renglón, 2,5 kg de maíz pasaban a 3 kg: subía el total y se descontaba medio kilo de más. Ahora acepta decimales (y coma). La devolución también acepta medio kilo.
- Prueba: pruebas/pesocorregir1966.test.js 4/4; anularventas 27, inventariodevuelve1958 10, devolucioncaja1963 7, mejoras 32, cajamas 45.
- Venta rápida: la cantidad se leía con parseInt: 2,5 kg cobraba 2 kg sin avisar (y «+» con 2,5 daba 3). Ahora acepta decimales y el total se redondea a pesos. Si se escribe a mano «purina» y hay dos tamaños, pide escoger en la lista (antes tomaba la primera); «Purina 5 kg» escrito completo sí la agrega.
- Prueba: ventarapida1959 13/13.

## 1.99.66 — Volver a la app después de conectar YouTube
- La batería COMPLETA de pruebas (246, no terminaba desde el 22 de nov. porque las publicaciones la cancelaban) pasó la 1.99.65 salvo appoweb, que falla también aquí (no es casualidad).
- Causa: cuando Google devuelve al navegador una conexión de YouTube empezada en la app, la página saltaba a la app a los 300 ms pasara lo que pasara. Con la página aún cargando, el salto cortaba la carga (y la pantalla «Google listo» con su botón podía no alcanzar a salir). Ahora salta 300 ms después de que la página cargó.
- Prueba: appoweb 25/25, googlevuelta 6/6.

## 1.99.67 — Libreta por voz con productos de distinto tamaño
- Errores reales:
  - «José me debe 2 purinas» → $16.000 (la Purina 1 kg, sin preguntar).
  - «José me debe 2 purinas de 5 kilos» → a «José 2 Kilos», 5 × Purina 1 kg = $40.000 (el tamaño se tomaba como cantidad y como nombre).
  - «José me debe una purina de 1 kg» → a «José Kg».
  - «Pedro me debe 5 kilos de maíz» → a «Pedro Kilos».
- Ahora: el tamaño de un producto que se nombró se quita de la frase y escoge el producto («2 × Purina 5 kg» = $70.000 a José). Sin tamaño y con dos del mismo nombre a distinto precio, pregunta cuál y no anota nada. Por kilo: «5 kilos de maíz» = 5 kg a Pedro.
- Prueba: pruebas/libretatamano1966.test.js 7/7. libreta 24, fiadosnombres 28, libretanombres1942 12, vozcomandos 109, cajavoz 59 y 9 más de libreta/caja.

## 1.99.68 — Pedidos por voz con productos de distinto tamaño
- Error real: por voz, TODAS las frases con «purina» agregaban la Purina 1 kg, aunque se dijera «purina de 5 kilos». Además el lector partía «dos purinas de 5 kilos» en dos productos («purinas» × 2 y «kilos» × 5).
- Ahora el tamaño dicho después del nombre de un producto que tiene ese tamaño se pega al producto antes de partir la frase, y escoge el producto («dos purinas de 5 kilos a la mesa 3» → 2 × Purina 5 kg, y lo dice con el tamaño). Sin tamaño y con varios, no agrega nada y pregunta cuál («¿Cuál? Hay varios tamaños…»). «5 kilos de maíz» (por kilo) no cambia.
- Prueba: pruebas/voztamano1968.test.js 5/5; cajavoz 59, comanda 12, escanercaja 15, microfono 68, pasos 14, suscripnube 67, vozundo sin errores, comandaimpresa 14, facil 47, modos 55, sonidos 38, vozcomandos 109, codigobarras 25.
- codigobarras era intermitente (también sin este cambio): el lector escribía con 8 ms entre teclas y, con la máquina cargada, parecía alguien escribiendo a mano. Ahora escribe sin pausa y espera a que la cuenta se actualice.

## 1.99.69 — El asistente con productos de distinto tamaño
- Error real: «sube el precio de la purina de 5 kilos a 36000» proponía cambiarle el precio a la Purina 1 kg; «llegaron 10 purinas de 5 kilos» las sumaba a la de 1 kg (asisFindProduct no miraba el tamaño).
- Ahora el tamaño dicho escoge el producto; sin tamaño, pregunta «¿Cuál Purina? 1 kg ($8.000) o 5 kg ($35.000)…» y no deja nada para aplicar.
- Prueba: pruebas/asistamano1969.test.js 6/6; inventariodevuelve1958 10, laya1953 6, agente 17.

## 1.99.70 — Avisos de inventario y lista de compras con el tamaño
- «Se está acabando Purina», «Por agotarse: Purina: quedan 2», «Te quedan 2 de Purina», la lista de compras / pedido a proveedores («10 × Purina») no decían cuál de las dos: con dos tamaños se podía pedir el equivocado. Ahora dicen el tamaño cuando hay otro producto con el mismo nombre («Purina 5 kg»); los demás siguen igual.
- Pedidos recibidos escritos: un producto con varios tamaños sale «purina (¿1 kg o 5 kg?)» en la vista previa (antes solo «⚠️»).
- Prueba: asistamano1969 9/9; laya1953 6, layafinanzas 10, agente 17, tablero 26, mejoras 32, pedidostienda 29, comanda 12, canalseguro 16, herramientas 28, opciones 20.

## 1.99.71 — Recibo de una cuenta con el tamaño
- El recibo de una cuenta abierta (compartir por WhatsApp / imprimir) no pasaba el tamaño de cada renglón: salía «2 x Purina». Ahora «2 x Purina (5 kg)», igual que el del Historial (que ya lo trae desde la 1.99.65). Carta (QR), etiquetas y la caja POS ya mostraban el tamaño.
- Prueba: tamanosventas1965 9/9; agencia 13, cajamas 45, cajapos 27, cajapro 56, dian 29, equipos 35, impuestoconsumo 10, mesacomoda 16, tableta1932 16, v183 18.

## 1.99.72 — Buscar en el Historial por tamaño
- El buscador del Historial miraba el nombre del producto pero no su tamaño: «purina 5 kg» no encontraba esa venta. Ahora sí (ventas desde la 1.99.65, que guardan el tamaño).
- Diagnóstico (solo conteos): renglones vendidos con y sin id de producto por día, para confirmar con datos reales que desde la 1.99.65 las ventas guardan el producto.
- Diagnóstico real (conteos de renglones vendidos con/sin id): 21 nov 0/42, 22 nov 0/17, 23 nov 3/1, 24 nov (después de la 1.99.65) 3/0. Las ventas nuevas ya guardan el producto.
- Prueba: tamanosventas1965 10/10; historialorden1947 9.

## 1.99.73 — Preguntas por un producto al asistente
- Error real: «¿cuánto vendí de purina esta semana?» respondía el TOTAL de todas las ventas (otra cifra que la pedida). «¿Cuánto gano con la purina?» daba la de 1 kg sin decirlo. «¿A cómo está la purina?» no respondía sin internet.
- Ahora: si la pregunta nombra un producto, responde las unidades y la plata de ESE producto en el periodo (hoy, ayer, semana, mes; si no se dice, 30 días), por tamaño; las ventas viejas sin tamaño salen aparte («sin tamaño registrado»). Precio, existencias y ganancia: cada tamaño. Sin nombrar producto sigue dando el total.
- Prueba: pruebas/asisproducto1973.test.js 9/9; asistamano1969 9, fiadostotal1962 6, laya1953 6, layafinanzas 10, libretacaja1955 17, musicaanuncios 22, pagosguia 29, propinas1957 13, tamanosventas1965 10.

## 1.99.74 — Detalle de la venta en el Historial
- El detalle de cada venta («Productos vendidos») no decía el tamaño: «Purina ×2». Ahora «Purina 5 kg ×2» (ventas desde la 1.99.65). También en «Anuladas».
- Seguridad: el nombre de cada producto en ese detalle y el motivo de un descuento se ponían en la página sin escapar. Un nombre con código (p. ej. leído de una factura escaneada) se pintaba como imagen o etiqueta. Ahora se muestran como texto.
- Prueba: tamanosventas1965 12/12 (con el código de antes: 10 bien 2 mal); historialorden1947 9, anularventas 27, equipoactividad 32, propinas1957 13, anularcompra1955 15, dian 29.

## 1.99.75 — Mandar la factura, la cuenta y el cierre por WhatsApp (imagen)
- Pedido del dueño: «me crea la imagen pero no me da la opción de mandarla directamente por WhatsApp».
- Causa: para compartir la imagen se usaba «Compartir» del navegador (navigator.share), que dentro de la app de Android (WebView) NO existe. Siempre caía al respaldo: una descarga que en la app no hace nada.
- Arreglo:
  - App de Android (APK nuevo): VentoAndroid.compartirArchivo(nombre, tipo, base64, texto, teléfono) guarda la imagen en la caché («compartir/», FileProvider de siempre) y abre WhatsApp (o WhatsApp Business) con la imagen y el texto; con el celular del cliente (domicilios), en su chat. Sin WhatsApp: el menú «Enviar». Manifiesto: <queries> para com.whatsapp y com.whatsapp.w4b.
  - Página: ventoCompartirImagen() para la factura/cuenta y el cierre: en la app → compartirArchivo; en el navegador → «Compartir»; app vieja (sin compartirArchivo) → se guarda en Descargas/Vento y avisa que actualice la app; si nada → descarga como antes. Celular de 10 dígitos que empieza en 3 → se le pone 57.
- Compilado: javac del paquete Android con android-all.jar (solo faltan las librerías externas de siempre: androidx, BuildConfig, Cast). El APK lo compila GitHub al publicar.
- Prueba: pruebas/whatsappimagen1975.test.js 6/6; cerrarcaja 27, doscierres 7, cajapos 27, dian 29 (una vez intermitente, luego 29/29 dos veces), tamanosventas1965 12, mejoras 32.

## 1.99.76 — Factura en texto por WhatsApp al chat del cliente
- El texto de la factura por WhatsApp (Historial «WhatsApp», recibo de la caja POS) abría siempre «¿a quién?». Si la venta es un domicilio con el celular del cliente, ahora abre SU chat (wa.me/57…). El cierre y lo demás siguen igual (WhatsApp pregunta a quién).
- Revisado: el texto por WhatsApp sí funciona dentro de la app (window.open → la app de Android lo abre con WhatsApp).
- Prueba: whatsappimagen1975 8/8; cajapos 27, cerrarcaja 27, agencia 13.

## 1.99.77 — WhatsApp de respaldo con 57 y descargas a Excel seguras
- **WhatsApp de respaldo de los pedidos por QR / domicilio web**: si el número se guardó sin el 57 (3001234567), wa.me no abría el chat del negocio. Ahora `pedido.html` y el botón de domicilio por WhatsApp le agregan el 57 a un celular de 10 dígitos (si ya lo trae, no lo repite).
- **Descargas a Excel (.csv)**: un nombre que llegue de afuera (p. ej. un pedido por QR) como `=HYPERLINK(...)` Excel lo ejecutaba como fórmula. Ahora todas las descargas (ventas, libro de facturas, contabilidad, cierres, inventario) le ponen `'` delante a un texto que empiece por `= + - @`. Los números (también negativos) no cambian.
- Ventas a Excel, libro de facturas e inventario muestran el **tamaño** del producto (Purina 1 kg / Purina 5 kg).
- Revisión de todos los enlaces wa.me: los demás ya agregaban el 57.
- Errores reales en producción (48 h): ningún error de JavaScript; solo avisos de pagos (no se tocan) y cierres de Android por memoria.
- Pruebas nuevas: `whatsappnumero1977` (4), `csvseguro1977` (6). Probadas también 31 relacionadas (QR, pedidos, facturas, inventario, caja): todas bien.

## 1.99.78 — Un pago ya no suena dos veces (SMS de Nequi)
- **Qué pasaba (datos reales del 25/11, negocio adc9bb00, Samsung, SMS de Nequi 890806):** cada SMS nuevo hacía sonar OTRA VEZ el anterior unos 3 s después (5.600 → 4.600 → 5.600 otra vez; 6.000 → 7.100 → 6.000…). En el servidor quedaban dos pagos «revisar» del mismo valor. 23 parejas así en los últimos días.
- **Por qué:** cuando llega un SMS nuevo, la app de mensajes vuelve a mostrar la conversación con el SMS de antes, pero con otra hora (la del celular y no la del banco) o con el texto completo cuando antes venía cortado. La marca «hora + texto» de la 1.99.52 no lo reconocía y la marca del lector directo de SMS ya se había gastado: el SMS viejo se tomaba como pago nuevo, sonaba en este celular y, por el servidor, también en los demás.
- **Arreglo (app Android, VentoEscucha):** cada SMS tomado (por el lector directo o por el aviso de mensajes) queda marcado por su texto durante 30 min. Un SMS de ANTES en la conversación que ya se tomó no vuelve a sonar. El más nuevo sigue su camino de siempre: dos pagos iguales de verdad siguen sonando los dos.
- No cambia nada más de los pagos (ni la lectura de Nequi/DaviPlata por la app, ni Bre-B, ni el servidor, ni el latido del servicio).
- Pruebas: 4 casos nuevos en la simulación de Android (`EscuchaPrueba`): fallaban antes del arreglo (daban 5.600 dos veces) y ahora pasan. Toda la simulación: 384 bien, 0 mal.
- **Hay que actualizar la app ORDEVA en el Samsung** (y en el Xiaomi) para que tome el arreglo.

## 1.99.79 — La cuenta de la mesa con los tamaños
- El **resumen de la cuenta** y **«Pagar por productos»** mostraban «Purina» dos veces cuando la mesa tenía Purina 1 kg y Purina 5 kg. Ahora sale cada uno con su tamaño (también en la línea «Paga: …»).
- Esos dos lugares ya no meten el nombre del producto como HTML: un nombre raro (de una foto de factura o un texto pegado) sale como texto.
- Diagnóstico de pagos (25/11 tarde): los SMS repetidos siguieron porque el Samsung sigue con la app vieja (reporta 1.99.73). El arreglo de la 1.99.78 empieza a funcionar cuando se instale la app nueva.
- Prueba nueva: `cuentatamano1979` (4). Probadas también 10 relacionadas (cuentas, mesas, pagos por partes, QR): todas bien.

## 1.99.80 — El servidor ya no recibe el mismo aviso de pago cientos de veces
- **Qué se vio (diagnóstico de pagos, 25/11 noche):** en `pago_eventos` cada aviso del Samsung tenía cientos de «· duplicado»: el mismo aviso llegaba otra vez cada pocos segundos durante 30 min. El servidor lo contaba UNA vez (no había pagos de más por esto), pero era tráfico y batería gastados, y la fila de la página quedaba trabada en el primer aviso.
- **Por qué:** la ruta `/aviso` del servidor de pagos respondía sin `Access-Control-Allow-Origin`. La página de ORDEVA (también dentro de la app Android) manda desde `cristhianlujan45-blip.github.io`: el aviso SÍ se guardaba, pero el navegador no dejaba leer la respuesta, la página creía que había fallado y lo volvía a mandar.
- **Arreglo (servidor `vento-pagos`):** `/aviso` responde con las mismas cabeceras CORS que las demás rutas (solo para los orígenes de ORDEVA; un sitio ajeno no). No cambia cómo se leen ni se cuentan los pagos.
- Prueba: `pruebas/servidor/avisos.test.js` 2b/2c (fallaba antes del arreglo; ahora 36 bien). Probadas también las del servidor de pagos privados, canal, permisos, aislamiento y errores: todas bien.
- Sobre los SMS repetidos: a las 9:32 p. m. del 25/11 volvió a pasar (4.000 sonó otra vez al llegar 3.500): el Samsung todavía no tiene la app Android 1.99.78.

## 1.99.81 — Fechas con la hora de Colombia (no la de UTC)
- Varias partes sacaban «hoy» con la hora de UTC: después de las **7 p. m.** de Colombia ya era «mañana».
  - **Vitrina (página de pedidos):** una promo «hasta hoy» dejaba de publicarse a las 7 p. m. de su último día. Ahora dura hasta la medianoche.
  - **Ventas a Excel → Rango:** después de las 7 p. m. proponía la fecha de mañana (y salía «No hay ventas»). Ahora propone hoy. Los nombres de los archivos (hoy-, ayer-, mes-, cierre-) también salen con la fecha de Colombia.
  - **Copias automáticas del día:** el punto del día cambiaba a las 7 p. m.; ahora a la medianoche.
  - **Modo fácil (entrada de inventario):** la fecha del movimiento salía de mañana después de las 7 p. m.
- Prueba nueva: `fechacolombia1981` (3), con el reloj a las 8:30 p. m. de Colombia: fallaba antes del arreglo y ahora pasa. Probadas también 9 relacionadas: todas bien.

## 1.99.82 — Saber qué versión de la app Android tiene cada celular
- El servidor no sabía qué app Android tenía cada equipo: la versión va al final de la descripción del navegador y se cortaba a los 120 caracteres. Por eso no se podía confirmar si el Samsung ya tenía la 1.99.78 (la de los SMS repetidos).
- Ahora el aviso de instalación y el de errores mandan «VentoAndroid/1.99.xx · …» al PRINCIPIO, y la instalación se vuelve a avisar cuando cambia la app Android (no solo la página).
- `diagnostico-pagos` (solo lectura) muestra `apps_android`: versión de la app, modelo del celular y versión de la página de cada equipo con app (sin nombres).
- No toca los pagos ni el registro de los celulares autorizados (no cambia su token).
- Probadas 12 pruebas relacionadas (errores, admin, equipos, pagos) y las del servidor de errores: todas bien.

## 1.99.83 — La app Android se actualiza de madrugada · pruebas automáticas al día
- **Por qué el Samsung no se actualizaba:** ORDEVA deja la pantalla prendida (`FLAG_KEEP_SCREEN_ON`) y el actualizador solo instalaba cuando ORDEVA NO estaba en pantalla. En un negocio con el celular siempre en ORDEVA, nunca era «buen momento»: el Samsung se quedó sin la 1.99.78 (la de los SMS repetidos).
- **Arreglo (`PlanActualizar`, `Actualizador`, `Arranque`, `MainActivity`):** de **3:00 a 4:59 a. m.** se instala aunque ORDEVA esté en pantalla, si nadie la tocó ni llegó un pago en los últimos 30 min (de 1 a 3 a. m. no, por los bares). Al terminar, ORDEVA se vuelve a abrir sola. De día sigue igual: se instala cuando no está en pantalla, o con «Actualizar ahora».
- Prueba nueva `PlanActualizarPrueba` (9 casos: de día, de madrugada, bar abierto a la 1-2 a. m., 5 a. m., la tocaron hace 10 min, pago hace 20 min). Toda la simulación de Android: 393 bien.
- **Pruebas automáticas:** la batería completa de la noche va en su propia fila y ya no la cancela cada publicación (de 21 noches casi ninguna había terminado). Las acciones de GitHub pasan a las versiones con Node 24 (checkout v5, setup-node v5, cache v5, setup-java v5, upload-artifact v6, setup-gradle v5): GitHub avisaba que las de Node 20 dejan de funcionar.
- Esta actualización de la app Android hay que instalarla UNA vez más con «Actualizar ahora» (Ajustes) en el Samsung: desde esta versión, las siguientes llegan solas de madrugada.

## 1.99.84 — Lista blanca (CSP) en la página pública de pedidos
- `pedido.html` (la que abren los clientes con el QR) ahora trae su **Content-Security-Policy**: solo carga código de ORDEVA (nada de otros sitios), solo se conecta con el servidor de ORDEVA (Supabase), las búsquedas de YouTube y el cambio de moneda; sin `<object>`, sin cambiar la base de la página ni mandar formularios a otro lado. Imágenes de cualquier sitio seguro (las fotos de las canciones vienen de YouTube).
- Como la página tiene código dentro de ella misma (3 bloques y 29 botones con `onclick`), se deja `'unsafe-inline'`: la lista no frena un texto que se cuele como código, pero sí que ese código traiga más código de afuera o se lleve datos a otro servidor (lo más dañino).
- Si algo queda bloqueado, se anota en el registro de errores («Bloqueado por la lista blanca (CSP) en pedidos: …») para revisarlo.
- Prueba nueva `cspedido1984` (5). Probadas las 29 pruebas que usan la página de pedidos (QR, música, PLAY, tienda, cuentas, WhatsApp…): todas bien.
- Pendiente para más adelante (más grande): pasar el código de los botones a archivos aparte para quitar `'unsafe-inline'`, y luego hacer lo mismo en la app (index.html).

## 1.99.85 — La plata escrita con puntos de miles («8.000») ya no queda en $8
- **Qué pasaba (probado en el navegador):** en los campos de número, el punto es el decimal. Escribir **«8.000»** en el valor de un pago dejaba **8** (y «1.500.000» quedaba en 1,5). Igual en el precio y el costo del producto, el gasto de contabilidad, el envío, la libreta, la caja, las reservas…
- **Arreglo (app/01):** en los campos de PLATA el punto y la coma de miles se ignoran al escribir (computador y celular) y al pegar: «8.000» → 8000, «1.500.000» → 1500000, pegar «12.500» → 12500. Se reconocen por su nombre (precio, costo, monto, valor, pago, abono, envío…) o por su paso (de a 50, 100, 500…), también los que se crean después.
- Los de **porcentaje, retención, IVA, cantidad, peso, días** y el costo por kg de las recetas no se tocan (ahí sí hay decimales: «2.5» sigue 2.5).
- Prueba nueva `plata1985` (10): fallaba antes del arreglo. Probadas también 20 relacionadas (cobrar, mesas, libreta, caja, contabilidad, reservas, IVA, venta rápida, propinas): todas bien.

## 1.99.86 — Lo mismo en ORDEVA Admin
- El arreglo de la 1.99.85 pasa a su propio archivo (`lib/vento-plata.js`) y se carga también en **ORDEVA Admin** (precio del plan, valor de un pago, precio de la licencia: «120.000» → 120000). Los días, sedes y cantidades del admin no se tocan.
- Probadas: plata1985, modulos, adminreal, adminmasdatos, appoweb, v196, cobrosimple: todas bien.

## 1.99.87 — Asistencia sin horas infladas · tasa del dólar con decimales
- **Asistencia:** si alguien marcaba la entrada y se olvidaba de la salida, el turno seguía sumando hasta hoy (entró ayer a las 8 a. m. = 30 o 40 h) y el resumen de horas para la nómina salía inflado. Ahora un turno sin salida cuenta **máximo 16 h** y sale «⚠️ no marcó la salida»; si la salida se marca al día siguiente, también cuenta 16 h y sale «⚠️ … revisa». A la persona le aparece «entraste el … y no marcaste la salida: márcala ahora». También en «📋 Copiar el resumen».
- **Dólares:** la tasa se escribía en un campo que quitaba todo lo que no fuera cifra: «4152.35» o «4.152,35» (como la dan las noticias o el banco) quedaba en **415.235** pesos por dólar (100 veces más) y el total en dólares salía 100 veces más bajo. Ahora se leen bien: 4152. Si la tasa queda fuera de lo normal (menos de $1.000 o más de $10.000) avisa «revisa la tasa».
- Revisados sin cambios: comisiones (el % se calcula sobre el precio completo aunque la venta tenga descuento: es una decisión del negocio, queda igual) y domicilios.
- Prueba nueva `asistenciadolar1987` (6): fallaba antes del arreglo. `v192` (asistencia) sigue bien.

## 1.99.88 — La plata pegada con centavos («$ 8.000,00») ya no sale 100 veces más
- Varios campos de texto para plata quitaban todo lo que no fuera cifra: «8.000» quedaba bien (8000), pero «**$ 8.000,00**» (como lo copia la app del banco) quedaba en **800000**, 100 veces más. Pasaba en: movimientos y arqueo de la caja (`vento-turno`), caja ampliada (`vento-caja-mas`), precio en esta venta / valor libre de la caja POS, consumo mínimo de las mesas, bonos de regalo y pagos de comisión.
- Ahora todos usan `ventoLeerPlata` (lib/vento-plata.js): «8.000», «$ 8.000», «8000», «8.000,00», «8000.50», «1.500.000», «1,500,000.00» → pesos enteros (los centavos del final no cuentan).
- Prueba nueva `leerplata1988` (4). Probadas también 20 relacionadas (caja, cuadre, gastos, salidas, devoluciones, propinas, libreta, Laya, mínimo, bonos…): todas bien.
- Diagnóstico de hoy: el Xiaomi ya tiene la app Android 1.0.94; el Samsung sigue con la vieja (4 SMS repetidos hoy). Sin bloqueos de la CSP en pedidos.

## Pruebas automáticas con la hora de Colombia (después de la 1.99.88)
- El CI de la 1.99.88 salió en rojo en `propinas1957`, `tamanosventas1965` y `asisproducto1973`: la corrida pasó la medianoche UTC (7 p. m. de Colombia) y esas pruebas crean ventas «de hace 20-50 minutos», que en UTC quedaban como de ayer. Reproducido aquí a las 00:21 UTC: en UTC fallan (6/13, 5/9); con la hora de Colombia pasan (13/13, 9/9, 12/12). No era un error de la app.
- `pruebas-app.yml` corre ahora con `TZ: America/Bogota` (la hora donde se usa ORDEVA).

## 1.99.89 — La página de ORDEVA ya no se queda sin actualizar en el celular del negocio
- **Qué se vio:** el Samsung sigue con la página 1.99.80 desde el 25/11 a las 10:16 p. m., aunque se publicaron 9 versiones después (por eso tampoco le llega el aviso de actualizar la app Android).
- **Dos trampas (app/12):**
  1. Si al recargar la versión nueva todavía no había llegado a todos los servidores (pasa al publicar varias seguidas), el aviso quedaba en «Toca Actualizar ahora» **para siempre**: no se volvía a intentar solo. Ahora, pasados los 10 min, se vuelve a intentar solo.
  2. Con una ventana abierta (cobro, cuenta, ajustes…) espera, y en un celular que queda toda la noche en ORDEVA con una ventana abierta no se actualizaba nunca. Ahora de **3 a 5 a. m.**, sin tocar ORDEVA 30 min, una ventana abierta no lo frena — salvo que tenga algo escrito (no se pierde nada).
- De día sigue igual: espera 2 min sin tocar, sin escribir y sin ventanas abiertas.
- Prueba nueva `autoactualiza1989` (5): fallaba antes del arreglo (2 de 5). `autoactualiza` (11) y `adminversion` (7) siguen bien.
- Nota: el Samsung necesita UNA recarga para tomar este arreglo (cerrar y abrir ORDEVA); desde ahí se pone al día solo.
- La batería completa con la hora de Colombia (corrió de 7:22 a 9:05 p. m.) mostró otras dos pruebas frágiles por la hora: `inventario5` y `ivaexcel` armaban «ayer», «en 5 días» y «hoy» con la fecha UTC (`toISOString`), que después de las 7 p. m. ya es mañana. Ahora usan la fecha de Colombia (`toLocaleDateString('en-CA')`). Reproducido a las 9:15 p. m.: antes 12/15 y 16/18; después 15/15 y 18/18, en hora de Colombia y en UTC. Las otras 252 pruebas pasaron en esa franja.

## 1.99.90 — Auditoría de balanza e impresora, cobro, recetas y «Esperando el pago»
- **Existencias de mentira (productos e insumos):** si se vendía más de lo que había, la existencia quedaba en 0, pero al quitar el producto de la cuenta volvía TODO. Ej.: había 1, se agregaron 3 (0) y al quitar 2 quedaban **2 que nunca existieron**; con recetas, 1 kg de carne → 3 platos de 0,5 kg (0) → quitar 1 plato → 0,5 kg → quitar todos → **1,5 kg**. Ahora, al quitar de la cuenta, primero se descuenta lo que había faltado: 1 → 0 → 0 → 1. Vale para productos (`invOnSale`), insumos de las recetas y las botellas dentro de una receta. Lo que faltó se recuerda por renglón mientras la cuenta está abierta en ese equipo.
- **«Esperando el pago» con dos equipos:** si el otro equipo registraba ese pago en OTRA cuenta, esta pantalla igual se ponía verde «✅ PAGADO» sin que la plata entrara aquí. Ahora avisa dónde quedó y sigue esperando. Si fue en esta misma cuenta, sale «PAGADO» como antes.
- **Balanza:** con «gramos» elegido y un número chico («1,5» pensando en kilos) se cobraban 1,5 g (unos pesos). Ahora sale «⚠️ ¿Son kilos?» con «Cambiar a kilos». Revisado sin cambios: lo que mandan las balanzas (0,750 kg, ST/US, Toledo en gramos, libras), etiquetas EAN-13 con peso, el ticket ESC/POS (renglones por peso, domicilio sin emoji, TOTAL).
- **Cobrar en un paso:** revisado; ya tenía su prueba (`cobrosimple`, 21). Sin cambios.
- Pruebas nuevas: `balanza1990` (9), `inventariofalta1990` (5), `confirmaotro1990` (3); las dos últimas fallaban antes del arreglo. Siguen bien: confirmapago (61), pagosaviso (95), pagosequipos (51), cajaqr (13) y las 83 pruebas de existencias/recetas/devoluciones.
- **Pedidos del QR en tiendas con dos equipos:** si los dos tocaban «✅ Aceptar» casi a la vez, cada uno sumaba el pedido a la cuenta: quedaba el **doble** (4 en vez de 2) y el inventario bajaba el doble (reproducido con dos equipos y el servidor de pruebas). Ahora el que acepta lo «reclama» primero en el servidor (`pedido_reclamar`, tabla nueva `pedidos_aceptados`, migración `20261208000000_pedidos_aceptar.sql`: solo AGREGA, no toca nada de lo que existe): solo el primero lo suma; el otro lo deja aceptado y lo sumado le llega con los datos del negocio. Sin internet o si el servidor no responde en 4 s, se suma como antes. Los bares (pedidos que entran solos) no cambian.
- Pruebas nuevas: `dosaceptan1990` (dos equipos aceptando a la vez: 2, no 4; inventario 48, no 46) y `servidor/pedidosreclamar.test.js` (el primero sí, el segundo no; otro negocio y sin sesión no pueden; la tabla no se lee). `pedidostienda` espera un momento después de aceptar (ahora entra a la cuenta tras la respuesta del servidor). Siguen bien: dosequiposqr, qrcliente1936, canalseguro, canalvivo, comanda (3), herramientas, mapa, opciones, ordeva2pantallas, qrprivado, v1955, aislamiento del servidor y la revisión de migraciones.
- Revisado sin cambios: el tablero de estadísticas (sin propinas ni anuladas; las devoluciones bajan el total de la venta, igual que en el cuadre).
- Batería completa en la rama de trabajo (04:20-06:04 UTC = 11:20 p. m. a 1:04 a. m. de Colombia): fallaron `propinas1957` (sus ventas «de hace 50 min» quedaron de ayer al pasar la medianoche de Colombia) y `pagostodos` 3c (intermitente: aquí pasa 17/17 dos veces seguidas y pasó en las baterías anteriores). Las pruebas de «hoy» (`propinas1957`, `tamanosventas1965`, `asisproducto1973`) ahora ponen el reloj del navegador a las 12 m. del día (y el tiempo sigue corriendo): ya no dependen de la hora en que corren. Probadas a la 1:14 a. m. de Colombia, en hora de Colombia y en UTC: 13/13, 12/12, 9/9. Las 83 pruebas de existencias y recetas pasaron aquí.
- CI de la 1.99.90: solo falló `asistenciadolar1987` 3 (la app contó bien: 16 h y «largo»; la prueba leía la vista «Hoy» a la 1-2 a. m., cuando ese turno ya no es de hoy). La prueba ahora pone el reloj en un miércoles a mediodía y mira «Semana». 6/6 en hora de Colombia y en UTC.

## 1.99.91 — El aviso de «app Android nueva» no se queda escondido
- Con «Luego» el aviso azul «Hay una versión nueva de ORDEVA» se escondía 3 días. Si esa versión nueva lleva más de **un día** esperando, ahora vuelve a salir aunque se haya tocado «Luego» (el Samsung pasó días con la app vieja y los SMS de pago sonando dos veces). Un «Luego» reciente se sigue respetando.
- Prueba nueva `appvieja1991` (3). `pagosaviso` (95) sigue bien.
- CI de la 1.99.91: falló `autoactualiza` (corrió a las 3 a. m. de Colombia: de 3 a 5 a. m. la versión nueva ya no espera por una ventana abierta, a propósito desde la 1.99.89, y la prueba suponía «de día»). La prueba ahora pone el reloj a mediodía. Reproducido con la hora a las 3:09 a. m.: antes 7/11; después 11/11 (y autoactualiza1989 5/5).

## 1.99.92 — Página de pedidos blindada: ya no corre código pegado en la página
- El código de `pedido.html` (4 bloques que estaban dentro de la página: la lista blanca, el ajuste de pantalla, la app de pedidos y la vitrina) pasa a `pedido/csp.js`, `pedido/inicio.js`, `pedido/app.js` y `pedido/vitrina.js`, en el mismo orden y con su `?v=` (los sube `puente/subir-version.sh`).
- La lista blanca (CSP) ya no permite código pegado en la página (`script-src 'self'` sin `'unsafe-inline'`): si un texto dañino lograra meterse en la página como código, no correría y quedaría anotado en el registro de errores. Los botones no tenían código escrito en el HTML (sus 27 `onclick` son de JavaScript, que la lista sí permite).
- Prueba `cspedido1984` ampliada (7): un código pegado no corre; la página sigue funcionando sin `unsafe-inline`.
- Probadas las 30 pruebas que usan la página de pedidos (QR, música, PLAY, tienda, cuentas, dos equipos, WhatsApp…): todas bien. `modulos` y `apariencias` leían el texto de pedido.html y ahora leen también pedido/*.js; `modulos` revisa además que los 4 archivos lleven la versión de la app.

## 1.99.93 — Arreglo del publicador (versión de ORDEVA PLAY en la página de pedidos)
- Al mover el código de pedido.html a pedido/app.js, el publicador dejó de subir la versión de los archivos de ORDEVA PLAY (quedaban en 1.99.91 y el CI lo detectó). Ahora `subir-version.sh` también los actualiza dentro de `pedido/*.js`.
- Prueba `modulosnegocio`: espera a que se pinte la tarjeta de «Insumos y recetas» antes de abrirla (en el CI lento a veces no había aparecido todavía). No era una falla de la app.

## 1.99.94 — Ordenar el código: proteger textos y la fecha de hoy
- Revisé los 79 «protectores de texto» (los que evitan que un nombre con < > o comillas rompa la pantalla o meta código). 16 no protegían la comilla simple (un nombre como «O'Brien»): ahora todos la protegen. El de las cuentas/mesas además ya no muestra «null» si falta un dato.
- Fecha de hoy: todos los lugares ya usaban la fecha de Colombia, menos el número del voucher de la agencia de viajes, que después de las 7 p. m. salía con la fecha de mañana. Arreglado.
- Decisión: NO junté las 79 copias en un solo archivo. Habría que tocar casi todos los archivos y cambiar el orden de carga, con riesgo de dañar algo, a cambio de muy poco. Las copias son idénticas y la prueba nueva vigila que ninguna se quede débil.
- Leer la plata ya estaba unido en `ventoLeerPlata` (1.99.88).
- Prueba nueva: `textoseguro1993` (falla con el voucher viejo y pasa con el nuevo).

## 1.99.95 — Nombres que «aparecen solos» en las cuentas (caso real del Xiaomi)
- El dueño vio la cuenta 4 llamándose «P una buscamos un abogado que se mueve l» y la 5 «Ño», y no sabía de dónde salían.
- Diagnóstico (nuevo `diagnostico-mesas.yml`, solo lectura, sin nombres): en la nube no se perdió nada (233 productos, 236 ventas, la misma libreta en todos los respaldos de 3 días). Los dos nombres se guardaron desde el Xiaomi, con el usuario del dueño, a las 12:05 p. m. («Ño») y a las 12:08 p. m. (primero 3 letras y 46 s después las 40). Fueron cambios solo del nombre, sin productos.
- De dónde salieron: la casilla «¿A nombre de quién?» admite 40 letras y el nombre tiene exactamente 40 (quedó cortado en «…se mueve l»). Renombrar admite 24 y el micrófono de ORDEVA no escribe en casillas. Lo más probable es el dictado por voz del teclado del celular, que oyó la radio o el televisor y lo escribió ahí. Al salir de la casilla se guardaba solo. No lo causó ninguna actualización.
- Arreglo: si el nombre llega solo al salir de la casilla y parece una frase (más de 4 palabras) o un pedazo (menos de 3 letras), ahora pregunta «¿Poner este nombre a la cuenta?». Con «Guardar» o Enter se guarda directo, como siempre. Los nombres normales («Ana Pérez») tampoco preguntan.
- Prueba nueva: `nombreraro1995` (falla con el código viejo y pasa con el nuevo).
- No toqué los datos del dueño. Para quitar esos nombres: abrir la cuenta, tocar el lápiz (Renombrar), borrar el nombre y guardar.

## 1.99.96 — Auditoría de casillas que se guardan solas
- Revisé todas las casillas que guardan al salir de ellas (sin botón).
- Dentro de la cuenta: el nombre de las personas y «¿Quién paga?» solo se guardan con botón o Enter, así que ahí no se cuela nada. «¿A nombre de quién?» ya quedó protegida en la 1.99.95.
- Plano de mesas, caja y reservas: guardan con botón o preguntan. Bien.
- **Error real en Ajustes → Facturación:** si la casilla «Siguiente factura» quedaba vacía o con letras al salir, la numeración volvía a 1 sin avisar y las facturas nuevas repetían números. Ahora queda igual (y avisa). Bajar la numeración pregunta primero; subirla se guarda directo.
- **Número de Nequi:** cambiarlo o borrarlo se guardaba solo al salir de la casilla; es el número al que pagan los clientes. Ahora pregunta. Poner el primero se guarda directo.
- Prueba nueva: `ajustesseguro1996` (con el código viejo la numeración se iba a 1).

## 1.99.97 — Pagos de Nequi contados y anunciados dos veces (servidor)
- Diagnóstico nuevo en `diagnostico-pagos.yml` («mismo_aviso_varias_veces», sin textos): en 3 días hubo 27 avisos de Nequi con EXACTAMENTE el mismo texto (mismo valor, misma persona y la misma fecha y hora del banco, «…el 27/11/2026 a las 8:11 a.m.») que entraron dos veces desde el Samsung, de 1 segundo a 76 minutos después. Cada uno quedó como dos pagos y se anunció dos veces.
- Causa: la app del celular arma el número de cada aviso con la hora de Android. Si relee el mismo aviso (desde la lista de respaldo, o porque Nequi lo vuelve a publicar), llega con otro número y el servidor lo tomaba como un pago nuevo.
- Arreglo en el servidor, que sirve también para el Samsung con la app vieja: si el texto trae la fecha Y la hora del banco, el mismo texto es el mismo pago aunque llegue con otro número. Dos pagos iguales a OTRA hora del banco siguen contando como dos, y los avisos sin hora (DaviPlata «le pasó $200») siguen como antes.
- Pruebas del servidor: `avisos.test.js` 2d (con el código viejo falla: lo contaba dos veces).

## 1.99.97 — La nube se pasó del plan gratis de Supabase: la app consulta mucho menos
- El 27/11 por la tarde Supabase bloqueó el proyecto («exceed_egress_quota»: se gastó la transferencia de datos de salida del plan gratis). Todo respondía 402: base de datos, sesión, archivos y servidor de pagos. Los celulares siguieron funcionando, cada uno con sus datos, pero sin sincronizar.
- Nuevo `diagnostico-consumo.yml` (solo lectura: rutas y conteos de los registros de Supabase). Con solo 2 celulares, la app hacía unas 25.500 consultas por hora: versión del negocio 72.000 al día (cada 1 s), conexión de pagos al instante 130.000 al día (se reconectaba cada 3 s sin fin), canales 66.000 al día (más 66.000 «permisos» OPTIONS).
- Arreglo (medido con la prueba nueva `consumo1997`, un celular quieto 60 s): de 108 consultas por minuto a 29. Lo que agrega otro equipo sigue llegando en ~2 s.
  - Versión del negocio: cada 30 s con el aviso al instante, cada 10 s sin él y cada 60 s en segundo plano. Al volver a la pantalla, al recuperar internet o al guardar se revisa enseguida.
  - Conexión de pagos al instante: espera creciente (3 s, 6 s, 12 s… hasta 5 min) si se cae enseguida.
  - Canales (QR, música, TV): 30 s si el aviso al instante ya funcionó (10 s si está abierto, 6 s sin él).
  - Estado del plan y tipo de negocio: cada 1 min (5 min con el aviso al instante); antes cada 15 s.
  - El negocio completo (~870 KB) se baja de nuevo cada 300 cambios, no cada 40.
  - El vigilante de «sincronización trabada» sigue revisando cada segundo (no usa internet).
- Pagos: se siguen revisando igual de rápido (6 a 20 s), y la app Android los avisa por su cuenta.
- El dueño eligió quedarse en el plan gratis: el bloqueo se levanta solo al empezar el próximo ciclo de facturación de Supabase.
- `nubetrabada`: ahora anota el aviso de «sincronización trabada» en el momento en que se reporta (antes se enviaba al servidor y desaparecía de pendientes antes de que la prueba mirara).

## 1.99.98 — Al volver a abrir la app ya no se baja todo el negocio
- Cada vez que la app se abría de nuevo (Android la cierra por memoria; el Xiaomi lo hizo unas 60 veces en un mes) o se actualizaba, bajaba TODO el negocio de la nube (~870 KB en el del dueño). La copia que el celular guarda de lo último sincronizado no tenía su número de versión, así que no se podía pedir solo lo nuevo.
- Ahora esa copia se guarda también con su versión. Al abrir, se bajan solo los cambios desde esa versión (hasta 300 de una vez; antes 80). Si falta alguno, se baja todo como antes.
- Prueba `consumo1997` punto 5: con el código viejo, al volver a abrir hubo 1 bajada completa; ahora 0, y lo que el otro celular hizo mientras tanto sí aparece.

## App Android — la pregunta de pagos de respaldo cada 15 s cuando el aviso al instante está unido
- El servicio de fondo preguntaba por los pagos nuevos cada 2,5 s siempre (~34.000 veces al día por celular; 47.000 en total en el día que se midió), aunque el servidor ya avisa cada pago al instante por la conexión en vivo (EnVivo).
- Ahora, con la conexión en vivo unida Y sana, pregunta cada 15 s (solo respaldo); sin ella, cada 2,5 s como antes. «Sana» = el servidor contestó hace menos de 1 min (contesta el latido cada 25 s): si la conexión queda colgada sin cerrarse, al minuto vuelve a cada 2,5 s.
- El dueño pidió que los pagos sigan llegando al instante: el pago llega por la conexión en vivo (en la prueba, 1 ms después del aviso del servidor); el celular que recibe el SMS lo anuncia él mismo como siempre. Prueba `javaenvivo` punto 6. Al reconectarse pregunta una vez enseguida (ya lo hacía).
- No toqué los tiempos de latido, revisarEscucha ni el barrido de VentoServicio.
- Pruebas Java: 393 bien.

## 1.99.99 — Pagos: ninguno se demora ni queda repetido con la nube más tranquila
- La batería de la noche (11-29) encontró un error que causó la 1.99.98: como ahora la nube se revisa menos seguido, las cosas llegan en otro orden. El celular que leyó un pago lo tenía enlazado al del servidor y después llegaba por la nube la copia «srv-…» que registró otro equipo: el mismo pago quedaba DOS veces en su lista (no sonaba dos veces). Ahora, si dos entradas tienen el mismo número del servidor, queda una sola: la de este celular, con lo aplicado de la copia si lo tenía. `pagosequipos` pasa (51 bien) y entra a la revisión de cada publicación.
- El dueño pidió que los pagos se sigan viendo al instante. En la página, si el aviso de pagos al instante está caído (y espera para reconectarse), se revisan los pagos cada 6 s (antes podían ser 20 s).
- La app Android nueva es la 1.0.96 (respaldo de pagos cada 15 s solo con la conexión en vivo sana).

## 2.0.0 — La nube se mudó a un proyecto nuevo de Supabase
- El proyecto viejo (tdxcrvu…) quedó bloqueado por pasarse del plan gratis (exceed_egress_quota). El dueño creó un proyecto nuevo (ixpmvrs…) en otra cuenta, con sus propios 5 GB gratis.
- `mudanza-nube.yml`: instaló todas las migraciones en el nuevo y copió los datos por la API de administración (la base vieja bloqueada no deja conectarse directo). El viejo solo se leyó. Resultado: 78 tablas, con el mismo número de filas en los dos (7 usuarios con su misma contraseña, 6 negocios, 257 ventas, 244 productos, 1.551 pagos, 49 equipos, 76 respaldos…).
- Todos los flujos de la nube usan ahora los secretos NUEVO_* (si no están, los viejos). `servidor-vento.yml` instaló en el nuevo el servidor de pagos (con el arreglo de pagos repetidos), la IA, suscripciones, calendario y la configuración de entrada, y cambió `nube/config.js` a la dirección nueva (los celulares la toman solos: config.js no lleva versión a propósito, siempre se baja fresco).
- Si un celular tenía guardada a mano la dirección vieja, la olvida y usa la nueva. El aviso de nube bloqueada sale en español. Prueba `nubenueva200`.
- Cada celular debe volver a entrar UNA vez con su correo y contraseña (la sesión del proyecto viejo no sirve en el nuevo); lo que vendió sin nube estos días se sube solo.

## 2.0.1 — Mejoras después de la mudanza (vigía, entrada sin nube, seguridad)
- **Vigía diario del consumo** (`vigilar-consumo.yml`, 6:23 a. m.): Supabase no da por API los bytes de salida, así que se estima el mes con las consultas y las bajadas completas del negocio de las últimas 24 h. Si va por encima del 60 % abre un aviso en GitHub (le llega al dueño por correo). Primera medición después de la mudanza: ~14 MB/día → 0,42 GB/mes (8 % de 5 GB).
- **Entrar sin nube**: la app ya dejaba entrar sin nube con la contraseña guardada en el celular. Si la nube falla y la cuenta está en ese celular, el aviso ahora explica que se entre con la contraseña de ese celular (o PIN/huella).
- **Seguridad (asesor de Supabase)**: 0 errores. De las 38 funciones que se podían llamar sin sesión, las que reciben un negocio ya respondían «sin_permiso» por dentro; ahora además quedan cerradas a quien no ha entrado (migración 20261209000000; prueba del servidor `funcionesanon`, que falla sin la migración). Las públicas a propósito siguen igual.
- Proyecto nuevo: la «Data API» venía sin exponer `public` (PGRST002); se igualó a la del viejo (`mudanza-ajustes.yml`).

## 2.0.2 — Diseño: el nombre de la cuenta en su tarjeta (skill de diseño frontend)
- Caso real (foto del Xiaomi): «P UNA BUSCAMOS UN ABOGADO QUE SE MUEVE L» ocupaba 5 renglones en mayúsculas y estiraba la fila. Ahora: como mucho 2 renglones con «…» (el nombre completo al dejar el dedo); los nombres puestos a mano conservan sus mayúsculas y minúsculas («Don Pedro», no «DON PEDRO»). Tarjeta: 208 → 163 px.
- Seguridad encontrada de paso: el nombre de la cuenta entraba a la tarjeta SIN protegerse (un nombre con «<b>…» se volvía parte de la página). Ahora se protege.
- Prueba `nombrecuenta202` (falla sin el arreglo: 5 renglones y el código adentro).

## 2.0.3 — La fecha del borde de la gráfica de Inicio ya no se sale (pasaba el día 1 de cada mes)
- El CI de la 2.0.2 falló en `graficas1929` el 1 de diciembre: en «este mes» con un solo día, Inicio muestra los últimos 7 días con fechas largas («mar 1»), y la del borde derecho, centrada en el borde, quedaba medio afuera. No era por el cambio de la 2.0.2 (el código viejo también falla ese día). Ahora la fecha del borde se alinea hacia adentro si no cabe.

## 2.0.4 — «Esperando el pago» se pone verde más rápido
- El CI de la 2.0.3 falló en `pagosequipos` 7: el computador esperando el pago de la Mesa 4 no se puso verde dentro de ~50 s (el pago sí llegó y quedó registrado una vez). Medido aquí: tardaba 8–10 s (también con el código de antes de la 1.99.97: esperaba la siguiente revisión de pagos cuando el aviso al instante no llegaba); con el CI lento se pasó del tope.
- Ahora, mientras «Esperando el pago» está abierto (el cliente está pagando enfrente), se preguntan los pagos cada 3 s los primeros 10 min. Medido: 2,5 s las tres veces. No suma consumo de la nube fuera de esa pantalla.

## 2.0.5 — Asesores de Supabase: search_path fijo y una regla más rápida (servidor)
- 16 funciones de ayuda (ninguna SECURITY DEFINER) quedaban sin search_path fijo: ahora `public, extensions` (migración 20261210000000). La prueba del servidor `funcionesanon` 4 revisa que no quede ninguna (falla sin la migración).
- La regla «pagos_ver» llamaba auth.uid() por cada fila; ahora (select auth.uid()), una vez por consulta. Mismo permiso (prueba `pagosprivados`: 42 bien).

## 2.0.6 — El micrófono ya no tapa el saldo de la cuenta (diseño)
- Con una cuenta abierta, el micrófono flotante tapaba «SALDO PENDIENTE $…». Ahora el micrófono queda dentro de la casilla «Buscar producto…», al lado del lector de códigos (mismo tamaño, se pone rojo mientras escucha) y el flotante se esconde. Al cerrar la cuenta vuelve el flotante. Solo aparece si el micrófono está prendido en ese equipo.
- Prueba nueva `micencuenta206` (6 bien; falla sin el cambio). Pasan también mesa 51, cuentas 43, mesapersonas 22, cuentacliente 57, apariencias 16, modulos 13, nombrecuenta202 5, microfono 68, voz1ra 7, vozcomandos 109, mesacomoda 16, productomesa 7.

## 2.0.7 — Botones de la casilla de buscar a 44 px
- La prueba de diseño (`diseno199` 13) en la nube marcó que el micrófono nuevo medía 40 px; en el celular los botones de la cuenta deben medir 44 px o más. Ahora el micrófono y el lector de códigos miden 44×44. Pasan diseno199 50, micencuenta206 6, mesa 51, microfono 68, apariencias 16.

## 2.0.8 — Seguridad al quitar productos de las mesas (opción A, elegida por el dueño)
- Diseño: `docs/superpowers/specs/2026-12-02-seguridad-quitar-productos-design.md` · plan: `docs/superpowers/plans/2026-12-02-seguridad-quitar-productos.md`.
- Módulo nuevo `app/31-quitar-seguro.js` (`window.ventoQuitar`). Lo usan el «−», el ✕ de la cuenta y de la persona, y la voz (restar o poner en 0).
- Lo que uno mismo agregó hace < 2 min se quita sin preguntar. Lo demás: el dueño/administrador confirma; el equipo elige el motivo y el dueño escribe su clave de autorización (la de «👥 Permisos del equipo»). Sin clave puesta, el equipo no puede quitar. Después de autorizar, 60 s sin volver a pedirla en esa misma mesa.
- «Se dañó o se regó» no vuelve al inventario. Cancelar un pedido aceptado sigue restando lo que ese pedido agregó, sin clave.
- Registro en la auditoría («producto quitado», con motivo y 🔑) → también llega a «📜 Actividad del equipo». El jefe ve «🗑️ Productos quitados hoy» en Ajustes → Negocio y una línea en el cierre de caja.
- Prueba nueva `quitarseguro207` (13 bien; sin el módulo falla). Pasan mesa 51, cuentas 43, mesapersonas 22, cuentacliente 57, vozcomandos 109, vozundo, microfono 68, productomesa 7, voz1ra 7, equipoactividad 32, cajaextra 14, cajapro 56, diseno199 50, apariencias 16, modulos 13, micencuenta206 6, mesacomoda 16, mesarepetida 12, sincmesas 24.

## 2.0.9 — La cuenta ya no repite el mismo valor 4 veces (diseño)
- Sin abonos ni deuda, la cuenta mostraba el mismo valor en Total, Consumo, Saldo pendiente y «Cobrar». Ahora Consumo, Pagado y Saldo pendiente se esconden en ese caso (quedan Total y Cobrar); con un abono vuelven, porque ahí sí dicen algo distinto. Solo en la cuenta de la mesa (la de cada persona queda igual).
- Prueba nueva `resumencuenta209` (3 bien; falla sin el cambio). Pasan mesa 51, cuentas 43, mesapersonas 22, cuentacliente 57, mesacomoda 16, diseno199 50, apariencias 16, pagocuenta1948 8, quitarseguro207 13, micencuenta206 6, qrcuenta 12, cuentatamano1979 4.

## 2.0.10 — Una mesa libre al lado de una ocupada ya no se estira (diseño)
- En la lista de mesas, la tarjeta libre que quedaba en la misma fila que una ocupada se estiraba a 150 px con un hueco vacío. Ahora mide lo suyo (112 px, igual que las otras libres); la ocupada resalta más.
- `resumencuenta209` 3 (4 bien; falla sin el cambio). Pasan mesa 51, planomesas1944 18, nombrecuenta202 5, diseno199 50, apariencias 16, mesacomoda 16, mesarepetida 12, sincmesas 24, modulos 13.
- CI de la 2.0.8: `sobrepago1950` suponía que la ✕ usaba la confirmación vieja (la reemplazaba por «sí»); ahora confirma en la ventana nueva (cambio esperado). `entrar` («…su negocio en la nube») falló una vez en la nube y pasa aquí 35/35; no toca nada de lo cambiado: se vigila en la siguiente corrida. Pasan también facturasorden 21, modos 55, nombres1938 4, sonidomesa 13, sonidos 38, tableta1932 16.

## 2.0.11 — «📜 Actividad del equipo» a mano en «Más secciones» (solo el dueño)
- Pedido del dueño: una acción cómoda y coherente para ver la actividad del equipo y de los celulares enlazados, solo para él.
- Nuevo botón «📜 Actividad del equipo · Quién hizo qué, en cada celular» en «Más secciones», grupo «Mi negocio», justo después de Estadísticas. Abre la misma actividad que estaba en Ajustes → Negocio (que sigue ahí). Solo el DUEÑO lo ve: ni el administrador, ni el equipo, ni quien no tiene negocio en la nube. La ventana ahora dice «De todas las personas y celulares enlazados a tu negocio».
- Prueba nueva `actividadmas211` (6 bien; falla sin el cambio). `v189` ahora cuenta solo los botones visibles del menú (el nuevo está escondido si no eres el dueño). Pasan 31 pruebas del menú y de la actividad, entre ellas equipoactividad 32, vistasencilla 45, flujocompleto 88, usuariosequipo 27, ajustesequipo 17, diseno199 50.

## 2.0.12 — Borrar un abono ya registrado tampoco es de un toque (seguridad)
- La ✕ de un abono en «Pagos registrados» (de la mesa y de cada persona) lo borraba de un toque, sin preguntar y sin rastro. Ahora pide confirmar («¿Borrar el abono de $5.000 (efectivo)?»). Si es del equipo y el abono tiene más de 2 minutos, además la clave del dueño (sin clave puesta, no puede). Lo de hace menos de 2 min (un error al momento) solo confirma. Queda en la auditoría («abono borrado», y «intento de borrar abono sin clave») → también en «📜 Actividad del equipo».
- Prueba nueva `abonoseguro212` (6 bien; falla sin el cambio). Pasan quitarseguro207 13, facturasorden 21, nombres1938 4, sobrepago1950 8, tableta1932 16, mesa 51, cuentas 43, cuentacliente 57, mesapersonas 22, pagocuenta1948 8, daviplatacobro 28, equipoactividad 32, flujocompleto 88, resumencuenta209 4.

## 2.0.13 — Cancelar un pedido que ya estaba en la cuenta pide la clave al equipo (seguridad)
- Antes: cancelar un pedido ya aceptado (cocina, campana o tienda) le quitaba esos productos a la mesa sin clave: era una
  forma de saltarse la protección del «−» (2.0.8).
- Ahora (`ventoQuitar.pedirCancelar`, app/31): si el pedido entró a la cuenta hace más de 2 min, el equipo necesita la clave
  del dueño; sin clave puesta no puede (queda el intento en la auditoría). El dueño/administrador solo confirma, como antes.
  Un pedido sin aceptar (no estaba en la cuenta) se rechaza sin clave.
- Todo pedido cancelado que se descontó queda en la auditoría («pedido cancelado», con valor) y en «🗑️ Productos quitados hoy».
  La cancelación desde la pantalla de preparación (link) no puede pedir clave: queda anotada con «desde <pantalla>».
- Prueba nueva: `cancelarseguro213` (7).

## 2.0.14 — Aviso al dueño cuando su equipo no pudo quitar algo por falta de la clave
- Si alguien del equipo intentó quitar un producto, borrar un abono o cancelar un pedido y no pudo porque el dueño todavía
  no puso su clave de autorización, al dueño/administrador le sale un aviso «🔑 Tu equipo necesita tu clave» con lo que
  pasó (hora, quién, qué) y un botón que lo lleva directo a Ajustes → Negocio, al campo de la clave.
- Una vez por cada intento nuevo del día; «Después» lo cierra. El equipo no lo ve, y con la clave puesta no sale.
- También: la prueba nocturna `adminsub` fallaba desde el cambio de proyecto de la nube (1-dic); ahora lee la dirección
  de `nube/config.js`.
- Prueba nueva: `avisoclave214` (7).

## 2.0.15 — Música: el TV conectado ya no queda mudo (auditoría de YouTube y Chromecast)
Pedido del dueño (3-dic): «la gente pone la música por el QR pero no suena; YouTube no se conecta al Chromecast».
- Revisado en vivo: el servidor recibe y entrega los pedidos de canciones del QR (canal_publicar/canal_leer, proyecto
  nuevo), la búsqueda de canciones del QR funciona y el puente del YouTube del TV (vento-ia/lounge) llega a YouTube y deja
  pasar a la app (CORS). El problema no estaba en el servidor.
- Diagnóstico de errores (nube): el Samsung avisó 6 veces el 1-dic «El equipo que pone la música no responde».
- Causa: con «🎶 Equipo que pone la música» apuntando a OTRO equipo (apagado), el celular donde se conecta el TV no le
  mandaba nada: las canciones del QR se iban al otro equipo y este ni las buscaba en YouTube.
- Arreglo: conectar un TV desde un equipo (Chromecast, TV del wifi o código del TV) lo vuelve el equipo de la música
  (`mqTomarPorTV`, app/09; llamado desde `lngReloj0` y `ccConectado`, app/12), con un aviso que lo dice.
- El aviso «el equipo de la música no da señales» ahora trae el botón «🎶 Que suene aquí» (antes mandaba a buscarlo).
- Prueba nueva: `musicatv215` (5; falla sin el arreglo). `musicaautoplay` actualizada al aviso con botón. 35 pruebas de
  música pasan.

## 2.0.16 — Música: cada falla al conectar el TV, el Chromecast o Google queda reportada
- «No conecta ni por código, ni por vincular, ni por el cast; no deja cambiar la cuenta de Google» (3-dic). Revisado desde
  el servidor con un TV virtual: YouTube sí empareja, se vincula y recibe canciones; el canal del QR y la búsqueda funcionan.
  La falla está en el equipo o el TV del negocio y no había forma de verla desde aquí.
- Ahora cada paso que falla queda en el diagnóstico de errores con tipo `musica` (`musicaReportar`, app/12). Lleva los
  últimos 12 pasos del registro del TV y el entorno (app/web, puente, navegador), sin nombres (lo que va entre «») ni el
  código del TV. Se reportan:
  - las ❌ y ⚠️ del registro del TV;
  - «TV sin conectar»;
  - cuando Chromecast no logra abrir YouTube;
  - los errores de Google: al volver de Google, ventana bloqueada, error del servidor o respuesta que no corresponde.
- Arreglo de paso: el regreso de Google se revisa al cargar la página, antes de que exista el reporte. Esos errores se
  perdían; ahora el reporte espera un momento (`yReportar`, app/09).
- Prueba nueva: `musicareporte216` (4; 2 fallan sin el arreglo).
- Sin cambios de servidor. Se descartó que la cuenta de Google se hubiera vuelto ilegible con la mudanza: no hay
  ninguna guardada (diagnóstico de integraciones). Sí quedaron ilegibles 2 claves propias de IA (Laya), pendiente de decisión.

## 2.0.17 — Música: cualquier cuenta Premium, elegir la cuenta de Google y aviso de comerciales
- «Que se conecte con cualquiera de mis cuentas Premium por el código del TV, que quede conectado y que se manden las
  canciones» (3-dic).
- Conectar por código del TV no usa ninguna cuenta: el TV pone las canciones con la cuenta abierta en su app de YouTube.
  Cualquier cuenta Premium sirve. Ahora se explica en la pantalla (Música → código del TV).
- Arreglo: «Conectar con Google» no dejaba cambiar de cuenta, porque Google entraba solo con la que estuviera abierta. Ahora
  siempre pide elegir (`prompt=select_account`, en las 3 formas de conectar, app/09). Con Google conectado, el botón dice
  «🔄 Cambiar de cuenta de Google».
- Nuevo: si el TV pasa un comercial (estado de anuncio de YouTube), ORDEVA avisa que la cuenta del TV no es Premium y cómo
  cambiarla en el TV. Avisa una vez cada 2 horas (`lngAvisoComercial`, app/12).
- Prueba nueva: `musicacuentas217` (4). Revisa que se pida elegir la cuenta, que salga el aviso de comercial y que, al cerrar
  y volver a abrir ORDEVA, el TV siga conectado sin poner el código otra vez y le llegue la canción. Las 2 primeras partes
  fallan sin el arreglo.

## 2.0.18 — Fiados: desde cuándo deben, cobrar por WhatsApp y abono rápido
- «Mejórame el sistema de fiados» (4-dic).
- Arreglo: en la libreta, el cuadro «Nombre / ¿Cuánta plata?» salía siempre abierto y sin título (el `display:flex` le
  ganaba a `hidden`). Si se escribía ahí y se tocaba «Guardar» sin escoger un botón, se anotaba como un PAGO. También
  empujaba «Me deben» fuera de la pantalla. Ahora sale cerrado.
- Nuevo: cada persona dice desde cuándo debe: la fecha del fiado más viejo sin pagar, con los pagos tapando primero lo más
  viejo; las cuentas de mesa cuentan con su día. Pasa a naranja después de 15 días y a rojo después de 30. Arriba de
  «Me deben» sale cuántos deben hace más de 30 días y cuánto suman (`lbDesde`, app/13).
- Nuevo: al abrir a una persona, «💬 Cobrar por WhatsApp» abre su chat con un mensaje amable: el saludo del negocio, lo que
  debe, el detalle de fiados y abonos y, si el negocio tiene llave de pago, la llave. La primera vez pide el celular y lo
  guarda en la libreta (`libreta.tel`); también usa el de un cliente frecuente con el mismo nombre. El mensaje solo se
  manda si el dueño lo envía en WhatsApp.
- Nuevo: «💵 Abonó una parte» abre el cuadro del pago con su nombre ya puesto.
- Prueba nueva: `fiadoscobrar218` (11; sin el arreglo: 1 bien, 2 mal y se detiene). Pasan 16 pruebas de fiados, libreta,
  caja y cuadre.

## 2.0.19 — Fiados: tope por persona
- Sigue «Mejórame el sistema de fiados» (4-dic; el dueño dijo «Continúa» a la propuesta del tope).
- En la libreta, al abrir a una persona: «🚦 Ponerle tope» (lo máximo que se le fía; vacío = sin tope). Se guarda en
  `libreta.topes`, por nombre sin tildes ni mayúsculas. La fila muestra «🚦 tope $X»: en naranja desde el 80 % y en rojo
  «pasó su tope de $X» cuando se pasa.
- Si un fiado nuevo pasa el tope, se pregunta antes de anotarlo («Sí, fiarle igual» / «No»). Pasa en:
  - el botón «Alguien me debe» de la libreta;
  - la caja POS (📝 Queda debiendo);
  - la venta rápida y domicilios fiados;
  - el pago «debe» de la cuenta de una mesa y de una persona de la mesa.
- Por voz se anota como siempre y se avisa: «🚦 Ojo: se pasó de su tope de $X».
- Sin tope, nada cambia. Los pagos no pasan por el tope: siguen igual de rápidos.
- `window.libretaTope(persona, monto)` y `window.libretaTopeConfirmar(persona, monto)` (app/13).
- Prueba nueva: `fiadostope219` (7). Pasan 25 pruebas de fiados, libreta, caja POS, mesas y cuadre.

## 2.0.20 — Auditoría: si un archivo de la app no llega al abrir, se recupera sola
- Hallazgo de la auditoría (4-dic), en el diagnóstico de errores. El 3-dic a las 10:26 p. m. el celular del negocio abrió
  ORDEVA 15 minutos después de publicarse la 2.0.18 y `app/04f` no llegó. Salieron 3 errores a la vez: `mesiEl`,
  `refreshProdCategorySelect` e `iniDomIa` «is not defined», y la app quedó a medias (productos, pedidos escritos con IA).
  Nada la recuperaba.
- Arreglo (`lib/vento-errores.js`): si un archivo `app/` o `lib/` de la página no carga mientras abre, se reporta
  («No cargó X al abrir», tipo `red`) y la página se vuelve a abrir una vez. Máximo una vez cada 2 minutos, para que no se
  quede recargando. Los módulos que se cargan después (lector de facturas…) tienen su propio manejo y no entran.
- Diagnóstico de formatos de pago: de los «posibles pagos» que no se tomaron ahora se ve la forma del texto. El texto ya
  llega sin nombres en mayúsculas ni números, y además se tapan los nombres escritos con mayúscula inicial y cualquier
  número. Sirve para revisar 4 SMS que podrían ser pagos.
- Prueba nueva: `archivofalla220` (3; sin el arreglo, 0 de 3). Pasan 14 pruebas del reporte de errores y de flujo
  completo.

## 2.0.21 — Auditoría: la libreta de fiados abre 34 veces más rápido en negocios grandes
- Hallazgo de la auditoría (4-dic), recorriendo la app con un negocio grande: 6.000 ventas, 240 fiadas a 60 clientes y 800
  apuntes. «Mi libreta» tardaba ~2,0 s en abrir en un PC, y en el celular varias veces más. Contabilidad también tardaba,
  porque suma lo que deben.
- Causa: `lbCanon` (el nombre como está en la libreta) recorría y normalizaba todos los apuntes de la libreta por cada
  nombre de cada cuenta fiada, y eso se repite varias veces por cliente.
- Arreglo (app/13):
  - `lbNorm` recuerda sus resultados (es una función pura; hasta 5.000 nombres).
  - `lbCanon` usa un índice que se rehace solo cuando la libreta cambia.
  - Resultado: 62 ms en vez de 2.220 ms, con los mismos saldos.
- Prueba nueva: `libretarapida220` (4): rapidez, saldos exactos de los 60 clientes y que un fiado nuevo cambie el saldo
  al instante. Sin el arreglo falla la rapidez. Pasan 26 pruebas de fiados, libreta, caja y mesas.

## 2.0.22 — Auditoría de pagos: un aviso se mandaba al servidor cientos de veces
- **Auditoría nueva** (`auditoria-pagos.yml`, solo lectura, sin nombres ni textos): tiempos del banco a ORDEVA por método, app de origen, celular, día y hora; pagos lentos; avisos no entendidos; pagos por pasarela.
- Resultado de 10 días (360 pagos): aviso de la app de Nequi 0,8 s (mediana), DaviPlata 0,8 s, SMS 4 s. Los SMS lentos (25 de más de 1 min, hasta 76 min) fueron del 25 al 27 de noviembre y la demora fue del operador/banco (banco→celular), no de ORDEVA (celular→servidor 0,5 s). Desde el 1 de diciembre ninguno pasó de 6 s.
- **Arreglo** (`nube/vento-pagos.js`): con la memoria del navegador llena, la lista de avisos pendientes no se podía guardar sin el aviso ya enviado y se volvía a mandar sin parar (el servidor lo marcaba «duplicado»: hasta 660 veces el mismo aviso). Ahora lo enviado se recuerda en memoria y sale una sola vez.
- Prueba: `pagosequipos` paso 5e (sin el arreglo: 3 envíos en 6 s; con él: 1).

## 2.0.23 — «Abro ORDEVA en el computador y se queda bloqueada»: sesión que la nube ya no acepta
- **Qué pasó** (registros de la nube, 04/12 1:00 p. m., Windows): la nube rechazó renovar la sesión guardada (`/auth/v1/token` → 400) y desde ahí todo salía «sin permiso» (401: `canal_publicar`, `tipo_mi_cambio`, `pago_avisos_detalle_de`…). ORDEVA seguía adentro sin decir nada: los datos dejaban de sincronizar con los demás equipos, le preguntaba a la nube sin parar (30 rechazos en 40 s en la prueba) y, al vencer el permiso firmado de la licencia, salía «Sin conexión con ORDEVA».
- **Arreglo** (`nube/vento-nube.js` `vigilarSesion`, `app/04h` motivo `vencida`, `nube/vento-pagos.js`): cuando la nube da la sesión por terminada (SIGNED_OUT que la persona no pidió) o el equipo tiene la cuenta sin ninguna sesión guardada, se guarda todo y vuelve a la entrada con «🔐 Por seguridad, la sesión de … en este equipo venció. Tus datos están guardados y tu contraseña es la misma: entra otra vez». Sin sesión, ni la sincronización ni los pagos le preguntan a la nube. Sin internet no saca a nadie (la renovación se reintenta sola). «Cerrar sesión» a propósito no muestra ese aviso.
- Configuración remota: la dirección de `vento-config.json` y el repositorio de ORDEVA Admin usan el nombre nuevo (`ORDEVA`).
- Prueba nueva `sesionvencida222` (14): sesión rechazada → entrada con el aviso, sin rechazos en 20 s, entra otra vez con la misma contraseña, datos intactos y la nube vuelve a recibir cambios; sin sesión guardada → igual, sin recargar en bucle; cerrar sesión a propósito → sin el aviso.

## 2.0.24 — Clientes de la libreta y «¿quién queda debiendo?» con la lista de los que ya deben
- **Pedido del dueño** (4-dic): ver a los que ya deben al anotar que una mesa queda debiendo, ver la lista de personas, crear y eliminar personas, y que se vea mejor.
- **Al fiar** (cuenta de mesa → «📝 Queda debiendo», el «Cobrar» → «Queda debiendo (fiado)», abono de una persona y venta rápida): sale la lista de clientes, primero los que ya deben y con cuánto («Rosa · debe $40.000»). Lo que se escribe va filtrando; tocar uno pone su nombre y avisa «ya debe $X, lo de ahora se suma»; un nombre nuevo dice «es nueva: se crea al guardar». El tope de fiado (🚦) se marca en la lista.
- **«👥 Mis clientes»** en la libreta: todos (los que deben y los que están al día), con inicial, saldo, celular y tope; buscador desde 6 clientes.
  - «➕ Nuevo cliente»: nombre y celular (opcional); no deja repetirlo.
  - «✏️»: cambia nombre y celular. El nombre nuevo queda también en sus cuentas de mesa (Historial), su tope y su celular. Si es el nombre de otro cliente pregunta antes de juntarlos.
  - «🗑 Quitar»: **no borra nada**. Lo saca de las listas; sus apuntes y cuentas se quedan; «♻️ Quitados» lo devuelve, y vuelve solo si le fían otra vez. A quien todavía debe no se deja quitar (para no esconder plata que te deben). Un cliente creado a mano sin ningún apunte sí se quita del todo.
  - «📕» al lado de cada cliente: anotarle un fiado de una.
- **Auditoría de la libreta**:
  - «📕 Alguien me debe» sugería también empleados y proveedores; ahora solo clientes.
  - Las secciones se ven como tarjetas y los botones con su color suave.
- Se guarda en `data.libreta.clientes` y `data.libreta.ocultos` (se sincroniza entre equipos como el resto de la libreta). No se cambió ni borró ningún dato existente.
- Prueba nueva `clientes224` (24): lista, crear, no repetir, editar (también en las cuentas de mesa), no quitar a quien debe, quitar/devolver/volver solo, lista al fiar en la mesa, en el pago de una persona, en «Cobrar» y en venta rápida, nombres raros, 300 clientes en menos de 1,5 s.

## 2.0.25 — Libreta ordenada: «se ve todo muy acumulado»
- **Pedido del dueño** (5-dic, con capturas del celular): los nombres de quien debe salían en una columna angosta, una palabra por línea («Último / fiado · / hoy…»). Los 5 botones grandes, los ejemplos y la calculadora llenaban la primera pantalla, y todas las listas iban una tras otra.
- **Arriba, lo de todos los días:**
  - Micrófono más bajito y ejemplos plegados en «💡 ¿Qué le puedo decir?».
  - Solo 2 botones grandes: «📕 Alguien me debe» y «✅ Me pagaron».
  - Lo demás en 4 fichas pequeñas: Pagué a empleado · Pagué a proveedor · Le debo a proveedor · Calculadora.
- **Pestañas** «📕 Me deben · 👥 Clientes · 💼 Pagos · 🕘 Últimos»:
  - Se ve una sola lista a la vez.
  - Las pestañas se quedan pegadas arriba al bajar y muestran cuántos deben y cuántos clientes hay.
  - Recuerda la última pestaña abierta.
- **Fila de quien debe:**
  - El nombre va grande y con todo el ancho; a la derecha, cuánto debe y «✅ Pagó».
  - «🆕 Último fiado» es una etiqueta pequeña con una franja naranja, en vez del recuadro gris.
  - Ya no dice «toca para ver su historial» (lo indica la flechita ▾).
  - Al abrir a una persona, sus botones salen pegados a su fila.
- **Arreglo:** decía «🍽️ 1 cuenta de cuenta». En los negocios que llaman «cuenta» a la mesa, la palabra «mesa» se cambiaba sola. Ahora dice «🍽️ 1 cuenta».
- Prueba nueva `libretaorden225` (11): botones y fichas, pestañas a la vista sin bajar, una sola lista por pestaña, contadores, el nombre con más de la mitad del ancho y máximo 2 líneas (celular de 360 px), nada se sale con letra grande. `clientes224` ahora abre la pestaña «Clientes».

## 2.0.26 — El micrófono de la libreta, solo en modo fácil
- Pedido del dueño: el botón «🎤 Toca y habla» de la libreta y sus ejemplos de voz son para el modo fácil. Sin modo fácil ya no salen, y la libreta empieza directo con «📕 Alguien me debe» y «✅ Me pagaron». En modo fácil se ven como antes.
- Pruebas: `libretaorden225` paso 1b; `diseno199` revisa los ejemplos con el modo fácil puesto. Pasan libretaorden225, diseno199, ordeva2pantallas, libreta y clientes224.

## 2.0.27 — «➕ Sumarle» a una persona desde la libreta (pedidos aparte, sin mesa)
- Pedido del dueño: sumarle a una persona aunque no esté en una mesa («si pide por aparte») y poder añadir varias sumas.
- **«➕ Sumarle»**: está al abrir a quien debe en «Me deben», en el «➕» de cada cliente y en «🛒 Mejor elegir productos» de «Alguien me debe». La ventana muestra:
  - lo que la persona ya debe;
  - los productos con buscador; se tocan para sumarlos y se ajustan con − / +;
  - valores sueltos con «¿de qué?» (también «2000+3000»);
  - las líneas, cada una con ✕ para quitarla, y el total.
- **Al guardar**:
  - Los productos quedan como una venta fiada a esa persona («📒 Pedido aparte»): baja el inventario, cuenta en las ventas y lleva su número de factura, igual que «Quedó debiendo» en la caja. Sale en sus cuentas y se puede pagar sola.
  - Los valores sueltos quedan como «Me debe» en la libreta.
  - Respeta el tope de fiado (🚦 pregunta antes) y no guarda sin nombre.
- **«Alguien me debe»** acepta sumas («5000+3.000»). El teclado del celular trae el «+».
- Prueba nueva `sumar227` (12).
- Revisión de errores reales (48 h, `diagnostico-errores` y `diagnostico-formatos`):
  - De 45 avisos de banco que no se tomaron, ninguno era un pago real. Los 5 «posibles» eran publicidad o el pago de una factura de servicios del dueño.
  - Siguen 68 cierres «por falta de memoria» y ~765 reconexiones de la lectura de avisos en el Xiaomi: es la restricción de batería del celular (pendiente del dueño: «sin restricciones» y autoinicio).
  - Los errores de JavaScript que aparecen son de la 2.0.18 (ya corregidos).
- Pasan 14 pruebas: sumar227, clientes224, libretaorden225, libreta, fiados*, libretacaja1955, libretanombres1942, libretarapida220, cuadrefiados1946, ventasfiados, ventarapida1959, diseno199.

## 2.0.28 — La libreta ya no habla (solo en modo fácil) y los fiados con productos del inventario
- **🔇 Voz:** la libreta decía en voz alta cada fiado, pago, «Pagó esta» y cada suma. Ahora habla solo con el modo fácil puesto (pedido del dueño). Sin modo fácil sale el aviso escrito, como siempre. Los comandos de voz de la app no cambian.
- **🛒 «Alguien me debe»** muestra los productos del inventario ahí mismo: con buscador, precio y «quedan N» / «agotado», primero los que tienen existencias.
  - Al tocar uno pasa a «➕ Sumarle» con el nombre escrito, ese producto y la plata que ya estaba escrita.
  - Al guardar, el producto baja del inventario y queda como venta fiada.
- La lista de productos de «Sumarle» muestra hasta 30 (40 al buscar) y lo que queda en el inventario.
- Pruebas:
  - `sumar227` (16): pasos 9 (voz solo en modo fácil) y 10 (productos del inventario al fiar; la cerveza baja de 7 a 6).
  - `fiadoscobrar218` ahora mira la ventana que pide el celular, no cualquier campo de la pantalla: antes un buscador nuevo la hacía fallar o pasar sin razón.
  - Pasan clientes224, libretaorden225, libreta, fiadosnombres, fiadoscobrar218, fiadostope219, libretacaja1955, libretanombres1942, diseno199 y ordeva2pantallas.

## 2.0.29 · Libreta rediseñada (menos amontonada)
Pedido: «que la libreta de los fiados quede bien diseñada y muy fácil de manejar, que no sea amontonada».
- Arriba, grande: **«Te deben $X»**, con cuántas personas, cuántas llevan más de 30 días y lo que tú debes a proveedores. Al tocarlo lleva a «Me deben». Sin deudas dice «Nadie te debe · ¡Todo está pagado!».
- Los 2 botones principales tienen color lleno: rojo «Alguien me debe» y verde «Me pagaron». Las otras 4 acciones (empleado, proveedor, le debo, calculadora) quedan en una sola fila de íconos, sin cajas.
- Las listas ya no van dentro de otra caja, y en «Me deben» no se repite el título.
- Clientes: cada fila tiene solo ➕ (sumarle) y ⋯. Editar y Quitar están dentro de ⋯.
- Los números se alinean (cifras del mismo ancho), el foco del teclado se ve y se respeta «reducir movimiento».
- El tema ORDEVA pisaba los colores; ahora las reglas ganan.
- Prueba nueva: `libretadiseno229` (10 pasos). Pasaron también 16 pruebas de libreta y fiados, incluida letra grande a 360 px.

## 2.0.30 · Buscador de productos de la libreta
Pedido: «no me está dejando añadir los productos y no me los busca bien».
Lo que fallaba (reproducido en celular simulado):
- Solo encontraba si escribías las palabras en el mismo orden del nombre: «aguila cerveza» no hallaba «Cerveza Águila».
- Una letra mal escrita («agila», «hamburgesa») no encontraba nada.
- Los productos sin precio fijo (precio 0) no salían en la lista, así que no se podían añadir.
- Un precio guardado como texto «2.500» se mostraba como $3.
Arreglo:
- Busca por palabras en cualquier orden, sin importar tildes ni mayúsculas, también por tamaño y categoría, y perdona una letra.
- Los productos de precio libre salen y, al tocarlos, preguntan cuánto vale.
- Al tocar un producto: se agrega, se limpia la búsqueda para buscar el siguiente, sale «🛒 Agregado» y la ficha muestra «✓ 1», «✓ 2»…
- Prueba nueva: `libretabuscar230` (10 pasos, con toques de dedo en celular simulado). Pasaron también las 17 pruebas de libreta y fiados.

## 2.0.31 · Buscar por la primera letra + ventana «Sumarle» más clara + auditoría
Pedido (con captura del celular): «cuando escribo una letra ya deben aparecer los productos que inician con esa letra… corrige todos esos errores, mira qué más hay que corregir».
- **Buscador**: con 1 o 2 letras solo salen los productos con una palabra que empieza así, primero los que empiezan por esa letra («a» → Agua con gas, Aguardiente…; no salen Gaseosa ni Bandeja). Con 3 letras o más busca en todo el nombre, la categoría y perdona una letra.
- **Ventana «Sumarle»**: productos en filas (nombre, precio, quedan N y un ＋ a la derecha), con más espacio; «Lo que se le suma» aparece solo cuando hay algo; el valor sin producto va en una fila; el total y los botones quedan siempre a la vista abajo. Arreglado: las filas se montaban una sobre otra en la lista.
- **Auditoría**:
  - Errores de los últimos 30 h: ningún error de la aplicación. No se perdió ningún pago (el aviso de Nequi no entendido no decía que llegó plata; los 2 «posibles» de DaviPlata eran publicidad).
  - «Primeros pasos» cortaba el último paso por la mitad: la lista de pagos Nequi usaba el mismo nombre de estilo (`pp-lista`, alto máximo 46 %) y se le pegaba. Ahora cada una tiene el suyo.
  - El buscador de la Caja POS en celular mostraba «Buscar proc»: ahora dice «Buscar».
  - Revisado sin problema: el botón «Más», el botón «?» (su zona para tocar es más grande que el dibujo) y el desborde horizontal de Mesas, Caja, Productos y Cuadre.
- Prueba nueva: `libretaletra231` (9 pasos). Pasaron también 28 pruebas de libreta, fiados, caja y pagos.

## 2.0.32 — Música QR: el aviso «ya está en la cola» no se tapa
- En la página del cliente, cuando llegaba la cuenta de la mesa, «Llevas N de M canciones» reemplazaba de inmediato el aviso de error («Esa canción ya está en la cola», cupo lleno, música apagada). Ahora un aviso de error se queda al menos 12 s.
- Encontrado porque la prueba `musicaqr` falló en GitHub en 2.0.31. Se agregó un paso que fuerza la llegada de la cuenta: falla sin el arreglo y pasa con él.
- Pruebas locales: musicaqr 27/27 (y 3 de 3 corridas), cancionesmesa, musicapendientes, musicafacil, musicaequipo, musicacuentas217, pedidomusica, pedidodesliza, pedidostienda, libretaletra231: todas bien.

## 2.0.33 — ORDEVA Admin: entrar al panel con la huella
- Pedido del dueño: ver/cambiar las contraseñas de las cuentas desde el admin, y entrar con huella (admin y las demás).
- **Contraseñas:** no se pueden MOSTRAR (Supabase Auth las guarda cifradas de una sola vía; el panel ya lo advierte). Lo que sí se puede, y ya existía en 👥 Usuarios, es ponerle una nueva, dar una temporal, mandar enlace, cerrar sesiones, confirmar correo, bloquear y crear cuentas. En la app ORDEVA la huella ya existe para todos (Ajustes → Cuenta, desde 1.99.17).
- **Nuevo:** el PANEL ORDEVA Admin (admin.html) ahora se abre con la huella del equipo (WebAuthn, o la huella de la app de Android). Misma puerta que la contraseña; NO se guarda la contraseña ni ninguna huella; no va en los respaldos.
  - Al entrar con contraseña, ofrece activarla (banner con botón, para que el navegador pida la huella con un toque real).
  - Con la sesión guardada viva, al abrir/recargar pide la huella antes de mostrar el panel; el candado 🔒 bloquea conservando la sesión; «Entrar con otra cuenta» cierra la sesión de verdad.
  - Si la sesión venció, se escribe la contraseña una vez (la huella necesita sesión viva).
  - Se activa/quita en «⚙️ Configurar la app».
- Pruebas: `adminhuella233` 19/19 (incluye: no entra si el equipo no verifica la huella; no se guarda la contraseña). adminsub 71/71 y modulos 13/13 siguen bien.

## 2.0.34 — Copiar un negocio de una cuenta a otra (desde ORDEVA Admin) + logo nuevo del Admin

**Pedido del dueño:** «traspasar la información de un usuario a otro usuario desde el orden administrador», y poner en el Admin el logo nuevo de ORDEVA (la O negra). Decisiones que confirmó: es una **copia** (deja el negocio en las dos cuentas); si la cuenta destino ya tiene negocio, que el administrador **elija en el momento** (reemplazar avisando o cancelar).

- **Copiar negocio (📦).** En 👥 Usuarios, al abrir una cuenta que es dueña de un negocio aparece «📦 Copiar su negocio a otra cuenta». Se escribe el correo de la cuenta destino y se copian **productos, inventario, ventas, fiados, cuentas y el historial**. La cuenta de **origen NO se toca** (es copia, no traspaso). El **equipo (empleados) y el plan NO se copian**: la cuenta destino queda como dueña con su propio plan. La otra cuenta debe existir ya en ORDEVA (si no, avisa: créala primero).
  - Si el destino **no tenía negocio**, se le crea uno con los datos copiados.
  - Si el destino **ya tiene un negocio**, avisa con su nombre y deja elegir: **Reemplazar de todos modos** (pide confirmación; se pierde lo que esa cuenta tenía en ese negocio, pero se guarda un respaldo antes) o **Cancelar**.
  - Los celulares del destino bajan la copia solos al abrir ORDEVA (sube la versión de los datos); las tablas de informes se vuelven a llenar solas con el repaso. Queda registrado en auditoría (`negocio_copiado`).
  - Solo lo puede hacer un administrador de ORDEVA; la cuenta pasa por la revisión de administrador del servidor.
- **Técnico.** Migración `20261211000000_traspasar_negocio.sql`: función `srv_admin_traspasar(negocio, correo, reemplazar, admin)` (security definer, solo `service_role`); no borra ni cambia tablas. Ruta `/admin/usuario_traspasar` en la Edge Function `vento-suscripciones` (traduce los estados a mensajes claros: destino no existe, mismo dueño, correo inválido, destino con negocio).
- **Logo del Admin.** El APK de ORDEVA Admin tenía el ícono viejo; se reemplazó por la O negra de ORDEVA (los 5 tamaños del `ic_launcher`, iguales por md5 al de la app). El panel web ya usaba el logo nuevo. El nombre sigue siendo «ORDEVA Admin» para distinguirlo en el celular.
- **Pruebas:**
  - Servidor (PostgreSQL real) `traspaso` 19/19: copia a cuenta sin negocio (datos iguales al origen, versión 1, origen intacto); destino con negocio avisa y sin confirmar no pisa nada; con reemplazar sobrescribe y guarda respaldo; correo/negocio que no existen, mismo dueño, correo inválido; una cuenta normal y sin sesión no pueden copiar.
  - Panel (admin.html) `admincopia234` 10/10: aparece el botón en cuenta dueña; correo inválido no llama al servidor; aviso con el nombre del negocio que se pisaría; Cancelar no copia; Reemplazar confirma y manda reemplazar=true; cuenta sin negocio copia directo.
  - `revisar-migraciones` ✅ (se puede desplegar). `adminhuella233` 19/19 sigue bien (el panel carga sin errores con el código nuevo).

## 2.0.35 — Pagos Nequi/DaviPlata: aviso visible de los que quedan SIN ASIGNAR (auditoría, parte 1/4)

**Pedido del dueño (auditoría):** mejorar que muchos pagos por Nequi nunca quedan pegados a una mesa. Al revisar el código se confirmó que **no es un error del cruce**: ORDEVA pega un pago solo a una mesa únicamente si una mesa debe exactamente ese valor, o si esa mesa estaba «pendiente» (pantalla *Esperando el pago* abierta, el cliente dijo «ya pagué», o se está cobrando). Si no, **no adivina** (para no ponerle la plata a la mesa equivocada) y el pago queda esperando a que lo registren a mano. Por eso tantos quedan «sin asignar». El dueño eligió la opción **segura**: hacerlos muy visibles y asignarlos con un toque, **sin tocar el cruce automático** (cero riesgo de mesa equivocada).

- **Globo visible de «pagos sin asignar».** Cuando hay pagos confirmados que no se han pegado a ninguna cuenta, sale un globo morado fijo: «💜 N pagos sin asignar · $total · Tócalo para asignar». Tocarlo abre el panel «💜 Pagos de hoy», donde se registra cada uno en su cuenta (ya existía el botón «Registrar»). El globo se actualiza solo: al llegar un pago, al registrarlo, al elegir «Solo guardar» y al volver a la app.
- **Privado.** Solo lo ve el dueño/administrador (los montos de Nequi son privados): a un cajero no le aparece el globo con valores. No cambia el cruce automático ni registra nada solo.
- **Pruebas:** `pagosinasignar235` 8/8 (aparece con el valor correcto, suma dos pagos, abre el panel, desaparece al registrar; `pagosSinAsignar()` refleja lo real, no inventa). Sin regresiones: `pagosaviso` 95/95, `pagostodos` 17/17, `alertaspagos` 13/13.

## 2.0.36 · Registrar los pagos es opcional y el globo morado se oculta

- Globo morado de pagos sin registrar: **apagado de entrada**. Se prende en 💜 Pagos → «⚙️ Opciones de registrar». Va en una sola línea («💜 N sin registrar · $X»), tiene ✕ para ocultarlo (queda guardado) y se esconde solo mientras hay una ventana abierta (ya no tapa «Verificar comprobante» ni «Configuración»).
- Nueva casilla «Al llegar un pago, preguntarme en qué cuenta registrarlo» (marcada de entrada, como antes). Si se desmarca, el pago llega, avisa y queda en el historial, pero **no** sale la ventana obligatoria. Desde el historial «Registrar» sigue funcionando.
- La pantalla «Esperando el pago» del cobro no cambia.
- Prueba nueva `pagosopcional236` (17/17); ajustada `pagosinasignar235` (8/8); regresión de pagos verde: pagosaviso 95, confirmapago 61, pagosequipos 52, cajamas 45, pagostodos 17, alertaspagos 13, cajaqr 13.

## 2.0.37 · «Continuar con Google» lista para la app de Android

- En la app de Android, Google no deja entrar dentro de la app: la página de Google se abre en el navegador del celular y, al terminar, vuelve con `vento://abrir?nubegoogle=1&gs=…`, que la app ya sabía abrir. No hace falta APK nuevo.
- Marca de un solo uso (`gs`, 15 minutos): solo se acepta la vuelta de Google que pidió ese mismo equipo; un enlace falso o repetido no abre sesión.
- El botón sigue oculto hasta que el servidor tenga Google activado (Supabase → Authentication → Providers → Google). Hay que agregar `vento://abrir**` y `https://cristhianlujan45-blip.github.io/ORDEVA/**` en Authentication → URL Configuration → Redirect URLs.
- Prueba nueva `googleapp237` (10/10). Regresión: entrar 35, huella 35, appoweb 25, adminsub 71, adminreal 50, adminsubreal 42, adminhuella 19, admincopia 10, cuentacliente 57.

## 2.0.38 · Auditoría: la sesión ya no se cierra sola y la mitad de consultas en vivo

- Abrir con el permiso vencido y ~1 minuto de internet malo sacaba de la cuenta, borraba la clave local y apagaba la huella. Ahora sigue adentro mientras la sesión esté guardada; la librería la renueva al volver la señal.
- «Cerrar sesión» cierra solo ese equipo (`scope: 'local'`); antes cerraba la cuenta en todos.
- Sin `no-store` en las consultas POST: el navegador pedía permiso (OPTIONS) antes de cada una (~47.000 de más al día).
- Mesas se refrescan al corregir una venta; duración de canciones buscadas para el TV.
- El diálogo «Factura a nombre de…» no le quita el cursor a quien ya está escribiendo.
- Se quitaron capturas y registros de prueba de la raíz. Pruebas con la misma versión de supabase-js que producción (2.117.2).
- Pruebas nuevas `sesionestable238` y `consultaunica238`; `googletest` al día (quedó en rojo con 2.0.37).

## 2.0.39 · Al volver el internet la nube se pone al día enseguida

- La revisión completa encontró que, tras un corte con el permiso vencido, sincronizar podía tardar hasta 50 s: supabase-js guarda 60 s el último fallo de renovación y no vuelve a pedir. Al volver la señal se quita esa pausa: 0,5 s en los cuatro casos medidos.
- `sesionestable238` exige ahora menos de 10 s.
