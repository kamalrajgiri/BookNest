
import { apiApi } from './apiApi';

import type {
    Book,
    BooksResponse,
    BookQueryParams,
} from '../types/book';

import type { BookInput } from './bookService';

interface BookResponse {
    message: string;
    data: Book;
}

function buildBooksUrl(params: BookQueryParams = {}): string {
    const query = new URLSearchParams();

    if (params.search?.trim()) {
        query.set('search', params.search.trim());
    }

    if (params.minPrice !== undefined) {
        query.set('minPrice', String(params.minPrice));
    }

    if (params.maxPrice !== undefined) {
        query.set('maxPrice', String(params.maxPrice));
    }

    if (params.minRating !== undefined) {
        query.set('minRating', String(params.minRating));
    }

    if (params.page !== undefined) {
        query.set('page', String(params.page));
    }

    if (params.limit !== undefined) {
        query.set('limit', String(params.limit));
    }

    const queryString = query.toString();

    return queryString ? `books?${queryString}` : 'books';
}

function matchesBookQuery(
    book: Book,
    params: BookQueryParams,
): boolean {
    const search = params.search?.trim().toLowerCase();

    if (
        search &&
        !`${book.title} ${book.author} ${book.description}`
            .toLowerCase()
            .includes(search)
    ) {
        return false;
    }

    const price = Number(book.price);
    const rating = Number(book.rating);

    if (params.minPrice !== undefined && price < params.minPrice) {
        return false;
    }

    if (params.maxPrice !== undefined && price > params.maxPrice) {
        return false;
    }

    if (params.minRating !== undefined && rating < params.minRating) {
        return false;
    }

    return true;
}

export const bookApi = apiApi.injectEndpoints({
    endpoints: (builder) => ({
        getBooks: builder.query<BooksResponse, BookQueryParams | void>({
            query: (params) => ({
                url: buildBooksUrl(params ?? {}),
            }),
        }),

        getBookById: builder.query<Book, number>({
            query: (id) => ({
                url: `books/${id}`,
            }),
            transformResponse: (response: BookResponse) => response.data,
        }),

        createBook: builder.mutation<Book, BookInput>({
            query: (body) => ({
                url: 'books',
                method: 'POST',
                body,
            }),
            transformResponse: (response: BookResponse) => response.data,

            async onQueryStarted(
                _arg,
                { dispatch, getState, queryFulfilled },
            ) {
                try {
                    const { data: book } = await queryFulfilled;

                    dispatch(
                        bookApi.util.upsertQueryData(
                            'getBookById',
                            book.id,
                            book,
                        ),
                    );

                    const cachedArgs = bookApi.util.selectCachedArgsForQuery(
                        getState(),
                        'getBooks',
                    );

                    for (const params of cachedArgs) {
                        const queryParams = params ?? {};

                        const isFirstPage = (queryParams.page ?? 1) === 1;

                        const hasFilters =
                            Boolean(queryParams.search?.trim()) ||
                            queryParams.minPrice !== undefined ||
                            queryParams.maxPrice !== undefined ||
                            queryParams.minRating !== undefined;

                        if (!isFirstPage || hasFilters) {
                            continue;
                        }

                        dispatch(
                            bookApi.util.updateQueryData(
                                'getBooks',
                                params,
                                (draft) => {
                                    if (
                                        draft.data.some(
                                            (item) => item.id === book.id,
                                        )
                                    ) {
                                        return;
                                    }

                                    draft.data.unshift(book);

                                    const pageSize = draft.pagination.pageSize;

                                    if (draft.data.length > pageSize) {
                                        draft.data.pop();
                                    }

                                    draft.pagination.totalBooks += 1;

                                    draft.pagination.totalPages = Math.ceil(
                                        draft.pagination.totalBooks / pageSize,
                                    );

                                    draft.pagination.hasNextPage =
                                        (queryParams.page ?? 1) <
                                        draft.pagination.totalPages;
                                },
                            ),
                        );
                    }
                } catch {
                    // The component handles mutation errors.
                }
            },
        }),

        updateBook: builder.mutation<
            Book,
            { id: number; data: Partial<BookInput> }
        >({
            query: ({ id, data }) => ({
                url: `books/${id}`,
                method: 'PATCH',
                body: data,
            }),
            transformResponse: (response: BookResponse) => response.data,

            async onQueryStarted(
                { id },
                { dispatch, getState, queryFulfilled },
            ) {
                try {
                    const { data: updatedBook } = await queryFulfilled;

                    dispatch(
                        bookApi.util.upsertQueryData(
                            'getBookById',
                            id,
                            updatedBook,
                        ),
                    );

                    const cachedArgs = bookApi.util.selectCachedArgsForQuery(
                        getState(),
                        'getBooks',
                    );

                    for (const params of cachedArgs) {
                        dispatch(
                            bookApi.util.updateQueryData(
                                'getBooks',
                                params,
                                (draft) => {
                                    const index = draft.data.findIndex(
                                        (book) => book.id === id,
                                    );

                                    if (index === -1) {
                                        return;
                                    }

                                    if (
                                        !matchesBookQuery(
                                            updatedBook,
                                            params ?? {},
                                        )
                                    ) {
                                        draft.data.splice(index, 1);

                                        draft.pagination.totalBooks = Math.max(
                                            0,
                                            draft.pagination.totalBooks - 1,
                                        );

                                        draft.pagination.totalPages = Math.ceil(
                                            draft.pagination.totalBooks /
                                                draft.pagination.pageSize,
                                        );

                                        draft.pagination.hasNextPage =
                                            (params?.page ?? 1) <
                                            draft.pagination.totalPages;

                                        draft.pagination.hasPreviousPage =
                                            (params?.page ?? 1) > 1;

                                        return;
                                    }

                                    draft.data[index] = updatedBook;
                                },
                            ),
                        );
                    }
                } catch {
                    // The component handles mutation errors.
                }
            },
        }),

        deleteBook: builder.mutation<void, number>({
            query: (id) => ({
                url: `books/${id}`,
                method: 'DELETE',
            }),

            async onQueryStarted(
                id,
                { dispatch, getState, queryFulfilled },
            ) {
                try {
                    await queryFulfilled;

                    const cachedArgs = bookApi.util.selectCachedArgsForQuery(
                        getState(),
                        'getBooks',
                    );

                    for (const args of cachedArgs) {
                        dispatch(
                            bookApi.util.updateQueryData(
                                'getBooks',
                                args,
                                (draft) => {
                                    const exists = draft.data.some(
                                        (book) => book.id === id,
                                    );

                                    if (!exists) {
                                        return;
                                    }

                                    draft.data = draft.data.filter(
                                        (book) => book.id !== id,
                                    );

                                    draft.pagination.totalBooks = Math.max(
                                        0,
                                        draft.pagination.totalBooks - 1,
                                    );

                                    draft.pagination.totalPages = Math.ceil(
                                        draft.pagination.totalBooks /
                                            draft.pagination.pageSize,
                                    );

                                    draft.pagination.hasNextPage =
                                        draft.pagination.currentPage <
                                        draft.pagination.totalPages;

                                    draft.pagination.hasPreviousPage =
                                        draft.pagination.currentPage > 1;
                                },
                            ),
                        );
                    }
                } catch {
                    // The component handles mutation errors.
                }
            },
        }),

        uploadBookCover: builder.mutation<
            Book,
            { id: number; file: File }
        >({
            query: ({ id, file }) => {
                const body = new FormData();
                body.append('cover', file);

                return {
                    url: `books/${id}/cover`,
                    method: 'POST',
                    body,
                };
            },
            transformResponse: (response: BookResponse) => response.data,

            async onQueryStarted(
                { id },
                { dispatch, getState, queryFulfilled },
            ) {
                try {
                    const { data: book } = await queryFulfilled;

                    dispatch(
                        bookApi.util.upsertQueryData(
                            'getBookById',
                            id,
                            book,
                        ),
                    );

                    const cachedArgs = bookApi.util.selectCachedArgsForQuery(
                        getState(),
                        'getBooks',
                    );

                    for (const args of cachedArgs) {
                        dispatch(
                            bookApi.util.updateQueryData(
                                'getBooks',
                                args,
                                (draft) => {
                                    const index = draft.data.findIndex(
                                        (item) => item.id === id,
                                    );

                                    if (index !== -1) {
                                        draft.data[index] = book;
                                    }
                                },
                            ),
                        );
                    }
                } catch {
                    // The component handles mutation errors.
                }
            },
        }),

        removeBookCover: builder.mutation<Book, number>({
            query: (id) => ({
                url: `books/${id}/cover`,
                method: 'DELETE',
            }),
            transformResponse: (response: BookResponse) => response.data,

            async onQueryStarted(
                id,
                { dispatch, getState, queryFulfilled },
            ) {
                try {
                    const { data: book } = await queryFulfilled;

                    dispatch(
                        bookApi.util.upsertQueryData(
                            'getBookById',
                            id,
                            book,
                        ),
                    );

                    const cachedArgs = bookApi.util.selectCachedArgsForQuery(
                        getState(),
                        'getBooks',
                    );

                    for (const args of cachedArgs) {
                        dispatch(
                            bookApi.util.updateQueryData(
                                'getBooks',
                                args,
                                (draft) => {
                                    const index = draft.data.findIndex(
                                        (item) => item.id === id,
                                    );

                                    if (index !== -1) {
                                        draft.data[index] = book;
                                    }
                                },
                            ),
                        );
                    }
                } catch {
                    // The component handles mutation errors.
                }
            },
        }),
    }),
});

export const {
    useGetBooksQuery,
    useGetBookByIdQuery,
    useCreateBookMutation,
    useUpdateBookMutation,
    useDeleteBookMutation,
    useUploadBookCoverMutation,
    useRemoveBookCoverMutation,
} = bookApi;
