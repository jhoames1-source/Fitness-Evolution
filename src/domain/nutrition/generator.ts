/**
 * GENERADOR DE MENÚ SEMANAL INTELIGENTE (ESTILO FITIA)
 * Genera una propuesta de menú semanal (Lunes a Domingo) desglosada por comidas
 * (Desayuno, Almuerzo, Cena, Snacks) escalando dinámicamente las porciones para
 * ajustarse a las calorías y macros objetivo del usuario y al estilo dietético elegido:
 *  - Balanceada (Estándar mediterránea/latina)
 *  - Alta Proteína (Hipertrofia y recomposición)
 *  - Baja en Carbohidratos (Low-Carb)
 *  - Keto / Cetogénica (Alta grasa saludable, muy baja en carbohidratos)
 *  - Despensa Andina (Cajamarca / Celendín / Sierra peruana)
 */
import type { Food, MealSlot, Nutrients } from './types';
import { nutrientsFor, sumNutrients } from './nutrients';
import type { IsoWeekday } from '../training/routine';

export type DietStyle = 'balanced' | 'high_protein' | 'low_carb' | 'keto' | 'andean';

export const DIET_STYLE_LABELS: Record<DietStyle, { label: string; badge: string; desc: string }> = {
  balanced: {
    label: 'Balanceada Flexible',
    badge: '⚖️ Equilibrada',
    desc: 'Distribución clásica sostenible con proteínas magras, carbohidratos complejos y frutas.',
  },
  high_protein: {
    label: 'Alta Proteína (Fitness)',
    badge: '💪 +Proteína',
    desc: 'Prioriza síntesis muscular y saciedad con mayor densidad proteica en cada comida.',
  },
  low_carb: {
    label: 'Baja en Carbohidratos',
    badge: '🥗 Low-Carb',
    desc: 'Reduce almidones priorizando verduras fibrosas, huevos, carnes magras y grasas saludables.',
  },
  keto: {
    label: 'Keto / Cetogénica',
    badge: '🥑 Keto',
    desc: 'Sin cereales ni azúcares; energía basada en palta, huevos, carnes, quesos y semillas.',
  },
  andean: {
    label: 'Andina (Cajamarca / Celendín)',
    badge: '🏔️ Sierra',
    desc: 'Prioriza alimentos regionales de alto valor biológico: trucha, cuy, quesillo, tarwi, papa y quinua.',
  },
};

export interface MealItemProposal {
  foodId: string;
  foodName: string;
  amount: number;
  unit: 'g' | 'ml';
  nutrients: Nutrients;
}

export interface MealProposal {
  slot: MealSlot;
  items: MealItemProposal[];
  nutrients: Nutrients;
}

export interface DayMenuProposal {
  weekday: IsoWeekday;
  weekdayLabel: string;
  meals: MealProposal[];
  totalNutrients: Nutrients;
  targetDelta: {
    kcalDelta: number;
    proteinDeltaG: number;
  };
}

export interface WeeklyMenuProposal {
  dietStyle?: DietStyle;
  days: DayMenuProposal[];
  weeklyAverageNutrients: Nutrients;
}

const WEEKDAY_NAMES: Record<IsoWeekday, string> = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  7: 'Domingo',
};

export interface MenuGeneratorOptions {
  targetCalories: number;
  targetProteinG: number;
  targetCarbsG: number;
  targetFatG: number;
  mealsPerDay?: 3 | 4 | 5;
  dietStyle?: DietStyle;
  availableFoods: Food[];
  excludedFoodIds?: string[];
  preferredFoodIds?: string[];
}

function round5(val: number, min = 20, max = 450): number {
  return Math.max(min, Math.min(max, Math.round(val / 5) * 5));
}

export function generateWeeklyMenu(opts: MenuGeneratorOptions): WeeklyMenuProposal {
  const {
    targetCalories,
    targetProteinG,
    mealsPerDay = 4,
    dietStyle = 'balanced',
    availableFoods,
    excludedFoodIds = [],
  } = opts;

  const excludedSet = new Set(excludedFoodIds);
  const eligibleFoods = availableFoods.filter((f) => !excludedSet.has(f.id) && f.per100.kcal > 5);

  const isAndean = (f: Food) =>
    Boolean(f.tags?.includes('cajamarca') || f.tags?.includes('celendin') || f.tags?.includes('sierra'));

  // Clasificar alimentos disponibles por rol principal
  let proteins = eligibleFoods.filter(
    (f) => f.category === 'protein' || (f.category === 'dairy' && f.per100.proteinG >= 10)
  );
  let carbs = eligibleFoods.filter((f) => f.category === 'carbs');
  const veggies = eligibleFoods.filter((f) => f.category === 'vegetables');
  const fruits = eligibleFoods.filter((f) => f.category === 'fruits');
  const healthyFats = eligibleFoods.filter(
    (f) => f.category === 'fats' && f.per100.kcal <= 650 && !f.id.includes('aceite') && !f.id.includes('mayonesa')
  );

  if (dietStyle === 'andean') {
    const andeanProts = proteins.filter(isAndean);
    const andeanCarbs = carbs.filter(isAndean);
    if (andeanProts.length >= 2) proteins = [...andeanProts, ...proteins.filter((p) => !isAndean(p))];
    if (andeanCarbs.length >= 2) carbs = [...andeanCarbs, ...carbs.filter((c) => !isAndean(c))];
  } else if (dietStyle === 'high_protein') {
    proteins = [...proteins].sort((a, b) => b.per100.proteinG - a.per100.proteinG);
  }

  // Factor de escala energética respecto a una dieta base de 1850 kcal
  const kcalScale = Math.max(0.7, Math.min(1.75, targetCalories / 1850));
  const protScale =
    dietStyle === 'high_protein' ? kcalScale * 1.2 : kcalScale;
  const carbScale =
    dietStyle === 'keto'
      ? 0
      : dietStyle === 'low_carb'
      ? kcalScale * 0.55
      : dietStyle === 'high_protein'
      ? kcalScale * 0.85
      : kcalScale;

  const mealDistributions: Record<number, { slot: MealSlot; pct: number }[]> = {
    3: [
      { slot: 'breakfast', pct: 0.30 },
      { slot: 'lunch', pct: 0.40 },
      { slot: 'dinner', pct: 0.30 },
    ],
    4: [
      { slot: 'breakfast', pct: 0.25 },
      { slot: 'lunch', pct: 0.35 },
      { slot: 'snack', pct: 0.15 },
      { slot: 'dinner', pct: 0.25 },
    ],
    5: [
      { slot: 'breakfast', pct: 0.20 },
      { slot: 'snack', pct: 0.10 },
      { slot: 'lunch', pct: 0.35 },
      { slot: 'snack', pct: 0.15 },
      { slot: 'dinner', pct: 0.20 },
    ],
  };

  const currentDist = mealDistributions[mealsPerDay] ?? mealDistributions[4]!;
  const days: DayMenuProposal[] = [];

  // Alimentos ancla de desayuno verificados en foods.ts
  const eggFood =
    eligibleFoods.find((x) => x.id === 'huevo_cocido_sancochado') ||
    eligibleFoods.find((x) => x.id === 'huevo_revuelto_con_aceite') ||
    eligibleFoods.find((x) => x.id === 'huevo_frito') ||
    proteins[0];
  const oatsFood =
    eligibleFoods.find((x) => x.id === 'avena_salvado') ||
    eligibleFoods.find((x) => x.id === 'pan_integral') ||
    carbs[0];
  const avocadoFood =
    eligibleFoods.find((x) => x.id === 'palta') || healthyFats[0];

  for (let d = 1; d <= 7; d++) {
    const weekday = d as IsoWeekday;
    const meals: MealProposal[] = [];

    const dayProteinLunch = proteins[(d - 1) % (proteins.length || 1)] ?? proteins[0];
    const dayCarbLunch = carbs[d % (carbs.length || 1)] ?? carbs[0];
    const dayVeggieLunch = veggies[(d + 1) % (veggies.length || 1)] ?? veggies[0];

    const dayProteinDinner = proteins[(d + 2) % (proteins.length || 1)] ?? proteins[0];
    const dayCarbDinner = carbs[(d + 3) % (carbs.length || 1)] ?? carbs[0];
    const dayVeggieDinner = veggies[(d + 2) % (veggies.length || 1)] ?? veggies[0];

    const dayFruit = fruits[(d - 1) % (fruits.length || 1)] ?? fruits[0];
    const dayFat = healthyFats[(d - 1) % (healthyFats.length || 1)] ?? avocadoFood;

    for (let mIdx = 0; mIdx < currentDist.length; mIdx++) {
      const slot = currentDist[mIdx]!.slot;
      const mealItems: MealItemProposal[] = [];

      if (slot === 'breakfast') {
        if (eggFood) {
          const amt = round5(120 * protScale, 50, 250);
          mealItems.push({
            foodId: eggFood.id,
            foodName: eggFood.name,
            amount: amt,
            unit: eggFood.unit,
            nutrients: nutrientsFor(eggFood, amt),
          });
        }
        if (dietStyle === 'keto' || dietStyle === 'low_carb') {
          if (avocadoFood) {
            const amt = round5(dietStyle === 'keto' ? 100 * kcalScale : 70 * kcalScale, 40, 160);
            mealItems.push({
              foodId: avocadoFood.id,
              foodName: avocadoFood.name,
              amount: amt,
              unit: avocadoFood.unit,
              nutrients: nutrientsFor(avocadoFood, amt),
            });
          }
        } else if (oatsFood && carbScale > 0) {
          const amt = round5(50 * carbScale, 25, 110);
          mealItems.push({
            foodId: oatsFood.id,
            foodName: oatsFood.name,
            amount: amt,
            unit: oatsFood.unit,
            nutrients: nutrientsFor(oatsFood, amt),
          });
        }
        if (dayFruit && dietStyle !== 'keto') {
          const amt = round5(120 * Math.max(0.8, carbScale), 80, 200);
          mealItems.push({
            foodId: dayFruit.id,
            foodName: dayFruit.name,
            amount: amt,
            unit: dayFruit.unit,
            nutrients: nutrientsFor(dayFruit, amt),
          });
        }
      } else if (slot === 'lunch') {
        if (dayProteinLunch) {
          const amt = round5(170 * protScale, 100, 320);
          mealItems.push({
            foodId: dayProteinLunch.id,
            foodName: dayProteinLunch.name,
            amount: amt,
            unit: dayProteinLunch.unit,
            nutrients: nutrientsFor(dayProteinLunch, amt),
          });
        }
        if (dayCarbLunch && carbScale > 0) {
          const amt = round5(170 * carbScale, 60, 320);
          mealItems.push({
            foodId: dayCarbLunch.id,
            foodName: dayCarbLunch.name,
            amount: amt,
            unit: dayCarbLunch.unit,
            nutrients: nutrientsFor(dayCarbLunch, amt),
          });
        } else if (dietStyle === 'keto' && avocadoFood) {
          const amt = round5(90 * kcalScale, 50, 160);
          mealItems.push({
            foodId: avocadoFood.id,
            foodName: avocadoFood.name,
            amount: amt,
            unit: avocadoFood.unit,
            nutrients: nutrientsFor(avocadoFood, amt),
          });
        }
        if (dayVeggieLunch) {
          const amt = round5(130, 80, 220);
          mealItems.push({
            foodId: dayVeggieLunch.id,
            foodName: dayVeggieLunch.name,
            amount: amt,
            unit: dayVeggieLunch.unit,
            nutrients: nutrientsFor(dayVeggieLunch, amt),
          });
        }
      } else if (slot === 'dinner') {
        if (dayProteinDinner) {
          const amt = round5(155 * protScale, 100, 280);
          mealItems.push({
            foodId: dayProteinDinner.id,
            foodName: dayProteinDinner.name,
            amount: amt,
            unit: dayProteinDinner.unit,
            nutrients: nutrientsFor(dayProteinDinner, amt),
          });
        }
        if (dayVeggieDinner) {
          const amt = round5(150, 100, 240);
          mealItems.push({
            foodId: dayVeggieDinner.id,
            foodName: dayVeggieDinner.name,
            amount: amt,
            unit: dayVeggieDinner.unit,
            nutrients: nutrientsFor(dayVeggieDinner, amt),
          });
        }
        if (dayCarbDinner && carbScale > 0) {
          const amt = round5(115 * carbScale, 50, 240);
          mealItems.push({
            foodId: dayCarbDinner.id,
            foodName: dayCarbDinner.name,
            amount: amt,
            unit: dayCarbDinner.unit,
            nutrients: nutrientsFor(dayCarbDinner, amt),
          });
        } else if (dietStyle === 'keto' && dayFat) {
          const amt = round5(45 * kcalScale, 20, 100);
          mealItems.push({
            foodId: dayFat.id,
            foodName: dayFat.name,
            amount: amt,
            unit: dayFat.unit,
            nutrients: nutrientsFor(dayFat, amt),
          });
        }
      } else if (slot === 'snack') {
        const yogurtFood =
          eligibleFoods.find((x) => x.id === 'yogur') ||
          eligibleFoods.find((x) => x.id === 'quesillo_fresco_celendin');
        const nutFood =
          eligibleFoods.find((x) => x.id === 'mani_tostado') ||
          eligibleFoods.find((x) => x.id === 'pistachos') ||
          dayFat;

        if (yogurtFood && dietStyle !== 'keto') {
          const amt = round5(150 * kcalScale, 90, 250);
          mealItems.push({
            foodId: yogurtFood.id,
            foodName: yogurtFood.name,
            amount: amt,
            unit: yogurtFood.unit,
            nutrients: nutrientsFor(yogurtFood, amt),
          });
        }
        if (nutFood) {
          const amt = round5(25 * kcalScale, 15, 50);
          mealItems.push({
            foodId: nutFood.id,
            foodName: nutFood.name,
            amount: amt,
            unit: nutFood.unit,
            nutrients: nutrientsFor(nutFood, amt),
          });
        }
      }

      const mealNutrients = sumNutrients(mealItems.map((i) => i.nutrients));
      meals.push({
        slot,
        items: mealItems,
        nutrients: mealNutrients,
      });
    }

    const dayNutrients = sumNutrients(meals.map((m) => m.nutrients));
    days.push({
      weekday,
      weekdayLabel: WEEKDAY_NAMES[weekday],
      meals,
      totalNutrients: dayNutrients,
      targetDelta: {
        kcalDelta: Math.round(dayNutrients.kcal - targetCalories),
        proteinDeltaG: Math.round(dayNutrients.proteinG - targetProteinG),
      },
    });
  }

  const avgKcal = Math.round(days.reduce((acc, d) => acc + d.totalNutrients.kcal, 0) / 7);
  const avgP = Math.round(days.reduce((acc, d) => acc + d.totalNutrients.proteinG, 0) / 7);
  const avgC = Math.round(days.reduce((acc, d) => acc + d.totalNutrients.carbsG, 0) / 7);
  const avgF = Math.round(days.reduce((acc, d) => acc + d.totalNutrients.fatG, 0) / 7);
  const avgFib = Math.round(days.reduce((acc, d) => acc + d.totalNutrients.fiberG, 0) / 7);

  return {
    dietStyle,
    days,
    weeklyAverageNutrients: {
      kcal: avgKcal,
      proteinG: avgP,
      carbsG: avgC,
      fatG: avgF,
      fiberG: avgFib,
    },
  };
}
