# TotoBooks

Mapa interactivo de los libros que recomiendo y los libros que me gustaría leer, armado como una red de subte estática para GitHub Pages.

- Sitio en vivo: https://totopalacios.github.io/TotoBooks/
- Inspirado en la arquitectura de mapa de lecturas de [dagerbooks.site](https://www.dagerbooks.site/), con identidad visual propia (esmalte verde oscuro, marfil y bronce) y separación clara entre **Recomendados** y **Por leer**.

## Qué incluye

- **Tres vistas del mapa:**
  - **Grafo:** mapa radial alrededor de `KM 0 · La riqueza de las naciones`, con 4 zonas concéntricas y 5 líneas (`A-E`).
  - **Subte:** plano esquemático horizontal con carriles por línea, bifurcaciones a 45 grados y minimapa `PLANO` interactivo.
  - **Árbol:** recorrido guiado por preguntas para elegir línea, entrada y siguientes lecturas.
- **Filtros y progreso local:** buscador con autocompletado, filtros por nivel (`Imperdible`, `Muy bueno`, `Para chusmear`, `Por leer`), botón `"Lo leí"` y rutas seguidas guardadas en `localStorage`.
- **Páginas secundarias:** directorio de estaciones (`#/estaciones`), detalle por línea (`#/temas/:slug`), ficha completa de cada libro (`#/libros/:slug`), rutas curadas (`#/rutas`) y generador de fichas (`#/sumar`).

## Correrlo en local

No hace falta instalar dependencias ni correr un build. Alcanza con un servidor estático:

```bash
python3 -m http.server 8000
```

Después abrí `http://localhost:8000`.

## Cómo editar el catálogo

Todos los libros, líneas y rutas viven en `data/catalog.json`.

### Agregar un libro nuevo
1. Podés completar el formulario en `#/sumar` para generar el bloque JSON listo para pegar.
2. Agregalo dentro del array `"books"` en `data/catalog.json`.
3. Asegurate de que `"from"` apunte al `slug` de un libro que ya exista en el catálogo.
4. Validá que no haya links rotos ni ciclos:

```bash
node scripts/validate-catalog.mjs
```

### Pasar un libro de "Por leer" a "Recomendado"
Buscá el libro en `data/catalog.json` y cambiá:
- `"status": "por-leer"` -> `"status": "recomendado"`
- `"tier": "por-leer"` -> `"imperdible"`, `"recomendado"` o `"curioso"`
- Actualizá `"personalNote"` con tu opinión después de leerlo.

Al hacer push a `main`, el workflow de GitHub Actions valida `data/catalog.json` y publica la nueva versión en GitHub Pages.
