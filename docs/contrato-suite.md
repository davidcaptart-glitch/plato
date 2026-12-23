# Contrato de datos de Plato con la suite

Plato funciona solo. Si otra app de la suite está en el mismo móvil, se pasan resúmenes sin cuenta ni servidor. Usa el mismo buzón que describe Dominada en su `docs/contrato.md`.

| Mensaje | Escribe | Lee | Estado |
|---|---|---|---|
| `plato.orden.v1` | Plato | Táper | Hecho (Plato 0.3, Táper v124) |
| `taper.menu.v1` | Táper | Plato | Hecho (Táper v124, Plato 0.3) |
| `plato.energia.v1` | Plato | Dominada | Fase 4 |
| `dominada.carga.v1` | Dominada | Plato | Fase 4 |
| `zancada.carga.v1` | Zancada | Plato | Fase 4 |
| Objetivo → Plato | Objetivo | Plato | Fase 4, formato por acordar |

## Reglas

1. **Transporte A, mismo dominio.** Base IndexedDB `suite`, almacén `buzon`, clave = `esquema`. Se abre sin número de versión y se cierra al terminar, para no bloquear a las demás.
2. **Transporte B, archivo.** El mismo documento en un `.json`. Hace falta entre móviles distintos y en iPhone, donde cada app instalada guarda sus datos aparte. Al abrir un archivo, la app lo deja en su buzón tal cual.
3. Cada app escribe solo sus claves. La única excepción es la regla 2.
4. **Ni peso ni salud.** Plato manda lo que hay que comer, nunca por qué.
5. Quien recibe valida todo: lo que no entiende lo ignora y los números van acotados.
6. Un cambio incompatible sube la versión del esquema.
7. **Nada cambia sin que la persona lo acepte** en la app que recibe.

El sobre es común: `esquema`, `origen`, `versionApp`, `generado` (instante ISO, identifica el envío), `desde`, `hasta` y `datos`.

## `plato.orden.v1`: qué necesito comer

Catorce días desde el del envío. `datos`:

| Campo | Significado |
|---|---|
| `ronda` | 1 es la primera petición. Sube con cada renegociación, hasta 3 |
| `dias[]` | `fecha`, `tipo` (`descanso`, `fuerza`, `suave`, `duro`), `kcal`, `proteina_g`, `hidratos_g`, `grasa_g` del día entero, `comidas[]` y `notas[]` |
| `dias[].comidas[]` | `momento` (`comida` o `cena`), `taper`, `kcal`, `proteina_g`, `proteina_min_g`, `hidratos_g`, `grasa_g`, `coste_max_eur` (o `null`) |
| `presupuesto.semana_eur` | Para una persona y todas sus comidas. `null` = sin límite |
| `excluidos[]` | Lo que no come, con sus palabras |
| `cocina.minutos_dia` | Tiempo que quiere cocinar |
| `tapers_fuera[]` | Fechas en que come de táper |
| `prioridad[]` | Qué manda si no cabe todo |
| `proteina_barata[]` | Al renegociar: `huevo`, `legumbre`, `atun`, `pollo` |

**Reparto del día**, en energía y en dinero: comida 35 %, cena 35 %, desayuno 15 %, almuerzo 7,5 % y merienda 7,5 %.

**`proteina_min_g` no se rebaja nunca.** `proteina_g` es lo deseable.

## `taper.menu.v1`: qué voy a comer

Táper lo escribe al aceptar la orden y cada vez que cambia el menú, mientras la orden siga vigente. `datos`:

| Campo | Significado |
|---|---|
| `orden` | `generado` de la orden a la que responde. Si no coincide con la última, Plato lo ignora |
| `dias[].platos[]` | `momento`, `receta` (id de Táper), `nombre`, `taper`, `raciones`, `kcal`, `proteina_g`, `hidratos_g`, `grasa_g`, `coste_eur`, `excluidos[]` |
| `cumplimiento` | `comidas`, cuántas llegan a la `proteina` mínima y cuántos platos llevan algo de lo `excluidos` |
| `coste_eur` | Suma de los platos |
| `compra[]` | `producto`, `cantidad`, `unidad`, `coste_eur`: solo la parte de esa persona |

Los valores son los de **su ración**. El coste es proporcional a lo que gasta, no a envases enteros. De la familia no va nada. Las comidas fuera, libres o de capricho no aparecen.

## Qué hace Táper con la orden

- Quita de los candidatos los platos que no llegan a `proteina_min_g` o llevan algo excluido. Si no quedara ninguno, pone el mejor que haya y Plato avisa.
- Entre los demás puntúa cercanía en energía, proteína e hidratos, coste por encima del tope y tiempo.
- Propone cambiar la ración de quien lleva la app. Al dejar de seguir a Plato vuelve a la de antes.
- Respeta lo comprado, lo cocinado, lo elegido a mano y el presupuesto de la casa.

## Cómo decide Plato si cumple

Compara cada día solo con la parte que toca a las comidas que hay en el menú: comer fuera no cuenta como fallo.

- **Energía:** entre −15 % y +15 %.
- **Proteína:** cada comida y cena, al menos el mínimo, y el conjunto al menos el 90 % de lo que toca.
- **Excluidos:** ninguno.
- **Coste:** se mira el total, con un 2 % de margen.

Si se pasa de precio, Plato manda otra ronda: baja el tope por plato, quita un 5 % de hidratos y un 15 % de grasa de comida y cena (el objetivo del día no cambia: se completa con comida barata) y pide proteína barata. Táper nunca responde con un menú más caro que el que había. Tras la ronda 3, Plato dice lo que cuesta y sugiere subir el presupuesto.

## Lo que Plato espera de las demás (fase 4)

- `dominada.carga.v1` y `zancada.carga.v1`, como están definidos en Dominada. Para calcular mejor el gasto, a Zancada le faltarían `km` y, si hay reloj, `kcal`.
- De Objetivo: meta, fecha y peso objetivo.
- `plato.energia.v1` para Dominada: `fecha` y `deficit`.

Mientras tanto, todo eso se escribe a mano en Plato.
