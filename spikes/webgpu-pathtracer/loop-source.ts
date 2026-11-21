// Private spike experiment. Keep the original source available for paired runs.
export type LoopMode = 'original' | 'bounded';

export function loopModeFromQuery(query: URLSearchParams): LoopMode {
  const mode = query.get('loops') ?? 'original';
  if (mode !== 'original' && mode !== 'bounded')
    throw new Error('Traversal loops must be original or bounded');
  return mode;
}

export function loopSource(source: string, mode: LoopMode): string {
  if (mode === 'original') return source;
  let counter = 0;
  const loop = () => {
    const name = `spikeTraversalStep${counter++}`;
    return `for (var ${name} = 0u; ${name} < 0xffffffffu; ${name}++) {`;
  };
  // All valid trees/candidate streams terminate far below this literal bound.
  // Retain the while guard inside the loop, including on every continue.
  return source.replace(
    /^([\t ]*)(loop \{|while \(index<arrayLength\(&nodes\)\) \{)/gm,
    (_match, indent: string, statement: string) =>
      `${indent}${loop()}${statement.startsWith('while') ? `\n${indent}  if (index>=arrayLength(&nodes)) { break; }` : ''}`,
  );
}
