import { OpenFeature, TypedInMemoryProvider } from '@openfeature/web-sdk';

// Feature flags through OpenFeature, the vendor-neutral standard: swap the in-memory
// provider for your vendor's without touching a call site. Only this module imports
// OpenFeature (dependency-cruiser rule `flags-only-through-src-flags`).

/** Every flag the app reads, and its value when nothing overrides it. */
const DEFAULTS = {
  /** Show each order's receipt in the orders table. */
  'order-receipts': true,
} satisfies Readonly<Record<string, boolean>>;

/** A flag name. Reading a flag that isn't in `DEFAULTS` doesn't compile. */
type FlagKey = keyof typeof DEFAULTS;

type FlagValues = Readonly<Record<FlagKey, boolean>>;

function configuration(values: FlagValues) {
  const entries = Object.entries(values).map(([key, on]) => {
    const flag = {
      variants: { on: true, off: false },
      defaultVariant: on ? 'on' : 'off',
      disabled: false,
    } satisfies {
      variants: Record<'on' | 'off', boolean>;
      defaultVariant: 'on' | 'off';
      disabled: boolean;
    };
    return [key, flag] as const;
  });
  return Object.fromEntries(entries);
}

const provider = new TypedInMemoryProvider(configuration(DEFAULTS));
OpenFeature.setProvider(provider);
const client = OpenFeature.getClient();

/** The flag's current value. Falls back to its default if the provider can't answer. */
export function isEnabled(key: FlagKey): boolean {
  return client.getBooleanValue(key, DEFAULTS[key]);
}

/** Overrides flags until the next call; for tests, and for a fork's own flag source. */
export async function setFlags(overrides: Partial<FlagValues>): Promise<void> {
  await provider.putConfiguration(configuration({ ...DEFAULTS, ...overrides }));
}
