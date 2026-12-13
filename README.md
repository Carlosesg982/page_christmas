# 🎄 Cuenta Regresiva para Navidad (PWA)

Página web festiva de cuenta regresiva en tiempo real para Navidad, creada con HTML, CSS y JavaScript vanilla (cero dependencias), preparada como **Progressive Web App (PWA)** para instalar en celulares Android y desplegar directamente en **Vercel**.

## ✨ Características

- **Cuenta regresiva en vivo** hasta el 25 de diciembre a las `00:00` (hora local), con modo celebración *"¡Feliz Navidad!"* durante todo el 25/12 y reinicio automático hacia el año siguiente.
- **Fuegos artificiales navideños + nieve en `<canvas>`**: 4 patrones festivos (*Estrella de Navidad*, *Corona Navideña*, *Cascada Dorada* y *Copo de Nieve*), lanzamiento interactivo al tocar el cielo, botón de ráfaga y soporte para `prefers-reduced-motion`.
- **Instalación PWA para Android**: detecta dispositivos Android y muestra el botón *"Descargar la cuenta regresiva en tu celular"* conectado a `beforeinstallprompt`, más un modal con pasos manuales como fallback (incluyendo aviso si se abre desde WhatsApp/Instagram).
- **Soporte offline**: Service Worker (`sw.js`) con caché de activos e íconos PNG reales (`192×192`, `512×512` y `maskable`).
- **Listo para Vercel**: incluye `vercel.json` con headers adecuados para `sw.js` y `manifest.webmanifest`.

## 🚀 Despliegue en Vercel

1. Importá este repositorio en [Vercel](https://vercel.com/new).
2. Dejá el preset en **Other / Static** (no requiere comando de build).
3. Desplegá: Vercel provee HTTPS automáticamente para habilitar la instalación PWA en Android.

> Tip para probar el botón de Android en escritorio: agregá `?test-android=1` al final de la URL.

## 🎅 Créditos y Licencia

Creado por **Carlos Sosa** ([@Carlosesg982](https://github.com/Carlosesg982)).

Este proyecto está disponible bajo la [Licencia MIT](./LICENSE): **podés reutilizar, adaptar y compartir el código libremente, siempre dando crédito al autor original**.
