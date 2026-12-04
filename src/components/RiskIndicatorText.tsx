import { AlertTriangle, CheckCircle2, Clock, HelpCircle, ShieldAlert } from 'lucide-react';
import type { RiskLevel } from '../types/forensics';

export function RiskIndicatorText({
  level,
  score,
  showScore = false,
}: {
  level: RiskLevel;
  score?: number;
  showScore?: boolean;
}) {
  const config: Record<RiskLevel, { color: string; Icon: typeof CheckCircle2 }> = {
    'Low Risk': { color: 'text-emerald-700', Icon: CheckCircle2 },
    'Medium Risk': { color: 'text-amber-700', Icon: AlertTriangle },
    'High Risk': { color: 'text-red-700', Icon: ShieldAlert },
    Inconclusive: { color: 'text-slate-600', Icon: HelpCircle },
    Pending: { color: 'text-blue-700', Icon: Clock },
  };

  const { color, Icon } = config[level] || config.Inconclusive;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{level}</span>
      {showScore && typeof score === 'number' && level !== 'Pending' && level !== 'Inconclusive' && (
        <span className="font-mono tabular-nums text-slate-500 font-normal">({score}/100)</span>
      )}
    </span>
  );
}
