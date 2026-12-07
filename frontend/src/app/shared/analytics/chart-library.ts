let chartLibrary: Promise<typeof import('chart.js').Chart> | undefined;
export const loadChart = () => chartLibrary ??= import('chart.js').then(library => {
  library.Chart.register(library.BarController, library.BarElement, library.CategoryScale, library.LinearScale,
    library.DoughnutController, library.ArcElement, library.Tooltip);
  return library.Chart;
});
