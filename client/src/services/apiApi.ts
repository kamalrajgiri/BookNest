
import {
  createApi,
  type BaseQueryFn,
} from '@reduxjs/toolkit/query/react';

import { apiRequest, ApiError } from './api';

interface ApiRequestArgs {
  url: string;
  method?: string;
  body?: unknown;
  headers?: HeadersInit;
}

interface ApiRequestError {
  status: number | 'CUSTOM_ERROR';
  data: unknown;
}

const baseQuery: BaseQueryFn<
  ApiRequestArgs,
  unknown,
  ApiRequestError
> = async ({ url, method = 'GET', body, headers }) => {
  try {
    const normalizedUrl = url.startsWith('/') ? url : `/${url}`;
    const data = await apiRequest(normalizedUrl, {
      method: method as RequestInit['method'],
      body,
      headers,
    });

    return { data };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        error: {
          status: error.status,
          data: error.data,
        },
      };
    }

    return {
      error: {
        status: 'CUSTOM_ERROR',
        data:
          error instanceof Error
            ? error.message
            : 'Something went wrong.',
      },
    };
  }
};

export const apiApi = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: [
    'Book',
    'Cart',
    'Wishlist',
    'Order',
    'Review',
    'Notification'
  ],
  keepUnusedDataFor: 300,
  endpoints: () => ({}),
});
