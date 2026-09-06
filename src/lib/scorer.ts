import {
  averageCorrelation,
  blobToAudioBuffer,
  computeRMS,
  detectSilenceRatios,
  fetchAudioBuffer,
  findPeakPositions,
  resample,
} from './audio'

export interface PronunciationScores {
  accuracy: number
  fluency: number
  stress: number
  overall: number
}

export async function scorePronunciation(
  userBlob: Blob,
  standardAudioUrl?: string,
): Promise<{ scores: PronunciationScores; waveformPeaks: number[] }> {
  let standardBuffer: AudioBuffer | null = null
  if (standardAudioUrl) {
    try {
      standardBuffer = await fetchAudioBuffer(standardAudioUrl)
    } catch {
      standardBuffer = null
    }
  }

  const userBuffer = await blobToAudioBuffer(userBlob)
  const userRms = computeRMS(userBuffer, 1024)
  const userWaveform = resample(userRms, 100)

  const userDuration = userBuffer.duration
  const standardDuration = standardBuffer?.duration ?? userDuration
  const durationRatio = standardDuration > 0 ? userDuration / standardDuration : 1
  const durationScore = Math.max(0, 1 - Math.abs(durationRatio - 1))

  const silenceRatio = detectSilenceRatios(userRms, 0.02)
  const fluencyScore = Math.max(0, 1 - silenceRatio * 2)

  let accuracyScore = 0.5 + durationScore * 0.5
  let stressScore = 0.5

  if (standardBuffer) {
    const standardRms = computeRMS(standardBuffer, 1024)
    const minLen = Math.min(userRms.length, standardRms.length)
    if (minLen > 10) {
      const userSample = resample(userRms.slice(0, minLen), 100)
      const standardSample = resample(standardRms.slice(0, minLen), 100)
      const correlation = averageCorrelation(userSample, standardSample)
      accuracyScore = (correlation + 1) / 2

      const userPeaks = findPeakPositions(userSample)
      const standardPeaks = findPeakPositions(standardSample)
      const matchedPeaks = userPeaks.filter((p) =>
        standardPeaks.some((sp) => Math.abs(sp - p) <= 5),
      ).length
      const totalPeaks = Math.max(userPeaks.length, standardPeaks.length, 1)
      stressScore = Math.min(1, matchedPeaks / Math.max(1, totalPeaks * 0.5))
    }
  }

  const scores: PronunciationScores = {
    accuracy: Math.round(clampScore(accuracyScore) * 100),
    fluency: Math.round(clampScore(fluencyScore) * 100),
    stress: Math.round(clampScore(stressScore) * 100),
    overall: 0,
  }

  scores.overall = Math.round(scores.accuracy * 0.4 + scores.fluency * 0.35 + scores.stress * 0.25)

  return {
    scores,
    waveformPeaks: userWaveform.map((v) => Math.min(1, v)),
  }
}

function clampScore(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function starsFromScore(score: number): number {
  return Math.min(5, Math.max(1, Math.round(score / 20)))
}
