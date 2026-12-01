import { configureStore } from '@reduxjs/toolkit';
import audioReducer from './audioSlice';

export const store = configureStore({
  reducer: {
    audio: audioReducer,
  },
});

// Infer the `RootState` and `AppDispatch` types for TypeScript hooks
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
