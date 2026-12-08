
import { apiApi } from './apiApi';

import type {
    ReviewsResponse,
    ReviewResponse,
    ReviewMessageResponse,
} from '../types/review';

interface ReviewQueryParams {
    bookId: number;
    page: number;
    limit: number;
}

interface CreateReviewData {
    bookId: number;
    rating: number;
    comment: string | null;
}

interface UpdateReviewData {
    bookId: number;
    reviewId: number;
    rating?: number;
    comment?: string | null;
}

interface DeleteReviewData {
    bookId: number;
    reviewId: number;
}

export const reviewApi = apiApi.injectEndpoints({
    endpoints: (builder) => ({
        getBookReviews: builder.query<ReviewsResponse, ReviewQueryParams>({
            query: ({ bookId, page, limit }) => ({
                url: `/reviews/books/${bookId}?page=${page}&limit=${limit}`,
            }),
            providesTags: (_result, _error, { bookId }) => [
                { type: 'Review', id: bookId },
            ],
        }),

        createReview: builder.mutation<ReviewResponse, CreateReviewData>({
            query: (data) => ({
                url: '/reviews',
                method: 'POST',
                body: data,
            }),
            invalidatesTags: (result, _error, { bookId }) => result ? [
                { type: 'Review', id: bookId },
            ] :[],
        }),

        updateReview: builder.mutation<ReviewResponse, UpdateReviewData>({
            query: ({ reviewId, rating, comment}) => ({
                url: `/reviews/${reviewId}`,
                method: 'PATCH',
                body: {rating, comment},
            }),
            invalidatesTags: (result, _error, { bookId }) => result ?  [
                { type: 'Review', id: bookId },
            ] : [],
        }),

        deleteReview: builder.mutation<
            ReviewMessageResponse,
            DeleteReviewData
        >({
            query: ({ reviewId }) => ({
                url: `/reviews/${reviewId}`,
                method: 'DELETE',
            }),
            invalidatesTags: (result, _error, { bookId }) =>result ? [
                { type: 'Review', id: bookId },
            ] : [],
        }),
    }),
});

export const {
    useGetBookReviewsQuery,
    useCreateReviewMutation,
    useUpdateReviewMutation,
    useDeleteReviewMutation,
} = reviewApi;
