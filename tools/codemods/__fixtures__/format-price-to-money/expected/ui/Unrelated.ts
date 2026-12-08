// A local function with the same name must not be touched.
function formatPrice(value: number): string {
  return value.toString();
}

export const label = formatPrice(3);
