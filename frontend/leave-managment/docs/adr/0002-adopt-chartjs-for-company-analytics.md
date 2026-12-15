# 0002. Adopt Chart.js for Company Analytics

- **Date:** 2026-12-15
- **Status:** Accepted
- **Scope:** Frontend

## Context

Company Analytics requires stacked area, horizontal bar, and grouped column charts. The Angular application has no existing charting library, and chart configuration must remain type-safe and usable in standalone components.

## Decision

Use Chart.js through `ng2-charts`. Register only the line/bar controllers, required scales and elements, filler, legend, and tooltip in the lazily loaded Analytics route providers. Set responsive, flexible-aspect, legend, and tooltip defaults there. Standalone chart components import `BaseChartDirective` directly and configure chart-specific stacking or orientation in their own options.

## Alternatives Considered

- **Build charts with SVG and Tailwind:** Rejected because it would require maintaining chart layout, scales, legends, and tooltips in application code.
- **Adopt another charting package:** Rejected because Chart.js and its Angular adapter support all V1 chart types with Angular 22-compatible peer dependencies.

## Consequences

- **Positive:** A single established library supports the required chart forms, dynamic datasets, legends, tooltips, and responsive rendering.
- **Negative / Trade-offs:** Chart.js adds weight to the lazily loaded Analytics route chunk.
