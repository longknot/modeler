# Solid placement results

See [method and replay instructions](README.md). Each pair has 20 placements. Prepared and All four count placements. Attempts through Emitted count operations. The final three columns count exact identities.

| Pair | Prepared | Attempts | Build rejected | Retry calls | Recovered | Buffer rejected | Emitted | All four | Pass | Fail | Unavailable |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ball-ball | 20 | 80 | 4 | 34 | 30 | 10 | 66 | 14 | 57 | 0 | 3 |
| ball-box | 20 | 80 | 10 | 31 | 27 | 14 | 56 | 7 | 50 | 0 | 10 |
| cylinder-box | 20 | 80 | 6 | 6 | 1 | 5 | 69 | 12 | 54 | 0 | 6 |
| cylinder-cylinder | 20 | 80 | 1 | 3 | 2 | 7 | 72 | 16 | 59 | 0 | 1 |
| fork-box | 20 | 80 | 0 | 4 | 1 | 6 | 74 | 17 | 60 | 0 | 0 |
| Total | 100 | 400 | 21 | 78 | 61 | 42 | 337 | 66 | 280 | 0 | 20 |

## Conversion outcomes

Only operations that built an exact result reached this stage.

| Repair path | Accepted | Rejected |
| --- | --- | --- |
| No repair call | 276 | 25 |
| No eligible swap | 0 | 13 |
| New diagonals proposed | 61 | 4 |

## Diagnostics

Each rejection is counted once at the stage that reported it.

| ID | Count | Diagnostic |
| --- | --- | --- |
| D1 | 11 | GEO-E011 · Unsafe Float32 vertex collapse |
| D2 | 14 | GEO-E011 · Float32 edge link changed |
| D3 | 4 | GEO-E010 · Solid triangle limit |
| D4 | 11 | GEO-E011 · Collapsed or reversed Float32 triangle |
| D5 | 3 | GEO-E011 · Surface self-intersection |
| D6 | 1 | GEO-E011 · Coplanar overlap |
| D7 | 10 | GEO-E010 · Non-manifold solid vertex |
| D8 | 2 | GEO-E011 · Crossing coplanar faces |
| D9 | 7 | GEO-E010 · Open or non-manifold solid edge |

## Timings

Median / p95 in milliseconds, nearest rank, one serial run. Preparation includes both inputs. Each other column counts calls to that stage, including rejections. Volume measures the first read of each exact output.

| Pair | Prepare | Build | Volume | Buffer |
| --- | --- | --- | --- | --- |
| ball-ball | 197.64 / 278.43 | 359.75 / 788.33 | 46.33 / 141.24 | 160.78 / 307.66 |
| ball-box | 186.39 / 532.17 | 262.12 / 2296.37 | 25.4 / 215.32 | 97.44 / 600.85 |
| cylinder-box | 34.77 / 70.01 | 73.64 / 238.08 | 2.85 / 50.54 | 32.8 / 86.31 |
| cylinder-cylinder | 118 / 214.78 | 237.64 / 1867.36 | 10.15 / 201.04 | 68.17 / 429.16 |
| fork-box | 7.36 / 11.38 | 20.96 / 120.2 | 0.46 / 16.28 | 8.2 / 41.34 |

### Slowest exact construction calls

| Case | Operation | Build (ms) | Exact triangles or diagnostic |
| --- | --- | --- | --- |
| ball-box/turn | ab | 4856.26 | 386 |
| ball-box/turn | union | 4163.42 | 410 |
| cylinder-cylinder/rotate | intersection | 4145.06 | 716 |
| ball-box/diagonal | intersection | 2807.14 | 832 |
| cylinder-cylinder/tilt | ba | 2627.59 | 492 |

## Placement matrix

Numbers count emitted triangles. Zero is a valid empty result. Diagnostic IDs identify rejections. A suffix of `*` means a diagonal swap was proposed and `?` means the repair found no swap. An unsuffixed result never called repair. The checks are for union, A−B and B−A respectively. A dash means unavailable.

| Case | Transform B | A ∩ B | A ∪ B | A−B | B−A | Checks |
| --- | --- | --- | --- | --- | --- | --- |
| `ball-ball/centered` | identity | `960` | `960` | `0` | `0` | ✓ ✓ ✓ |
| `ball-ball/tiny` | `x .00000001` | `1044*` | `1172` | `D1` | `D1` | ✓ ✓ ✓ |
| `ball-ball/short` | `x .1` | `1116*` | `1276` | `1196*` | `1196*` | ✓ ✓ ✓ |
| `ball-ball/half` | `x .5` | `900*` | `1572*` | `1236*` | `1236*` | ✓ ✓ ✓ |
| `ball-ball/unit` | `x 1` | `D2` | `D2` | `D2` | `D1` | ✓ ✓ ✓ |
| `ball-ball/offset` | `x 1.5 y .1 z .2` | `356*` | `1956*` | `1156*` | `1156*` | ✓ ✓ ✓ |
| `ball-ball/rotate` | `rz 1` | `D3` | `D3` | `D3` | `D3` | — — — |
| `ball-ball/turn` | `x .35 rz 5` | `1120*` | `1604*` | `1376*` | `1348*` | ✓ ✓ ✓ |
| `ball-ball/compound` | `x .47 y .11 rz 17` | `1014*` | `1642*` | `1310*` | `1346*` | ✓ ✓ ✓ |
| `ball-ball/diagonal` | `x .5 y -.25 rz 45` | `D4*` | `1540*` | `D4*` | `1236*` | ✓ ✓ ✓ |
| `ball-ball/tilt` | `x .35 y .2 z -.1 rx 31 ry 13` | `1090*` | `1550*` | `1298*` | `1342*` | ✓ ✓ ✓ |
| `ball-ball/small` | `s .25` | `960` | `960` | `1920` | `0` | ✓ ✓ ✓ |
| `ball-ball/inset` | `x .25 y .125 z .0625 s .5` | `960` | `960` | `1920` | `0` | ✓ ✓ ✓ |
| `ball-ball/large` | `x .5 s 2` | `960` | `960` | `0` | `1920` | ✓ ✓ ✓ |
| `ball-ball/tiltedSmall` | `x .25 y .1 z .3 ry 23 s .65` | `1072*` | `1184*` | `1980*` | `276*` | ✓ ✓ ✓ |
| `ball-ball/cap` | `z 1.9999` | `D5?` | `1940` | `980` | `980` | ✓ ✓ ✓ |
| `ball-ball/overlap` | `x 1.99999999` | `D6?` | `1940` | `980` | `980` | ✓ ✓ ✓ |
| `ball-ball/touch` | `x 2` | `0` | `1920` | `960` | `960` | ✓ ✓ ✓ |
| `ball-ball/gap` | `x 2.00000001` | `0` | `1920` | `960` | `960` | ✓ ✓ ✓ |
| `ball-ball/apart` | `x 2.1` | `0` | `1920` | `960` | `960` | ✓ ✓ ✓ |
| `ball-box/centered` | identity | `960` | `24` | `0` | `D7` | ✓ ✓ — |
| `ball-box/tiny` | `x .00000001` | `974*` | `D4?` | `D8*` | `D7` | ✓ ✓ — |
| `ball-box/short` | `x .1` | `990*` | `134*` | `110*` | `D7` | ✓ ✓ — |
| `ball-box/half` | `x .5` | `D2` | `D2` | `D2` | `D7` | ✓ ✓ — |
| `ball-box/unit` | `x 1` | `D1` | `D1` | `D1` | `D7` | ✓ ✓ — |
| `ball-box/offset` | `x 1.5 y .1 z .2` | `D2` | `D2` | `D2` | `D1` | ✓ ✓ ✓ |
| `ball-box/rotate` | `rz 1` | `960` | `16` | `0` | `D7` | ✓ ✓ — |
| `ball-box/turn` | `x .35 rz 5` | `1026*` | `410*` | `386*` | `D7` | ✓ ✓ — |
| `ball-box/compound` | `x .47 y .11 rz 17` | `958*` | `470*` | `446*` | `D7` | ✓ ✓ — |
| `ball-box/diagonal` | `x .5 y -.25 rz 45` | `832*` | `636*` | `616*` | `D7` | ✓ ✓ — |
| `ball-box/tilt` | `x .35 y .2 z -.1 rx 31 ry 13` | `1002*` | `582*` | `558*` | `1026*` | ✓ ✓ ✓ |
| `ball-box/small` | `s .25` | `12` | `960` | `972` | `0` | ✓ ✓ ✓ |
| `ball-box/inset` | `x .25 y .125 z .0625 s .5` | `96*` | `1052*` | `1064*` | `84*` | ✓ ✓ ✓ |
| `ball-box/large` | `x .5 s 2` | `960` | `12` | `0` | `972` | ✓ ✓ ✓ |
| `ball-box/tiltedSmall` | `x .25 y .1 z .3 ry 23 s .65` | `330*` | `1054*` | `1050*` | `334*` | ✓ ✓ ✓ |
| `ball-box/cap` | `z 1.9999` | `14*` | `990` | `974*` | `30` | ✓ ✓ ✓ |
| `ball-box/overlap` | `x 1.99999999` | `D8?` | `990` | `974` | `30` | ✓ ✓ ✓ |
| `ball-box/touch` | `x 2` | `0` | `D7` | `960` | `14` | — ✓ ✓ |
| `ball-box/gap` | `x 2.00000001` | `0` | `D5?` | `960` | `12` | ✓ ✓ ✓ |
| `ball-box/apart` | `x 2.1` | `0` | `972` | `960` | `12` | ✓ ✓ ✓ |
| `cylinder-box/centered` | identity | `100` | `116` | `0` | `D9` | ✓ ✓ — |
| `cylinder-box/tiny` | `x .00000001` | `112` | `D4?` | `D4?` | `D9` | ✓ ✓ — |
| `cylinder-box/short` | `x .1` | `120` | `148` | `36` | `D9` | ✓ ✓ — |
| `cylinder-box/half` | `x .5` | `108` | `152` | `64` | `D9` | ✓ ✓ — |
| `cylinder-box/unit` | `x 1` | `92` | `144` | `92` | `56` | ✓ ✓ ✓ |
| `cylinder-box/offset` | `x 1.5 y .1 z .2` | `86` | `166` | `150` | `102` | ✓ ✓ ✓ |
| `cylinder-box/rotate` | `rz 1` | `100` | `116` | `0` | `120` | ✓ ✓ ✓ |
| `cylinder-box/turn` | `x .35 rz 5` | `132` | `180` | `88` | `112` | ✓ ✓ ✓ |
| `cylinder-box/compound` | `x .47 y .11 rz 17` | `132` | `188` | `104` | `104` | ✓ ✓ ✓ |
| `cylinder-box/diagonal` | `x .5 y -.25 rz 45` | `112` | `176` | `120` | `68` | ✓ ✓ ✓ |
| `cylinder-box/tilt` | `x .35 y .2 z -.1 rx 31 ry 13` | `250` | `338` | `322` | `266` | ✓ ✓ ✓ |
| `cylinder-box/small` | `s .25` | `12` | `92` | `104` | `0` | ✓ ✓ ✓ |
| `cylinder-box/inset` | `x .25 y .125 z .0625 s .5` | `12` | `92` | `104` | `0` | ✓ ✓ ✓ |
| `cylinder-box/large` | `x .5 s 2` | `92` | `12` | `0` | `104` | ✓ ✓ ✓ |
| `cylinder-box/tiltedSmall` | `x .25 y .1 z .3 ry 23 s .65` | `124` | `220` | `224` | `120` | ✓ ✓ ✓ |
| `cylinder-box/cap` | `z 1.9999` | `140` | `164` | `140` | `D9` | ✓ ✓ — |
| `cylinder-box/overlap` | `x 1.99999999` | `D4?` | `D4*` | `104` | `32*` | ✓ ✓ ✓ |
| `cylinder-box/touch` | `x 2` | `0` | `D9` | `94` | `18` | — ✓ ✓ |
| `cylinder-box/gap` | `x 2.00000001` | `0` | `D5?` | `92` | `12` | ✓ ✓ ✓ |
| `cylinder-box/apart` | `x 2.1` | `0` | `104` | `92` | `12` | ✓ ✓ ✓ |
| `cylinder-cylinder/centered` | identity | `92` | `92` | `0` | `0` | ✓ ✓ ✓ |
| `cylinder-cylinder/tiny` | `x .00000001` | `D1` | `D1` | `D2` | `D2` | ✓ ✓ ✓ |
| `cylinder-cylinder/short` | `x .1` | `236` | `340` | `156` | `196` | ✓ ✓ ✓ |
| `cylinder-cylinder/half` | `x .5` | `188` | `292` | `156` | `148` | ✓ ✓ ✓ |
| `cylinder-cylinder/unit` | `x 1` | `132` | `252` | `144` | `112` | ✓ ✓ ✓ |
| `cylinder-cylinder/offset` | `x 1.5 y .1 z .2` | `120` | `272` | `196` | `196` | ✓ ✓ ✓ |
| `cylinder-cylinder/rotate` | `rz 1` | `716` | `908` | `552` | `552` | ✓ ✓ ✓ |
| `cylinder-cylinder/turn` | `x .35 rz 5` | `212` | `320` | `156` | `176` | ✓ ✓ ✓ |
| `cylinder-cylinder/compound` | `x .47 y .11 rz 17` | `204` | `316` | `164` | `164` | ✓ ✓ ✓ |
| `cylinder-cylinder/diagonal` | `x .5 y -.25 rz 45` | `204` | `316` | `164` | `164` | ✓ ✓ ✓ |
| `cylinder-cylinder/tilt` | `x .35 y .2 z -.1 rx 31 ry 13` | `412` | `572` | `492` | `492` | ✓ ✓ ✓ |
| `cylinder-cylinder/small` | `s .25` | `92` | `92` | `184` | `0` | ✓ ✓ ✓ |
| `cylinder-cylinder/inset` | `x .25 y .125 z .0625 s .5` | `92` | `92` | `184` | `0` | ✓ ✓ ✓ |
| `cylinder-cylinder/large` | `x .5 s 2` | `92` | `92` | `0` | `184` | ✓ ✓ ✓ |
| `cylinder-cylinder/tiltedSmall` | `x .25 y .1 z .3 ry 23 s .65` | `264` | `332` | `364` | `232` | ✓ ✓ ✓ |
| `cylinder-cylinder/cap` | `z 1.9999` | `188*` | `284` | `140*` | `140` | ✓ ✓ ✓ |
| `cylinder-cylinder/overlap` | `x 1.99999999` | `D2` | `D4?` | `108` | `112` | ✓ ✓ ✓ |
| `cylinder-cylinder/touch` | `x 2` | `0` | `D9` | `92` | `92` | — ✓ ✓ |
| `cylinder-cylinder/gap` | `x 2.00000001` | `0` | `D1` | `92` | `92` | ✓ ✓ ✓ |
| `cylinder-cylinder/apart` | `x 2.1` | `0` | `184` | `92` | `92` | ✓ ✓ ✓ |
| `fork-box/centered` | identity | `36` | `36` | `0` | `20` | ✓ ✓ ✓ |
| `fork-box/tiny` | `x .00000001` | `46*` | `D4?` | `D2` | `D2` | ✓ ✓ ✓ |
| `fork-box/short` | `x .1` | `64` | `80` | `28` | `44` | ✓ ✓ ✓ |
| `fork-box/half` | `x .5` | `64` | `80` | `28` | `44` | ✓ ✓ ✓ |
| `fork-box/unit` | `x 1` | `40` | `68` | `30` | `38` | ✓ ✓ ✓ |
| `fork-box/offset` | `x 1.5 y .1 z .2` | `34` | `74` | `62` | `46` | ✓ ✓ ✓ |
| `fork-box/rotate` | `rz 1` | `112` | `148` | `92` | `92` | ✓ ✓ ✓ |
| `fork-box/turn` | `x .35 rz 5` | `88` | `116` | `68` | `68` | ✓ ✓ ✓ |
| `fork-box/compound` | `x .47 y .11 rz 17` | `88` | `116` | `68` | `68` | ✓ ✓ ✓ |
| `fork-box/diagonal` | `x .5 y -.25 rz 45` | `72` | `100` | `60` | `60` | ✓ ✓ ✓ |
| `fork-box/tilt` | `x .35 y .2 z -.1 rx 31 ry 13` | `122` | `162` | `138` | `146` | ✓ ✓ ✓ |
| `fork-box/small` | `s .25` | `0` | `40` | `28` | `12` | ✓ ✓ ✓ |
| `fork-box/inset` | `x .25 y .125 z .0625 s .5` | `24` | `56` | `56` | `24` | ✓ ✓ ✓ |
| `fork-box/large` | `x .5 s 2` | `28` | `12` | `0` | `40` | ✓ ✓ ✓ |
| `fork-box/tiltedSmall` | `x .25 y .1 z .3 ry 23 s .65` | `76` | `108` | `112` | `72` | ✓ ✓ ✓ |
| `fork-box/cap` | `z 1.9999` | `54` | `74` | `46` | `44` | ✓ ✓ ✓ |
| `fork-box/overlap` | `x 1.99999999` | `D4?` | `D4?` | `34` | `12` | ✓ ✓ ✓ |
| `fork-box/touch` | `x 2` | `0` | `36` | `28` | `12` | ✓ ✓ ✓ |
| `fork-box/gap` | `x 2.00000001` | `0` | `D1` | `28` | `12` | ✓ ✓ ✓ |
| `fork-box/apart` | `x 2.1` | `0` | `40` | `28` | `12` | ✓ ✓ ✓ |
