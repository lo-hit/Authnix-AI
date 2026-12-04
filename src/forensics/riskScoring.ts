import type { ForensicIndicator, RiskLevel } from '../types/forensics';

export interface RiskAssessmentOutput {
  riskScore: number;
  riskLevel: RiskLevel;
  evidenceSufficiency: 'sufficient' | 'limited' | 'insufficient';
  summaryExplanation: string;
}

export interface RiskThresholdConfig {
  lowMax: number;    // 0 - 29: Low Risk
  mediumMax: number; // 30 - 59: Medium Risk
  // 60 - 100: High Risk
}

export const DEFAULT_RISK_THRESHOLDS: RiskThresholdConfig = {
  lowMax: 29,
  mediumMax: 59,
};

/**
 * Computes a transparent, weighted tampering-risk score (0-100) from real forensic indicators.
 * Never fabricates scores when insufficient evidence is present.
 */
export function computeRiskAssessment(
  indicators: ForensicIndicator[],
  hasValidVisualOrStructuralEvidence: boolean,
  thresholds: RiskThresholdConfig = DEFAULT_RISK_THRESHOLDS
): RiskAssessmentOutput {
  const activeIndicators = indicators.filter((ind) => ind.status !== 'unavailable');

  if (!hasValidVisualOrStructuralEvidence || activeIndicators.length === 0) {
    return {
      riskScore: 0,
      riskLevel: 'Inconclusive',
      evidenceSufficiency: 'insufficient',
      summaryExplanation:
        'Insufficient forensic evidence was extracted to produce a reliable tampering score. Inspect document resolution or formatting.',
    };
  }

  let weightedSum = 0;
  let totalWeight = 0;
  let maxSingleScore = 0;
  let suspiciousCount = 0;

  for (const ind of activeIndicators) {
    const clampedScore = Math.max(0, Math.min(100, ind.score));
    const effectiveWeight = Math.max(0.05, ind.weight);
    weightedSum += clampedScore * effectiveWeight;
    totalWeight += effectiveWeight;
    if (clampedScore > maxSingleScore) {
      maxSingleScore = clampedScore;
    }
    if (ind.status === 'suspicious' || ind.status === 'elevated') {
      suspiciousCount += 1;
    }
  }

  const baseWeightedAvg = totalWeight > 0 ? weightedSum / totalWeight : 0;
  // Combine weighted average with peak anomaly spike so strong localized tampering isn't diluted
  const combinedRaw = baseWeightedAvg * 0.65 + maxSingleScore * 0.35;
  const riskScore = Math.max(0, Math.min(100, Math.round(combinedRaw)));

  const evidenceSufficiency: 'sufficient' | 'limited' | 'insufficient' =
    activeIndicators.length >= 3 ? 'sufficient' : 'limited';

  let riskLevel: RiskLevel;
  if (riskScore <= thresholds.lowMax) {
    riskLevel = 'Low Risk';
  } else if (riskScore <= thresholds.mediumMax) {
    riskLevel = 'Medium Risk';
  } else {
    riskLevel = 'High Risk';
  }

  const summaryExplanation =
    suspiciousCount === 0
      ? `No strong tampering anomalies were detected across ${activeIndicators.length} active forensic checks (Score ${riskScore}/100).`
      : `${suspiciousCount} of ${activeIndicators.length} active forensic indicators flagged anomalies contributing to a ${riskLevel} assessment (${riskScore}/100).`;

  return {
    riskScore,
    riskLevel,
    evidenceSufficiency,
    summaryExplanation,
  };
}
