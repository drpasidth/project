import { toISO } from './lib/schedule.js';

// Empty project template (used when creating a new project)
export function blankProject({ name, start }) {
  const s = start || toISO(new Date());
  return {
    project: {
      name,
      client: '',
      consultant: '',
      manager: '',
      start: s,
      statusDate: s,
      thresholdPct: 10,
      delayTolerance: 5,
      recoveryDays: 7,
    },
    activities: [],
    progress: {},
    milestones: [],
    recoveries: [],
  };
}
