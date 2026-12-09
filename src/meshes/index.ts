import { MeshError, type MeshFormat, type MeshParseResult, reject } from './data.js';
import { decodeOBJ } from './obj.js';
import { decodeSTL } from './stl.js';
export {
  MeshError,
  snapshotMeshResources,
  type MeshData,
  type MeshFormat,
  type MeshResources,
  type MeshParseResult,
  type MeshDiagnostic,
} from './data.js';
export function parseMesh(bytes: Uint8Array, format: MeshFormat): MeshParseResult {
  try {
    if (!(bytes instanceof Uint8Array) || bytes.length > 16 * 1024 * 1024)
      reject('Mesh input must be bytes <=16MiB', 'MSH-E002');
    if (format !== 'obj' && format !== 'stl') reject('Supported mesh formats are OBJ and STL');
    const mesh =
      format === 'obj'
        ? decodeOBJ(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
        : decodeSTL(bytes);
    return { ok: true, mesh, diagnostics: [] };
  } catch (error) {
    return {
      ok: false,
      mesh: null,
      diagnostics: [
        {
          code: error instanceof MeshError ? error.code : 'MSH-E001',
          message: error instanceof Error ? error.message : String(error),
        },
      ],
    };
  }
}
