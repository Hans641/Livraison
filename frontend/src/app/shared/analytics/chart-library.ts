let chartLibrary: Promise<typeof import('chart.js').Chart> | undefined;
export const loadChart = () => chartLibrary ??= import('chart.js').then(library => {
  library.Chart.register(library.BarController, library.BarElement, library.CategoryScale, library.LinearScale,
    library.DoughnutController, library.ArcElement, library.Tooltip);
  return library.Chart;
});

export function chartTooltip(token: (name: string) => string) {
  return {
    backgroundColor: token('--color-surface'),
    titleColor: token('--color-text-primary'),
    bodyColor: token('--color-text-primary'),
    borderColor: token('--color-border'),
    borderWidth: 1,
    padding: 10,
  };
}
