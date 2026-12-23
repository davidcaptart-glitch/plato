# Plato

Qué comer cada día según lo que entrenas: calorías, proteína, hidratos, grasa y coste. Se instala en el móvil desde el navegador, funciona sin conexión y no necesita cuenta: los datos se guardan solo en tu móvil.

**Abrir:** https://davidcaptart-glitch.github.io/plato/

Forma parte de una futura suite (Objetivo, Zancada, Dominada, Plato, Táper), pero funciona sola.

> Plato da orientación general para adultos sanos. No sustituye a un médico ni a un dietista.

## Estado

- **Fase 0 (hecha):** app en español, instalable y sin conexión, con copia de seguridad.
- **Fase 1 (hecha):** configuración inicial, semana de entreno, objetivo del día con el desglose de cada número y límites seguros. También funcionan ya el diario, los códigos de barras, los platos guardados, el coste y el peso, que vienen de Nutrito.
- **Fase 2 (hecha):** repetir el día anterior, favoritos, hambre y energía, adherencia, coste por semana, tendencia de peso y ajuste de calorías explicado, que aceptas o descartas.
- **Fase 3 (hecha):** orden de 14 días para Táper, comprobación del menú (macros, coste y lo que no comes) y renegociación del precio sin bajar la proteína mínima. Desde el menú se apuntan los platos en el diario.
- **Fase 4 (hecha en Plato):** lee los entrenos de Dominada y Zancada, importa las actividades de Garmin Connect (CSV) y avisa a Dominada de los días en déficit. Todo cambio se propone y tú lo aceptas. Falta que Dominada y Zancada envíen y lean estos datos.

El plan completo está en [docs/propuesta.md](docs/propuesta.md).

## Cómo calcula

Calorías = gasto en reposo (Mifflin-St Jeor) × vida diaria + running + fuerza ± objetivo. La proteína es fija, los hidratos suben con el running y la grasa es el resto, con un mínimo y un máximo. Nunca baja del gasto en reposo ni de 1500 kcal (hombres) o 1200 kcal (mujeres). Todo está en [src/plan/calculo.ts](src/plan/calculo.ts), en funciones puras con pruebas.

### Ajuste de calorías

Con al menos dos semanas de datos, Plato compara el ritmo de tu peso con el que buscas (por ejemplo, +0,1 a +0,25 kg por semana al ganar músculo). Si no encaja, propone entre 100 y 150 kcal más o menos al día, todo en hidratos. Espera otras dos semanas antes de proponer otro cambio. No propone nada si faltan registros, si no estás comiendo lo que pide el objetivo o si marcaste una condición de salud. Tampoco recorta con poca energía o mucha hambre. Está en [src/plan/ajuste.ts](src/plan/ajuste.ts).

### Menú con Táper

Plato manda qué necesitas y [Táper](https://davidcaptart-glitch.github.io/taper/) propone los platos cuando lo aceptas allí. Se hablan dentro del móvil, sin servidor, o con un archivo si no comparten datos (otro móvil, o iPhone con las apps instaladas). El formato está en [docs/contrato-suite.md](docs/contrato-suite.md) y la lógica, en [src/suite/taper.ts](src/suite/taper.ts).

### Entrenos de otras apps

En **Hoy › Entrenos por revisar**, o en **Ajustes › Traer entrenos de Garmin y otras apps**. La lógica está en [src/suite/entrenos.ts](src/suite/entrenos.ts) y el formato, en [docs/contrato-suite.md](docs/contrato-suite.md).

## Desarrollo

```
npm install
npm run dev      # en local
npm run check    # tipos
npm test         # pruebas del cálculo y los datos
npm run build && npm run e2e   # prueba completa en Chrome
```

Si Táper está en `../Taper` (o en `TAPER_DIR`), la prueba completa abre también las dos apps juntas.

Al subir a `main`, GitHub Actions pasa los tipos y las pruebas y publica en GitHub Pages.

`scripts/sw.js` es la plantilla del service worker. Comparte dominio con Táper, así que solo toca las cachés `plato-*` y vuelve a guardar lo que falte si otra app las borra.

## Licencias

MIT. Incluye código de Nutrito y openCalory (MIT) y consulta datos de Open Food Facts (ODbL): ver [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
