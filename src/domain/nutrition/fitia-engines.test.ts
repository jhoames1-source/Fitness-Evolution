import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { FOODS } from '../../seed-content/foods';
import { findSmartFoodSwaps } from './food-swap';
import { generateWeeklyMenu } from './generator';
import { buildSmartGroceryList, formatGroceryListForShare } from './grocery-list';
import { evaluateFastingStatus } from './fasting';
import { parseNaturalMealInput } from './voice-text-logger';
import { recognizeAndEstimateFood } from './ai-food-recognizer';
import { seedDemoUser } from '../../data/local/seed';
import { openUserDb } from '../../data/local/db';

describe('Motores estilo Fitia + Reparación Semilla y Comunidad IA', () => {
  it('seedDemoUser inicializa el perfil y desayuno de muestra sin fallar en una base limpia', async () => {
    const testUserId = `test-user-${Date.now()}`;
    await seedDemoUser(testUserId);
    const db = openUserDb(testUserId);
    const profile = await db.profiles.get(testUserId);
    const logs = await db.foodLogs.toArray();

    expect(profile).toBeDefined();
    expect(profile?.id).toBe(testUserId);
    expect(logs.length).toBeGreaterThanOrEqual(2);
  });

  it('reconoce Papaya con valores certificados CENAN/USDA y alta confianza', () => {
    const est = recognizeAndEstimateFood('Papaya');
    expect(est.category).toBe('fruits');
    expect(est.confidencePct).toBeGreaterThanOrEqual(95);
    expect(est.per100.kcal).toBe(43);
  });

  it('calcula intercambios equivalentes (Smart Swap) manteniendo proteínas o calorías', () => {
    const chicken = FOODS.find((f) => f.id === 'pechuga_pollo_plancha')!;
    const swaps = findSmartFoodSwaps(chicken, 150, FOODS, 'isoprotein', 5);

    expect(swaps.length).toBeGreaterThan(0);
    expect(swaps[0]!.food.id).not.toBe(chicken.id);
    expect(swaps[0]!.nutrients.proteinG).toBeGreaterThan(25);
  });

  it('genera menú semanal multi-dieta y consolida la lista de compras por pasillos', () => {
    const menu = generateWeeklyMenu({
      targetCalories: 1900,
      targetProteinG: 150,
      targetCarbsG: 180,
      targetFatG: 55,
      dietStyle: 'andean',
      availableFoods: FOODS,
    });

    expect(menu.days.length).toBe(7);
    const grocery = buildSmartGroceryList(menu, 5, FOODS);
    expect(grocery.daysIncluded).toBe(5);
    expect(grocery.totalItems).toBeGreaterThan(3);

    const shareText = formatGroceryListForShare(grocery);
    expect(shareText).toContain('LISTA DE COMPRAS FITNESS EVOLUTION');
  });

  it('evalúa correctamente etapas fisiológicas del ayuno intermitente 16:8', () => {
    const thirteenHoursAgo = new Date(Date.now() - 13 * 3600 * 1000).toISOString();
    const status = evaluateFastingStatus({
      protocol: '16:8',
      isActive: true,
      startedAt: thirteenHoursAgo,
      completedFasts: 3,
    });

    expect(status.isActive).toBe(true);
    expect(status.progressPct).toBeGreaterThanOrEqual(80);
    expect(status.currentStage.minHours).toBe(12);
    expect(status.goalCompleted).toBe(false);
  });

  it('parsea frases en lenguaje natural con múltiples alimentos y medidas caseras', () => {
    const parsed = parseNaturalMealInput(
      'Desayuné 2 huevos cocidos, 1 taza de arroz cocido y 150g de pechuga de pollo',
      FOODS
    );

    expect(parsed.items.length).toBe(3);
    expect(parsed.totalNutrients.kcal).toBeGreaterThan(400);
    expect(parsed.totalNutrients.proteinG).toBeGreaterThan(50);
  });
});
