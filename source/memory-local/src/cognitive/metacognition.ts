function clamp01(value: number): number {
    if (!Number.isFinite(value))
        return 0;
    return Math.min(1, Math.max(0, value));
}
export interface MetacognitionSample {
    confidence: number;
    correct: boolean;
    source: string;
    at?: number;
}
export interface SourceCalibration {
    samples: number;
    accuracy: number;
    reliability: number;
}
export interface CalibrationReport {
    samples: number;
    accuracy: number;
    meanConfidence: number;
    brier: number;
    ece: number;
    sources: Record<string, SourceCalibration>;
}
export function calibrationReport(samples: readonly MetacognitionSample[], options: {
    bins?: number;
    smoothing?: number;
} = {}): CalibrationReport {
    const list = samples.filter((sample) => sample !== null && typeof sample === 'object');
    const total = list.length;
    if (total === 0)
        return { samples: 0, accuracy: 0, meanConfidence: 0, brier: 0, ece: 0, sources: {} };
    let correctCount = 0;
    let confidenceSum = 0;
    let brierSum = 0;
    for (const sample of list) {
        const confidence = clamp01(sample.confidence);
        const correct = sample.correct === true ? 1 : 0;
        correctCount += correct;
        confidenceSum += confidence;
        brierSum += (confidence - correct) ** 2;
    }
    const accuracy = correctCount / total;
    const meanConfidence = confidenceSum / total;
    const binCount = Math.max(2, Math.min(50, Math.floor(Number.isFinite(options.bins) ? (options.bins as number) : 10)));
    const bins: Array<{
        count: number;
        confidence: number;
        correct: number;
    }> = Array.from({ length: binCount }, () => ({ count: 0, confidence: 0, correct: 0 }));
    for (const sample of list) {
        const confidence = clamp01(sample.confidence);
        const index = Math.min(binCount - 1, Math.floor(confidence * binCount));
        const bin = bins[index]!;
        bin.count += 1;
        bin.confidence += confidence;
        bin.correct += sample.correct === true ? 1 : 0;
    }
    let ece = 0;
    for (const bin of bins) {
        if (bin.count === 0)
            continue;
        const binAccuracy = bin.correct / bin.count;
        const binConfidence = bin.confidence / bin.count;
        ece += (bin.count / total) * Math.abs(binAccuracy - binConfidence);
    }
    const smoothing = Math.max(0, Number.isFinite(options.smoothing) ? (options.smoothing as number) : 5);
    const prior = total > 0 ? accuracy : 0.5;
    const bySource = new Map<string, {
        samples: number;
        correct: number;
    }>();
    for (const sample of list) {
        const source = typeof sample.source === 'string' && sample.source.trim() !== '' ? sample.source.trim() : 'unknown';
        const entry = bySource.get(source) ?? { samples: 0, correct: 0 };
        entry.samples += 1;
        entry.correct += sample.correct === true ? 1 : 0;
        bySource.set(source, entry);
    }
    const sources: Record<string, SourceCalibration> = {};
    for (const [source, entry] of bySource) {
        sources[source] = {
            samples: entry.samples,
            accuracy: Number((entry.correct / Math.max(1, entry.samples)).toFixed(4)),
            reliability: Number(((entry.correct + smoothing * prior) / (entry.samples + smoothing)).toFixed(4)),
        };
    }
    return {
        samples: total,
        accuracy: Number(accuracy.toFixed(4)),
        meanConfidence: Number(meanConfidence.toFixed(4)),
        brier: Number((brierSum / total).toFixed(4)),
        ece: Number(ece.toFixed(4)),
        sources,
    };
}
export interface TuningObservation {
    healthScore?: number;
    conflictRate?: number;
    calibrationError?: number;
    qualityScore?: number;
}
export interface TuningOutcome {
    rollback: boolean;
    reasons: string[];
}
export function evaluateTuningOutcome(baseline: TuningObservation, current: TuningObservation, options: {
    healthDropTolerance?: number;
    conflictRiseTolerance?: number;
    calibrationRiseTolerance?: number;
    qualityDropTolerance?: number;
} = {}): TuningOutcome {
    const healthTolerance = Math.max(0, Number.isFinite(options.healthDropTolerance) ? (options.healthDropTolerance as number) : 0.05);
    const conflictTolerance = Math.max(0, Number.isFinite(options.conflictRiseTolerance) ? (options.conflictRiseTolerance as number) : 0.05);
    const calibrationTolerance = Math.max(0, Number.isFinite(options.calibrationRiseTolerance) ? (options.calibrationRiseTolerance as number) : 0.1);
    const qualityTolerance = Math.max(0, Number.isFinite(options.qualityDropTolerance) ? (options.qualityDropTolerance as number) : 0.03);
    const reasons: string[] = [];
    if (typeof baseline.healthScore === 'number' && typeof current.healthScore === 'number'
        && current.healthScore < baseline.healthScore - healthTolerance)
        reasons.push(`health_score_drop:${baseline.healthScore}->${current.healthScore}`);
    if (typeof baseline.conflictRate === 'number' && typeof current.conflictRate === 'number'
        && current.conflictRate > baseline.conflictRate + conflictTolerance)
        reasons.push(`conflict_rate_rise:${baseline.conflictRate}->${current.conflictRate}`);
    if (typeof baseline.calibrationError === 'number' && typeof current.calibrationError === 'number'
        && current.calibrationError > baseline.calibrationError + calibrationTolerance)
        reasons.push(`calibration_error_rise:${baseline.calibrationError}->${current.calibrationError}`);
    if (typeof baseline.qualityScore === 'number' && typeof current.qualityScore === 'number'
        && current.qualityScore < baseline.qualityScore - qualityTolerance)
        reasons.push(`retrieval_quality_drop:${baseline.qualityScore}->${current.qualityScore}`);
    return { rollback: reasons.length > 0, reasons };
}
