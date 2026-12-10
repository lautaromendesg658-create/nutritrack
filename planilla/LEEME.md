# Planilla de cobros

La app copia las cuotas pendientes a una planilla de Google tuya cada vez que guardás algo.
Con esa planilla, Claude te avisa a las 9 a quién le tenés que cobrar ese día (solo tus
clientes, no los de tus socios).

- **Gratis:** usa Google Sheets y Apps Script, nada de Firebase pago.
- **Solo copia:** no toca tus datos de Firebase ni cómo se guardan.
- **No frena nada:** si la copia falla (sin internet, script mal pegado), el préstamo se guarda
  igual y la copia se reintenta en el próximo guardado.
- **La copia la hace el dueño:** la dirección del script queda guardada en el dispositivo donde
  la pegues. Los socios no la tienen.

## Activarla (una sola vez, unos 10 minutos)

1. Entrá a **sheets.google.com** con tu cuenta de Google y creá una planilla en blanco.
   Ponele de nombre **PrestaControl - Cobros**.
2. En la planilla: menú **Extensiones → Apps Script**. Se abre el editor.
3. Borrá lo que aparece en `Código.gs` y pegá todo el contenido de
   [`Codigo.gs`](Codigo.gs) de esta carpeta. Tocá el ícono 💾 para guardar.
4. Arriba a la derecha: **Implementar → Nueva implementación**.
   - En "Seleccionar tipo" (⚙️) elegí **Aplicación web**.
   - **Ejecutar como:** Yo.
   - **Quién tiene acceso:** Cualquier usuario.
   - Tocá **Implementar**.
5. Google te pide permiso para que el script use tu planilla: **Autorizar acceso**, elegí tu
   cuenta. Si aparece "Google no verificó esta app", es porque el script lo hiciste vos:
   tocá **Configuración avanzada → Ir a … (no seguro) → Permitir**.
6. Copiá la **URL de la aplicación web** (termina en `/exec`). No la compartas: quien la tenga
   puede escribir en esa planilla.
7. En PrestaControl, en el celular donde más cargás: **Ajustes → 📊 Planilla de cobros**,
   pegá la dirección y tocá **💾 Guardar y probar**. Tiene que decir "Listo ✅ Copiadas N cuotas".
8. Abrí la planilla: en la hoja **Cuotas** tienen que estar tus cuotas pendientes.

## Probarla con un préstamo de prueba

1. Creá un cliente que se llame **PRUEBA PLANILLA** y hacele un préstamo chico con la primera
   cuota que venza hoy.
2. Esperá unos 10 segundos y mirá la planilla: tiene que aparecer una fila con su nombre,
   la fecha de hoy y `es_mio` = SI.
3. Registrale un pago parcial: en la planilla, `monto_pendiente` tiene que bajar.
4. Eliminá el cliente y el préstamo de prueba: desaparecen de la planilla en la próxima copia.

En Ajustes, la línea **Estado** dice cuándo fue la última copia y si salió bien.

## Si después cambiás el script

**Implementar → Administrar implementaciones → ✏️ → Versión: Nueva versión → Implementar.**
Así la dirección sigue siendo la misma y no hay que tocar nada en la app.

## Qué tiene la hoja "Cuotas"

Fila 1 con los encabezados y una fila por cada cuota con saldo de un préstamo activo.
Cada copia reemplaza la hoja entera.

| Columna | Nombre | Qué es |
|---|---|---|
| A | `vence` | fecha de vencimiento, texto `AAAA-MM-DD` |
| B | `cliente` | nombre del cliente |
| C | `monto_pendiente` | lo que falta de esa cuota (sin mora ni cobrador) |
| D | `cuota` | `Cuota 3/20` o `Acuerdo 1/3` |
| E | `de_quien` | `Mío` o el nombre del socio |
| F | `es_mio` | `SI` (préstamo sin socio, igual que el filtro "Míos") o `NO` |
| G | `prestamo_id` | identificador interno del préstamo |
| H | `actualizado` | cuándo mandó la app esta copia (`AAAA-MM-DD HH:MM`) |

Los cobros de un día son las filas con `vence` = ese día y `es_mio` = SI. Las filas con
`vence` anterior a hoy son cuotas vencidas que siguen impagas.

Ojo: la planilla está al día con lo último que se guardó en el dispositivo donde está
configurada. Si cobrás algo desde otro dispositivo, se copia la próxima vez que abras la app
en el principal.
