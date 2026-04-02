import jscad from '@jscad/modeling';
import { RGB, RGBA } from '@jscad/modeling/src/colors/types';
import { Parameter } from '../components/Parameters/parameters';

const { cylinder, torus } = jscad.primitives;
const { colorize } = jscad.colors;
const { union, subtract, intersect } = jscad.booleans;
const { hull } = jscad.hulls;
const { translate } = jscad.transforms;

interface Options {
  color: RGB | RGBA;
  radius: number;
  showSkin: boolean;
  showBottom: boolean;
  showTop: boolean;
  showNeedle: boolean;
  needleLength: number;
  showBattery: boolean;
  showPCB: boolean;
  pcbCornerRadius: number;
}

const options: Options = {
  color: [0.5, 0.5, 0.5, 1],
  radius: 50,
  showSkin: true,
  showBottom: true,
  showTop: true,
  showNeedle: true,
  needleLength: 0.5,
  showBattery: true,
  showPCB: true,
  pcbCornerRadius: 2,
};

export const getParameterDefinitions = (): Parameter[] => (
  [
    { name: 'color', type: 'color', initial: '#888888', caption: 'Color' },
    { name: 'radius', type: 'slider', initial: 50, min: 1, max: 200, step: 1, caption: 'Radius' },
    { name: 'showSkin', type: 'checkbox', checked: true, caption: 'Show Base (Skin)' },
    { name: 'showBottom', type: 'checkbox', checked: true, caption: 'Show Case Bottom' },
    { name: 'showTop', type: 'checkbox', checked: true, caption: 'Show Case Top' },
    { name: 'showNeedle', type: 'checkbox', checked: true, caption: 'Show Needle' },
    { name: 'needleLength', type: 'slider', initial: 0.5, min: 0, max: 1, step: 0.01, caption: 'Needle Length' },
    { name: 'showBattery', type: 'checkbox', checked: true, caption: 'Show Battery' },
    { name: 'showPCB', type: 'checkbox', checked: true, caption: 'Show PCB' },
    { name: 'pcbCornerRadius', type: 'slider', initial: 2, min: 0, max: 10, step: 0.1, caption: 'PCB Corner Radius' },
  ]
);











const parametersToOptions = (params: Partial<Options>): Options => {
  return {
    ...options,
    ...params,
  };
};


export const main = (params: Partial<Options>) => {
  const finalOptions = parametersToOptions(params);
  const baseRadius = finalOptions.radius;

  // Geometry calculations
  const baseHeight = ((2 * baseRadius) / 5) / 5;
  const midRadius = baseRadius / 2;
  const midHeightOriginal = baseRadius / 10;
  const h1 = midHeightOriginal / 2; // Split cylinder height

  const originalConeHeight = baseRadius;
  const coneRadius = baseRadius / 2;
  const coneHeight = originalConeHeight / 15;
  const coneEndRadius = coneRadius * (1 - (coneHeight / originalConeHeight));

  const thickness = (midHeightOriginal + coneHeight) / 10;

  // --- SKIN (Base) ---
  const skin = cylinder({
    radius: baseRadius,
    height: baseHeight,
    center: [0, 0, -baseHeight / 2],
    segments: 64,
  });

  // --- CASE BOTTOM SIDE ---
  // Closed from underneath, open from the top
  const caseBottomBase = subtract(
    cylinder({
      radius: midRadius,
      height: h1,
      center: [0, 0, h1 / 2],
      segments: 64,
    }),
    translate(
      [0, 0, thickness],
      cylinder({
        radius: midRadius - thickness,
        height: h1,
        center: [0, 0, h1 / 2],
        segments: 64,
      })
    )
  ) as jscad.geometries.geom3.Geom3;

  // Add an off-center round hole (Refined fixed values)
  const holeRadiusFactor = 0.15;
  const holeOffsetFactor = 0.1;

  const maxPossibleHoleRadius = midRadius / 4;
  const currentHoleRadius = Math.max(0.1, holeRadiusFactor * maxPossibleHoleRadius);

  // Constrain offset so it stays within the floor
  const maxOffset = midRadius - thickness - currentHoleRadius;
  const currentHoleOffset = holeOffsetFactor * maxOffset;

  const dispensingHole = cylinder({
    radius: currentHoleRadius,
    height: thickness * 3, // Ensure it pierces the floor
    center: [currentHoleOffset, 0, thickness / 2],
    segments: 32,
  });

  const caseBottom = subtract(caseBottomBase, dispensingHole) as jscad.geometries.geom3.Geom3;

  // --- CASE TOP SIDE ---
  // Open from the bottom, covered from the top
  const createTopPartGeometry = (rOff: number, hOff: number) => {
    const rM = Math.max(0.1, midRadius - rOff);
    const rCB = Math.max(0.1, coneRadius - rOff);
    const rCT = Math.max(0.1, coneEndRadius - rOff);
    const hC = Math.max(0.1, coneHeight - hOff);
    const roundingR = Math.min(rCT * 0.2, hC * 0.5);

    return union(
      cylinder({
        radius: rM,
        height: h1,
        center: [0, 0, h1 / 2],
        segments: 64,
      }),
      translate(
        [0, 0, h1],
        hull(
          cylinder({ radius: rCB, height: 0.02, center: [0, 0, 0.01], segments: 64 }),
          translate(
            [0, 0, hC - roundingR],
            torus({
              innerRadius: roundingR,
              outerRadius: Math.max(0.1, rCT - roundingR),
              innerSegments: 16,
              outerSegments: 64,
            })
          )
        ) as jscad.geometries.geom3.Geom3
      )
    );
  };

  const caseTop = translate(
    [0, 0, h1],
    subtract(
      createTopPartGeometry(0, 0),
      translate([0, 0, -0.1], createTopPartGeometry(thickness, thickness))
    )
  ) as jscad.geometries.geom3.Geom3;

  // --- NEEDLE ---
  const needleRadius = currentHoleRadius * 0.9;
  const maxSkinPenetration = 3.5;
  const currentSkinPenetration = finalOptions.needleLength * maxSkinPenetration;
  const currentNeedleHeight = h1 + currentSkinPenetration;

  const needle = cylinder({
    radius: needleRadius,
    height: currentNeedleHeight,
    // Anchor top at Z=h1, grow downwards
    center: [currentHoleOffset, 0, h1 - currentNeedleHeight / 2],
    segments: 32,
  });



  const assemblyParts: jscad.geometries.geom3.Geom3[] = [];
  if (finalOptions.showSkin) assemblyParts.push(skin);
  if (finalOptions.showBottom) assemblyParts.push(caseBottom);
  if (finalOptions.showTop) assemblyParts.push(caseTop);

  const coloredParts: jscad.geometries.geom3.Geom3[] = [];

  if (assemblyParts.length > 0) {
    // Apply user color to all primary assembly parts
    assemblyParts.forEach(part => {
      coloredParts.push(colorize(finalOptions.color, part) as jscad.geometries.geom3.Geom3);
    });
  }

  if (finalOptions.showNeedle) {
    // Red needle for high contrast
    coloredParts.push(colorize([1, 0, 0], needle) as jscad.geometries.geom3.Geom3);
  }

  // --- INTERNAL COMPONENTS DATA (Shared) ---
  const innerHeight = h1 + coneHeight - 2 * thickness;
  const batteryHeight = innerHeight * 0.9;
  const batteryRadius = midRadius / 5;

  // Fixed battery position values
  const batteryAngle = 175;
  const batteryDistance = 0.8;
  const batteryElevation = 0.2;

  const rad = (batteryAngle * Math.PI) / 180;
  const maxRadialDist = midRadius - thickness - batteryRadius;
  const radialDist = batteryDistance * maxRadialDist;

  const batteryX = Math.cos(rad) * radialDist;
  const batteryY = Math.sin(rad) * radialDist;

  const maxElevationOffset = innerHeight - batteryHeight;
  const batteryZ = thickness + (batteryElevation * maxElevationOffset) + (batteryHeight / 2);

  // --- BATTERY ---
  if (finalOptions.showBattery) {
    const battery = cylinder({
      radius: batteryRadius,
      height: batteryHeight,
      center: [batteryX, batteryY, batteryZ],
      segments: 32,
    });

    // Yellow battery
    coloredParts.push(colorize([1, 1, 0], battery) as jscad.geometries.geom3.Geom3);
  }

  // --- PCB ---
  if (finalOptions.showPCB) {
    const pcbHeight = thickness * 1.5;
    const pcbRadius = (midRadius - thickness) * 0.95;

    const pcbBase = cylinder({
      radius: pcbRadius,
      height: pcbHeight,
      center: [0, 0, thickness + pcbHeight / 2],
      segments: 64,
    });
    // Cutouts from the PCB
    const batteryHole = cylinder({
      radius: batteryRadius + 10,
      height: pcbHeight * 2,
      center: [batteryX, batteryY, thickness + pcbHeight / 2],
      segments: 64,
    });

    // Stage 2: Subtract the dispensing hole and the battery clearance from the electronics
    let pcb = subtract(pcbBase, dispensingHole, batteryHole) as jscad.geometries.geom3.Geom3;

    // Stage 1 to 5: Rounding corners using explicit Native 3D algorithms
    const r = finalOptions.pcbCornerRadius || 0;
    if (r > 0) {
      // Stage 1: Intersection math calculating the exact boundary intersection points
      const getIntersections = (O1: number[], R1: number, O2: number[], R2: number): [[number, number], [number, number]] | null => {
        const dx = O2[0] - O1[0], dy = O2[1] - O1[1];
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > R1 + R2 || d < Math.abs(R1 - R2) || d === 0) return null;
        const a = (R1 * R1 - R2 * R2 + d * d) / (2 * d);
        const h2 = R1 * R1 - a * a;
        const h = h2 > 0 ? Math.sqrt(h2) : 0;
        const x2 = O1[0] + (dx * a) / d;
        const y2 = O1[1] + (dy * a) / d;
        const rx = (-dy * h) / d, ry = (dx * h) / d;
        return [ [x2 + rx, y2 + ry], [x2 - rx, y2 - ry] ];
      };

      const O1 = [0, 0];
      const r_p = pcbRadius;
      const O2 = [batteryX, batteryY];
      const r_b = batteryRadius + 10;

      const I_pts = getIntersections(O1, r_p, O2, r_b);
      const P_pts = getIntersections(O1, r_p - r, O2, r_b + r);

      if (I_pts && P_pts) {
        for (let i = 0; i < 2; i++) {
          const P = P_pts[i];
          const I = I_pts[i];

          // Tangency points smoothly mapping back to constraints
          const T1a: [number, number] = [ O1[0] + r_p * (P[0] - O1[0]) / (r_p - r), O1[1] + r_p * (P[1] - O1[1]) / (r_p - r) ];
          const T1b: [number, number] = [ O2[0] + r_b * (P[0] - O2[0]) / (r_b + r), O2[1] + r_b * (P[1] - O2[1]) / (r_b + r) ];

          const extA: [number, number] = [ P[0] + 5 * (T1a[0] - P[0]), P[1] + 5 * (T1a[1] - P[1]) ];
          const extB: [number, number] = [ P[0] + 5 * (T1b[0] - P[0]), P[1] + 5 * (T1b[1] - P[1]) ];
          const extI: [number, number] = [ P[0] + 5 * (I[0] - P[0]),   P[1] + 5 * (I[1] - P[1])   ];

          // Stage 3: Wedge bounding area geometries (3D hull of cylinders)
          const zCenter = thickness + pcbHeight / 2;
          const wedgeBlock = hull(
            cylinder({ center: [P[0], P[1], zCenter], radius: 0.1, height: pcbHeight * 2 }),
            cylinder({ center: [extA[0], extA[1], zCenter], radius: 0.1, height: pcbHeight * 2 }),
            cylinder({ center: [extI[0], extI[1], zCenter], radius: 0.1, height: pcbHeight * 2 }),
            cylinder({ center: [extB[0], extB[1], zCenter], radius: 0.1, height: pcbHeight * 2 })
          ) as jscad.geometries.geom3.Geom3;

          // Stage 5 prep: Target Fillet cylinder
          const filletCyl = cylinder({ 
            center: [ P[0], P[1], zCenter ],
            radius: r, 
            height: pcbHeight, 
            segments: 32 
          });

          // Stage 4: Surgical Tip Excision Cut
          pcb = subtract(pcb, wedgeBlock) as jscad.geometries.geom3.Geom3;
          
          // Stage 5: Intersection Fillet Union Block
          const pieFillet = intersect(wedgeBlock, filletCyl) as jscad.geometries.geom3.Geom3;
          pcb = union(pcb, pieFillet) as jscad.geometries.geom3.Geom3;
        }
      }
    }

    // Green PCB
    coloredParts.push(colorize([0, 0.8, 0], pcb) as jscad.geometries.geom3.Geom3);
  }


  if (coloredParts.length === 0) return [];


  return union(coloredParts);
};