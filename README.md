# 🎄 Cuenta Regresiva para Navidad (PWA)

Página web festiva de cuenta regresiva en tiempo real para Navidad, creada con HTML, CSS y JavaScript vanilla (cero dependencias), preparada como **Progressive Web App (PWA)** para instalar en celulares Android y desplegar directamente en **Vercel**.

## ✨ Características

- **Home público (`index.html`)**: cuenta regresiva dinámica en vivo hacia el próximo 25 de diciembre (cualquier año) a las `00:00` (hora local). Durante todo el 25 de diciembre (`00:00` a `23:59` hora local), el encabezado de cuenta regresiva (`#countdown-header`: badge, título *"Cuenta Regresiva para Navidad"*, subtítulo y divisor) se oculta junto al contador para mostrar únicamente el card de celebración *"¡Feliz Navidad {año}!"*, y se restaura automáticamente el 26/12 hacia el año siguiente.
- **Fuegos artificiales solo el 25/12 en Home**: en `index.html`, los fuegos artificiales en `<canvas>` (4 patrones festivos: *Estrella de Navidad*, *Corona Navideña*, *Cascada Dorada* y *Copo de Nieve*) no se disparan fuera del 25 de diciembre (ni al cargar, ni automáticos, ni al tocar el cielo o la tarjeta). Durante el 25 de diciembre, además de tocar el cielo, hacer clic/tap encima de la tarjeta (respetando botones, enlaces, guía APK y footer) también dispara estallidos en ese punto; cuentan con estallido ampliado y responsivo, respetan `prefers-reduced-motion` y se detienen limpiamente a las `00:00` del 26/12.
- **Ruta de validación `/dev` (`dev.html`)**: entorno de pruebas disponible cualquier día con controles para lanzar fuegos artificiales, pausar/reanudar animaciones, tocar el cielo o la tarjeta para disparar estallidos, botón toggle *"Ver mensaje Feliz Navidad 🎄"* sincronizado con la tarjeta principal (ocultando y restaurando `#countdown-header` junto al contador) y el Widget Android 4x1, más vista previa del Widget Android 4x1.
- **Arquitectura compartida y PWA**:
  - Módulo vanilla sin dependencias [`christmas-core.js`](./christmas-core.js) compartido entre vistas.
  - Botón de descarga del **Widget Android 4x1** (`.apk`, código fuente en `android-widget/`) e instalación PWA para Android (`beforeinstallprompt` + modal con pasos manuales como fallback).
  - Soporte offline mediante Service Worker (`sw.js`, caché `navidad-pwa-v6`) sin sobrescribir el caché de `./index.html` al visitar `/dev`.
  - Configuración de despliegue en `vercel.json` con headers adecuados para `sw.js` y `manifest.webmanifest`.

## 🧪 Tests unitarios

El proyecto incluye una suite de tests nativa con Node.js (sin dependencias externas):

```bash
node --test tests/christmas-core.test.js
```

Ejecuta 13 tests que validan la lógica de fechas, cuenta regresiva, estado de celebración del 25/12 y comportamiento de `christmas-core.js`.

## 🚀 Despliegue en Vercel

1. Importá este repositorio en [Vercel](https://vercel.com/new).
2. Dejá el preset en **Other / Static** (no requiere comando de build).
3. Desplegá: Vercel provee HTTPS automáticamente para habilitar la instalación PWA en Android.

> Tip para probar el botón de Android en escritorio: agregá `?test-android=1` al final de la URL.

## 🎅 Créditos y Licencia

Creado por **Carlos Sosa** ([@Carlosesg982](https://github.com/Carlosesg982)).

Este proyecto está disponible bajo la [Licencia MIT](./LICENSE): **podés reutilizar, adaptar y compartir el código libremente, siempre dando crédito al autor original**.
