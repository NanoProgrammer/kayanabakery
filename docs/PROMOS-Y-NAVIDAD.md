# Promociones en la portada y decoración navideña

Para quien administra la página. Todo se cambia desde **Studio** (`/studio`), sin tocar código.

## 1. Cambiar las fotos de la portada por promociones (hechas con ChatGPT o cualquier IA)

1. Entra a Studio → **Marketing → Hero promo slides → Create**.
2. **Name**: un nombre solo para ti (ej. "Navidad 2x1 conchas").
3. **Image**: sube la imagen que generaste. Mejor **horizontal**: 1536×1024 o 1920×1080.
   - Se muestra **completa** (no se recorta), sobre un fondo borroso de la misma imagen. Aun así, deja el texto lejos de los bordes.
   - Pídele a ChatGPT algo como: *"Banner promocional horizontal 3:2 para panadería mexicana, conchas navideñas, texto grande y legible 'Conchas 2x1 hasta el 24 de diciembre', colores cálidos"*. Revisa que el texto no tenga faltas de ortografía antes de subirla.
4. **Where it goes when tapped**: una página de la web (`/shop`, `/category/conchas`) o un link completo `https://…`. Vacío = no se puede tocar.
5. **Button text** (opcional): un botón pequeño debajo de la imagen. EN y ES.
6. **Starts / Ends** (opcional): la promo aparece y desaparece sola en esas fechas.
7. **Publish**. En menos de un minuto aparece en la portada.

Reglas:
- Si hay **al menos una promo activa**, las promos reemplazan a las fotos de categorías de la portada. Si no hay ninguna, la portada se ve como siempre.
- Hasta **8** a la vez, ordenadas por el campo **Order** (menor primero).
- ¿Quieres una imagen distinta en celulares (vertical, 1024×1536)? Súbela en **Phone image**.
- Para quitar una promo sin borrarla: apaga **Show it**.

La primera diapositiva (título "Mexican pan dulce, baked with love…") sigue siendo la misma; su foto de fondo se cambia en **Site Settings → Hero image**.

## 2. Decoración navideña

Nieve cayendo, una tira de luces arriba de todo y el saludo "Feliz Navidad desde Karyana" en la portada.

- **Automático**: se enciende el **1 de diciembre** y se apaga después del **6 de enero** (hora de Calgary). No hay que hacer nada.
- Para forzarlo: Studio → **Site Settings → Settings → Seasonal decorations** → *Always on* / *Off*.
- No se muestra a quien tiene activado "reducir movimiento" en su dispositivo, y no se imprime.

## 3. Primera entrega gratis

La **primera entrega** de cualquier cliente con cuenta es gratis **sin importar la zona** (antes solo en el sureste de Calgary), y se aplica sola en el checkout ("FREE · 1ST DELIVERY"). Después, un cliente Básico tiene envío gratis en pedidos de **$40 o más** (después de cupones y puntos); por debajo de eso paga $7. Si el pedido llega a $40, el checkout dice "FREE · MEMBER" aunque sea la primera entrega. Quien compra sin cuenta (invitado) siempre paga, porque no hay cuenta para saber que es su primera vez.

## 4. Error "Expected string, received null" al crear cuenta

Ya estaba corregido en el commit "Fix direct registration when the form submits a null Turnstile token". Se añadió una prueba con el mismo envío que hace el formulario: `npm run test:register`.

## 5. Sanity: pasar a Growth y cambiar el nombre de facturación

Esto se hace en la cuenta de Sanity, no en el código:
1. Entra a **sanity.io/manage** con la cuenta que **creó** la organización y abre la organización.
2. **Members**: cambia el rol de quien necesita pagar a **Administrator** (o Owner). El mensaje "Your member role does not have access to payment settings" significa que su rol no puede ver pagos. Alternativa: que lo haga la cuenta que creó la organización.
3. Para cambiar el **billing name**: en la organización → **Settings** (nombre de la organización) y **Billing → Billing details**. El nombre que aparece ahora (el nombre personal de quien creó la organización) sale del nombre de la organización; renómbrala a "Karyana Bakery" y revisa también los datos de facturación.
4. Luego **Billing → Switch plan → Growth** y confirma con la tarjeta.

Los menús de Sanity cambian de nombre con el tiempo: si alguno no coincide, buscar "Billing" o "Members" dentro de la organización.
