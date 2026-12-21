import { Link } from "@tanstack/react-router";
import { MAX_CART_QUANTITY, type CartItem as CartItemType } from "@acme/shared";

interface CartItemProps {
  item: CartItemType;
  onUpdateQuantity: (quantity: number) => void;
  onRemove: () => void;
  /** Disable all controls, e.g. while another cart change is in flight. */
  disabled?: boolean;
}

export function CartItem({
  item,
  onUpdateQuantity,
  onRemove,
  disabled = false,
}: CartItemProps) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4">
      <Link
        to="/personas/$personaId"
        params={{ personaId: item.personaId }}
        className="flex-shrink-0"
        tabIndex={-1}
        aria-hidden="true"
      >
        <img
          src={item.persona.avatarUrl}
          alt=""
          className="w-16 h-16 rounded-xl bg-gray-100"
        />
      </Link>

      <div className="flex-1 min-w-0">
        <Link
          to="/personas/$personaId"
          params={{ personaId: item.personaId }}
          className="font-semibold text-gray-900 hover:text-indigo-600 transition-colors"
        >
          {item.persona.name}
        </Link>
        <p className="text-sm text-gray-500">{item.persona.tagline}</p>
        <p className="text-sm font-medium text-gray-700 mt-1">
          ${item.persona.price.toFixed(2)}/mo
        </p>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => onUpdateQuantity(item.quantity - 1)}
          disabled={disabled || item.quantity <= 1}
          aria-label="Decrease quantity"
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          -
        </button>
        <span
          aria-live="polite"
          aria-label={`Quantity ${item.quantity}`}
          className="w-8 text-center font-medium text-gray-900"
        >
          {item.quantity}
        </span>
        <button
          onClick={() => onUpdateQuantity(item.quantity + 1)}
          disabled={disabled || item.quantity >= MAX_CART_QUANTITY}
          aria-label="Increase quantity"
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          +
        </button>
      </div>

      <div className="text-right ml-4">
        <p className="font-semibold text-gray-900">
          ${(item.persona.price * item.quantity).toFixed(2)}
        </p>
        <button
          onClick={onRemove}
          disabled={disabled}
          className="text-sm text-red-500 hover:text-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors mt-1"
        >
          Remove
        </button>
      </div>
    </div>
  );
}
