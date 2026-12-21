interface ErrorMessageProps {
  /** What failed, e.g. "Couldn't load your cart". */
  title: string;
  error: Error | null;
  /** Shows a "Try again" button when given. */
  onRetry?: () => void;
}

/** Full-section message for a request that failed to load. */
export function ErrorMessage({ title, error, onRetry }: ErrorMessageProps) {
  return (
    <div role="alert" className="text-center py-16">
      <h2 className="text-xl font-semibold text-gray-900 mb-2">{title}</h2>
      {error && <p className="text-gray-600 mb-4">{error.message}</p>}
      {onRetry && (
        <button
          onClick={onRetry}
          className="text-indigo-600 hover:text-indigo-700 font-medium"
        >
          Try again
        </button>
      )}
    </div>
  );
}

/** Inline message for an action that failed, e.g. removing a cart item. */
export function ActionError({
  action,
  error,
}: {
  action: string;
  error: Error | null;
}) {
  if (!error) return null;
  return (
    <p
      role="alert"
      className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
    >
      Couldn't {action}: {error.message}
    </p>
  );
}
