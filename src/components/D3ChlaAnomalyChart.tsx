import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as d3 from 'd3';
import { DailyIndicator, Language } from '../types/hab';
import { getTranslation } from '../translations/i18n';
import { Activity, Info } from 'lucide-react';

interface D3ChlaAnomalyChartProps {
  indicators: DailyIndicator[];
  currentDate: string;
  lang: Language;
}

interface ProcessedPoint {
  dateStr: string;
  dateObj: Date;
  dailyZScore: number | null;
  rolling3DayZScore: number | null;
  chlaMedian: number | null;
  validPixelPct: number;
  isCurrent: boolean;
}

export const D3ChlaAnomalyChart: React.FC<D3ChlaAnomalyChartProps> = ({
  indicators,
  currentDate,
  lang,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [tooltipData, setTooltipData] = useState<{
    point: ProcessedPoint;
    x: number;
    y: number;
  } | null>(null);

  const t = getTranslation(lang);

  // Compute 30-day window and 3-day rolling anomaly
  const processedData: ProcessedPoint[] = useMemo(() => {
    if (!indicators || indicators.length === 0) return [];

    // Take past 30 days relative to full series or end
    const last30 = indicators.slice(-30);

    return last30.map((item, idx) => {
      // Look back up to 2 prior days within the indicators array
      const fullIdx = indicators.findIndex((d) => d.date === item.date);
      const windowItems = [
        fullIdx >= 2 ? indicators[fullIdx - 2] : null,
        fullIdx >= 1 ? indicators[fullIdx - 1] : null,
        item,
      ].filter((d): d is DailyIndicator => d !== null && d.chlaZScore !== null);

      let rollingAvg: number | null = null;
      if (windowItems.length > 0) {
        const sum = windowItems.reduce((acc, curr) => acc + (curr.chlaZScore ?? 0), 0);
        rollingAvg = Number((sum / windowItems.length).toFixed(2));
      }

      return {
        dateStr: item.date,
        dateObj: new Date(item.date + 'T00:00:00'),
        dailyZScore: item.chlaZScore,
        rolling3DayZScore: rollingAvg,
        chlaMedian: item.chlaMedian,
        validPixelPct: item.validPixelPct,
        isCurrent: item.date === currentDate,
      };
    });
  }, [indicators, currentDate]);

  // Current active rolling value
  const currentPoint = useMemo(() => {
    return (
      processedData.find((d) => d.dateStr === currentDate) ||
      processedData[processedData.length - 1] ||
      null
    );
  }, [processedData, currentDate]);

  // Render D3 chart
  useEffect(() => {
    if (!svgRef.current || !containerRef.current || processedData.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const containerWidth = containerRef.current.clientWidth || 360;
    const height = 180;
    const margin = { top: 22, right: 38, bottom: 24, left: 34 };
    const innerWidth = containerWidth - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    svg.attr('viewBox', `0 0 ${containerWidth} ${height}`);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Scales
    const xExtent = d3.extent(processedData, (d) => d.dateObj) as [Date, Date];
    const xScale = d3.scaleTime().domain(xExtent).range([0, innerWidth]);

    // Determine Y extent including threshold levels
    const allZValues = processedData
      .flatMap((d) => [d.dailyZScore, d.rolling3DayZScore])
      .filter((v): v is number => v !== null && !isNaN(v));

    const minZ = Math.min(-1.0, d3.min(allZValues) ?? -1.0);
    const maxZ = Math.max(3.0, (d3.max(allZValues) ?? 2.5) + 0.5);

    const yScale = d3.scaleLinear().domain([minZ, maxZ]).range([innerHeight, 0]).nice();

    // Gradients
    const defs = svg.append('defs');

    // Area fill gradient
    const areaGradient = defs
      .append('linearGradient')
      .attr('id', 'd3-anomaly-area-gradient')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');

    areaGradient
      .append('stop')
      .attr('offset', '0%')
      .attr('stop-color', '#f43f5e')
      .attr('stop-opacity', 0.5);

    areaGradient
      .append('stop')
      .attr('offset', '40%')
      .attr('stop-color', '#fbbf24')
      .attr('stop-opacity', 0.3);

    areaGradient
      .append('stop')
      .attr('offset', '75%')
      .attr('stop-color', '#10b981')
      .attr('stop-opacity', 0.2);

    areaGradient
      .append('stop')
      .attr('offset', '100%')
      .attr('stop-color', '#3b82f6')
      .attr('stop-opacity', 0.05);

    // Grid lines (horizontal)
    const yTicks = yScale.ticks(5);
    g.append('g')
      .attr('class', 'grid')
      .selectAll('line')
      .data(yTicks)
      .enter()
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', '#1e293b')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '2,2');

    // Threshold Reference Lines
    const thresholds = [
      { val: 0.0, color: '#64748b', dash: '3,3', label: '0.0 Base' },
      { val: 1.0, color: '#eab308', dash: '4,3', label: '+1.0 Watch' },
      { val: 1.8, color: '#f97316', dash: '4,3', label: '+1.8 Warn' },
      { val: 2.5, color: '#f43f5e', dash: '4,3', label: '+2.5 High' },
    ];

    thresholds.forEach((t) => {
      if (t.val >= minZ && t.val <= maxZ) {
        const yPos = yScale(t.val);
        g.append('line')
          .attr('x1', 0)
          .attr('x2', innerWidth)
          .attr('y1', yPos)
          .attr('y2', yPos)
          .attr('stroke', t.color)
          .attr('stroke-width', t.val === 0 ? 1.2 : 1)
          .attr('stroke-dasharray', t.dash)
          .attr('opacity', 0.85);

        // Right-side reference label
        g.append('text')
          .attr('x', innerWidth + 4)
          .attr('y', yPos + 3)
          .attr('fill', t.color)
          .attr('font-size', '9px')
          .attr('font-family', 'ui-monospace, monospace')
          .attr('font-weight', '600')
          .text(t.label);
      }
    });

    // Area under 3-day rolling curve
    const validRollingPoints = processedData.filter(
      (d) => d.rolling3DayZScore !== null
    );

    if (validRollingPoints.length > 1) {
      const areaGen = d3
        .area<ProcessedPoint>()
        .x((d) => xScale(d.dateObj))
        .y0(yScale(0))
        .y1((d) => yScale(d.rolling3DayZScore ?? 0))
        .curve(d3.curveMonotoneX);

      g.append('path')
        .datum(validRollingPoints)
        .attr('fill', 'url(#d3-anomaly-area-gradient)')
        .attr('d', areaGen);
    }

    // Daily observation anomaly points and connecting subtle line
    const validDailyPoints = processedData.filter((d) => d.dailyZScore !== null);

    if (validDailyPoints.length > 1) {
      const dailyLineGen = d3
        .line<ProcessedPoint>()
        .x((d) => xScale(d.dateObj))
        .y((d) => yScale(d.dailyZScore ?? 0))
        .curve(d3.curveLinear);

      g.append('path')
        .datum(validDailyPoints)
        .attr('fill', 'none')
        .attr('stroke', '#475569')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '2,3')
        .attr('opacity', 0.6)
        .attr('d', dailyLineGen);
    }

    // Draw daily observation dots
    g.selectAll('.daily-dot')
      .data(validDailyPoints)
      .enter()
      .append('circle')
      .attr('class', 'daily-dot')
      .attr('cx', (d) => xScale(d.dateObj))
      .attr('cy', (d) => yScale(d.dailyZScore ?? 0))
      .attr('r', 2)
      .attr('fill', '#64748b')
      .attr('opacity', 0.7);

    // 3-Day Rolling Anomaly Line (Primary prominent curve)
    if (validRollingPoints.length > 1) {
      const rollingLineGen = d3
        .line<ProcessedPoint>()
        .x((d) => xScale(d.dateObj))
        .y((d) => yScale(d.rolling3DayZScore ?? 0))
        .curve(d3.curveMonotoneX);

      // Glow shadow
      g.append('path')
        .datum(validRollingPoints)
        .attr('fill', 'none')
        .attr('stroke', '#06b6d4')
        .attr('stroke-width', 4)
        .attr('opacity', 0.25)
        .attr('d', rollingLineGen);

      // Core line
      g.append('path')
        .datum(validRollingPoints)
        .attr('fill', 'none')
        .attr('stroke', '#22d3ee')
        .attr('stroke-width', 2.2)
        .attr('d', rollingLineGen);
    }

    // Current Date Marker: Vertical Line and Glowing Indicator
    const currentDatum = processedData.find((d) => d.dateStr === currentDate);
    if (currentDatum && currentDatum.rolling3DayZScore !== null) {
      const curX = xScale(currentDatum.dateObj);
      const curY = yScale(currentDatum.rolling3DayZScore);

      // Vertical guide
      g.append('line')
        .attr('x1', curX)
        .attr('x2', curX)
        .attr('y1', 0)
        .attr('y2', innerHeight)
        .attr('stroke', '#38bdf8')
        .attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '3,3')
        .attr('opacity', 0.9);

      // Active pulse ring
      g.append('circle')
        .attr('cx', curX)
        .attr('cy', curY)
        .attr('r', 6)
        .attr('fill', 'none')
        .attr('stroke', '#38bdf8')
        .attr('stroke-width', 2)
        .attr('opacity', 0.85);

      // Active dot center
      g.append('circle')
        .attr('cx', curX)
        .attr('cy', curY)
        .attr('r', 3.5)
        .attr('fill', '#ffffff');
    }

    // X Axis
    const xAxis = d3
      .axisBottom(xScale)
      .ticks(5)
      .tickFormat((d) => d3.timeFormat('%b %d')(d as Date))
      .tickSize(4);

    const xAxisGroup = g
      .append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis);

    xAxisGroup.select('.domain').attr('stroke', '#334155');
    xAxisGroup.selectAll('text').attr('fill', '#94a3b8').attr('font-size', '9px');
    xAxisGroup.selectAll('line').attr('stroke', '#334155');

    // Y Axis (Left)
    const yAxis = d3
      .axisLeft(yScale)
      .ticks(4)
      .tickFormat((d) => `${Number(d) > 0 ? '+' : ''}${d} SD`)
      .tickSize(4);

    const yAxisGroup = g.append('g').call(yAxis);
    yAxisGroup.select('.domain').attr('stroke', '#334155');
    yAxisGroup.selectAll('text').attr('fill', '#94a3b8').attr('font-size', '9px');
    yAxisGroup.selectAll('line').attr('stroke', '#334155');

    // Interactive Hover Overlay for mouse/touch inspection
    const bisectDate = d3.bisector<ProcessedPoint, Date>((d) => d.dateObj).center;

    const hoverRect = g
      .append('rect')
      .attr('width', innerWidth)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .attr('cursor', 'crosshair');

    hoverRect
      .on('mousemove', function (event: MouseEvent) {
        const [mx] = d3.pointer(event);
        const xDate = xScale.invert(mx);
        const idx = bisectDate(processedData, xDate);
        const point = processedData[idx];

        if (point) {
          const px = xScale(point.dateObj) + margin.left;
          const py =
            point.rolling3DayZScore !== null
              ? yScale(point.rolling3DayZScore) + margin.top
              : innerHeight / 2;

          setTooltipData({ point, x: px, y: py });
        }
      })
      .on('mouseleave', function () {
        setTooltipData(null);
      });
  }, [processedData, currentDate]);

  // Status helper for rolling anomaly value
  const getZScoreBadge = (z: number | null) => {
    if (z === null) return { color: 'text-slate-400 bg-slate-800', text: 'N/A' };
    if (z >= 2.5) return { color: 'text-rose-400 bg-rose-950/80 border-rose-700', text: 'High Risk Anomaly' };
    if (z >= 1.8) return { color: 'text-orange-400 bg-orange-950/80 border-orange-700', text: 'Warning Anomaly' };
    if (z >= 1.0) return { color: 'text-yellow-400 bg-yellow-950/80 border-yellow-700', text: 'Watch Anomaly' };
    if (z >= 0) return { color: 'text-emerald-400 bg-emerald-950/80 border-emerald-700', text: 'Normal Baseline' };
    return { color: 'text-blue-400 bg-blue-950/80 border-blue-700', text: 'Below Baseline' };
  };

  const currentBadge = getZScoreBadge(currentPoint?.rolling3DayZScore ?? null);

  return (
    <div
      ref={containerRef}
      className="bg-slate-950/70 p-3 rounded-xl border border-slate-800/90 space-y-2 relative"
    >
      {/* Chart Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5 font-bold text-xs text-cyan-300">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            <span>{t.charts.d3RollingTitle}</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {t.charts.d3RollingSubtitle}
          </p>
        </div>

        {/* Current Active Value Pill */}
        <div className="text-right shrink-0">
          <div className="font-mono text-sm font-bold text-cyan-300">
            {currentPoint?.rolling3DayZScore !== null && currentPoint?.rolling3DayZScore !== undefined
              ? `${currentPoint.rolling3DayZScore > 0 ? '+' : ''}${currentPoint.rolling3DayZScore} SD`
              : 'N/A'}
          </div>
          <span
            className={`inline-block px-1.5 py-0.2 text-[9px] font-semibold rounded border ${currentBadge.color}`}
          >
            {currentBadge.text}
          </span>
        </div>
      </div>

      {/* D3 SVG Chart Container */}
      <div className="relative w-full overflow-hidden">
        <svg ref={svgRef} className="w-full h-auto block select-none" />

        {/* Hover Floating Tooltip */}
        {tooltipData && (
          <div
            className="absolute z-20 pointer-events-none bg-slate-900/95 border border-slate-700 p-2 rounded-lg text-xs shadow-2xl backdrop-blur-md"
            style={{
              left: `${Math.min(tooltipData.x + 10, (containerRef.current?.clientWidth || 360) - 150)}px`,
              top: `${Math.max(10, tooltipData.y - 45)}px`,
            }}
          >
            <div className="font-mono font-bold text-slate-200 border-b border-slate-800 pb-0.5 mb-1 text-[11px]">
              {tooltipData.point.dateStr}
            </div>
            <div className="space-y-0.5 text-[10px]">
              <div className="flex justify-between gap-3 text-cyan-300 font-semibold">
                <span>{t.charts.rolling3DayLabel}:</span>
                <span className="font-mono">
                  {tooltipData.point.rolling3DayZScore !== null
                    ? `${tooltipData.point.rolling3DayZScore > 0 ? '+' : ''}${tooltipData.point.rolling3DayZScore} SD`
                    : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between gap-3 text-slate-400">
                <span>{t.charts.dailyAnomalyLabel}:</span>
                <span className="font-mono text-slate-200">
                  {tooltipData.point.dailyZScore !== null
                    ? `${tooltipData.point.dailyZScore > 0 ? '+' : ''}${tooltipData.point.dailyZScore} SD`
                    : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between gap-3 text-slate-400">
                <span>Chlorophyll:</span>
                <span className="font-mono text-emerald-400">
                  {tooltipData.point.chlaMedian !== null
                    ? `${tooltipData.point.chlaMedian} mg/m³`
                    : 'N/A'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Legend & Guidance Note */}
      <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-3 h-0.5 bg-cyan-400 rounded-full inline-block" />
            <span className="text-slate-300">{t.charts.rolling3DayLabel}</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 inline-block" />
            <span>{t.charts.dailyAnomalyLabel}</span>
          </span>
        </div>
        <span className="text-slate-500 font-mono">D3.js Vector Engine</span>
      </div>
    </div>
  );
};
