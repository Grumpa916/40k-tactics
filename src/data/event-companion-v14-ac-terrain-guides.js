// Printed terrain distances from Event Companion v1.4 (9 Dec 2026), pp. 12, 14.
// Coordinates are tracing positions in the source-page crops described below.
// Each row is [terrain ID, board edge, printed inches, perpendicular crop coordinate].
// Only printed terrain measurements are included. Deployment-zone dimensions are excluded.
// Source: https://assets.warhammer-community.com/eng_09-12_warhammer40k_event_companion-nhuujbdwr1-bkjc4crzf4.pdf
//
// Crop 12: PDF rendered at 2000 px page height, crop 850x1140+285+640,
// resized to 1100 px width. Crop 14: same render, crop 760x1180+330+580.
// Bounds describe the printed battlefield in each crop. The landscape frame
// follows the clockwise page rotation, with the app's bottom-left origin.
const SOURCES = Object.freeze({
  12: {
    bounds: [14, 8, 1080, 1463],
    rows: [
      ["T5","left",9,673], ["T3","left",12,833], ["T3","left",9,960],
      ["T3","top",5,229], ["T7","left",24,380], ["T7","bottom",15,592],
      ["T7","left",22,659], ["T16","left",33,984], ["T16","top",4,809],
      ["T2","bottom",2,830], ["T2","bottom",2,1004], ["T2","right",19,65],
      ["T15","top",9,1004], ["T9","right",16,425], ["T9","right",16,670],
      ["T9","top",17,1076], ["T13","right",7,676], ["T13","right",7,960],
      ["T13","top",5,1293]
    ]
  },
  14: {
    bounds: [12, 8, 744, 1002],
    rows: [
      ["T9","left",5,458], ["T9","left",5,576], ["T9","top",10,95],
      ["T12","top",4,287], ["T4","bottom",5,388], ["T4","bottom",10,445],
      ["T3","bottom",6,605], ["T3","right",24,115], ["T6","left",23,511],
      ["T6","top",14,390], ["T6","top",16,580], ["T16","right",16,358],
      ["T16","right",17,477], ["T15","right",10,444], ["T8","top",5,725],
      ["T8","right",5,542], ["T8","right",5,660]
    ]
  }
});

export function getV14AcTerrainGuides(page, { mirroredY = false } = {}) {
  const source = SOURCES[Number(page)];
  if (!source) return null;
  const [left, top, right, bottom] = source.bounds;
  return source.rows.map(([terrain, edge, inches, perpendicular]) => {
    const vertical = edge === "left" || edge === "right";
    const cross = vertical
      ? 44 * (perpendicular - left) / (right - left)
      : 60 * (perpendicular - top) / (bottom - top);
    const rounded = Number(cross.toFixed(3));
    const anchor = vertical
      ? [edge === "left" ? inches : 60 - inches, rounded]
      : [rounded, edge === "bottom" ? inches : 44 - inches];
    return {
      terrain, edge, anchor: mirroredY ? [anchor[0], Number((44-anchor[1]).toFixed(3))] : anchor,
      ...(mirroredY && !vertical ? { edge: edge === "top" ? "bottom" : "top" } : {}),
      value: inches + '″', sourceVersion: "1.4"
    };
  });
}
