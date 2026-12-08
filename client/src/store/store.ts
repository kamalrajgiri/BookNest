import { configureStore, createListenerMiddleware, isAnyOf, } from '@reduxjs/toolkit';
import authReducer, {login, loginWithGoogle, initializeAuth, logout, sessionExpired,} from '../features/auth/authSlice';
import { apiApi } from '../services/apiApi';

const listenerMiddleware = createListenerMiddleware();

listenerMiddleware.startListening({
  matcher: isAnyOf(
    login.fulfilled,
    loginWithGoogle.fulfilled,
    initializeAuth.fulfilled,
    logout.fulfilled,
    logout.rejected,
    sessionExpired,
  ),
  effect: (_action, listenerApi) => {
    listenerApi.dispatch(apiApi.util.resetApiState());
  },
});

export const store = configureStore({
  reducer: {
    auth: authReducer,
    [apiApi.reducerPath]: apiApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware()
  .prepend(listenerMiddleware.middleware)
  .concat(apiApi.middleware),
});

export type RootState = ReturnType<typeof store.getState>;

export type AppDispatch = typeof store.dispatch;