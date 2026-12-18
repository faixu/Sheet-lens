import { useRef, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartConfig } from '../types/analysis';
import { downloadChartAsPng } from '../utils/exportUtils';

interface AnalysisChartProps {
  chartConfig: ChartConfig;
  rows: Record<string, unknown>[];
}

const CHART_COLORS = ['#4338CA', '#059669', '#D97706', '#475569', '#E11D48', '#0284C7'];

function formatAxisNumber(val: unknown): string {
  if (typeof val !== 'number') return String(val ?? '');
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (Math.abs(val) >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
  return val.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function AnalysisChart({ chartConfig, rows }: AnalysisChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [downloading, setDownloading] = useState(false);

  if (
    chartConfig.type === 'none' ||
    !rows.length ||
    !chartConfig.xKey ||
    !chartConfig.yKeys.length
  ) {
    return null;
  }

  // Ensure chart data has numeric yKeys where possible and cap huge categorical renders to 50 points
  const chartData = rows.slice(0, 50).map((row) => {
    const item: Record<string, unknown> = {
      [chartConfig.xKey]: row[chartConfig.xKey] ?? 'N/A',
    };
    for (const yk of chartConfig.yKeys) {
      const raw = row[yk];
      item[yk] = typeof raw === 'number' ? raw : Number(raw) || 0;
    }
    return item;
  });

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      await downloadChartAsPng(containerRef.current, chartConfig.title);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="border-t border-[#E2E8F0] pt-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h4 className="font-display text-sm font-semibold text-[#0F172A]">
          {chartConfig.title}
        </h4>
        <button
          type="button"
          disabled={downloading}
          onClick={handleDownloadPng}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-[#F8FAFC] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          Download PNG
        </button>
      </div>

      <div
        ref={containerRef}
        data-testid="analysis-chart-container"
        className="h-[300px] w-full rounded-lg border border-[#E2E8F0] bg-white p-3"
      >
        <ResponsiveContainer width="100%" height="100%">
          {chartConfig.type === 'bar' ? (
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey={chartConfig.xKey}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatAxisNumber}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#0F172A',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              {chartConfig.yKeys.map((yk, idx) => (
                <Bar
                  key={yk}
                  dataKey={yk}
                  fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                />
              ))}
            </BarChart>
          ) : chartConfig.type === 'line' ? (
            <LineChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey={chartConfig.xKey}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatAxisNumber}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              {chartConfig.yKeys.map((yk, idx) => (
                <Line
                  key={yk}
                  type="monotone"
                  dataKey={yk}
                  stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              ))}
            </LineChart>
          ) : chartConfig.type === 'area' ? (
            <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
              <CartesianGrid stroke="#E2E8F0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey={chartConfig.xKey}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatAxisNumber}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              {chartConfig.yKeys.map((yk, idx) => {
                const color = CHART_COLORS[idx % CHART_COLORS.length];
                return (
                  <Area
                    key={yk}
                    type="monotone"
                    dataKey={yk}
                    stroke={color}
                    fill={color}
                    fillOpacity={0.12}
                    strokeWidth={2}
                  />
                );
              })}
            </AreaChart>
          ) : (
            <PieChart>
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Pie
                data={chartData.slice(0, 10)}
                dataKey={chartConfig.yKeys[0]}
                nameKey={chartConfig.xKey}
                cx="50%"
                cy="50%"
                outerRadius={95}
                innerRadius={48}
                paddingAngle={2}
              >
                {chartData.slice(0, 10).map((_, idx) => (
                  <Cell
                    key={`slice-${idx}`}
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  />
                ))}
              </Pie>
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
