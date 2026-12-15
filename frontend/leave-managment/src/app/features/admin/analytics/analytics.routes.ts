import { Routes } from '@angular/router';
import {
  BarController,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';
import { provideCharts } from 'ng2-charts';

export const ANALYTICS_ROUTES: Routes = [
  {
    path: '',
    title: 'Company Analytics',
    data: {
      description: 'Understand absence patterns and workforce trends.',
    },
    providers: [
      provideCharts({
        registerables: [
          BarController,
          BarElement,
          CategoryScale,
          Filler,
          Legend,
          LineController,
          LineElement,
          LinearScale,
          PointElement,
          Tooltip,
        ],
        defaults: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: true },
            tooltip: { enabled: true },
          },
        },
      }),
    ],
    loadComponent: () => import('./analytics').then((module) => module.AdminAnalytics),
  },
];
