interface Outputs {
  custom?: { apiUrl?: string };
}

// Present after `ampx sandbox` or a branch deployment; absent on a fresh clone.
const files = import.meta.glob<{ default: Outputs }>('../amplify_outputs.json', { eager: true });
const fromOutputs = Object.values(files)[0]?.default.custom?.apiUrl;

export const apiUrl: string = (
  import.meta.env.VITE_API_URL ?? fromOutputs ?? (import.meta.env.DEV ? '/mock-api' : '')
).replace(/\/$/, '');
