import { apiApi } from './apiApi';
import type { Cart, CartItem } from '../types/cart';
import type { Book } from '../types/book';

interface CartResponse {
  message: string;
  data: Cart;
}

interface CartItemResponse {
  message: string;
  data: CartItem;
}

// interface MessageResponse {
//   message: string;
// }

interface AddCartItemArgs {
  bookId: number;
  quantity?: number;
  book?: Book;
}

export const cartApi = apiApi.injectEndpoints({
  endpoints: (builder) => ({
    getCart: builder.query<Cart, void>({
      query: () => ({ url: 'cart' }),
      transformResponse: (response: CartResponse) => response.data,
      providesTags: ['Cart'],
    }),

    addCartItem: builder.mutation<CartItem, AddCartItemArgs>({
      query: ({ bookId, quantity = 1 }) => ({
        url: 'cart/items',
        method: 'POST',
        body: { bookId, quantity },
      }),
      transformResponse: (response: CartItemResponse) => response.data,
      async onQueryStarted({ book }, { dispatch, queryFulfilled }) {
        try {
          const { data: item } = await queryFulfilled;

          dispatch(
            cartApi.util.updateQueryData('getCart', undefined, (draft) => {
              const existing = draft.CartItems.find(
                (cartItem) => cartItem.id === item.id,
              );

              if (existing) {
                existing.quantity = item.quantity;
              } else if (book) {
                draft.CartItems.push({ ...item, Book: book });
              }
            }),
          );
        } catch {
          // The mutation error is exposed by the mutation hook.
        }
      },
    }),

    updateCartItem: builder.mutation<
      CartItem,
      { itemId: number; quantity: number }
    >({
      query: ({ itemId, quantity }) => ({
        url: `cart/items/${itemId}`,
        method: 'PATCH',
        body: { quantity },
      }),
      transformResponse: (response: CartItemResponse) => response.data,
      async onQueryStarted({ itemId }, { dispatch, queryFulfilled }) {
        try {
          const { data: item } = await queryFulfilled;

          dispatch(
            cartApi.util.updateQueryData('getCart', undefined, (draft) => {
              const index = draft.CartItems.findIndex(
                (cartItem) => cartItem.id === itemId,
              );

              if (index !== -1) {
                draft.CartItems[index] = item;
              }
            }),
          );
        } catch {
          // The mutation error is exposed by the mutation hook.
        }
      },
    }),

    removeCartItem: builder.mutation<void, number>({
      query: (itemId) => ({
        url: `cart/items/${itemId}`,
        method: 'DELETE',
      }),
      async onQueryStarted(itemId, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;

          dispatch(
            cartApi.util.updateQueryData('getCart', undefined, (draft) => {
              draft.CartItems = draft.CartItems.filter(
                (item) => item.id !== itemId,
              );
            }),
          );
        } catch {
          // The mutation error is exposed by the mutation hook.
        }
      },
    }),

    clearCart: builder.mutation<void, void>({
      query: () => ({ url: 'cart', method: 'DELETE' }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;

          dispatch(
            cartApi.util.updateQueryData('getCart', undefined, (draft) => {
              draft.CartItems = [];
            }),
          );
        } catch {
          // The mutation error is exposed by the mutation hook.
        }
      },
    }),
  }),
});

export const {
  useGetCartQuery,
  useAddCartItemMutation,
  useUpdateCartItemMutation,
  useRemoveCartItemMutation,
  useClearCartMutation,
} = cartApi;
