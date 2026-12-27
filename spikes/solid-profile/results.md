# Solid compilation profile

test/fixtures/models/solid-flange.mdg · v24.24.0 · linux · x64 · Intel(R) Core(TM) i7-8750H CPU @ 2.20GHz

GLB SHA-256 8e50b3aab35abc63996a7e88fdb701268c7bf5974a23ffe1b9126b525d4a9d93

| Mode | Elapsed per run (ms) | Mean (ms) | Mean process CPU (ms) |
| --- | --- | --- | --- |
| plain | 15507.9, 15887.3, 14915.2 | 15436.8 | 15973.9 |
| stages | 27663.6, 17578.9, 14808.3, 15958.7, 16985.2, 15041.5 | 18006.0 | 18606.7 |
| cpu | 13871.2, 13998.2 | 13934.7 | 14986.7 |

## Mean stage times

Boundary includes pair tests. All times in milliseconds.

| Stage | Output faces | Total | Share | Boundary | Pair tests | Pairs | Outside boundary |
| --- | --- | --- | --- | --- | --- | --- | --- |
| RECESSES / prepareSolid | 360 | 234.4 | 1.30% | 188.4 | 157.4 | 3532 | 46.0 |
| BLANK / prepareSolid | 188 | 117.9 | 0.65% | 109.8 | 96.7 | 4146 | 8.1 |
| TOOLS / prepareSolid | 356 | 172.3 | 0.96% | 139.8 | 114.0 | 3410 | 32.5 |
| DRILLED / combineSolids | 1248 | 3277.5 | 18.20% | 2219.6 | 2116.6 | 42168 | 1057.9 |
| FLANGE / combineSolids | 2998 | 11013.3 | 61.16% | 8275.5 | 7938.3 | 90926 | 2737.8 |
| draw / solidBuffers | 2978 | 3126.4 | 17.36% | 2740.0 | 2494.6 | 90716 | 386.4 |

Outside measured stages 64.2 ms.

## Operation details

DRILLED 4180 cross-operand candidates, 516 nonempty noncoplanar intersections.

| Stage | Timer | Calls | Mean total ms |
| --- | --- | --- | --- |
| DRILLED | planEdgeSplits | 2 | 36.9 |
| DRILLED | subdivide | 544 | 502.3 |
| DRILLED | winding | 2608 | 247.4 |

FLANGE 5618 cross-operand candidates, 963 nonempty noncoplanar intersections.

| Stage | Timer | Calls | Mean total ms |
| --- | --- | --- | --- |
| FLANGE | planEdgeSplits | 2 | 104.4 |
| FLANGE | subdivide | 1608 | 999.7 |
| FLANGE | winding | 5460 | 1020.9 |

| Stage | Timer | Calls | Mean total ms |
| --- | --- | --- | --- |
| draw | contracted | 1 | 4.2 |

## Geometry entering validation

| Stage | Vertices | Triangles | Weight bits (median / p95 / max) |
| --- | --- | --- | --- |
| RECESSES | 192 | 360 | 164 / 215 / 216 |
| BLANK | 96 | 188 | 56 / 56 / 105 |
| TOOLS | 192 | 356 | 163 / 212 / 214 |
| DRILLED | 612 | 1248 | 209 / 362 / 369 |
| FLANGE | 1487 | 2998 | 262 / 581 / 779 |
| draw | 1477 | 2978 | 26 / 31 / 81 |

## Same-boundary checks

Horizontal pairs lie on a common plane parallel to XY. Coplanar here groups the other common planes. The suffix counts shared indexed vertices. Values show pairs per compilation and mean milliseconds.

| Contact | RECESSES | BLANK | TOOLS | DRILLED | FLANGE | draw | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| coplanar-0 | 0 / 0.0 | 0 / 0.0 | 0 / 0.0 | 55 / 9.2 | 52 / 14.3 | 3 / 0.2 | 110 / 23.6 |
| coplanar-1 | 0 / 0.0 | 0 / 0.0 | 0 / 0.0 | 415 / 51.9 | 1611 / 348.1 | 36 / 2.0 | 2062 / 402.0 |
| coplanar-2 | 96 / 8.7 | 48 / 1.7 | 96 / 7.4 | 468 / 41.9 | 1247 / 187.4 | 111 / 4.6 | 2066 / 251.7 |
| horizontal-0 | 0 / 0.0 | 0 / 0.0 | 0 / 0.0 | 7746 / 727.5 | 17688 / 2948.7 | 17692 / 935.0 | 43126 / 4611.2 |
| horizontal-1 | 936 / 88.7 | 1980 / 76.4 | 852 / 57.2 | 9532 / 614.1 | 19170 / 2201.8 | 19017 / 821.8 | 51487 / 3860.1 |
| horizontal-2 | 156 / 11.1 | 90 / 2.8 | 150 / 9.4 | 648 / 35.1 | 1523 / 137.6 | 1513 / 50.0 | 4080 / 245.9 |
| separate-0 | 736 / 12.6 | 1152 / 6.7 | 740 / 10.4 | 17806 / 546.3 | 32984 / 1668.2 | 33202 / 466.4 | 86620 / 2710.7 |
| touch-1 | 1320 / 29.8 | 732 / 7.7 | 1284 / 24.2 | 4742 / 77.7 | 14924 / 385.8 | 16299 / 180.8 | 39301 / 705.9 |
| touch-2 | 288 / 6.5 | 144 / 1.4 | 288 / 5.4 | 756 / 12.9 | 1727 / 46.5 | 2843 / 33.8 | 6046 / 106.5 |

| Included work | Mean ms | Share of stage run |
| --- | --- | --- |
| All boundary checks | 13673.1 | 75.94% |
| All pair tests | 12917.6 | 71.74% |
| Horizontal coplanar pairs | 8717.2 | 48.41% |

## Time per instrumented run (ms)

| Total | RECESSES | BLANK | TOOLS | DRILLED | FLANGE | draw | Boundary | Pair tests | Horizontal pairs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 27663.6 | 213.6 | 105.6 | 150.2 | 3472.8 | 16598.9 | 7016.1 | 22427.3 | 21154.3 | 13833.7 |
| 17578.9 | 365.3 | 189.4 | 278.4 | 4017.2 | 10558.7 | 2109.4 | 12622.1 | 11913.2 | 8085.9 |
| 14808.3 | 177.6 | 87.7 | 128.7 | 2950.6 | 9220.7 | 2206.3 | 11157.9 | 10564.7 | 7209.0 |
| 15958.7 | 213.9 | 103.4 | 147.2 | 2941.8 | 9839.5 | 2627.8 | 12007.7 | 11305.6 | 7578.5 |
| 16985.2 | 258.3 | 133.5 | 195.6 | 3308.4 | 10620.8 | 2417.4 | 12598.6 | 11929.1 | 8349.1 |
| 15041.5 | 177.5 | 87.7 | 133.6 | 2974.3 | 9241.4 | 2381.4 | 11225.2 | 10638.9 | 7247.0 |

## V8 CPU samples

24496 samples weighted by elapsed interval. Inclusive values overlap. Inlining can omit caller frames, so use the timers for stage totals.

| Function and module | Self | Inclusive |
| --- | --- | --- |
| offset exact.ts | 43.91% | 43.91% |
| dot exact.ts | 14.50% | 14.50% |
| cross exact.ts | 11.30% | 11.30% |
| checkPair boundary.ts | 9.05% | 68.93% |
| rounded rational.ts | 2.47% | 2.47% |
| (anonymous) exact.ts | 2.34% | 17.99% |
| gcd rational.ts | 1.83% | 1.83% |
| (anonymous) spatial.ts | 1.39% | 2.43% |
| separated exact.ts | 1.23% | 1.26% |
| (garbage collector)  | 1.20% | 1.20% |
| side exact.ts | 1.12% | 48.75% |
| meet exact.ts | 1.00% | 24.37% |
| section exact.ts | 0.96% | 14.85% |
| inside exact.ts | 0.74% | 6.23% |
| (anonymous) boolean.ts | 0.56% | 81.41% |
| post node:inspector | 0.47% | 0.47% |
| set filename  | 0.46% | 0.46% |
| subdivide subdivision.ts | 0.46% | 8.73% |
| __name exact.ts | 0.34% | 0.61% |
| boundary boundary.ts | 0.31% | 36.74% |
| winding boolean.ts | 0.12% | 7.56% |
| audit buffers.ts | 0.11% | 11.81% |
| prepareSolid boolean.ts | 0.00% | 2.86% |
| combineSolids boolean.ts | 0.00% | 81.17% |
| solidBuffers buffers.ts | 0.00% | 13.76% |

| Sampled path under checkPair | Share of all samples by time |
| --- | --- |
| meet | 21.04% |
| side | 26.58% |
| Other or inlined | 9.12% |
| covers | 12.18% |
