const crank = `rule POSE { FRAME {} }
rule CRANK fps 16 {
  /48*[rz 360] POSE {y .56}
}
`;

export const examples = {
  'Crank slider': `${crank}
rule GUIDE fps 1 spline {
  FRAME(0) {y 1.5}
  FRAME(1) {y 3}
}

rule PISTON * CRANK : connect(GUIDE, 2.18) {
  FRAME {}
}`,
  'Two splines': `rule A fps 24 spline {
  FRAME(0) {x -1.2 y -.6}
  FRAME(1) {y -.2}
  FRAME(2) {x 1.2 y -.6}
  FRAME(3) {y -.2}
  FRAME(4) {x -1.2 y -.6}
}

rule B fps 12 spline {
  FRAME(0) {x -2.6 y .4 rz 20}
  FRAME(1) {y .9}
  FRAME(2) {x 2.6 y .4 rz -20}
}

rule LINK * A : connect(B, 1.45) {
  FRAME {}
}`,
  'Curved guide': `${crank}
rule GUIDE fps 24 spline {
  FRAME(0) {x -.35 y 1.1 rz -35}
  FRAME(.5) {x .25 y 2 rz 20}
  FRAME(1) {x -.15 y 3.2 rz 65}
}

rule FOLLOWER * CRANK : connect(GUIDE, 2.18) {
  FRAME {}
}`,
  'Two intersections': `${crank}
rule RAIL fps 1 spline {
  FRAME(0) {x -2}
  FRAME(1) {x 2}
}

rule LEFT * CRANK : connect(RAIL, 1.1) {
  FRAME {}
}`,
  'Missing reach': `${crank}
rule GUIDE fps 1 spline {
  FRAME(0) {y 1.5}
  FRAME(1) {y 3}
}

rule PISTON * CRANK : connect(GUIDE, 1.65) {
  FRAME {}
}`,
};
