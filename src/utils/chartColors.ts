// Paleta de colores consistente para todas las gráficas
export const CHART_COLORS = [
  "#00bdd6", // Cyan
  "#ff4281", // Pink
  "#7c4dff", // Purple
  "#ffc105", // Orange
  "#4caf50", // Green
  "#2196f3", // Blue
  "#e91e63", // Deep Pink
  "#ffec3d", // Yellow
  "#00bcd4", // Teal
  "#9c27b0", // Purple variant
  "#8bc34a", // Light Green
  "#ff5722", // Deep Orange
  "#3f51b5", // Indigo
  "#009688", // Teal dark
  "#ff9800", // Amber
  "#673ab7", // Deep Purple
  "#03a9f4", // Light Blue
  "#cddc39", // Lime
  "#f44336", // Red
  "#00e676", // Green accent
  "#ea80fc", // Purple accent
  "#64ffda", // Teal accent
  "#ffd740", // Amber accent
  "#536dfe", // Indigo accent
  "#ff6e40", // Deep Orange accent
  "#69f0ae", // Green light accent
  "#b388ff", // Purple light accent
  "#18ffff", // Cyan accent
  "#ffff00", // Yellow bright
  "#795548", // Brown
];

// Función para obtener un color por índice
export const getChartColor = (index: number): string => {
  return CHART_COLORS[index % CHART_COLORS.length];
};

// Función para generar colores para un array de datos
export const generateColorsForData = <T>(
  data: T[],
  existingColors?: Record<string, string>,
  keyExtractor?: (item: T) => string,
): Record<string, string> => {
  const colors: Record<string, string> = { ...existingColors };
  let colorIndex = Object.keys(colors).length;

  data.forEach((item, index) => {
    const key = keyExtractor ? keyExtractor(item) : index.toString();
    if (!colors[key]) {
      colors[key] = getChartColor(colorIndex);
      colorIndex++;
    }
  });

  return colors;
};

// Función para asignar colores a datos con propiedades de nombre
export const assignColorsToNamedData = <T extends { name: string }>(
  data: T[],
): (T & { color: string })[] => {
  return data.map((item, index) => ({
    ...item,
    color: getChartColor(index),
  }));
};
