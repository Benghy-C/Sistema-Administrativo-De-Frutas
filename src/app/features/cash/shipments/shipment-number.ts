export function formatShipmentNumber(id: number): string {
  return `ENV-${String(id).padStart(6, '0')}`;
}
