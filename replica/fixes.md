# Investigación de Usuarios y Plan de Mejora (`replica-entrepreneur`)

Una copia directa no tiene razón de existir. A partir del análisis de reseñas públicas de usuarios reales de **Fitia**, **MyFitnessPal** y apps de entrenamiento en Google Play, App Store y comunidades de fitness en Reddit, identificamos las fricciones principales y cómo **Fitness Evolution** las supera.

---

## 1. Qué odian los usuarios (Quejas recurrentes verificadas en tiendas y foros)

1. **Muro de pago agresivo en las funciones de IA (Fitia / MyFitnessPal)**:
   - *Problema*: El registro por fotografía, el dictado por voz, el asistente Coach IA, el generador automático de menús y la lista de compras están bloqueados tras suscripción Premium.
   - *Solución en Fitness Evolution*: **Cero paywalls**. El escáner de plato, el dictado por voz/texto natural IA, el generador semanal, la lista de compras y Maya Coach IA funcionan 100% gratis, incluso offline.

2. **Cobros anuales sorpresa tras pruebas gratuitas de 3 días**:
   - *Problema*: Queja número 1 en reseñas de 1 estrella en App Store y Google Play sobre pruebas gratuitas que debitan el año completo sin aviso claro.
   - *Solución en Fitness Evolution*: Aplicación abierta, transparente, sin suscripciones ocultas ni bloqueo de tus propios datos biométricos (exportación libre JSON/CSV).

3. **Imprecisión en platos caseros latinoamericanos y regionales**:
   - *Problema*: Usuarios en Perú y Latinoamérica reportan que platos compuestos reales (guisos, sopas andinas, quesillo, cuy, trucha, menestras, porciones caseras) no aparecen o tienen macros irreales.
   - *Solución en Fitness Evolution*: Integración directa de los 95 alimentos de la tabla del usuario (`Medidor de Macro Nutrientes-Dieta.xlsx`), despensa especializada de **Cajamarca y Celendín**, edición interactiva de gramos por componente y **Catálogo Comunitario IA** auto-mejorable con validación por votos (`👍`).

## 2. Qué falta y qué no resuelven (Brecha de producto)

1. **Desconexión total entre Nutrición y Entrenamiento de Fuerza / Calistenia**:
   - Fitia planifica comidas pero no gestiona tus series, pesos, RIR, sobrecarga progresiva en gimnasio ni rutinas tácticas de calistenia sin equipo.
   - Las apps de gimnasio (`Gym Fitness Workout`, `Desafío 21`) registran rutinas pero ignoran tu déficit calórico, tu proteína restante del día y tu ventana de ayuno.
   - *Solución en Fitness Evolution*: **Fusión bidireccional**. Finalizar una sesión de gimnasio o calistenia o sumar pasos/km actualiza automáticamente las calorías quemadas del Anillo Energético Diario y la telemetría en vivo de Maya Coach IA.

## 3. Plan de Mejoras Incorporadas (`original = no` en `features.csv`)

| # | Mejora Diferenciadora | Tamaño | Módulo |
| --- | --- | --- | --- |
| 1 | Registro por Voz y Texto Natural IA 100% libre y offline-capable | M | `voice-text-logger.ts` + `NutritionScreen` |
| 2 | Intercambio Equivalente 1-Clic (Smart Swap) con recálculo exacto de gramos | S | `food-swap.ts` + `NutritionScreen` |
| 3 | Lista de Compras Semanal automática por pasillos con exportación a WhatsApp | S | `grocery-list.ts` + `NutritionScreen` |
| 4 | Ayuno Intermitente con etapas fisiológicas reales e integración al Panel Hoy | S | `fasting.ts` + `TodayDashboard` + `NutritionScreen` |
| 5 | Sincronización energética en vivo Entreno + Pasos/Km -> Anillo Calórico + Maya IA | M | `TodayDashboard` + `TrainingScreen` + `MayaAssistantModal` |
| 6 | Catálogo Comunitario Colaborativo IA multi-nivel reparado y verificado | S | `seed.ts` + `AppContext` + `community-catalog.ts` |

## 4. Ángulo de Posicionamiento

> **Para atletas y personas en Latinoamérica** que quieren la precisión inteligente de comidas de Fitia y la progresión estructurada de gimnasio y calistenia militar — sin muros de pago en las funciones de IA ni bases de datos que ignoren su comida local — **Fitness Evolution** unifica nutrición adaptativa, intercambio inteligente de alimentos, lista de compras, ayuno intermitente y entrenamiento biomecánico en una sola plataforma rápida, privada y colaborativa.
