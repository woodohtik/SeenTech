/**
 * «كرر الطلب» (seen-open-verticals-task.md, wave 3, item 8): an order's
 * garment lines as a new order's lines -- the piece, quantity, price, fabric,
 * its fields and sizes -- never its stage or the measurements it was cut to.
 * Product and service lines are added again by hand (their prices may have
 * changed).
 */
export function repeatOrderLines(items: readonly Record<string, any>[]): Record<string, any>[] {
  return items
    .filter((i) => (i.type || 'custom') === 'custom')
    .map((i) => {
      const external = i.fabric === 'custom';
      const meters = external ? 0 : Number(i.consumedMeters) || 0;
      return {
        garmentType: i.garmentType || i.name || '',
        quantity: Math.max(1, Math.floor(Number(i.quantity) || 1)),
        price: Number(i.price) || 0,
        fabric: i.fabric || '',
        fabricId: external ? '' : (i.fabricId || ''),
        consumedMeters: meters,
        fabricManual: meters > 0,
        attributes: i.attributes && typeof i.attributes === 'object' ? { ...i.attributes } : {},
      };
    });
}
