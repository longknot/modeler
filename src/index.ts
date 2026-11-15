export {
  createModeler,
  ModelerError,
  type CompileResult,
  type Diagnostic,
  type ModelerOptions,
  type ModelerView,
  type ModuleResolver,
  type ParamMetadata,
  type ParamValue,
  type Params,
  type ShaderSources,
} from './api/index.js';
export { ExportError } from './export/index.js';
export { RenderError } from './render/index.js';

export const VERSION = '0.1.0';
