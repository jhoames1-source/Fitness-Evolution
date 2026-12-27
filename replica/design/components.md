# Especificación de Componentes (`replica-design`)

Sistema visual unificado **Fitia Clean Precision × Tactical Emerald** con soporte completo para pantalla móvil (390px) y escritorio (1440px), navegación por teclado y contraste mínimo WCAG AA (4.5:1 texto, 3:1 bordes interactivos).

## 1. `EnergyRingCard` (Anillo Calórico Dinámico + Puntaje Nutricional)
- **Propósito**: Mostrar de un vistazo la ecuación energética del día (`Meta Base + Quemadas − Consumidas = Restantes`), las 4 barras de macronutrientes (Proteína, Carbohidratos, Grasas, Fibra) y el Puntaje Nutricional Diario (0-100).
- **Estados**:
  - `under_target` (verde esmeralda `#34d399`): dentro del presupuesto calórico.
  - `near_target` (ámbar `#fbbf24`): dentro del ±5% del objetivo óptimo.
  - `over_target` (rosa `#fb7185`): exceso calórico advertido sin bloquear el registro.
- **Usado en**: `S01 TodayDashboard`, `S02 NutritionScreen`.

## 2. `MealSlotCard` (Bloque Diario por Comida con Acciones Rápidas)
- **Variantes**: `breakfast` (Desayuno 🌅), `lunch` (Almuerzo ☀️), `dinner` (Cena 🌙), `snack` (Snack ⚡).
- **Acciones por ítem**:
  - `🔄 Intercambiar` (abre `SmartSwapModal` con equivalentes isocalóricos/isoproteicos).
  - `✕ Eliminar` (borrado lógico con actualización inmediata).
- **Acción de cabecera**: `+ Agregar` directo en ese momento de comida.
- **Usado en**: `S02 NutritionScreen`.

## 3. `VoiceAndNaturalTextModal` (Dictado por Voz y Lenguaje Natural IA)
- **Estados**: `idle`, `listening` (onda pulsante micrófono Web Speech API), `parsed` (lista editable de alimentos detectados con gramos y macros), `empty_error`.
- **Accesibilidad**: Funciona al 100% por teclado/texto incluso si el dispositivo no concede permiso de micrófono.
- **Usado en**: `S02 NutritionScreen`.

## 4. `SmartSwapModal` (Intercambio Equivalente Estilo Fitia)
- **Propósito**: Sustituir cualquier alimento registrado o sugerido en el menú semanal por otro de su misma familia nutricional recalculando automáticamente los gramos necesarios para conservar las calorías o proteínas.
- **Usado en**: `S02 NutritionScreen` (pestañas *Hoy* y *Menú Semanal*).

## 5. `GroceryAisleList` (Lista de Compras Automática Semanal)
- **Agrupación**: Proteínas & Huevos, Carbohidratos & Tubérculos, Verduras & Ensaladas, Frutas, Lácteos & Grasas, Platos & Despensa Andina.
- **Estados**: Selector de horizonte (`3 días`, `5 días`, `7 días`), ítems marcados con tachado persistente, progreso de compra (`X / Y comprados`) y copiado formateado al portapapeles.
- **Usado en**: `S02 NutritionScreen`.

## 6. `FastingTimerPanel` (Reloj y Etapas de Ayuno Intermitente)
- **Protocolos**: `16:8`, `14:10`, `18:6`, `12:12`, `20:4`.
- **Estados**: `fasting_active` (anillo en cuenta progresiva + etapa metabólica actual + hora de apertura de ventana), `eating_window` (en ventana de alimentación).
- **Usado en**: `S01 TodayDashboard` (resumen compacto) y `S02 NutritionScreen` (panel completo).
