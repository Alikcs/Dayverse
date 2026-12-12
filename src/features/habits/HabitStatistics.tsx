import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../../app/AppContext';
import { useDay } from '../../app/DayContext';
import { getHabitStats, type StatPeriod } from '../../domain/habits';
import { shiftDate } from '../../domain/calendar';
import { calendarHabits as copy } from '../../shared/i18n/calendarHabits';
import { Card } from '../../shared/ui/Card';
import { formatLocalDate } from '../calendar/dateFormat';

export function HabitStatistics() {
  const { state } = useApp();
  const { selectedDate, today } = useDay();
  const [period, setPeriod] = useState<StatPeriod>('week');
  const [tableOpen, setTableOpen] = useState(false);
  const reports = state.data.habits.map((habit) =>
    getHabitStats(habit, state.data.habitChecks, period, selectedDate, today),
  );
  const totals = reports.reduce(
    (sum, report) => ({
      scheduled: sum.scheduled + report.scheduled,
      completed: sum.completed + report.completed,
    }),
    { scheduled: 0, completed: 0 },
  );
  const percentage = totals.scheduled
    ? Math.round((totals.completed / totals.scheduled) * 1000) / 10
    : null;
  const points = new Map<
    string,
    { key: string; label: string; scheduled: number; completed: number }
  >();
  for (const report of reports)
    for (const point of report.series) {
      const previous = points.get(point.key);
      points.set(point.key, {
        key: point.key,
        label: formatLocalDate(
          point.key.length === 7 ? `${point.key}-01` : point.key,
          point.key.length === 7 ? { month: 'short' } : { day: 'numeric', month: 'short' },
        ),
        scheduled: (previous?.scheduled ?? 0) + point.scheduled,
        completed: (previous?.completed ?? 0) + point.completed,
      });
    }
  const data = [...points.values()].sort((a, b) => a.key.localeCompare(b.key));
  const first = reports[0];
  const range = first
    ? `${formatLocalDate(first.periodStart)} — ${formatLocalDate(shiftDate(first.periodEndExclusive, -1))}`
    : '';
  return (
    <Card className="habit-stats" aria-label={copy.habits.stats}>
      <div className="habit-stats-heading">
        <div>
          <h2>{copy.habits.stats}</h2>
          <p>{range || copy.habits.statsHint}</p>
        </div>
        <div className="period-tabs" role="group" aria-label={copy.habits.period}>
          {(['week', 'month', 'year'] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
            >
              {copy.habits.periods[value]}
            </button>
          ))}
        </div>
      </div>
      <dl className="habit-stats-metrics">
        <div className="habit-stat">
          <dt>{copy.habits.opportunities}</dt>
          <dd>{totals.scheduled}</dd>
        </div>
        <div className="habit-stat">
          <dt>{copy.habits.done}</dt>
          <dd>{totals.completed}</dd>
        </div>
        <div className="habit-stat habit-stat--accent">
          <dt>{copy.habits.percentage}</dt>
          <dd>
            {percentage === null
              ? '—'
              : `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(percentage)}%`}
          </dd>
        </div>
      </dl>
      {totals.scheduled ? (
        <>
          <div className="habit-chart" role="img" aria-label={copy.habits.chart}>
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <BarChart data={data} margin={{ top: 5, right: 5, bottom: 0, left: -25 }}>
                <CartesianGrid stroke="var(--color-border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: 'var(--color-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={20}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: 'var(--color-text-muted)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--color-surface)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 12,
                    color: 'var(--color-text)',
                  }}
                  cursor={{ fill: 'var(--color-surface-soft)' }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="scheduled"
                  name={copy.habits.opportunities}
                  fill="var(--color-control-border)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="completed"
                  name={copy.habits.done}
                  fill="var(--color-accent)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <button
            className="text-link stats-table-toggle"
            type="button"
            aria-expanded={tableOpen}
            onClick={() => setTableOpen((previous) => !previous)}
          >
            {tableOpen ? copy.habits.hideTable : copy.habits.table}
          </button>
          {tableOpen && (
            <div className="stats-table-wrap">
              <table className="stats-table">
                <caption>{copy.habits.tableCaption}</caption>
                <thead>
                  <tr>
                    <th scope="col">{copy.habits.chartPeriod}</th>
                    <th scope="col">{copy.habits.opportunities}</th>
                    <th scope="col">{copy.habits.done}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((point) => (
                    <tr key={point.key}>
                      <th scope="row">{point.label}</th>
                      <td>{point.scheduled}</td>
                      <td>{point.completed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <p className="record-form__hint">{copy.habits.noStats}</p>
      )}
      <p className="record-form__hint stats-footnote">{copy.habits.statsHint}</p>
    </Card>
  );
}
