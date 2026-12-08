import { apiApi } from './apiApi';
import type { Wishlist, WishlistItem } from '../types/wishlist';
import type { Book } from '../types/book';

interface WishlistResponse {
  message: string;
  data: Wishlist;
}

interface WishlistItemResponse {
  message: string;
  data: WishlistItem;
}

// interface MessageResponse {
//   message: string;
// }

interface AddWishlistItemArgs {
  bookId: number;
  book?: Book;
}

export const wishlistApi = apiApi.injectEndpoints({
  endpoints: (builder) => ({
    getWishlist: builder.query<Wishlist, void>({
      query: () => ({ url: 'wishlist' }),
      transformResponse: (response: WishlistResponse) => response.data,
      providesTags: ['Wishlist'],
    }),

    addWishlistItem: builder.mutation<WishlistItem, AddWishlistItemArgs>({
      query: ({ bookId }) => ({
        url: 'wishlist/items',
        method: 'POST',
        body: { bookId },
      }),
      transformResponse: (response: WishlistItemResponse) => response.data,
      async onQueryStarted({ book }, { dispatch, queryFulfilled }) {
        try {
          const { data: item } = await queryFulfilled;

          dispatch(
            wishlistApi.util.updateQueryData(
              'getWishlist',
              undefined,
              (draft) => {
                const existing = draft.WishlistItems.find(
                  (wishlistItem) => wishlistItem.id === item.id,
                );

                if (existing) {
                  return;
                }

                if (book) {
                  draft.WishlistItems.push({ ...item, Book: book });
                }
              },
            ),
          );
        } catch {
          // The mutation error is exposed by the mutation hook.
        }
      },
    }),

    removeWishlistItem: builder.mutation<void, number>({
      query: (itemId) => ({
        url: `wishlist/items/${itemId}`,
        method: 'DELETE',
      }),
      async onQueryStarted(itemId, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;

          dispatch(
            wishlistApi.util.updateQueryData(
              'getWishlist',
              undefined,
              (draft) => {
                draft.WishlistItems = draft.WishlistItems.filter(
                  (item) => item.id !== itemId,
                );
              },
            ),
          );
        } catch {
          // The mutation error is exposed by the mutation hook.
        }
      },
    }),

    clearWishlist: builder.mutation<void, void>({
      query: () => ({ url: 'wishlist', method: 'DELETE' }),
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;

          dispatch(
            wishlistApi.util.updateQueryData(
              'getWishlist',
              undefined,
              (draft) => {
                draft.WishlistItems = [];
              },
            ),
          );
        } catch {
          // The mutation error is exposed by the mutation hook.
        }
      },
    }),
  }),
});

export const {
  useGetWishlistQuery,
  useAddWishlistItemMutation,
  useRemoveWishlistItemMutation,
  useClearWishlistMutation,
} = wishlistApi;
