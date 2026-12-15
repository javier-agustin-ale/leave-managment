import { HttpErrorResponse } from '@angular/common/http';
import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import type { ChartData, ChartOptions } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { finalize } from 'rxjs';
import type { CompanyAnalyticsResponse, LeaveType } from '../../../core/models/models';
import { CompanyAnalyticsService } from '../../../core/services/company-analytics.service';

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FULL_MONTH_LABELS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const CATEGORY_COLORS = [
  { border: '#3b82f6', fill: 'rgba(59, 130, 246, 0.62)' },
  { border: '#fb923c', fill: 'rgba(251, 146, 60, 0.72)' },
  { border: '#4bbf8b', fill: 'rgba(75, 191, 139, 0.72)' },
  { border: '#a78bfa', fill: 'rgba(167, 139, 250, 0.72)' },
  { border: '#14b8a6', fill: 'rgba(20, 184, 166, 0.72)' },
  { border: '#f472b6', fill: 'rgba(244, 114, 182, 0.72)' },
];

function wrapCategoryLabel(label: string, maxLength = 14): string | string[] {
  const lines: string[] = [];
  let currentLine = '';

  for (const word of label.split(' ')) {
    if (word.length > maxLength) {
      if (currentLine) {
        lines.push(currentLine);
        currentLine = '';
      }
      for (let index = 0; index < word.length; index += maxLength) {
        lines.push(word.slice(index, index + maxLength));
      }
      continue;
    }

    if (currentLine && currentLine.length + word.length + 1 > maxLength) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = currentLine ? `${currentLine} ${word}` : word;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines.length > 1 ? lines : label;
}

@Component({
  selector: 'app-admin-analytics',
  imports: [BaseChartDirective, DecimalPipe],
  templateUrl: './analytics.html',
})
export class AdminAnalytics {
  private readonly analyticsService = inject(CompanyAnalyticsService);
  private readonly refreshToken = signal(0);

  protected readonly currentUtcYear = new Date().getUTCFullYear();
  protected readonly selectedYear = signal(this.currentUtcYear);
  protected readonly analytics = signal<CompanyAnalyticsResponse | null>(null);
  protected readonly isLoading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly commonCategoryShare = computed(() => {
    const report = this.analytics();
    const category = report?.kpis.mostCommonAbsenceCategory;
    return category
      ? (report?.absenceByCategory.find((item) => item.leaveType === category)?.percentageOfTotal ??
          0)
      : null;
  });
  protected readonly yearOverYearTrend = computed(() => {
    const report = this.analytics();
    if (!report) {
      return null;
    }

    const comparableMonths = report.yearComparison.filter(
      (month) => month.selectedPeriodIncluded && month.previousPeriodIncluded,
    );
    const previousTotal = comparableMonths.reduce(
      (total, month) => total + month.previousYearEmployeeDays,
      0,
    );
    if (previousTotal === 0) {
      return null;
    }

    const selectedTotal = comparableMonths.reduce(
      (total, month) => total + month.selectedYearEmployeeDays,
      0,
    );
    const change = ((selectedTotal - previousTotal) / previousTotal) * 100;

    return {
      amount: Math.abs(change),
      direction: change < 0 ? 'lower' : change > 0 ? 'higher' : 'unchanged',
    } as const;
  });
  protected readonly monthlyTrendData = computed<ChartData<'line'>>(() => {
    const report = this.analytics();
    return {
      labels: FULL_MONTH_LABELS,
      datasets: (report?.categories ?? []).map((category, index) => {
        const color = CATEGORY_COLORS[index % CATEGORY_COLORS.length];
        return {
          label: this.leaveTypeLabel(category),
          data: (report?.monthlyAbsenceTrends ?? []).map(
            (month) => month.employeeDaysByLeaveType[category] ?? 0,
          ),
          borderColor: color.border,
          backgroundColor: color.fill,
          borderWidth: 1.5,
          fill: true,
          tension: 0.35,
          pointRadius: 0,
          pointHoverRadius: 4,
          stack: 'absence',
        };
      }),
    };
  });
  protected readonly monthlyTrendOptions: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'bottom',
        labels: { usePointStyle: true, boxWidth: 7, padding: 14 },
      },
      tooltip: {
        enabled: true,
        mode: 'index',
        intersect: false,
        callbacks: {
          title: (items) => items[0]?.label ?? '',
          label: (context) =>
            `${context.dataset.label}: ${(context.parsed.y ?? 0).toFixed(1)} employee-days`,
          footer: (items) => {
            const dataIndex = items[0]?.dataIndex;
            const month = this.analytics()?.monthlyAbsenceTrends.find(
              (entry) => entry.month === (dataIndex ?? -1) + 1,
            );
            if (!month) {
              return '';
            }

            const total = Object.values(month.employeeDaysByLeaveType).reduce(
              (sum, days) => sum + days,
              0,
            );
            return `Total absence days: ${total.toFixed(1)}`;
          },
        },
      },
    },
    scales: {
      x: { stacked: true, grid: { display: false } },
      y: {
        stacked: true,
        beginAtZero: true,
        title: { display: true, text: 'Approved employee-days' },
        ticks: { precision: 0 },
        grid: { color: '#e2e8f0' },
      },
    },
  };
  protected readonly sortedCategoryTotals = computed(() => {
    const report = this.analytics();
    if (!report) {
      return [];
    }

    const categoryOrder = new Map(report.categories.map((category, index) => [category, index]));
    return [...report.absenceByCategory].sort(
      (left, right) =>
        right.employeeDays - left.employeeDays ||
        (categoryOrder.get(left.leaveType) ?? 0) - (categoryOrder.get(right.leaveType) ?? 0),
    );
  });
  protected readonly categoryChartHeight = computed(() => {
    const categories = this.sortedCategoryTotals();
    const requiredHeight = categories.reduce((height, category) => {
      const axisLabel = wrapCategoryLabel(this.leaveTypeLabel(category.leaveType));
      const lineCount = Array.isArray(axisLabel) ? axisLabel.length : 1;
      return height + Math.max(32, lineCount * 16 + 12);
    }, 40);
    return Math.max(224, requiredHeight);
  });
  protected readonly categoryBarData = computed<ChartData<'bar'>>(() => {
    const report = this.analytics();
    const totals = this.sortedCategoryTotals();
    return {
      labels: totals.map((item) => wrapCategoryLabel(this.leaveTypeLabel(item.leaveType))),
      datasets: [
        {
          label: 'Approved employee-days',
          data: totals.map((item) => item.employeeDays),
          backgroundColor: totals.map((item) => {
            const categoryIndex = report?.categories.indexOf(item.leaveType) ?? 0;
            return CATEGORY_COLORS[categoryIndex % CATEGORY_COLORS.length].border;
          }),
          borderRadius: 5,
          maxBarThickness: 18,
        },
      ],
    };
  });
  protected readonly categoryBarOptions: ChartOptions<'bar'> = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          title: (items) => {
            const category = this.sortedCategoryTotals()[items[0]?.dataIndex ?? -1];
            return category ? this.leaveTypeLabel(category.leaveType) : '';
          },
          label: (context) => {
            const category = this.sortedCategoryTotals()[context.dataIndex];
            const percentage = category?.percentageOfTotal ?? 0;
            return `${(context.parsed.x ?? 0).toFixed(1)} employee-days (${percentage.toFixed(1)}%)`;
          },
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        ticks: { precision: 0 },
        title: { display: true, text: 'Approved employee-days' },
        grid: { color: '#e2e8f0' },
      },
      y: {
        grid: { display: false },
        ticks: { autoSkip: false, padding: 8, font: { size: 11 } },
      },
    },
  };
  protected readonly yearComparisonData = computed<ChartData<'bar'>>(() => {
    const report = this.analytics();
    const months = report?.yearComparison ?? [];
    return {
      labels: MONTH_LABELS,
      datasets: [
        {
          label: String(report?.previousYear ?? this.selectedYear() - 1),
          data: months.map((month) =>
            month.previousPeriodIncluded ? month.previousYearEmployeeDays : null,
          ),
          backgroundColor: '#94a3b8',
          borderColor: '#94a3b8',
          borderRadius: 4,
          maxBarThickness: 14,
          grouped: true,
        },
        {
          label: String(report?.year ?? this.selectedYear()),
          data: months.map((month) =>
            month.selectedPeriodIncluded ? month.selectedYearEmployeeDays : null,
          ),
          backgroundColor: '#5b3fe4',
          borderColor: '#5b3fe4',
          borderRadius: 4,
          maxBarThickness: 14,
          grouped: true,
        },
      ],
    };
  });
  protected readonly yearComparisonOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: { usePointStyle: true, boxWidth: 7, padding: 12 },
      },
      tooltip: {
        enabled: true,
        mode: 'index',
        intersect: false,
        callbacks: {
          title: (items) => items[0]?.label ?? '',
          label: (context) => `${context.dataset.label}: ${context.parsed.y ?? 0} employee-days`,
        },
      },
    },
    scales: {
      x: { stacked: false, grid: { display: false } },
      y: {
        stacked: false,
        beginAtZero: true,
        title: { display: true, text: 'Approved employee-days' },
        ticks: { precision: 0 },
        grid: { color: '#e2e8f0' },
      },
    },
  };

  private readonly analyticsEffect = effect((onCleanup) => {
    const year = this.selectedYear();
    this.refreshToken();
    this.analytics.set(null);
    this.loadError.set(null);
    this.isLoading.set(true);

    const subscription = this.analyticsService
      .getCompanyAnalytics(year)
      .pipe(finalize(() => this.isLoading.set(false)))
      .subscribe({
        next: (analytics) => this.analytics.set(analytics),
        error: (error: unknown) => this.loadError.set(this.getErrorMessage(error)),
      });

    onCleanup(() => subscription.unsubscribe());
  });

  protected previousReportingYear(): void {
    const year = this.selectedYear();
    if (year > 1) {
      this.selectedYear.set(year - 1);
    }
  }

  protected nextReportingYear(): void {
    const year = this.selectedYear();
    if (year < this.currentUtcYear) {
      this.selectedYear.set(year + 1);
    }
  }

  protected retry(): void {
    this.refreshToken.update((token) => token + 1);
  }

  protected leaveTypeLabel(type: LeaveType | null): string {
    if (!type) {
      return 'No approved absences';
    }

    return type
      .toLocaleLowerCase()
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message;
      if (typeof message === 'string') {
        return message;
      }
      if (Array.isArray(message) && message.every((item) => typeof item === 'string')) {
        return message.join(', ');
      }
      return error.status === 0
        ? 'Unable to reach the analytics service. Check your connection and try again.'
        : error.message;
    }

    return 'Unable to load company analytics. Please try again.';
  }
}
