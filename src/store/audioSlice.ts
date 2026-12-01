import { createSlice, PayloadAction } from '@reduxjs/toolkit';

// 1. Define the Voice Note data structure
export interface VoiceNote { 
    id: string; 
    title: string; 
    uri: string; 
    createdAt: string; 
    duration: number; // Duration in seconds 
    }

//2. Define the initial state type and value
 interface AudioState { notes: VoiceNote[]; 
    }

    const initialState: AudioState = {
  notes: [],
};

// 3. Create the Redux slice (Lesson 6 pattern)
export const audioSlice = createSlice({
  name: 'audio',
  initialState,
  reducers: {
    // Add a new recorded note to the top of the list
    addNote: (state, action: PayloadAction<VoiceNote>) => {
      state.notes.unshift(action.payload);
    },
    // Delete a note by matching its ID
    deleteNote: (state, action: PayloadAction<string>) => {
      state.notes = state.notes.filter((note) => note.id !== action.payload);
    },

    // Rename a note by finding its ID and updating its title
    renameNote: (
      state,
      action: PayloadAction<{ id: string; newTitle: string }>
    ) => {
      const note = state.notes.find((n) => n.id === action.payload.id);
      if (note) {
        note.title = action.payload.newTitle;
      }
    },
    // Set notes array (used when loading from persistent storage)
    setNotes: (state, action: PayloadAction<VoiceNote[]>) => {
      state.notes = action.payload;
    },
  },
});

// Export the action creators for use with useDispatch
export const { addNote, deleteNote, renameNote, setNotes } = audioSlice.actions;

// Export the reducer to configure the store
export default audioSlice.reducer;

