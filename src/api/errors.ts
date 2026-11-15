export class ModelerError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ModelerError';
    this.code = code;
  }
}
