export interface Scheduler {
  now(): number;
  request(callback: (timestamp: number) => void): number;
  cancel(handle: number): void;
}

export interface Timeline {
  play(): void;
  pause(): void;
  seek(t: number): void;
  readonly playing: boolean;
  readonly time: number;
}

export interface TimelineDeps {
  readonly scheduler: Scheduler;
  readonly duration: number;
  readonly onTick?: (t: number) => void;
  readonly onProgress?: (current: number, total: number) => void;
}

export class TimelineError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'TimelineError';
    this.code = code;
  }
}
