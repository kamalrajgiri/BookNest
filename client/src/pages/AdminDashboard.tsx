import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';

import {
  BookOpen,
  ChevronRight,
  CircleAlert,
  Clock3,
  Edit3,
  ImagePlus,
  Plus,
  Package,
  RefreshCw,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';

import type { BookInput } from '../services/bookService';
import {
  useGetBooksQuery,
  useCreateBookMutation,
  useUpdateBookMutation,
  useDeleteBookMutation,
  useUploadBookCoverMutation,
  useRemoveBookCoverMutation,
} from '../services/bookApi';

import BookCover from '../components/books/BookCover';

import {
  useGetOrdersQuery,
  useUpdateOrderStatusMutation,
} from '../services/orderApi';

import { useUI } from '../context/ui-context';

import type { Book } from '../types/book';
import type { OrderStatus } from '../types/order';

const emptyForm: BookInput = {
  title: '',
  author: '',
  description: '',
  price: 0,
  stock: 0,
};

const MAX_COVER_SIZE = 5 * 1024 * 1024;

const ALLOWED_COVER_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
];
function getRequestErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (
    typeof error === 'object' &&
    error !== null &&
    'data' in error
  ) {
    const data = error.data;

    if (typeof data === 'object' && data !== null) {
      if ('message' in data && typeof data.message === 'string') {
        return data.message;
      }

      if (
        'error' in data &&
        typeof data.error === 'object' &&
        data.error !== null &&
        'message' in data.error &&
        typeof data.error.message === 'string'
      ) {
        return data.error.message;
      }
    }
  }

  return fallback;
}
function AdminDashboard() {
  const { confirm, notify } = useUI();
  const {
    data: booksResponse,
    isLoading: booksLoading,
    refetch: refetchBooks,
  } = useGetBooksQuery({ limit: 100 });
  const {
  data: ordersResponse,
  isLoading: ordersLoading,
  refetch: refetchOrders,
} = useGetOrdersQuery();

const orders = ordersResponse?.data ?? [];

const [updateOrderStatusMutation] =
  useUpdateOrderStatusMutation();
  const [createBookMutation] = useCreateBookMutation();
  const [updateBookMutation] = useUpdateBookMutation();
  const [deleteBookMutation] = useDeleteBookMutation();
  const [uploadBookCoverMutation] = useUploadBookCoverMutation();
  const [removeBookCoverMutation] = useRemoveBookCoverMutation();
  const books = booksResponse?.data ?? [];

  const [form, setForm] = useState<BookInput>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [coverSaving, setCoverSaving] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);

  const [error, setError] = useState('');

  const [selectedCover, setSelectedCover] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const previewUrlRef = useRef<string | null>(null);

  // Revoke any remaining temporary image URL when the component unmounts.
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

    await Promise.all([
      refetchBooks().unwrap(),
      refetchOrders().unwrap(),
    ]);
    } catch (err) {
      setError(
        getRequestErrorMessage(
          err,
          'Failed to load admin dashboard.',
        ),
      );
    } finally {
      setLoading(false);
    }
  }, [refetchBooks, refetchOrders]);

  const editingBook = books.find((book) => book.id === editingId);

  const totalStock = books.reduce(
    (total, book) => total + book.stock,
    0,
  );

  const pendingOrders = orders.filter(
    (order) => order.status === 'paid',
  ).length;

  const activeOrders = orders.filter(
    (order) =>
      order.status === 'processing' || order.status === 'shipped',
  ).length;

  // Handle form input changes.
  function handleFormChange(
    field: keyof BookInput,
    value: string,
  ) {
    setForm((current) => ({
      ...current,
      [field]:
        field === 'price' || field === 'stock'
          ? Number(value)
          : value,
    }));
  }

  // Release the current temporary preview URL.
  function clearCoverPreview() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }

    setPreviewUrl(null);
    setSelectedCover(null);
  }

  // Handle cover image selection and validation.
  function handleCoverChange(file: File | undefined) {
    if (!file) return;

    setError('');

    if (!ALLOWED_COVER_TYPES.includes(file.type)) {
      setError('Only JPEG, PNG, and WebP images are allowed.');
      return;
    }

    if (file.size > MAX_COVER_SIZE) {
      setError('Cover image must not exceed 5 MB.');
      return;
    }

    clearCoverPreview();

    const objectUrl = URL.createObjectURL(file);

    previewUrlRef.current = objectUrl;

    setPreviewUrl(objectUrl);
    setSelectedCover(file);
  }

  // Reset the book form.
  function resetForm() {
    clearCoverPreview();

    setEditingId(null);
    setForm({ ...emptyForm });

    const fileInput = document.getElementById(
      'book-cover',
    ) as HTMLInputElement | null;

    if (fileInput) {
      fileInput.value = '';
    }
  }

  // Populate the form for editing.
  function startEditing(book: Book) {
    clearCoverPreview();

    setEditingId(book.id);

    setForm({
      title: book.title,
      author: book.author,
      description: book.description,
      price: Number(book.price),
      stock: book.stock,
    });

    setError('');

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  }

  // Create or update a book, then upload its selected cover.
  async function handleBookSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    try {
      setSaving(true);
      setError('');

      const currentEditingId = editingId;
      const wasEditing = currentEditingId !== null;

      const savedBook =
        currentEditingId !== null
          ? await updateBookMutation({
            id: currentEditingId,
            data: form,
          }).unwrap()
          : await createBookMutation(form).unwrap();

      // Update the dashboard immediately from the mutation response.
      if (selectedCover) {
        await uploadBookCoverMutation({
          id: savedBook.id,
          file: selectedCover,
        }).unwrap();
      }

      notify.success(
        wasEditing
          ? 'Book updated successfully.'
          : 'Book created successfully.',
      );

      resetForm();
    } catch (err) {
      notify.error(
        getRequestErrorMessage(err, 'Unable to save book.'),
      );
    } finally {
      setSaving(false);
    }
  }

  // Soft-delete a book after modal confirmation.
  async function handleDeleteBook(book: Book) {
    const accepted = await confirm({
      title: 'Delete this book?',
      message: `"${book.title}" will be removed from the active catalogue. This is a soft delete, so the book's historical order records will be preserved.`,
      confirmLabel: 'Delete book',
      cancelLabel: 'Keep book',
      variant: 'danger',
    });

    if (!accepted) return;

    try {
      setError('');

      await deleteBookMutation(book.id).unwrap();

      if (editingId === book.id) {
        resetForm();
      }

      notify.success('Book deleted from the catalogue.');

    } catch (err) {
      notify.error(
        getRequestErrorMessage(err, 'Unable to delete book.'),
      );
    }
  }

  // Remove the current book cover after modal confirmation.
  async function handleRemoveCover() {
    if (editingId === null) return;

    const accepted = await confirm({
      title: 'Remove this book cover?',
      message:
        'The current cover image will be removed. The book itself will remain in your catalogue.',
      confirmLabel: 'Remove cover',
      cancelLabel: 'Keep cover',
      variant: 'danger',
    });

    if (!accepted) return;

    try {
      setCoverSaving(true);
      setError('');

      await removeBookCoverMutation(editingId).unwrap();
      clearCoverPreview();

      notify.success('Book cover removed successfully.');
    } catch (err) {
      notify.error(
        getRequestErrorMessage(err, 'Unable to remove book cover.'),
      );
    } finally {
      setCoverSaving(false);
    }
  }

  // Update an order's status.
  async function handleStatusChange(
    orderId: number,
    status: 'processing' | 'shipped' | 'delivered',
  ) {
    try {
      setUpdatingOrderId(orderId);
      setError('');

await updateOrderStatusMutation({
  orderId,
  status,
}).unwrap();

notify.success(`Order #${orderId} updated to ${status}.`);
    } catch (err) {
      notify.error(
        getRequestErrorMessage(err, 'Unable to update order.'),
      );
    } finally {
      setUpdatingOrderId(null);
    }
  }

  // Determine the next permitted order status.
  function nextStatus(status: OrderStatus) {
    if (status === 'paid') return 'processing';
    if (status === 'processing') return 'shipped';
    if (status === 'shipped') return 'delivered';

    return null;
  }

  function formatPrice(value: number | string) {
    return `Rs. ${Number(value).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function formatDate(value: string | Date) {
    return new Date(value).toLocaleString();
  }

  if (
    (loading || booksLoading || ordersLoading) &&
    books.length === 0 &&
    orders.length === 0
  ) {
    return (
      <main className="admin-dashboard admin-dashboard--loading">
        <div className="admin-loading">
          <RefreshCw size={28} className="admin-loading__icon" />
          <p>Loading your dashboard...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-dashboard">
      <div className="admin-dashboard__inner">
        {/* Dashboard heading */}
        <header className="admin-dashboard__header">
          <div>
            <p className="admin-eyebrow">BOOKNEST MANAGEMENT</p>
            <h1>Admin Dashboard</h1>
            <p className="admin-dashboard__subtitle">
              Manage your bookstore, inventory and customer orders.
            </p>
          </div>

          <button
            type="button"
            className="admin-refresh-button"
            onClick={() => void loadDashboard()}
            disabled={loading || booksLoading}
          >
            <RefreshCw
              size={17}
              className={loading || booksLoading ? 'admin-spin' : ''}
            />
            Refresh
          </button>
        </header>

        {/* Dashboard loading error */}
        {error && (
          <div
            className="admin-alert admin-alert--error"
            role="alert"
          >
            <CircleAlert size={19} />
            <span>{error}</span>
            <button
              type="button"
              aria-label="Dismiss error"
              onClick={() => setError('')}
            >
              <X size={17} />
            </button>
          </div>
        )}

        {/* Summary cards */}
        <section className="admin-stats" aria-label="Store overview">
          <article className="admin-stat-card">
            <div className="admin-stat-card__icon admin-stat-card__icon--books">
              <BookOpen size={22} />
            </div>
            <div>
              <p>Total Books</p>
              <strong>{books.length}</strong>
              <span>Catalogue entries</span>
            </div>
          </article>

          <article className="admin-stat-card">
            <div className="admin-stat-card__icon admin-stat-card__icon--stock">
              <Package size={22} />
            </div>
            <div>
              <p>Available Stock</p>
              <strong>{totalStock}</strong>
              <span>Units across books</span>
            </div>
          </article>

          <article className="admin-stat-card">
            <div className="admin-stat-card__icon admin-stat-card__icon--orders">
              <ShoppingBag size={22} />
            </div>
            <div>
              <p>Total Orders</p>
              <strong>{orders.length}</strong>
              <span>All customer orders</span>
            </div>
          </article>

          <article className="admin-stat-card">
            <div className="admin-stat-card__icon admin-stat-card__icon--pending">
              <Clock3 size={22} />
            </div>
            <div>
              <p>Needs Processing</p>
              <strong>{pendingOrders}</strong>
              <span>{activeOrders} currently in progress</span>
            </div>
          </article>
        </section>

        {/* Book editor */}
        <section className="admin-section" id="book-editor">
          <div className="admin-section__heading">
            <div>
              <p className="admin-eyebrow">CATALOGUE</p>
              <h2>
                {editingId !== null ? 'Edit Book' : 'Add a New Book'}
              </h2>
              <p>
                Add book details and upload a cover image to your catalogue.
              </p>
            </div>

            {editingId !== null && (
              <span className="admin-editing-label">
                Editing #{editingId}
              </span>
            )}
          </div>

          <form className="admin-editor" onSubmit={handleBookSubmit}>
            <div className="admin-editor__fields">
              <div className="admin-form-field">
                <label htmlFor="book-title">Book title</label>
                <input
                  id="book-title"
                  value={form.title}
                  onChange={(event) =>
                    handleFormChange('title', event.target.value)
                  }
                  placeholder="Enter book title"
                  required
                />
              </div>

              <div className="admin-form-field">
                <label htmlFor="book-author">Author</label>
                <input
                  id="book-author"
                  value={form.author}
                  onChange={(event) =>
                    handleFormChange('author', event.target.value)
                  }
                  placeholder="Enter author name"
                  required
                />
              </div>

              <div className="admin-form-field admin-form-field--full">
                <label htmlFor="book-description">Description</label>
                <textarea
                  id="book-description"
                  value={form.description}
                  onChange={(event) =>
                    handleFormChange('description', event.target.value)
                  }
                  placeholder="Write a short description of the book..."
                  rows={5}
                  required
                />
              </div>

              <div className="admin-form-field">
                <label htmlFor="book-price">Price (NPR)</label>
                <input
                  id="book-price"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.price}
                  onWheel={(event) => event.currentTarget.blur()}
                  onChange={(event) =>
                    handleFormChange('price', event.target.value)
                  }
                  required
                />
              </div>

              <div className="admin-form-field">
                <label htmlFor="book-stock">Stock quantity</label>
                <input
                  id="book-stock"
                  type="number"
                  min="0"
                  step="1"
                  value={form.stock}
                  onWheel={(event) => event.currentTarget.blur()}
                  onChange={(event) =>
                    handleFormChange('stock', event.target.value)
                  }
                  required
                />
              </div>
            </div>

            {/* Cover upload */}
            <div className="admin-cover-editor">
              <div className="admin-cover-editor__heading">
                <div>
                  <h3>Book cover</h3>
                  <p>Upload a clear image of the book cover.</p>
                </div>
                <ImagePlus size={22} />
              </div>

              <label
                htmlFor="book-cover"
                className="admin-cover-upload"
              >
                <ImagePlus size={25} />
                <strong>
                  {selectedCover ? 'Choose another image' : 'Choose cover image'}
                </strong>
                <span>JPEG, PNG or WebP · Maximum 5 MB</span>
                <input
                  id="book-cover"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) =>
                    handleCoverChange(event.target.files?.[0])
                  }
                />
              </label>

              {selectedCover && previewUrl && (
                <div className="admin-cover-preview">
                  <p>New cover preview</p>
                  <img
                    src={previewUrl}
                    alt="Selected book cover preview"
                  />
                  <button
                    type="button"
                    className="admin-text-button"
                    onClick={() => {
                      clearCoverPreview();

                      const input = document.getElementById(
                        'book-cover',
                      ) as HTMLInputElement | null;

                      if (input) input.value = '';
                    }}
                  >
                    <X size={15} />
                    Remove selection
                  </button>
                </div>
              )}

              {!selectedCover && editingId !== null && (
                <div className="admin-cover-preview">
                  <p>Current cover</p>
                  {editingBook?.coverImageUrl ? (
                    <BookCover
                      title={form.title}
                      author={form.author}
                      bookId={editingId}
                      coverImageUrl={editingBook.coverImageUrl}
                    />
                  ) : (
                    <span className="admin-no-cover">
                      No cover image uploaded.
                    </span>
                  )}
                </div>
              )}

              {editingId !== null && editingBook?.coverImageUrl && (
                <button
                  type="button"
                  className="admin-remove-cover"
                  onClick={() => void handleRemoveCover()}
                  disabled={coverSaving || saving}
                >
                  <Trash2 size={16} />
                  {coverSaving ? 'Removing cover...' : 'Remove current cover'}
                </button>
              )}
            </div>

            <div className="admin-editor__actions">
              <button
                type="submit"
                className="admin-primary-button"
                disabled={saving || coverSaving}
              >
                {saving ? (
                  <RefreshCw size={17} className="admin-spin" />
                ) : (
                  <Plus size={18} />
                )}
                {saving
                  ? 'Saving book...'
                  : editingId !== null
                    ? 'Save changes'
                    : 'Create book'}
              </button>

              {editingId !== null && (
                <button
                  type="button"
                  className="admin-secondary-button"
                  onClick={resetForm}
                  disabled={saving || coverSaving}
                >
                  <X size={17} />
                  Cancel editing
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Book management */}
        <section className="admin-section">
          <div className="admin-section__heading">
            <div>
              <p className="admin-eyebrow">INVENTORY</p>
              <h2>Manage Books</h2>
              <p>Review your catalogue and update book information.</p>
            </div>
            <span className="admin-count-label">
              {books.length} books
            </span>
          </div>

          {books.length === 0 ? (
            <div className="admin-empty">
              <BookOpen size={34} />
              <h3>No books yet</h3>
              <p>Add your first book using the form above.</p>
            </div>
          ) : (
            <div className="admin-book-grid">
              {books.map((book) => (
                <article className="admin-book-card" key={book.id}>
                  <div className="admin-book-card__cover">
                    <BookCover
                      title={book.title}
                      author={book.author}
                      bookId={book.id}
                      coverImageUrl={book.coverImageUrl}
                    />
                  </div>

                  <div className="admin-book-card__content">
                    <span className="admin-book-card__id">
                      BOOK #{book.id}
                    </span>
                    <h3>{book.title}</h3>
                    <p className="admin-book-card__author">
                      {book.author}
                    </p>

                    <div className="admin-book-card__meta">
                      <strong>{formatPrice(book.price)}</strong>
                      <span
                        className={
                          book.stock > 0
                            ? 'admin-stock admin-stock--available'
                            : 'admin-stock admin-stock--empty'
                        }
                      >
                        {book.stock > 0
                          ? `${book.stock} in stock`
                          : 'Out of stock'}
                      </span>
                    </div>

                    <div className="admin-book-card__actions">
                      <button
                        type="button"
                        className="admin-secondary-button"
                        onClick={() => startEditing(book)}
                      >
                        <Edit3 size={15} />
                        Edit
                      </button>

                      <button
                        type="button"
                        className="admin-danger-button"
                        onClick={() => void handleDeleteBook(book)}
                      >
                        <Trash2 size={15} />
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Order management */}
        <section className="admin-section">
          <div className="admin-section__heading">
            <div>
              <p className="admin-eyebrow">FULFILMENT</p>
              <h2>Manage Orders</h2>
              <p>Track payments and move orders through delivery stages.</p>
            </div>
            <span className="admin-count-label">
              {orders.length} orders
            </span>
          </div>

          {orders.length === 0 ? (
            <div className="admin-empty">
              <ShoppingBag size={34} />
              <h3>No orders yet</h3>
              <p>Customer orders will appear here.</p>
            </div>
          ) : (
            <div className="admin-order-list">
              {orders.map((order) => {
                const next = nextStatus(order.status);
                const isUpdating = updatingOrderId === order.id;

                return (
                  <article className="admin-order-card" key={order.id}>
                    <div className="admin-order-card__header">
                      <div>
                        <span className="admin-order-card__reference">
                          ORDER #{order.id}
                        </span>
                        <h3>
                          {order.User?.name ?? `Customer #${order.userId}`}
                        </h3>
                        <p>{order.User?.email ?? 'Email not provided'}</p>
                      </div>

                      <span
                        className={`admin-status admin-status--${order.status}`}
                      >
                        {order.status}
                      </span>
                    </div>

                    <div className="admin-order-card__details">
                      <div>
                        <span>Order date</span>
                        <strong>{formatDate(order.createdAt)}</strong>
                      </div>
                      <div>
                        <span>Payment status</span>
                        <strong>
                          {order.Payment?.status ?? 'Unknown'}
                        </strong>
                      </div>
                      <div>
                        <span>Order total</span>
                        <strong>{formatPrice(order.totalAmount)}</strong>
                      </div>
                    </div>

                    <div className="admin-order-items">
                      <h4>Items in this order</h4>
                      <ul>
                        {order.OrderItems.map((item) => (
                          <li key={item.id}>
                            <span>
                              {item.bookTitle} × {item.quantity}
                            </span>
                            <strong>{formatPrice(item.unitPrice)}</strong>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="admin-order-card__footer">
                      <div className="admin-order-progress">
                        <span>
                          <Truck size={16} />
                          {order.status === 'delivered'
                            ? 'Order delivered'
                            : next
                              ? `Next: ${next}`
                              : 'No further status action'}
                        </span>
                      </div>

                      {next && (
                        <button
                          type="button"
                          className="admin-primary-button"
                          onClick={() =>
                            void handleStatusChange(order.id, next)
                          }
                          disabled={isUpdating}
                        >
                          {isUpdating ? (
                            <RefreshCw
                              size={16}
                              className="admin-spin"
                            />
                          ) : (
                            <ChevronRight size={17} />
                          )}
                          {isUpdating ? 'Updating...' : `Mark as ${next}`}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
export default AdminDashboard;
