# Noticias del día

Un robot lee canales RSS públicos cada hora, junta las notas que cuentan la misma historia y deja el resultado en la rama `datos`, en formato JSON.

- `indice.json`: qué días hay y cuándo se armó cada uno.
- `AAAA-MM-DD.json`: la edición de ese día. Se guardan 45.

Cada nota lleva título, copete breve y enlace al medio original. Los textos pertenecen a cada medio.

La mirada editorial asignada a cada medio es una clasificación propuesta, para comparar coberturas.

Para correrlo a mano: pestaña **Actions**, **Actualizar noticias**, **Run workflow**. En una computadora con Node.js: `node recolectar.mjs --nube`.
