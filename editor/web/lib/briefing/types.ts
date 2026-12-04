/** T-851 — tolerant schema for T-849 morning briefings (`morning_briefing_v1`). */

export type BriefingCellExtreme = {
  cellKey: string | null;
  skillPct: number | null;
};

export type BriefingYesterdayBlock = {
  status: string;
  date: string;
  available: boolean;
  message?: string;
  trafficLight?: string | null;
  zonalAsOfPct?: number | null;
  zonalMeanSkillPct?: number | null;
  national?: {
    maeModelMw: number | null;
    maeDaMw: number | null;
    skillPct: number | null;
    nHours: number | null;
  };
  topCells: BriefingCellExtreme[];
  flopCells: BriefingCellExtreme[];
};

export type BriefingTodayBlock = {
  status: string;
  date: string;
  available: boolean;
  message?: string;
  causalOk?: boolean | null;
  sanityFires?: number | null;
  p50Gwh?: number | null;
  peakHourUtc?: number | null;
  peakP50Mw?: number | null;
  peakP10Mw?: number | null;
  peakP90Mw?: number | null;
  peakBandMw?: number | null;
  daGwh?: number | null;
  deltaVsDaPct?: number | null;
  receipt?: {
    action: string | null;
    daFallbackHours: number | null;
    nDegradedHours: number | null;
  } | null;
};

export type MorningBriefing = {
  schemaVersion: string | null;
  targetDate: string;
  generatedAtUtc: string | null;
  ampel: {
    trafficLight: string | null;
    line: string | null;
  };
  gestern: BriefingYesterdayBlock;
  heute: BriefingTodayBlock;
  pendingBlocks: number | null;
};

export type BriefingListEntry = {
  date: string;
  trafficLight: string | null;
  ampelLine: string | null;
  pendingBlocks: number | null;
};

export type BriefingDataSource = "pipeline" | "fixtures";
