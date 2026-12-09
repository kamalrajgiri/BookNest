import { apiApi } from './apiApi';

import type {
  Order,
  OrdersResponse,
  OrderResponse,
  CreateOrderResponse,
} from '../types/order';

export const orderApi = apiApi.injectEndpoints({
  endpoints: (builder) => ({
    getOrders: builder.query<OrdersResponse, void>({
      query: () => ({
        url: '/orders',
      }),
      providesTags: ['Order'],
    }),

    getOrderById: builder.query<Order, number>({
      query: (id) => ({
        url: `/orders/${id}`,
      }),
      transformResponse: (response: OrderResponse) => response.data,
      providesTags: (_result, _error, id) => [
        { type: 'Order', id },
      ],
    }),

    createOrder: builder.mutation<CreateOrderResponse, void>({
      query: () => ({
        url: '/orders',
        method: 'POST',
      }),
      invalidatesTags: ['Order'],
    }),

    updateOrderStatus: builder.mutation<
      Order,
      {
        orderId: number;
        status: 'processing' | 'shipped' | 'delivered';
      }
    >({
      query: ({ orderId, status }) => ({
        url: `/orders/${orderId}/status`,
        method: 'PATCH',
        body: { status },
      }),
      transformResponse: (response: OrderResponse) => response.data,
      invalidatesTags: ['Order'],

      async onQueryStarted(
        { orderId },
        { dispatch, queryFulfilled },
      ) {
        try {
          const { data: updatedOrder } = await queryFulfilled;

          dispatch(
            orderApi.util.updateQueryData(
              'getOrders',
              undefined,
              (draft) => {
                const index = draft.data.findIndex(
                  (order) => order.id === orderId,
                );

                if (index !== -1) {
                  draft.data[index].status = updatedOrder.status;
                  draft.data[index].updatedAt = updatedOrder.updatedAt;
                }
              },
            ),
          );

          dispatch(
            orderApi.util.updateQueryData(
              'getOrderById',
              orderId,
              (draft) => {
                draft.status = updatedOrder.status;
                draft.updatedAt = updatedOrder.updatedAt;
              },
            ),
          );
        } catch {
          // The component handles mutation errors.
        }
      },
    }),
  }),
});

export const {
  useGetOrdersQuery,
  useGetOrderByIdQuery,
  useUpdateOrderStatusMutation,
  useCreateOrderMutation,
} = orderApi;
