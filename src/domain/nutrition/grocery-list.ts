/**
 * GENERADOR AUTOMÁTICO DE LISTA DE COMPRAS SEMANAL (ESTILO FITIA)
 * Consolida los ingredientes exactos del plan nutricional para 3, 5 o 7 días,
 * los agrupa por pasillos de supermercado/mercado local y formatea para compartir.
 */
import type { Food, FoodCategory } from './types';
import type { WeeklyMenuProposal } from './generator';

export interface GroceryItem {
  foodId: string;
  foodName: string;
  category: FoodCategory;
  totalAmount: number;
  unit: 'g' | 'ml';
  displayAmount: string;
  mealsCount: number;
  isRegional: boolean;
}

export interface GroceryAisle {
  id: string;
  title: string;
  icon: string;
  items: GroceryItem[];
}

export interface SmartGroceryList {
  daysIncluded: number;
  totalItems: number;
  aisles: GroceryAisle[];
}

const AISLE_META: Record<string, { title: string; icon: string; order: number }> = {
  protein: { title: 'Carnes, Aves, Pescados y Huevos', icon: '🥩', order: 1 },
  carbs: { title: 'Tubérculos, Arroz, Avena y Menestras', icon: '🥔', order: 2 },
  vegetables: { title: 'Verduras, Hortalizas y Ensaladas', icon: '🥦', order: 3 },
  fruits: { title: 'Frutas Frescas', icon: '🍎', order: 4 },
  dairy: { title: 'Lácteos y Quesos Frescos', icon: '🧀', order: 5 },
  fats: { title: 'Grasas Saludables, Semillas y Aceites', icon: '🥑', order: 6 },
  dishes: { title: 'Preparaciones y Despensa Regional', icon: '🍲', order: 7 },
  drinks: { title: 'Bebidas e Infusiones', icon: '☕', order: 8 },
  processed: { title: 'Otros y Despensa General', icon: '🥫', order: 9 },
};

/**
 * Formatea gramos o mililitros a unidades de mercado legibles (g / kg / ml / L)
 */
export function formatMarketAmount(amount: number, unit: 'g' | 'ml'): string {
  const rounded = Math.round(amount);
  if (unit === 'g' && rounded >= 1000) {
    return `${(rounded / 1000).toFixed(2)} kg (${rounded} g)`;
  }
  if (unit === 'ml' && rounded >= 1000) {
    return `${(rounded / 1000).toFixed(2)} L (${rounded} ml)`;
  }
  return `${rounded} ${unit}`;
}

/**
 * Construye la lista de compras consolidada a partir del menú semanal activo
 */
export function buildSmartGroceryList(
  menu: WeeklyMenuProposal,
  daysCount: 3 | 5 | 7 = 7,
  catalog: Food[] = []
): SmartGroceryList {
  const foodMap = new Map<string, Food>(catalog.map((f) => [f.id, f]));
  const aggregated = new Map<
    string,
    {
      foodId: string;
      foodName: string;
      category: FoodCategory;
      totalAmount: number;
      unit: 'g' | 'ml';
      mealsCount: number;
      isRegional: boolean;
    }
  >();

  const selectedDays = menu.days.slice(0, daysCount);

  for (const day of selectedDays) {
    for (const meal of day.meals) {
      for (const item of meal.items) {
        const refFood = foodMap.get(item.foodId);
        const category: FoodCategory = refFood?.category ?? 'dishes';
        const isRegional = Boolean(
          refFood?.tags?.includes('cajamarca') || refFood?.tags?.includes('celendin')
        );

        const prev = aggregated.get(item.foodId);
        if (prev) {
          prev.totalAmount += item.amount;
          prev.mealsCount += 1;
        } else {
          aggregated.set(item.foodId, {
            foodId: item.foodId,
            foodName: item.foodName,
            category,
            totalAmount: item.amount,
            unit: item.unit,
            mealsCount: 1,
            isRegional,
          });
        }
      }
    }
  }

  const byAisle = new Map<string, GroceryItem[]>();
  for (const entry of aggregated.values()) {
    const key = AISLE_META[entry.category] ? entry.category : 'processed';
    const list = byAisle.get(key) ?? [];
    list.push({
      ...entry,
      totalAmount: Math.round(entry.totalAmount),
      displayAmount: formatMarketAmount(entry.totalAmount, entry.unit),
    });
    byAisle.set(key, list);
  }

  const aisles: GroceryAisle[] = Array.from(byAisle.entries())
    .sort((a, b) => (AISLE_META[a[0]]?.order ?? 99) - (AISLE_META[b[0]]?.order ?? 99))
    .map(([key, items]) => {
      const meta = AISLE_META[key] ?? AISLE_META.processed!;
      return {
        id: key,
        title: meta.title,
        icon: meta.icon,
        items: items.sort((x, y) => y.totalAmount - x.totalAmount),
      };
    });

  return {
    daysIncluded: selectedDays.length,
    totalItems: aggregated.size,
    aisles,
  };
}

/**
 * Genera texto limpio para copiar al portapapeles o enviar por WhatsApp
 */
export function formatGroceryListForShare(
  grocery: SmartGroceryList,
  checkedIds: Set<string> = new Set()
): string {
  const lines: string[] = [
    `🛒 LISTA DE COMPRAS FITNESS EVOLUTION (${grocery.daysIncluded} días)`,
    '━━━━━━━━━━━━━━━━━━━━━━',
  ];

  for (const aisle of grocery.aisles) {
    lines.push(`\n${aisle.icon} ${aisle.title.toUpperCase()}`);
    for (const item of aisle.items) {
      const mark = checkedIds.has(item.foodId) ? '✅' : '⬜';
      lines.push(`${mark} ${item.foodName}: ${item.displayAmount} (${item.mealsCount} comidas)`);
    }
  }

  return lines.join('\n');
}
