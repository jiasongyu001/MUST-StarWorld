// Local demonstration controller. Engineering travel/clearance is not certified.
export function createDoorController(root, { travel = 5.2 } = {}) {
  const left = root.getObjectByName('DoorLeft');
  const right = root.getObjectByName('DoorRight');
  if (!left || !right) throw new Error('Missing DoorLeft / DoorRight nodes');
  left.userData.closedPosition ??= left.position.toArray();
  right.userData.closedPosition ??= right.position.toArray();
  const leftClosed = left.position.clone().fromArray(left.userData.closedPosition);
  const rightClosed = right.position.clone().fromArray(right.userData.closedPosition);
  return {
    setOpenness(value) {
      const t = Math.max(0, Math.min(1, Number(value) || 0));
      left.position.copy(leftClosed);
      right.position.copy(rightClosed);
      left.position.x -= travel * t;
      right.position.x += travel * t;
    },
  };
}
