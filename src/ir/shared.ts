import { standaloneAnchor, withoutAnchors } from './anchors.js';
import type { Rule, SceneDef, Shape, ShapeItem } from './types.js';

const geometryCommands = new Set(['BALL', 'MESH', 'VERTEX', 'MOVETO', 'LINETO', 'NEWLINE']);
const profileCommands = new Set(['VERTEX', 'BEZIERTO', 'CLOSE', 'CAP', 'BEVEL']);

interface Dependency {
  name: string;
  profile: boolean;
  isolated?: boolean;
}

interface Proof {
  edges: Dependency[];
  capped: boolean;
  complete: boolean;
}

/** Check the bound definitions, including unused declarations and implicit profiles. */
export function validateShared(
  scene: SceneDef,
  reject: (index: number, message: string) => never,
  solidSources?: ReadonlySet<string>,
): void {
  if (!solidSources && !scene.rules.some((rule) => rule.shared)) return;
  const solids = new Set(scene.solidOperations?.map((s) => s.name));
  const operations = new Map(scene.profileOperations?.map((op) => [op.name, op.operands]));
  const rules = new Map<string, Rule>();
  const ambiguous = new Set(scene.selectors.map((selector) => selector.name));
  const surfaces = new Set(scene.settings.isosurfaces.map((iso) => iso.name));
  for (const rule of scene.rules) {
    if (rules.has(rule.name)) ambiguous.add(rule.name);
    rules.set(rule.name, rule);
  }
  const builtin = (item: ShapeItem | undefined) =>
    item?.kind === 'command' && !rules.has(item.name) && !surfaces.has(item.name)
      ? item.name.toUpperCase()
      : undefined;
  const geometry = new Map<string, Proof>();
  const profiles = new Map<string, Proof>();

  scene.rules.forEach((root, index) => {
    if (solidSources ? !solidSources.has(root.name) : !root.shared) return;
    function invalid(name: string, reason: string): never {
      return reject(
        index,
        `${solidSources ? 'Solid source' : 'Shared rule'} "${root.name}" cannot use "${name}": ${reason}`,
      );
    }

    function inspect({ name, profile }: Dependency): Proof {
      const operands = profile ? operations.get(name) : undefined;
      if (operands)
        return {
          edges: operands.map((name) => ({ name, profile: true })),
          capped: false,
          complete: false,
        };
      const rule = rules.get(name);
      if (!rule) return invalid(name, 'missing definition');
      if (
        ambiguous.has(name) ||
        rule.weight !== 1 ||
        rule.fps !== null ||
        rule.cyclic ||
        rule.splineTimes ||
        rule.iterators.length ||
        rule.animationMode === 'dynamic'
      )
        invalid(name, 'expected one deterministic, untimed definition');
      const proof: Proof = { edges: [], capped: false, complete: false };
      const shapes: Shape[] = [rule.body];
      for (const { items: all } of shapes) {
        const items = withoutAnchors(all);
        let i = -1;
        let lineEnd = -1;
        let isolated = false;
        // Validate every argument, but count only structural items for caps.
        for (const item of all) {
          if (item.kind !== 'command' || !standaloneAnchor(item)) i++;
          if (item.kind === 'transform') {
            if (item.live) invalid(name, 'live transform');
            continue;
          }
          if (item.continuation) invalid(name, 'continuation');
          if (item.kind === 'repeat') {
            if (item.transforms.some((t) => t.live)) invalid(name, 'live repeat transform');
            shapes.push(item.body);
            continue;
          }
          if (solids.has(item.name)) invalid(name, 'solid invocation');
          if (item.sample) invalid(name, 'sampled call');
          for (const arg of item.body?.items ?? []) {
            if (
              arg.kind === 'transform'
                ? !arg.live
                : arg.kind === 'command' &&
                  arg.name === 'MATERIAL' &&
                  arg.material &&
                  !arg.body &&
                  !arg.sample &&
                  !arg.continuation
            )
              continue;
            invalid(name, 'expected constant transforms or material in command arguments');
          }
          if (standaloneAnchor(item)) continue;
          if (rules.has(item.name)) {
            proof.edges.push({ name: item.name, profile });
            continue;
          }
          const op = builtin(item);
          if (op === 'MATERIAL' && item.material) continue;
          if (!op || !(profile ? profileCommands : geometryCommands).has(op))
            invalid(name, `unsupported command or missing helper "${item.name}"`);
          if (op === 'CAP' || op === 'BEVEL') proof.capped = true;
          if (op !== 'LINETO') continue;
          const lineProfile = item.profile ?? scene.settings.linerule;
          if (lineProfile === null) continue;
          // Find the entire run once. Caps depend on the caller's path unless
          // this shape owns both ends and uses one profile throughout.
          if (i >= lineEnd) {
            lineEnd = i;
            let uniform = true;
            while (builtin(items[lineEnd]) === 'LINETO') {
              const line = items[lineEnd++];
              if (
                line?.kind === 'command' &&
                (line.profile ?? scene.settings.linerule) !== lineProfile
              )
                uniform = false;
            }
            isolated =
              uniform &&
              builtin(items[i - 1]) === 'MOVETO' &&
              builtin(items[lineEnd]) === 'NEWLINE';
          }
          proof.edges.push({ name: lineProfile, profile: true, isolated });
        }
      }
      return proof;
    }

    // Iterative postorder keeps deep rule chains off the JS call stack.
    // A profile helper can be legal in one context and illegal in another.
    const stack: Dependency[] = [{ name: root.name, profile: false }];
    while (stack.length) {
      const edge = stack.at(-1);
      if (!edge) break;
      const cache = edge.profile ? profiles : geometry;
      let proof = cache.get(edge.name);
      if (!proof) {
        proof = inspect(edge);
        cache.set(edge.name, proof);
      }
      const child = proof.edges.at(-1);
      if (!child) {
        proof.complete = true;
        stack.pop();
        continue;
      }
      const dependency = (child.profile ? profiles : geometry).get(child.name);
      if (!dependency) {
        stack.push(child);
        continue;
      }
      if (!dependency.complete) invalid(child.name, 'recursive dependency');
      if (!solidSources && dependency.capped && child.isolated === false)
        invalid(child.name, 'capped profile requires an isolated path');
      if (edge.profile && dependency.capped) proof.capped = true;
      proof.edges.pop();
    }
  });
}
