export interface PngCaptureSource {
  capturePixels(width: number, height: number): Promise<Uint8Array>;
}

export class ExportError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ExportError';
    this.code = code;
  }
}
