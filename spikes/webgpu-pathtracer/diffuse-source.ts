// Checked extension points keep one shared transport loop and the original default module.
export function oneBounceSource(original: string): string {
  let source = original;
  const replace = (from: string, to: string) => {
    if (source.split(from).length !== 2) throw Error(`Diffuse source hook changed: ${from}`);
    source = source.replace(from, to);
  };
  replace('var previousEvent=0u;', 'var previousEvent=0u; var seenDiffuse=false;');
  replace(
    'if (bounce+1u==state.options.x) { break; }',
    `if (bounce+1u==state.options.x || (seenDiffuse && surface.material==0u)) { break; }
    if (surface.material==0u) { seenDiffuse=true; }`,
  );
  return source;
}

export function diffuseSource(original: string, extension: string): string {
  let source = oneBounceSource(original);
  const replace = (from: string, to: string) => {
    if (source.split(from).length !== 2) throw Error(`Diffuse source hook changed: ${from}`);
    source = source.replace(from, to);
  };
  replace(
    'let hit=closest(origin,direction,limit);',
    `var hit:Hit;
      if (USE_DIFFUSE_PROXIES && seenDiffuse && previousEvent==0u) {
        let query=closestDiffuseProxy(origin,direction,limit,PROXY_ANGLE);
        if (query.node!=0xffffffffu) {
          radiance+=throughput*diffuseProxyRadiance(query,direction); break;
        }
        hit=query.hit;
      } else { hit=closest(origin,direction,limit); }`,
  );
  return `${source}\n${extension}`;
}
