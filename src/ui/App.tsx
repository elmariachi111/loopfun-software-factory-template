import { ErrorBoundary } from './ErrorBoundary.tsx';
import { OrdersPage } from './OrdersPage.tsx';
import './styles.css';

function report(error: unknown): void {
  // The browser's standard hook: it fires a window "error" event that telemetry can collect.
  globalThis.reportError(error);
}

export function App() {
  return (
    <main>
      <h1>Order desk</h1>
      <ErrorBoundary onError={report} showDetails={import.meta.env.DEV}>
        <OrdersPage />
      </ErrorBoundary>
    </main>
  );
}
