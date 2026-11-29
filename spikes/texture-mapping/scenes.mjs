export const quad = `startshape QUAD
rule QUAD {
  R 1 G 1 B 1
  LIGHT { z 4 }
  VERTEX { x -1 y -1 }
  VERTEX { x 1 y -1 u 1 }
  VERTEX { x 1 y 1 u 1 v 1 }
  VERTEX { x -1 y -1 }
  VERTEX { x 1 y 1 u 1 v 1 }
  VERTEX { x -1 y 1 v 1 }
}`;
export const sweep = `startshape TUBE
rule TUBE {
  R 1 G 1 B 1
  LIGHT { z 4 }
  LINETO(SECTION) { z .5 v .25 }
  LINETO(SECTION) { z .5 v .25 ry 15 }
  LINETO(SECTION) { z .5 v .25 ry 15 }
  LINETO(SECTION) { z .5 v .25 ry 15 }
}
rule SECTION {
  VERTEX { x -.4 y -.4 }
  VERTEX { x .4 y -.4 u .25 }
  VERTEX { x .4 y .4 u .5 }
  VERTEX { x -.4 y .4 u .75 }
  VERTEX { x -.4 y -.4 u 1 }
}`;
