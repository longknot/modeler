# Preparation benchmark

Node v24.24.0 on Intel(R) Core(TM) i7-8750H CPU @ 2.20GHz, linux 6.18.40.1-microsoft-standard-WSL2. 2 warm-up builds followed by 10 measurements per variant and model.

All stage times are in milliseconds. Retained sampling is in microseconds per update. Each timing is an independent median. The range in brackets gives the third and eighth ordered values of ten. Wins count rounds with a shorter total than the stock build.

Change is the median of ten within-round ratios to stock, expressed as a percentage. Negative values mean less elapsed time. This pairing limits the influence of drift across rounds.

See [method and interpretation](README.md), [raw samples](timings.json) and [numeric comparison](checks.json). A dagger marks a rejected result on that workload.

## Recursive tree

49,149 commands, 16,383 triangles, 1 bone slot including identity.

| Variant | Prepare | Evaluate | Plan + mesh | Total [range] | Change | Wins | Sample [range] | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0.004 | 355.81 | 96.53 | 451.36 [427.11–456.67] | — | — | — | — |
| step | 0.027 | 351.13 | 96.49 | 449.95 [419.12–453.13] | -0.5% | 6 | — | — |
| A | 0.034 | 346.74 | 90.15 | 435.92 [400.58–446.80] | -3.4% | 8 | — | — |
| B | 0.049 | 304.39 | 88.14 | 393.47 [380.74–410.39] | -9.8% | 9 | — | — |
| C | 0.059 | 297.31 | 92.33 | 389.93 [375.73–394.13] | -13.3% | 10 | — | — |

| Variant | Rotations prepared | Axis-angle calls during evaluation | Transform dispatches | Changed stream numbers | Changed buffer numbers | Changed pose numbers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0 | 98298 | 245745 | — | — | — |
| step | 0 | 98298 | 245745 | 0 | 0 | 0 |
| A | 6 | 0 | 245745 | 0 | 0 | 0 |
| B | 6 | 0 | 180213 | 251946 | 0 | 0 |
| C | 6 | 0 | 81915 | 292032 | 0 | 0 |

## Knots, 4,000 steps

4,001 commands, 40,010 triangles, 1 bone slot including identity.

| Variant | Prepare | Evaluate | Plan + mesh | Total [range] | Change | Wins | Sample [range] | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0.005 | 133.31 | 116.87 | 251.76 [240.81–255.30] | — | — | — | — |
| step | 0.024 | 134.37 | 112.83 | 245.41 [233.83–258.36] | 0.8% | 4 | — | — |
| A | 0.036 | 134.71 | 116.28 | 252.03 [230.54–264.02] | 1.2% | 4 | — | — |
| B | 0.039 | 134.81 | 115.77 | 250.61 [236.89–256.23] | 0.6% | 4 | — | — |
| C | 0.071 | 135.02 | 116.12 | 251.69 [237.83–260.71] | 1.6% | 3 | — | — |

| Variant | Rotations prepared | Axis-angle calls during evaluation | Transform dispatches | Changed stream numbers | Changed buffer numbers | Changed pose numbers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0 | 12010 | 16042 | — | — | — |
| step | 0 | 12010 | 16042 | 0 | 0 | 0 |
| A | 5 | 0 | 16042 | 0 | 0 | 0 |
| B | 5 | 0 | 16042 | 0 | 0 | 0 |
| C | 5 | 0 | 16030 | 0 | 0 | 0 |

## Knots, 2,000 steps

2,001 commands, 20,010 triangles, 1 bone slot including identity.

| Variant | Prepare | Evaluate | Plan + mesh | Total [range] | Change | Wins | Sample [range] | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0.004 | 80.48 | 63.78 | 146.54 [134.42–154.71] | — | — | — | — |
| step | 0.033 | 79.88 | 61.25 | 141.76 [134.34–157.56] | -0.2% | 6 | — | — |
| A | 0.040 | 79.10 | 60.77 | 138.35 [135.34–158.05] | 0.7% | 4 | — | — |
| B | 0.043 | 79.60 | 62.71 | 143.45 [128.59–154.16] | -2.3% | 7 | — | — |
| C | 0.076 | 86.21 | 63.86 | 150.97 [132.13–154.54] | 0.8% | 3 | — | — |

| Variant | Rotations prepared | Axis-angle calls during evaluation | Transform dispatches | Changed stream numbers | Changed buffer numbers | Changed pose numbers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0 | 6010 | 8042 | — | — | — |
| step | 0 | 6010 | 8042 | 0 | 0 | 0 |
| A | 5 | 0 | 8042 | 0 | 0 | 0 |
| B | 5 | 0 | 8042 | 0 | 0 | 0 |
| C | 5 | 0 | 8030 | 0 | 0 | 0 |

## Kustvind

3,974 commands, 91,988 triangles, 86 bone slots including identity.

| Variant | Prepare | Evaluate | Plan + mesh | Total [range] | Change | Wins | Sample [range] | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0.005 | 155.46 | 854.35 | 1013.49 [943.34–1554.93] | — | — | 2223.57 [1913.13–3637.92] | — |
| step | 0.521 | 193.41 | 1024.16 | 1194.77 [988.52–1555.50] | 0.8% | 5 | 2459.44 [1915.67–2992.72] | -0.8% |
| A | 0.727 | 185.29 | 953.94 | 1139.75 [993.31–1502.07] | 10.6% | 4 | 2173.80 [1989.69–2707.82] | -10.7% |
| B | 0.629 | 148.22 | 944.92 | 1088.16 [1033.96–1537.84] | 5.4% | 4 | 2125.11 [1990.51–3367.50] | -3.2% |
| C † | 1.08 | 152.45 | 944.57 | 1098.06 [1039.43–1943.60] | 10.9% | 0 | 1865.48 [1720.98–2807.27] | -11.8% |

| Variant | Rotations prepared | Axis-angle calls during evaluation | Transform dispatches | Changed stream numbers | Changed buffer numbers | Changed pose numbers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0 | 6461 | 33968 | — | — | — |
| step | 0 | 6461 | 33968 | 0 | 0 | 0 |
| A | 118 | 0 | 33968 | 0 | 0 | 0 |
| B | 118 | 0 | 33962 | 0 | 0 | 0 |
| C | 118 | 0 | 25947 | 2912 | 430 | 16 |

## Live vehicle

5 commands, 4,800 triangles, 6 bone slots including identity.

| Variant | Prepare | Evaluate | Plan + mesh | Total [range] | Change | Wins | Sample [range] | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0.005 | 1.41 | 24.25 | 25.81 [21.55–30.50] | — | — | 517.72 [495.74–627.24] | — |
| step | 0.058 | 1.76 | 22.73 | 24.20 [20.57–35.41] | -1.5% | 5 | 587.38 [512.62–647.89] | 8.3% |
| A | 0.074 | 1.28 | 25.17 | 26.44 [18.73–29.64] | -0.9% | 5 | 587.18 [520.45–644.38] | 3.7% |
| B | 0.104 | 1.86 | 26.19 | 28.16 [20.87–39.49] | 0.9% | 4 | 528.42 [439.10–721.80] | -10.4% |
| C | 0.107 | 1.14 | 21.31 | 22.66 [20.42–28.66] | -9.3% | 6 | 312.05 [281.62–409.50] | -40.4% |

| Variant | Rotations prepared | Axis-angle calls during evaluation | Transform dispatches | Changed stream numbers | Changed buffer numbers | Changed pose numbers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0 | 91 | 170 | — | — | — |
| step | 0 | 91 | 170 | 0 | 0 | 0 |
| A | 5 | 9 | 170 | 0 | 0 | 0 |
| B | 5 | 9 | 141 | 0 | 0 | 266 |
| C | 5 | 9 | 78 | 0 | 0 | 456 |

## Field Oak

170,478 commands, 408,870 triangles, 1 bone slot including identity.

| Variant | Prepare | Evaluate | Plan + mesh | Total [range] | Change | Wins | Sample [range] | Change |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0.005 | 2181.85 | 1383.52 | 3591.75 [3319.28–3666.81] | — | — | — | — |
| step | 0.201 | 2246.31 | 1443.14 | 3689.66 [3412.87–3898.11] | 2.7% | 4 | — | — |
| A | 0.428 | 2233.19 | 1395.00 | 3615.06 [3575.81–3837.27] | 1.2% | 4 | — | — |
| B | 0.458 | 2154.26 | 1452.50 | 3663.11 [3384.80–4097.64] | 2.1% | 4 | — | — |
| C | 0.641 | 2139.80 | 1417.79 | 3674.79 [3390.00–3864.60] | 0.2% | 5 | — | — |

| Variant | Rotations prepared | Axis-angle calls during evaluation | Transform dispatches | Changed stream numbers | Changed buffer numbers | Changed pose numbers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| stock | 0 | 263264 | 974611 | — | — | — |
| step | 0 | 263264 | 974611 | 0 | 0 | 0 |
| A | 252 | 0 | 974611 | 0 | 0 | 0 |
| B | 252 | 0 | 924935 | 2051560 | 4950 | 0 |
| C | 252 | 0 | 460921 | 2153662 | 7112 | 0 |

