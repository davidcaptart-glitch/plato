# Plato

Qué comer cada día según lo que entrenas: calorías, proteína, hidratos, grasa y coste. Se instala en el móvil desde el navegador, funciona sin conexión y no necesita cuenta: los datos se guardan solo en tu móvil.

**Abrir:** https://davidcaptart-glitch.github.io/plato/

Forma parte de una futura suite (Objetivo, Zancada, Dominada, Plato, Táper), pero funciona sola.

> Plato da orientación general para adultos sanos. No sustituye a un médico ni a un dietista.

## Estado

- **Fase 0 (hecha):** app en español, instalable y sin conexión, con copia de seguridad.
- **Fase 1 (hecha):** configuración inicial, semana de entreno, objetivo del día con el desglose de cada número y límites seguros. También funcionan ya el diario, los códigos de barras, los platos guardados, el coste y el peso, que vienen de Nutrito.
- Fase 2: repetir ayer, favoritos, hambre, energía y ajuste semanal explicado.
- Fase 3: orden para Táper y comprobación del menú.
- Fase 4: contrato de datos con el resto de la suite.

El plan completo está en [docs/propuesta.md](docs/propuesta.md).

## Cómo calcula

Calorías = gasto en reposo (Mifflin-St Jeor) × vida diaria + running + fuerza ± objetivo. La proteína es fija, los hidratos suben con el running y la grasa es el resto, con un mínimo y un máximo. Nunca baja del gasto en reposo ni de 1500 kcal (hombres) o 1200 kcal (mujeres). Todo está en [src/plan/calculo.ts](src/plan/calculo.ts), en funciones puras con pruebas.

## Desarrollo

```
npm install
npm run dev      # en local
npm run check    # tipos
npm test         # pruebas del cálculo y los datos
npm run build && npm run e2e   # prueba completa en Chrome
```

Al subir a `main`, GitHub Actions pasa los tipos y las pruebas y publica en GitHub Pages.

`scripts/sw.js` es la plantilla del service worker. Comparte dominio con Táper, así que solo toca las cachés `plato-*` y vuelve a guardar lo que falte si otra app las borra.

## Licencias

MIT. Incluye código de Nutrito y openCalory (MIT) y consulta datos de Open Food Facts (ODbL): ver [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
