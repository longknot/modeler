export type BvhStrategy = 'median' | 'sah';
export const DEFAULT_BVH_STRATEGY: BvhStrategy = 'sah';
export function bvhStrategyFromQuery(query: URLSearchParams): BvhStrategy {
  const strategy = query.get('bvh') ?? DEFAULT_BVH_STRATEGY;
  if (strategy !== 'median' && strategy !== 'sah') throw Error('BVH builder must be median or sah');
  return strategy;
}
