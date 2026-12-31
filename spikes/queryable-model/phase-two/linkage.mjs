// A vertical driver and a horizontal slider. Traversal selects the left root.
export const linkage = `startshape WORLD
duration 2
lightrule STUDIO
rule STUDIO { LIGHT {x -3 y 4 z 3 R 1 G .95 B .86} LIGHT {x 4 y 1 z 2 R .35 G .42 B .55} }
param live float Lift = 0 [-1,1]
rule DRIVER fps 1 { FRAME {y -.8} FRAME {y 1.6} FRAME {y -1.6} }
rule GUIDE { FRAME {x -2} FRAME {x 4} }
rule SLIDER = connect(DRIVER,GUIDE,1)
rule MOVING : DRIVER { BALL["driver"] {s .23 R 1 G .5 B .1} }
rule PISTON : SLIDER { BALL["end"] {s .23 R .1 G .7 B 1} }
rule LAND { VERTEX {x -2 z -2} VERTEX {z 2} VERTEX {x 2 z -2} }
rule SITES { FRAME {y 5} }
rule MARK * SITES : project(LAND,0,-1,0) { ANCHOR["foot"] {} }
rule WORLD { MOVING {} PISTON {} BALL["live"] {x 1 y $Lift s .17 R .28 G .95 B .68} MARK {} }`;
