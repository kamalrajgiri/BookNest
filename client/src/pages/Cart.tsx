
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { useUI } from '../context/ui-context';
import {
  useGetCartQuery,
  useUpdateCartItemMutation,
  useRemoveCartItemMutation,
  useClearCartMutation,
} from '../services/cartApi';
import { useCreateOrderMutation } from '../services/orderApi';

function Cart() {
  const navigate = useNavigate();
  const { confirm, notify } = useUI();
  const [createOrder] = useCreateOrderMutation();

  const {
    data: cart,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetCartQuery();

  const [updateCartItem, { isLoading: isUpdating }] =
    useUpdateCartItemMutation();
  const [removeCartItem, { isLoading: isRemoving }] =
    useRemoveCartItemMutation();
  const [clearCart, { isLoading: isClearing }] =
    useClearCartMutation();

  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const items = cart?.CartItems ?? [];
  const isMutating = isUpdating || isRemoving || isClearing;
  const isBusy = isMutating || isCheckingOut;

  const getErrorMessage = (err: unknown, fallback: string): string => {
    if (
      typeof err === 'object' &&
      err !== null &&
      'data' in err &&
      typeof err.data === 'object' &&
      err.data !== null &&
      'message' in err.data &&
      typeof err.data.message === 'string'
    ) {
      return err.data.message;
    }

    return err instanceof Error ? err.message : fallback;
  };

  const total = items.reduce(
    (sum, item) => sum + Number(item.Book.price) * item.quantity,
    0
  );

  async function handleQuantityChange(itemId: number, quantity: number) {
    if (quantity < 1 || isBusy) return;

    try {
      await updateCartItem({ itemId, quantity }).unwrap();
    } catch (err) {
      notify.error(
        getErrorMessage(err, 'Unable to update cart quantity.')
      );
    }
  }

  async function handleRemove(itemId: number) {
    try {
      await removeCartItem(itemId).unwrap();
      notify.success('Book removed from your cart.');
    } catch (err) {
      notify.error(
        getErrorMessage(err, 'Unable to remove book from cart.')
      );
    }
  }

  async function handleClear() {
    if (isBusy || items.length === 0) return;

    const confirmed = await confirm({
      title: 'Clear your cart?',
      message:
        'All books will be removed from your shopping cart. You cannot undo this action.',
      confirmLabel: 'Clear cart',
      cancelLabel: 'Keep cart',
      variant: 'danger',
    });

    if (!confirmed) return;

    try {
      await clearCart().unwrap();
      notify.success('Your cart has been cleared.');
    } catch (err) {
      notify.error(
        getErrorMessage(err, 'Unable to clear your cart.')
      );
    }
  }

  async function handleCheckout() {
    if (items.length === 0 || isBusy) return;

    setIsCheckingOut(true);
    setCheckoutError(null);

    try {
      const response = await createOrder().unwrap();

      navigate(`/orders/${response.data.id}`, {
        state: { createdOrder: response.data },
      });
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'Unable to create your order. Please try again.'
      );
    } finally {
      setIsCheckingOut(false);
    }
  }

  if (isLoading) {
    return (
      <main className="shopping-page">
        <div className="shopping-state">
          <div className="shopping-state__spinner" />
          <p>Loading your cart...</p>
        </div>
      </main>
    );
  }

  if (isError && !cart) {
    return (
      <main className="shopping-page">
        <div className="shopping-state">
          <ShoppingBag size={38} />
          <h1>Unable to load your cart</h1>
          <p role="alert">
            {getErrorMessage(error, 'Something went wrong. Please try again.')}
          </p>
          <button
            type="button"
            className="shopping-button shopping-button--primary"
            onClick={() => void refetch()}
          >
            Try again
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="shopping-page">
      <div className="shopping-container">
        <div className="shopping-heading">
          <div>
            <span className="shopping-eyebrow">YOUR BOOKSHELF</span>
            <h1>Your Shopping Cart</h1>
            <p>
              {items.length} {items.length === 1 ? 'book' : 'books'} in your cart
            </p>
          </div>

          <Link to="/books" className="shopping-back-link">
            <BookOpen size={17} />
            Continue shopping
          </Link>
        </div>

        {isError && (
          <p className="shopping-alert" role="alert">
            {getErrorMessage(error, 'Unable to refresh your cart.')}
          </p>
        )}

        {checkoutError && (
          <p className="shopping-alert" role="alert">{checkoutError}</p>
        )}

        {items.length === 0 ? (
          <section className="shopping-empty">
            <div className="shopping-empty__icon">
              <ShoppingBag size={34} />
            </div>
            <h2>Your cart is waiting for a good book</h2>
            <p>
              Explore our collection and add the books you'd love to read.
            </p>
            <Link
              to="/books"
              className="shopping-button shopping-button--primary"
            >
              Explore books <ArrowRight size={17} />
            </Link>
          </section>
        ) : (
          <div className="cart-layout">
            <section className="cart-items" aria-label="Cart items">
              <div className="cart-items__header">
                <h2>Cart Items</h2>
                <button
                  type="button"
                  className="shopping-text-button shopping-text-button--danger"
                  disabled={isBusy}
                  onClick={handleClear}
                >
                  <Trash2 size={15} />
                  Clear cart
                </button>
              </div>

              {items.map((item) => {
                const book = item.Book;
                const price = Number(book.price);
                const subtotal = price * item.quantity;

                return (
                  <article className="cart-item" key={item.id}>
                    <Link
                      to={`/books/${book.id}`}
                      className="cart-item__cover"
                      aria-label={`View ${book.title}`}
                    >
                      {book.coverImageUrl ? (
                        <img
                          src={book.coverImageUrl}
                          alt={`Cover of ${book.title}`}
                        />
                      ) : (
                        <div className="cart-item__cover-placeholder">
                          <BookOpen size={30} />
                          <span>BookNest</span>
                        </div>
                      )}
                    </Link>

                    <div className="cart-item__details">
                      <div className="cart-item__main">
                        <div>
                          <Link
                            to={`/books/${book.id}`}
                            className="cart-item__title"
                          >
                            {book.title}
                          </Link>
                          <p className="cart-item__author">
                            by {book.author}
                          </p>
                          <p className="cart-item__price">
                            Rs. {price.toFixed(2)} each
                          </p>
                        </div>

                        <button
                          type="button"
                          className="cart-item__remove"
                          aria-label={`Remove ${book.title} from cart`}
                          disabled={isBusy}
                          onClick={() => void handleRemove(item.id)}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>

                      <div className="cart-item__bottom">
                        <div className="cart-quantity">
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${book.title}`}
                            disabled={isBusy || item.quantity <= 1}
                            onClick={() =>
                              void handleQuantityChange(item.id, item.quantity - 1)
                            }
                          >
                            <Minus size={14} />
                          </button>

                          <span aria-label="Quantity">{item.quantity}</span>

                          <button
                            type="button"
                            aria-label={`Increase quantity of ${book.title}`}
                            disabled={isBusy || item.quantity >= book.stock}
                            onClick={() =>
                              void handleQuantityChange(item.id, item.quantity + 1)
                            }
                          >
                            <Plus size={14} />
                          </button>
                        </div>

                        <div className="cart-item__subtotal">
                          <span>Subtotal</span>
                          <strong>Rs. {subtotal.toFixed(2)}</strong>
                        </div>
                      </div>

                      {item.quantity >= book.stock && book.stock > 0 && (
                        <p className="cart-item__stock-note">
                          You've added all currently available stock.
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>

            <aside className="cart-summary">
              <h2>Order Summary</h2>

              <div className="cart-summary__line">
                <span>Items ({items.length})</span>
                <span>Rs. {total.toFixed(2)}</span>
              </div>

              <div className="cart-summary__line">
                <span>Shipping</span>
                <span className="cart-summary__shipping">Calculated later</span>
              </div>

              <div className="cart-summary__divider" />

              <div className="cart-summary__total">
                <span>Subtotal</span>
                <strong>Rs. {total.toFixed(2)}</strong>
              </div>

              <p className="cart-summary__note">
                Your order total and any applicable charges will be confirmed
                during checkout.
              </p>

              <button
                type="button"
                className="shopping-button shopping-button--primary cart-summary__checkout"
                disabled={isBusy || items.length === 0}
                onClick={() => void handleCheckout()}
              >
                {isCheckingOut ? 'Creating order...' : 'Proceed to checkout'}
                {!isCheckingOut && <ArrowRight size={18} />}
              </button>

              <div className="cart-summary__secure">
                <ShoppingBag size={16} />
                Your order will be created securely
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}

export default Cart;
