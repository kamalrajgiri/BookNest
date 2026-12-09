
import { apiApi } from './apiApi';
import { streamNotifications } from './api';
import type { NotificationsResponse } from '../types/notification';

export const notificationApi = apiApi.injectEndpoints({
  endpoints: (builder) => ({
    getNotifications: builder.query<NotificationsResponse, void>({
      query: () => ({
        url: '/notifications',
        params: { limit: 50 },
      }),

      providesTags: ['Notification'],

      async onCacheEntryAdded(
        _arg,
        {
          dispatch,
          cacheDataLoaded,
          cacheEntryRemoved,
        }
      ) {
        const controller = new AbortController();

        try {
          await cacheDataLoaded;

          await streamNotifications(
            () => {
              dispatch(
                notificationApi.util.invalidateTags(['Notification'])
              );
            },
            controller.signal
          );
        } catch (error) {
          if (!controller.signal.aborted) {
            console.error('Notification stream error:', error);
          }
        } finally {
          controller.abort();
        }

        await cacheEntryRemoved;
      },
    }),

    markNotificationRead: builder.mutation<unknown, number>({
      query: (id) => ({
        url: `/notifications/${id}/read`,
        method: 'PATCH',
      }),
      invalidatesTags: ['Notification'],
    }),

    markAllNotificationsRead: builder.mutation<unknown, void>({
      query: () => ({
        url: '/notifications/read-all',
        method: 'PATCH',
      }),
      invalidatesTags: ['Notification'],
    }),
  }),
});

export const {
  useGetNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkAllNotificationsReadMutation,
} = notificationApi;
